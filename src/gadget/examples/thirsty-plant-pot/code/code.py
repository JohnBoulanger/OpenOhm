import json
import time

import board
from adafruit_is31fl3741.adafruit_rgbmatrixqt import Adafruit_RGBMatrixQT
from adafruit_seesaw.seesaw import Seesaw

SMILE = [
    "...#.....#...",
    "...#.....#...",
    ".............",
    "..#.......#..",
    "...#.....#...",
    "....#####....",
]
FROWN = [
    "...#.....#...",
    "...#.....#...",
    ".............",
    "....#####....",
    "...#.....#...",
    "..#.......#..",
]

with open("settings.json") as file:
    settings = json.load(file)

i2c = board.STEMMA_I2C()
probe = Seesaw(i2c, addr=0x36)
face = Adafruit_RGBMatrixQT(i2c)
face.set_led_scaling(round(settings["brightness"] * 2.55))
face.global_current = 0x20
face.enable = True


def wetness():
    reading = probe.moisture_read()
    return max(0, min(100, (reading - 200) / 18))


def draw(rows, colour):
    for y, row in enumerate(rows):
        for x, dot in enumerate(row):
            face.pixel(x, y + 1, colour if dot == "#" else 0)


while True:
    thirsty = wetness() < settings["thirsty-below"]
    draw(FROWN if thirsty else SMILE, 0x3060FF if thirsty else 0xFFB000)
    time.sleep(60)
