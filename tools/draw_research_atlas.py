"""Draw the discovery map's 32px symbols. Run with Python 3 and Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw

from draw_council import (
    INK, SHADOW, STONE, SILVER, SNOW, DUSK, BLUE, SKY, ICE,
    UMBER, BRONZE, GOLD, SUN, RED, CORAL, GRAPE, PLUM, PINK, ROSE,
    castle, gem, shield, bow, sword, charge, counter, potion, hourglass,
)

PINE, LEAF, MINT = '#0a6254', '#30cd98', '#c2ffe1'


def shard(d, x, y):
    d.polygon([(x, y-5), (x+4, y), (x, y+5), (x-4, y)], PLUM)
    d.polygon([(x, y-5), (x+4, y), (x-4, y)], PINK)
    d.line((x-2, y, x, y-4), ROSE, 2)


def twinkle(d, x, y):
    d.line((x-2, y, x+2, y), SUN, 2)
    d.line((x, y-3, x, y+3), SNOW, 2)


def cart(d):
    for x, y in [(9, 10), (22, 12), (16, 7), (15, 13)]:
        shard(d, x, y)
    d.line((2, 28, 29, 28), SHADOW, 2)
    for x in (9, 22):
        d.ellipse((x-4, 20, x+4, 28), fill=INK, outline=STONE, width=2)
        d.rectangle((x-1, 23, x+1, 25), SILVER)
    d.polygon([(2, 12), (29, 12), (24, 22), (7, 22)], UMBER)
    d.polygon([(3, 13), (26, 13), (23, 20), (7, 20)], BRONZE)
    d.line((6, 17, 25, 17), UMBER)
    for x in (9, 21):
        d.line((x, 14, x, 21), GOLD, 2)
    d.rectangle((2, 12, 29, 14), GOLD)
    d.line((2, 12, 21, 12), SUN)


def mine(d):
    d.polygon([(1, 27), (4, 11), (10, 4), (20, 4), (29, 14), (30, 27)], SHADOW)
    d.polygon([(3, 16), (6, 9), (11, 4), (17, 4), (9, 12)], STONE)
    d.rectangle((8, 14, 24, 26), INK)
    for x in (6, 22):
        d.rectangle((x, 12, x+3, 26), UMBER)
        d.rectangle((x, 12, x+1, 26), BRONZE)
    d.rectangle((4, 10, 27, 13), BRONZE)
    d.line((4, 10, 27, 10), GOLD, 2)
    for x in (7, 23):
        d.point((x, 11), UMBER)
    d.line((14, 20, 9, 29), STONE, 2)
    d.line((18, 20, 23, 29), STONE, 2)
    d.line((8, 27, 25, 27), SILVER)
    shard(d, 15, 19)
    d.line((18, 24, 28, 9), UMBER, 4)
    d.line((18, 24, 28, 9), GOLD, 2)
    d.polygon([(20, 8), (26, 9), (30, 13), (30, 18), (26, 13)], SILVER)
    d.line((21, 8, 26, 9, 29, 12), SNOW, 2)


def crew(d):
    d.line((15, 2, 15, 26), SUN, 2)
    d.polygon([(17, 3), (28, 3), (26, 6), (28, 9), (17, 9)], LEAF)
    d.line((17, 3, 28, 3), MINT)
    for x, y in [(23, 12), (9, 10)]:
        d.rectangle((x-4, y+7, x+4, y+14), UMBER)
        d.rectangle((x-4, y+7, x+3, y+12), '#edaa76')
        d.rectangle((x-1, y+8, x, y+10), INK)
        d.rectangle((x+3, y+8, x+4, y+10), INK)
        d.rectangle((x-6, y+2, x+5, y+7), BRONZE)
        d.rectangle((x-4, y, x+3, y+6), GOLD)
        d.rectangle((x-7, y+5, x+6, y+7), GOLD)
        d.rectangle((x+1, y+2, x+4, y+5), SUN)
        d.line((x-7, y+5, x, y+5), SUN)
        d.line((x-6, y+8, x+6, y+8), UMBER)
        d.rectangle((x-5, y+13, x+2, y+15), BRONZE)
        d.rectangle((x-7, y+15, x+6, 28), PINE)
        d.rectangle((x-6, y+15, x-3, 27), LEAF)


def vault(d):
    d.rounded_rectangle((2, 9, 29, 27), radius=3, fill=UMBER)
    d.rounded_rectangle((2, 7, 29, 16), radius=3, fill=BRONZE)
    d.rectangle((3, 15, 28, 16), INK)
    d.line((6, 8, 25, 8), SUN, 2)
    for x in (6, 23):
        d.rectangle((x, 7, x+2, 25), GOLD)
        d.line((x, 8, x, 14), SUN)
        d.point((x+1, 22), UMBER)
    d.line((3, 25, 28, 25), GOLD, 2)
    d.rectangle((11, 12, 20, 21), GOLD)
    d.rectangle((12, 13, 19, 20), GRAPE)
    shard(d, 16, 17)
    twinkle(d, 25, 5)


def tick(d):
    d.line((5, 15, 12, 22, 26, 7), INK, 5)


def guard(d):
    d.polygon([(15, 2), (28, 6), (27, 18), (23, 24), (15, 29), (7, 24), (3, 18), (2, 6)], SILVER)
    d.line((2, 6, 15, 2, 27, 6), SNOW, 2)
    d.polygon([(15, 5), (25, 8), (24, 17), (22, 21), (15, 26), (8, 21), (6, 17), (5, 8)], DUSK)
    d.polygon([(15, 5), (15, 26), (8, 21), (6, 17), (5, 8)], BLUE)
    d.rectangle((12, 12, 18, 19), ICE)
    for x in (10, 14, 18):
        d.rectangle((x, 9, x+2, 13), SNOW)
    d.rectangle((14, 16, 16, 19), DUSK)


def mirror(d):
    shield(d)
    d.polygon([(15, 5), (24, 8), (24, 16), (22, 20), (15, 25), (9, 20), (7, 16), (7, 8)], BLUE)
    d.polygon([(15, 5), (24, 8), (24, 16), (22, 20), (15, 25)], DUSK)
    for y in (8, 13, 18):
        d.line((10, y+3, 15, y, 21, y+3), SNOW, 2)
    for x, side in [(4, -1), (27, 1)]:
        d.line((x-side, 19, x+side*2, 12), ICE, 2)
        d.polygon([(x+side*3, 9), (x+side*3, 15), (x-side, 12)], ICE)
    twinkle(d, 23, 6)


def garrison(d):
    d.rectangle((5, 13, 26, 27), STONE)
    d.rectangle((5, 13, 19, 26), SILVER)
    d.polygon([(2, 14), (15, 4), (17, 4), (29, 14)], DUSK)
    d.polygon([(2, 14), (15, 4), (17, 4), (20, 14)], BLUE)
    d.line((2, 14, 15, 4, 17, 4, 29, 14), SKY, 2)
    d.rectangle((7, 17, 17, 27), UMBER)
    for x in (9, 13):
        d.line((x, 18, x, 26), BRONZE, 2)
    d.rectangle((21, 17, 23, 21), DUSK)
    d.line((10, 26, 26, 6), INK, 4)
    d.line((10, 26, 26, 6), SNOW, 2)
    d.polygon([(29, 2), (27, 11), (21, 6)], SILVER)
    d.line((29, 2, 22, 5), SNOW, 2)
    d.polygon([(13, 19), (14, 24), (7, 29), (9, 23)], CORAL)


def flame(d):
    d.polygon([(6, 27), (9, 17), (3, 20), (14, 5), (13, 12), (23, 3), (26, 17),
               (31, 12), (26, 26), (17, 30)], RED)
    d.polygon([(6, 25), (15, 13), (15, 18), (21, 11), (22, 20), (27, 17), (23, 25), (13, 29)], GOLD)
    sword(d)


def revenge(d):
    d.polygon([(9, 5), (4, 4), (4, 10), (18, 24), (23, 19)], RED)
    d.line((4, 4, 20, 21), CORAL, 3)
    d.line((18, 18, 27, 27), BRONZE, 3)
    d.line((15, 24, 24, 15), GOLD, 3)
    d.line((27, 27, 29, 29), SUN, 3)
    d.line((8, 16, 21, 3), INK, 4)
    sword(d)


def stars(d):
    for x, y in [(4, 13), (24, 3), (18, 25)]:
        twinkle(d, x, y)


def magic(d):
    d.rectangle((13, 3, 18, 11), BRONZE)
    d.line((12, 3, 19, 3), SUN, 2)
    d.rectangle((11, 7, 20, 11), ICE)
    d.ellipse((4, 9, 27, 29), fill=GRAPE, outline=ICE, width=2)
    d.polygon([(6, 15), (11, 15), (20, 19), (25, 19), (22, 25), (15, 27), (8, 23)], PLUM)
    d.line((6, 17, 9, 14, 13, 12), SNOW, 3)
    d.line((7, 18, 7, 20), PINK, 2)
    twinkle(d, 25, 6)
    twinkle(d, 18, 21)


def heart(d):
    d.polygon([(3, 11), (8, 6), (12, 6), (16, 10), (20, 6), (24, 6), (29, 11),
               (29, 17), (16, 29), (3, 17)], RED)
    d.polygon([(3, 11), (8, 6), (12, 6), (16, 10), (19, 6), (24, 6), (27, 11),
               (27, 14), (16, 25), (3, 15)], CORAL)
    d.polygon([(16, 11), (21, 17), (21, 20), (18, 23), (14, 23), (11, 20), (11, 17)], RED)
    d.line((6, 13, 6, 11, 10, 8), SNOW, 2)
    twinkle(d, 24, 6)


def recovery(d):
    for path, arrow in [
        ((3, 18, 3, 11, 10, 4, 16, 4, 22, 7), [(24, 9), (21, 1), (16, 8)]),
        ((28, 13, 28, 20, 21, 27, 15, 27, 9, 24), [(7, 22), (10, 30), (15, 23)]),
    ]:
        d.line(path, PINK, 3)
        d.polygon(arrow, ROSE)
    d.polygon([(8, 12), (11, 9), (16, 13), (21, 9), (24, 12), (24, 15), (16, 23), (8, 15)], LEAF)
    d.line((9, 13, 11, 11, 14, 13), MINT, 2)


def scroll(d):
    d.rectangle((6, 5, 24, 25), GOLD)
    d.rectangle((8, 6, 23, 24), SUN)
    for y in (3, 24):
        d.rectangle((4, y, 26, y+3), BRONZE)
        d.rectangle((6, y, 24, y+2), GOLD)
    for y in (10, 14, 18):
        d.line((11, y, 18 if y == 18 else 20, y), BRONZE, 2)


if __name__ == '__main__':
    rows = [
        (cart, mine, crew, gem, vault, tick),
        (guard, shield, mirror, bow, garrison, castle),
        (sword, charge, flame, counter, revenge, stars),
        (magic, potion, heart, hourglass, recovery, scroll),
    ]
    sheet = Image.new('RGBA', (32 * 6, 32 * 4))
    for y, row in enumerate(rows):
        for x, symbol in enumerate(row):
            tile = Image.new('RGBA', (32, 32))
            symbol(ImageDraw.Draw(tile))
            sheet.paste(tile, (x * 32, y * 32))
    sheet.save(Path(__file__).resolve().parents[1] / 'assets/research-atlas.png', optimize=True)
