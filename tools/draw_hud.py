"""Draw this transparent pixel atlas with Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw

from pixel_atlas import fill_polygon


def draw_hud():
    sheet = Image.new("RGBA", (96, 96))
    pen = ImageDraw.Draw(sheet)
    left = top = 0
    palette = {
        "ivory": "#f6e8c8", "gold": "#e8bc73", "shade": "#c39d69", "ink": "#273040",
        "sky": "#a4c0d2", "stone": "#7e9aac", "leaf": "#b8d29a", "jade": "#719a79",
        "violet": "#cda9d9", "plum": "#8f6da6",
    }

    def at_icon(column, row):
        nonlocal left, top
        left, top = column * 24, row * 24

    def block(color, x, y, width, height):
        x += left
        y += top
        pen.rectangle((x, y, x + width - 1, y + height - 1), fill=palette[color])

    def shape(color, *coords):
        fill_polygon(pen, palette[color], coords, left, top)


    def lens():
        shape("ivory", 7, 3, 15, 3, 19, 7, 19, 14, 16, 17, 21, 22, 18, 23, 13, 18, 7, 18, 3, 14, 3, 7)
        shape("ink", 8, 6, 14, 6, 16, 8, 16, 13, 14, 15, 8, 15, 6, 13, 6, 8)
        block("shade", 16, 18, 2, 2)

    # Menu, help, room and technology tree.
    at_icon(0, 0)
    for row in (5, 11, 17):
      block("shade", 4, (row + 1), 16, 2)
      block("ivory", 4, row, 16, 2)
    at_icon(1, 0)
    shape("ivory", 8, 3, 16, 3, 19, 6, 19, 10, 16, 13, 13, 14, 13, 16, 10, 16, 10, 12, 15, 9, 15, 6, 9, 6, 9, 9, 5, 9, 5, 6)
    block("gold", 10, 19, 4, 3)
    at_icon(2, 0)
    shape("sky", 16, 4, 20, 4, 22, 6, 22, 10, 20, 12, 16, 12, 14, 10, 14, 6)
    shape("stone", 16, 14, 21, 14, 24, 17, 24, 21, 16, 21)
    shape("ivory", 5, 3, 10, 3, 12, 5, 12, 10, 10, 12, 5, 12, 3, 10, 3, 5)
    shape("ivory", 5, 14, 10, 14, 15, 18, 15, 22, 0, 22, 0, 18)
    block("shade", 1, 20, 13, 2)
    at_icon(3, 0)
    block("gold", 11, 5, 2, 14)
    block("gold", 4, 11, 16, 2)
    block("gold", 4, 12, 2, 6)
    block("gold", 18, 12, 2, 6)
    shape("ivory", 12, 1, 17, 6, 12, 11, 7, 6)
    for x in (5, 12, 19):
      shape("leaf", x, 14, (x + 4), 18, x, 22, (x - 4), 18)
      block("jade", (x - 2), 19, 4, 2)

    # Zoom in, zoom out, deck and find a unit.
    at_icon(0, 1)
    lens()
    block("ivory", 8, 10, 6, 2)
    block("ivory", 10, 8, 2, 6)
    at_icon(1, 1)
    lens()
    block("ivory", 8, 10, 6, 2)
    at_icon(2, 1)
    shape("sky", 2, 4, 12, 2, 16, 5, 16, 18, 5, 20, 2, 17)
    shape("shade", 8, 6, 20, 6, 22, 8, 22, 21, 19, 23, 8, 23, 6, 21, 6, 8)
    block("ivory", 8, 7, 12, 13)
    shape("gold", 14, 9, 18, 13, 14, 17, 10, 13)
    at_icon(3, 1)
    for x in (3, 17):
      for y in (3, 17):
        block("ivory", x, y, 4, 4)
    shape("gold", 12, 6, 17, 12, 12, 18, 7, 12)
    block("ink", 11, 11, 2, 2)

    # Fortress, mining and alchemy branch icons.
    at_icon(0, 2)
    shape("stone", 3, 4, 7, 4, 7, 8, 10, 8, 10, 4, 14, 4, 14, 8, 17, 8, 17, 4, 21, 4, 21, 11, 19, 14, 19, 21, 5, 21, 5, 14, 3, 11)
    block("sky", 4, 9, 16, 3)
    block("ivory", 6, 14, 3, 2)
    block("ink", 10, 16, 4, 5)
    at_icon(1, 2)
    shape("shade", 6, 21, 3, 18, 15, 5, 18, 8)
    shape("ivory", 3, 6, 8, 3, 15, 3, 20, 6, 23, 12, 19, 11, 15, 8, 8, 6)
    at_icon(2, 2)
    shape("violet", 8, 3, 16, 3, 16, 6, 14, 6, 14, 10, 20, 16, 20, 20, 17, 22, 7, 22, 4, 20, 4, 16, 10, 10, 10, 6, 8, 6)
    shape("plum", 5, 17, 12, 15, 19, 17, 19, 19, 16, 21, 7, 21, 5, 19)
    block("ivory", 7, 16, 2, 3)
    block("ivory", 8, 3, 8, 2)

    at_icon(3, 2)
    shape("sky", 4, 4, 12, 1, 20, 4, 20, 13, 18, 17, 12, 22, 6, 17, 4, 13)
    shape("stone", 12, 3, 18, 5, 18, 13, 15, 18, 12, 20)
    block("ivory", 11, 6, 2, 9)
    block("ivory", 8, 9, 8, 2)
    at_icon(0, 3)
    shape("ivory", 11, 3, 7, 4, 3, 8, 3, 15, 7, 20, 10, 21, 10, 18, 7, 16, 6, 13, 6, 9, 8, 6, 11, 6)
    block("gold", 5, 11, 15, 2)
    shape("gold", 16, 7, 22, 12, 16, 17)
    at_icon(1, 3)
    shape("leaf", 8, 3, 16, 3, 16, 8, 21, 8, 21, 16, 16, 16, 16, 21, 8, 21, 8, 16, 3, 16, 3, 8, 8, 8)
    block("jade", 8, 18, 8, 3)
    block("ivory", 10, 7, 4, 10)
    block("ivory", 7, 10, 10, 4)
    at_icon(2, 3)
    shape("violet", 11, 2, 15, 8, 15, 13, 12, 16, 9, 16, 6, 13, 6, 10)
    shape("plum", 10, 10, 15, 9, 15, 13, 12, 16, 9, 16, 7, 13)
    block("ivory", 10, 7, 2, 4)
    block("violet", 17, 13, 4, 4)
    block("violet", 3, 17, 3, 3)
    block("plum", 14, 19, 4, 3)
    at_icon(3, 3)
    shape("ivory", 3, 10, 13, 10, 13, 5, 22, 12, 13, 20, 13, 14, 3, 14)
    block("shade", 4, 13, 8, 1)
    return sheet


if __name__ == "__main__":
    draw_hud().save(Path(__file__).resolve().parent.parent / "assets" / "hud-icons-v2.png")
