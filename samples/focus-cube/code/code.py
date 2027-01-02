import json
import struct
import time

import board
from adafruit_bus_device.i2c_device import I2CDevice
from adafruit_seesaw.rotaryio import IncrementalEncoder
from adafruit_seesaw.seesaw import Seesaw
from adafruit_ssd1306 import SSD1306_I2C

KNOB_BUTTON = 24
SECOND = 1_000_000_000
LOUDNESS = {"Quiet": 1, "Medium": 3, "Loud": 4}
BARS = {
    "top": (0, 0, 24, 6),
    "middle": (0, 19, 24, 6),
    "bottom": (0, 38, 24, 6),
    "top left": (0, 0, 6, 25),
    "top right": (18, 0, 6, 25),
    "bottom left": (0, 19, 6, 25),
    "bottom right": (18, 19, 6, 25),
}
LEFT_OUT = [
    ["middle"],
    ["top", "middle", "bottom", "top left", "bottom left"],
    ["top left", "bottom right"],
    ["top left", "bottom left"],
    ["top", "bottom", "bottom left"],
    ["top right", "bottom left"],
    ["top right"],
    ["top left", "middle", "bottom left", "bottom"],
    [],
    ["bottom left"],
]

with open("settings.json") as file:
    settings = json.load(file)

i2c = board.STEMMA_I2C()
screen = SSD1306_I2C(128, 64, i2c, addr=0x3D)
knob = Seesaw(i2c, addr=0x36)
knob.pin_mode(KNOB_BUTTON, knob.INPUT_PULLUP)
encoder = IncrementalEncoder(knob)
beeper = I2CDevice(i2c, 0x34)


def draw_time(seconds):
    screen.fill(0)
    for x, digit in zip((2, 32, 72, 102), f"{seconds // 60:02}{seconds % 60:02}"):
        for bar, (left, top, width, height) in BARS.items():
            if bar not in LEFT_OUT[int(digit)]:
                screen.fill_rect(x + left, 10 + top, width, height, 1)
    screen.fill_rect(61, 21, 6, 6, 1)
    screen.fill_rect(61, 37, 6, 6, 1)
    screen.show()


def beep():
    loudness = LOUDNESS[settings["beep"]]
    with beeper:
        beeper.write(struct.pack(">BHBH", 0x03, 2730, loudness, 200))
        beeper.write(bytes([0x08, 1]))


minutes = settings["minutes"]
ends_at = None
shown = None
held = False
turned = encoder.position

while True:
    position = encoder.position
    if ends_at is None:
        minutes = max(1, min(99, minutes + turned - position))
    turned = position

    down = not knob.digital_read(KNOB_BUTTON)
    if down and not held:
        ends_at = time.monotonic_ns() + minutes * 60 * SECOND if ends_at is None else None
    held = down

    left = minutes * 60
    if ends_at is not None:
        left = max(0, -((time.monotonic_ns() - ends_at) // SECOND))
    if left != shown:
        draw_time(left)
        shown = left

    if left == 0:
        for _ in range(3):
            beep()
            time.sleep(0.5)
        ends_at = None
    time.sleep(0.02)
