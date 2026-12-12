"""Five small settings for the deck. Characters are drawn from the existing atlas."""
from pathlib import Path

from PIL import Image, ImageDraw


def clouds(draw, color, x, y):
    for left, top, right, bottom in [(0, 4, 26, 5), (4, 2, 22, 4), (8, 0, 17, 3)]:
        draw.rectangle((x + left, y + top, x + right, y + bottom), color)


def castle(draw, color, x, y):
    draw.rectangle((x, y + 4, x + 10, y + 29), color)
    for i in (0, 4, 8):
        draw.rectangle((x + i, y, x + i + 2, y + 4), color)
    draw.line((x + 5, y - 10, x + 5, y), color)
    draw.polygon([(x + 5, y - 10), (x + 14, y - 8), (x + 5, y - 6)], color)


def tree(draw, color, x, y, scale):
    draw.rectangle((x - 1, y - scale, x + 1, y + 3), color)
    for i in (1, 2, 3):
        draw.polygon([(x, y - (6 - i) * scale), (x - i * scale // 2, y - (3 - i) * scale),
                      (x + i * scale // 2, y - (3 - i) * scale)], color)


def scenery(index, colors):
    sky, light, far, near, ground = colors
    image = Image.new("RGB", (96, 96), sky)
    pen = ImageDraw.Draw(image)
    if index == 2:
        pen.ellipse((67, 8, 81, 22), light)
        pen.ellipse((64, 5, 77, 18), sky)
        for x, y in [(12, 28), (37, 13), (55, 18), (23, 6), (82, 36), (7, 16), (51, 27)]:
            pen.point((x, y), light)
    else:
        clouds(pen, light, 60 - index * 4, 12 + index * 3)
        clouds(pen, light, -8 + index * 2, 26)
    if index == 0:
        castle(pen, far, 8, 40)
        castle(pen, far, 76, 30)
        pen.rectangle((79, 39, 81, 43), sky)
        pen.rectangle((68, 49, 95, 75), far)
        pen.rectangle((0, 56, 65, 80), far)
        for x in range(0,96,8):
            pen.rectangle((x, 62, x + 4, 65), near)
        pen.rectangle((0, 66, 95, 84), near)
    elif index == 1:
        for x, y, size in [(0, 60, 7), (13, 68, 10), (28, 71, 6), (63, 64, 5), (84, 66, 9)]:
            tree(pen, far, x, y, size)
        pen.polygon([(0, 47), (49, 74), (95, 58), (95, 95), (0, 95)], far)
        for x in [2, 17, 76, 94]:
            tree(pen, near, x, 78, 7 if x < 90 else 11)
    elif index == 2:
        for x, y, color in [(72, 38, far), (84, 50, far), (13, 42, far), (1, 53, near)]:
            pen.rectangle((x, y, x + 8, 79), color)
            pen.polygon([(x - 2, y), (x + 4, y - 12), (x + 10, y)], color)
            pen.rectangle((x + 3, y + 4, x + 4, y + 7), light)
        pen.polygon([(0, 54), (44, 73), (95, 59), (95, 95), (0, 95)], near)
    elif index == 3:
        for x, y, width, color in [(63, 33, 22, far), (6, 45, 50, far), (85, 52, 14, near), (0, 61, 16, near)]:
            pen.rectangle((x, y, x + width, 84), color)
            pen.rectangle((x - 4, y + 13, x + width + 5, 84), color)
        pen.polygon([(0, 67), (23, 61), (48, 75), (95, 54), (95, 95), (0, 95)], near)
    else:
        pen.ellipse((63, 25, 83, 45), light)
        pen.polygon([(0, 52), (36, 60), (73, 43), (95, 48), (95, 95), (0, 95)], far)
        for x, y in [(12, 39), (91, 54)]:
            pen.line([(x, 77), (x + 3, y + 13), (x - 5, y + 5)], near, 3)
            pen.line((x + 3, y + 13, x + 11, y + 6), near, 2)
            pen.rectangle((x - 14, y + 3, x + 15, y + 6), near)
            pen.rectangle((x - 9, y, x + 10, y + 3), near)
    pen.polygon([(0, 76), (20, 73), (62, 75), (95, 70), (95, 95), (0, 95)], ground)
    for x, y in [(6, 82), (18, 78), (66, 81), (85, 76), (74, 89), (13, 90)]:
        pen.line((x, y, x + 4, y), near)
    return image


if __name__ == '__main__':
    palettes = [
        ('#829add', '#b7ccf3', '#6379ba', '#495e9c', '#3a4b80'),
        ('#abb5d6', '#d3d9e6', '#858ab0', '#565b82', '#404669'),
        ('#8079bf', '#eee3fd', '#6156a2', '#4f4583', '#433866'),
        ('#deb3aa', '#f3d9cc', '#bd8481', '#905f67', '#724654'),
        ('#e0987d', '#ffdac4', '#c47465', '#884d53', '#6c414f'),
    ]
    atlas = Image.new('RGB', (96 * len(palettes), 96))
    for i, palette in enumerate(palettes):
        atlas.paste(scenery(i, palette), (96 * i, 0))
    atlas.save(Path(__file__).resolve().parents[1] / 'assets' / 'card-scenes-v1.png', optimize=True)
