import json
import time

import board
from adafruit_seesaw.seesaw import Seesaw
from adafruit_ssd1306 import SSD1306_I2C

DRY = 300
WET = 500

with open("settings.json") as file:
    settings = json.load(file)

i2c = board.STEMMA_I2C()
screen = SSD1306_I2C(128, 64, i2c, addr=0x3D)
screen.contrast(round(settings["brightness"] * 2.55))
probe = Seesaw(i2c, addr=0x36)


def wetness():
    readings = [probe.moisture_read() for _ in range(10)]
    average = sum(readings) / len(readings)
    return max(0, min(100, (average - DRY) / (WET - DRY) * 100))


def draw_face(happy):
    screen.fill(0)
    for eye in (34, 82):
        screen.fill_rect(eye, 12, 12, 16, 1)
    for x in range(-26, 27):
        curve = x * x // 48
        screen.fill_rect(63 + x, 52 - curve if happy else 38 + curve, 2, 5, 1)
    screen.show()


while True:
    draw_face(happy=wetness() >= settings["thirsty-below"])
    time.sleep(60)
