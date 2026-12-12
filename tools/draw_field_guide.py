"""Draw this transparent pixel atlas with Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw

from pixel_atlas import fill_polygon


def draw_field_guide():
    sheet = Image.new("RGBA", (192, 32))
    pen = ImageDraw.Draw(sheet)
    slot = 0
    ink = "#242739"
    slate = "#566379"
    steel = "#8ba0ae"
    rim = "#d0d7cf"
    wood = "#77483c"
    oak = "#b4754c"
    tan = "#efb573"
    violet = "#8752b2"
    lilac = "#e7b5fb"

    def block(color, x, y, width, height):
        x += slot * 32
        pen.rectangle((x, y, x + width - 1, y + height - 1), fill=color)

    def shape(color, *coords):
        fill_polygon(pen, color, coords, slot * 32, 0)

    def crystal(x, y, w, h):
        mid = round(w / 2)
        shape(ink, x, (y+3), (x+mid), y, (x+w), (y+3), (x+w), (y+h-3), (x+mid), (y+h), x, (y+h-3))
        shape(violet, (x+1), (y+3), (x+mid), (y+1), (x+w-1), (y+3), (x+mid), (y+h-1), (x+1), (y+h-3))
        shape("#b97adc", (x+1), (y+3), (x+mid), (y+1), (x+mid), (y+h-4), (x+1), (y+h-3))
        block(lilac, (x+2), (y+3), 1, 3)

    def worker():
        shape(ink, 7, 29, 8, 22, 7, 17, 10, 14, 11, 6, 21, 6, 24, 9, 22, 15, 26, 19, 23, 26, 24, 30, 17, 30, 15, 26, 14, 30, 6, 30)
        block(wood, 9, 23, 5, 5)
        block(slate, 17, 23, 5, 6)
        shape("#456c8d", 10, 15, 17, 14, 22, 16, 24, 21, 20, 24, 9, 23, 8, 19)
        block("#8faeb5", 11, 16, 4, 2)
        block(oak, 12, 8, 10, 6)
        block(tan, 13, 9, 8, 4)
        block(ink, 18, 10, 1, 2)
        block("#dda16e", 20, 12, 3, 1)



    slot = 0 # Courier with a folded blue hood and purple cargo.
    worker()
    shape(ink, 8, 15, 8, 9, 10, 5, 16, 3, 22, 6, 23, 9, 14, 9, 11, 15)
    shape("#537f9c", 9, 13, 10, 8, 12, 6, 17, 5, 21, 7, 14, 8, 11, 12)
    block("#a4c3c6", 12, 6, 4, 1)
    shape(wood, 6, 15, 11, 14, 15, 18, 16, 24, 10, 26, 4, 22)
    block(oak, 6, 17, 5, 3)
    crystal(19, 15, 8, 11)
    block(tan, 17, 20, 5, 3)
    slot = 1 # Carpenter"s folded cap, apron and raised hammer.
    worker()
    shape(ink, 9, 9, 10, 6, 14, 4, 20, 4, 21, 7, 24, 8, 24, 10, 9, 10)
    shape("#c28d55", 11, 8, 12, 6, 16, 5, 19, 5, 20, 8)
    block(tan, 10, 8, 14, 1)
    shape(wood, 11, 15, 15, 16, 20, 15, 21, 23, 18, 25, 10, 24)
    block(oak, 12, 20, 6, 3)
    shape(tan, 17, 20, 19, 21, 27, 10, 25, 9)
    shape(ink, 23, 6, 26, 5, 30, 9, 28, 12, 23, 9, 21, 10, 21, 8)
    shape(steel, 23, 7, 26, 6, 29, 9, 27, 10)
    block(tan, 18, 17, 4, 3)
    slot = 2 # Scaffolding over a low, half-built stone course.
    shape(ink, 2, 24, 19, 18, 30, 22, 30, 26, 13, 31, 2, 28)
    shape(steel, 3, 24, 19, 19, 28, 22, 13, 27)
    shape(slate, 3, 25, 13, 28, 28, 23, 28, 26, 13, 30, 3, 27)
    for x in (6, 18, 25):
        block(wood, x, 6, 3, 19)
        block(oak, x, 7, 1, 17)
    shape(ink, 3, 10, 24, 4, 29, 6, 8, 13, 3, 12)
    shape(tan, 4, 10, 24, 5, 27, 6, 8, 12)
    shape(oak, 5, 22, 6, 24, 25, 11, 24, 9)
    shape(wood, 3, 16, 23, 10, 28, 12, 7, 19, 3, 18)
    shape(tan, 4, 16, 23, 11, 26, 12, 7, 18)
    slot = 3 # Merlons and two faces of the wall.
    shape(ink, 2, 11, 18, 6, 30, 10, 30, 24, 14, 30, 2, 25)
    shape(slate, 3, 13, 14, 17, 14, 28, 3, 24)
    shape(steel, 14, 17, 29, 12, 29, 23, 14, 28)
    for x in (3, 9, 15):
        y = 10 - round((x-3)/3)
        shape(ink, x, y, (x+4), (y-1), (x+7), y, (x+7), (y+4), (x+3), (y+5), x, (y+4))
        block(rim, (x+1), y, 4, 2)
    for x in (14, 21, 26):
        block(rim, x, 14 - round((x - 14) / 3), 3, 4)
    block("#394454", 5, 18, 5, 1)
    block("#394454", 8, 22, 5, 1)
    block(slate, 17, 21, 5, 1)
    block(slate, 23, 18, 4, 1)
    slot = 4
    shape(ink, 2, 23, 7, 17, 22, 17, 30, 22, 29, 26, 15, 30, 4, 27)
    shape(slate, 4, 23, 11, 20, 24, 19, 28, 23, 16, 27, 7, 26)
    crystal(4, 13, 9, 13)
    crystal(12, 3, 10, 22)
    crystal(21, 11, 7, 14)
    block("#ab80b9", 7, 28, 3, 1)
    slot = 5 # Treasury with a crystal sign above the locked vault.
    shape(ink, 2, 12, 16, 4, 30, 11, 28, 14, 28, 25, 15, 30, 4, 26, 4, 15)
    shape(slate, 5, 14, 15, 18, 15, 28, 5, 25)
    shape(steel, 15, 18, 27, 14, 27, 24, 15, 28)
    shape("#435e79", 3, 12, 16, 5, 28, 11, 15, 16)
    shape("#6892a2", 5, 12, 16, 6, 23, 9, 13, 13)
    crystal(12, 2, 7, 10)
    shape(ink, 17, 26, 17, 19, 19, 17, 23, 17, 24, 19, 24, 24)
    block(wood, 19, 19, 3, 5)
    block(tan, 20, 21, 2, 1)
    block(rim, 7, 16, 2, 4)
    block(rim, 11, 18, 2, 4)

    return sheet


if __name__ == "__main__":
    draw_field_guide().save(Path(__file__).resolve().parent.parent / "assets" / "field-guide-v1.png")
