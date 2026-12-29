"""Draw the technology and victory symbols at native pixel resolution."""

from pathlib import Path

from PIL import Image, ImageDraw

INK, SHADOW, STONE, SILVER, SNOW = '#14132b', '#474469', '#8387b0', '#c4d1ee', '#fff9ee'
DUSK, BLUE, SKY, ICE = '#303375', '#5169dc', '#77bfff', '#c8f6ff'
UMBER, BRONZE, GOLD, SUN = '#6a3440', '#ca6b32', '#ffb741', '#fff2a1'
RED, CORAL = '#c73a55', '#ff7367'
GRAPE, PLUM, PINK, ROSE = '#4b277a', '#9247df', '#e684f8', '#ffd6ff'


def castle(d):
    d.line((15, 1, 15, 10), GOLD, 2)
    d.polygon([(17, 2), (25, 2), (23, 4), (25, 6), (17, 6)], RED)
    d.line((17, 2, 24, 2), CORAL)
    d.rectangle((9, 12, 22, 27), SHADOW)
    d.rectangle((10, 13, 17, 25), SILVER)
    d.rectangle((18, 13, 21, 25), STONE)
    d.polygon([(15, 6), (16, 6), (23, 13), (8, 13)], DUSK)
    d.polygon([(15, 6), (16, 6), (16, 12), (9, 12)], BLUE)
    d.line((15, 6, 9, 12), SKY)
    d.line((10, 14, 21, 14), SNOW)
    for x in (2, 22):
        d.rectangle((x + 1, 14, x + 6, 27), STONE)
        d.rectangle((x + 1, 14, x + 4, 26), SILVER)
        d.rectangle((x + 3, 17, x + 4, 20), DUSK)
        d.rectangle((x, 11, x + 7, 14), SHADOW)
        d.rectangle((x, 11, x + 7, 13), SNOW)
        for gap in (2, 5):
            d.line((x + gap, 11, x + gap, 12), INK)
    d.rectangle((9, 19, 22, 28), STONE)
    d.rectangle((9, 20, 22, 23), SILVER)
    d.polygon([(12, 28), (12, 23), (14, 21), (17, 21), (19, 23), (19, 28)], INK)
    d.rectangle((14, 23, 17, 28), UMBER)
    d.rectangle((14, 15, 17, 19), GOLD)
    d.rectangle((14, 15, 15, 18), SUN)
    d.rectangle((1, 27, 30, 29), SHADOW)
    d.line((12, 27, 19, 27), SILVER)


def gem(d):
    d.polygon([(14, 2), (17, 2), (25, 11), (17, 22), (14, 22), (6, 11)], GRAPE)
    d.polygon([(15, 2), (16, 2), (24, 11), (7, 11)], PINK)
    d.polygon([(15, 2), (16, 2), (19, 11), (12, 11)], ROSE)
    d.polygon([(12, 11), (19, 11), (16, 22), (15, 22)], PLUM)
    d.polygon([(7, 11), (12, 11), (15, 22)], '#bd4edd')
    d.line((9, 8, 14, 3), SNOW, 2)
    d.rectangle((8, 21, 23, 26), UMBER)
    d.rectangle((10, 22, 16, 26), BRONZE)
    for x, y in ((5, 19), (4, 26)):
        d.rectangle((x, y, 31-x, y+2), BRONZE)
        d.line((x, y, 31-x, y), GOLD)
        d.line((x+1, y, x+7, y), SUN)
    for x, y in ((4, 5), (26, 16)):
        d.line((x-2, y, x+2, y), ROSE)
        d.line((x, y-2, x, y+2), SNOW)


def shield(d):
    d.polygon([(15, 2), (27, 6), (27, 16), (25, 22), (16, 29), (14, 29), (6, 22), (4, 16), (4, 6)], BRONZE)
    d.polygon([(15, 2), (27, 6), (27, 16), (24, 22), (15, 28), (6, 21), (4, 16), (4, 6)], GOLD)
    d.line((4, 6, 15, 2, 26, 6), SUN, 2)
    d.polygon([(15, 5), (24, 8), (24, 16), (22, 20), (15, 25), (9, 20), (7, 16), (7, 8)], DUSK)
    d.polygon([(15, 5), (7, 8), (7, 16), (9, 20), (15, 25)], BLUE)
    for y in (10, 16):
        d.line((10, y+3, 15, y, 21, y+3), ICE, 2)
        d.line((10, y+3, 15, y), SNOW, 2)


