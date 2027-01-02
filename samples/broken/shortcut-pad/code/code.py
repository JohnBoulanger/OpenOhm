import json
import time

import board
import usb_hid
from adafruit_hid.consumer_control import ConsumerControl
from adafruit_hid.consumer_control_code import ConsumerControlCode as Media
from adafruit_hid.keyboard import Keyboard
from adafruit_hid.keycode import Keycode as Key
from adafruit_neokey.neokey1x4 import NeoKey1x4
from adafruit_seesaw.rotaryio import IncrementalEncoder
from adafruit_seesaw.seesaw import Seesaw

CALL_KEYS = {
    ("Zoom", "Windows"): [(Key.ALT, Key.A), (Key.ALT, Key.V)],
    ("Zoom", "Mac"): [(Key.COMMAND, Key.SHIFT, Key.A), (Key.COMMAND, Key.SHIFT, Key.V)],
    ("Google Meet", "Windows"): [(Key.CONTROL, Key.D), (Key.CONTROL, Key.E)],
    ("Google Meet", "Mac"): [(Key.COMMAND, Key.D), (Key.COMMAND, Key.E)],
}
COLOURS = [0xFF2000, 0xFF9000, 0x00C040, 0x0060FF]
DIAL_BUTTON = 24

with open("settings.json") as file:
    settings = json.load(file)

mute, camera = CALL_KEYS[settings["calls-in"], settings["computer"]]
keyboard = Keyboard(usb_hid.devices)
media = ConsumerControl(usb_hid.devices)

i2c = board.STEMMA_I2C()
keys = NeoKey1x4(i2c, addr=0x30)
keys.pixels.brightness = settings["brightness"] / 100
dial = Seesaw(i2c, addr=0x36)
dial.pin_mode(DIAL_BUTTON, dial.INPUT_PULLUP)
encoder = IncrementalEncoder(dial)


def press(key):
    if key == 0:
        keyboard.send(*mute)
    elif key == 1:
        keyboard.send(*camera)
    elif key == 2:
        media.send(Media.PLAY_PAUSE)
    else:
        media.send(Media.SCAN_NEXT_TRACK)


held = [False] * 4
dial_held = False
turned = encoder.position
keys.pixels.fill(0)
for key, colour in enumerate(COLOURS):
    keys.pixels[key] = colour

while True:
    for key, down in enumerate(keys.get_keys()):
        if down != held[key]:
            keys.pixels[key] = 0xFFFFFF if down else COLOURS[key]
            if down:
                press(key)
        held[key] = down

    position = encoder.position
    for _ in range(abs(position - turned)):
        media.send(Media.VOLUME_INCREMENT if position < turned else Media.VOLUME_DECREMENT)
    turned = position

    dial_down = not dial.digital_read(DIAL_BUTTON)
    if dial_down and not dial_held:
        media.send(Media.MUTE)
    dial_held = dial_down
    time.sleep(0.01)