def bow(d):
    for x in (2, 13, 24):
        d.rectangle((x, 19, x+5, 28), STONE)
        d.line((x, 19, x+5, 19), SNOW, 2)
    d.rectangle((2, 24, 29, 28), STONE)
    d.line((2, 24, 29, 24), SILVER)
    d.line((2, 28, 29, 28), SHADOW)
    for x in (7, 15, 23):
        d.line((x, 25, x, 28), SHADOW)
    d.line((4, 5, 25, 23), SNOW)
    arc = (3, 3, 6, 6, 14, 7, 20, 11, 23, 16, 24, 22, 27, 25)
    d.line(arc, UMBER, 5)
    d.line(arc, GOLD, 3)
    d.line((9, 6, 14, 6, 19, 9), SUN)
    d.line((6, 23, 25, 4), INK, 4)
    d.line((6, 23, 25, 4), SNOW, 2)
    d.polygon([(28, 2), (26, 10), (21, 4)], SILVER)
    d.line((27, 2, 22, 4), SNOW, 2)
    d.polygon([(8, 16), (8, 21), (3, 23), (3, 20)], RED)


def sword(d):
    d.line((6, 25, 13, 18), BRONZE, 4)
    d.rectangle((4, 24, 7, 27), SUN)
    d.polygon([(9, 16), (21, 4), (28, 3), (27, 10), (15, 22)], STONE)
    d.polygon([(9, 16), (21, 4), (28, 3), (12, 19)], SILVER)
    d.line((10, 16, 21, 5, 27, 3), SNOW, 2)
    d.line((14, 20, 26, 8), SKY)
    d.line((7, 13, 18, 24), UMBER, 5)
    d.line((7, 13, 18, 24), GOLD, 3)
    d.line((7, 13, 12, 18), SUN, 2)


def charge(d):
    for x, y in ((3, 11), (5, 6), (19, 24)):
        d.polygon([(x, y), (x+4, y), (x+10, y-6)], CORAL)
    sword(d)
    d.line((12, 17, 23, 6), SUN, 2)


def counter(d):
    sword(d)
    d.line((3, 12, 4, 8, 9, 4, 15, 4), SKY, 3)
    d.line((28, 15, 28, 20, 24, 25, 20, 26), BLUE, 3)
    d.polygon([(10, 8), (18, 4), (11, 1)], SKY)
    d.polygon([(22, 21), (16, 27), (24, 29)], SKY)


def potion(d):
    d.rectangle((12, 2, 19, 7), BRONZE)
    d.line((12, 2, 19, 2), SUN, 2)
    d.rectangle((11, 6, 20, 12), SKY)
    d.rectangle((10, 6, 21, 8), ICE)
    d.polygon([(6, 14), (11, 10), (20, 10), (25, 14), (25, 24), (20, 29), (11, 29), (6, 24)], ICE)
    d.polygon([(8, 15), (23, 15), (23, 23), (19, 27), (12, 27), (8, 23)], RED)
    d.line((8, 15, 23, 15), CORAL, 2)
    d.polygon([(11, 19), (13, 17), (15, 19), (18, 17), (20, 19), (20, 21), (16, 25), (15, 25), (11, 21)], SNOW)
    d.line((7, 15, 10, 12), SNOW, 2)


def hourglass(d):
    d.rectangle((7, 6, 24, 25), GRAPE)
    d.polygon([(9, 6), (22, 6), (22, 10), (17, 15), (17, 17), (22, 22), (22, 25), (9, 25), (9, 22), (14, 17), (14, 15), (9, 10)], ROSE)
    d.polygon([(10, 9), (21, 9), (16, 15), (15, 15)], PLUM)
    d.polygon([(10, 24), (15, 20), (16, 20), (21, 24)], PLUM)
    d.line((15, 14, 15, 19), PINK, 2)
    for x in (6, 24):
        d.rectangle((x, 5, x+1, 25), BRONZE)
        d.line((x, 5, x, 25), GOLD)
    for y in (3, 25):
        d.rectangle((4, y, 27, y+3), BRONZE)
        d.rectangle((4, y, 27, y+1), GOLD)
        d.line((6, y, 16, y), SUN)


def laurel(d):
    d.line((11, 2, 7, 8, 7, 15, 12, 23, 20, 28, 30, 30), BRONZE, 2)
    for x, y, dx, dy in [(8, 8, 7, -7), (7, 13, -4, -9), (8, 14, 7, -7), (11, 21, -9, -7),
                         (12, 22, 3, -9), (17, 26, -10, -3), (20, 27, 0, -9), (27, 29, -2, -7)]:
        a, b = x+dx, y+dy
        d.polygon([(x, y), (x+dx//2-2, y+dy//2), (a, b), (x+dx//2+2, y+dy//2+1)], GOLD)
        d.line((a, b, x+dx//2, y+dy//2), SUN, 2)


if __name__ == '__main__':
    symbols = (castle, gem, shield, bow, charge, counter, potion, hourglass, laurel)
    sheet = Image.new('RGBA', (32 * len(symbols), 32))
    for i, symbol in enumerate(symbols):
        tile = Image.new('RGBA', (32, 32))
        symbol(ImageDraw.Draw(tile))
        sheet.paste(tile, (i*32, 0))
    sheet.save(Path(__file__).resolve().parents[1] / 'assets/council-icons-v1.png', optimize=True)
