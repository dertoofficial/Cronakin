"""Draw the small battlefield sprites and matching card art. Run with Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

SIZE = 24
KINDS = ("sword", "bow", "potion", "miner")
TEAMS = (("#3e6290", "#8baed0"), ("#984c45", "#d99880"))
UNIFORMS = {
    "sword": ("#4b697f", "#93acb7"),
    "bow": ("#4d654c", "#9ba56b"),
    "potion": ("#715574", "#b69ab3"),
    "miner": ("#785438", "#bf9459"),
}
INK = "#252931"
SKIN = "#dda97c"
STEEL = "#bed1d2"
WOOD = "#a97449"
MANA = "#9873ac"
PAPER = "#e4cc9b"


def figure(kind, team, action, frame):
    image = Image.new("RGBA", (SIZE, SIZE))
    pen = ImageDraw.Draw(image)
    cloth, light = TEAMS[team] if team < 2 else UNIFORMS[kind]
    walking = action == "walk"
    attack = action == "attack"
    lean = (0, -1, 2, 1)[frame] if attack else 0
    bob = (0, 1, 1, 0)[frame] if action == "idle" else (0, 1, 0, 1)[frame] if walking else 0
    stride = (2, 0, -2, 0)[frame] if walking else 0

    def box(x0, y0, x1, y1, color):
        pen.rectangle((x0 + lean, y0 + bob, x1 + lean, y1 + bob), fill=color)

    def shape(points, color):
        pen.polygon([(x + lean, y + bob) for x, y in points], fill=color)

    for x, step in ((8, stride), (12, -stride)):
        pen.polygon([(x, 15), (x + 3, 15), (x + 3 + step, 19),
                     (x + 3 + step, 21), (x + step, 21), (x + step, 19)], fill=INK)
        pen.line((x + step, 19, x + 2 + step, 19), fill="#795d4a")

    shape([(8, 10), (13, 10), (16, 12), (16, 16), (14, 18),
           (8, 18), (6, 16), (6, 12)], INK)
    shape([(8, 11), (13, 11), (15, 12), (15, 16), (13, 17), (8, 17), (7, 15), (7, 12)], cloth)
    box(8, 12, 9, 14, light)
    shape([(8, 4), (13, 4), (15, 6), (15, 9), (13, 11), (8, 11), (7, 9), (7, 6)], INK)
    box(9, 6, 14, 9, SKIN)
    box(11, 10, 13, 10, SKIN)
    box(13, 8, 13, 8, INK)

    if kind == "sword":
        shape([(8, 3), (13, 3), (15, 5), (15, 7), (8, 7), (8, 9),
               (6, 9), (6, 5)], INK)
        shape([(8, 4), (13, 4), (14, 5), (14, 6), (8, 6), (7, 8), (7, 5)], STEEL)
        box(9, 4, 11, 4, "#ecede0")
        # The strapped shield makes the sword fighter recognizable side-on.
        shape([(5, 11), (9, 11), (11, 12), (10, 16), (7, 18), (5, 16), (4, 13)], INK)
        shape([(5, 12), (9, 12), (10, 13), (9, 16), (7, 17), (5, 15)], cloth)
        box(6, 12, 9, 12, STEEL)
        grip, tip = (((16, 14), (17, 5)), ((15, 12), (10, 3)),
                     ((17, 13), (23, 11)), ((16, 15), (22, 18)))[frame] if attack else (
                         (17, 14 + bob), (18, 5 + bob))
        gx, gy = grip
        pen.line([grip, tip], fill=INK, width=4)
        pen.line([grip, tip], fill=STEEL, width=2)
        pen.rectangle((gx - 2, gy - 1, gx + 1, gy), fill=PAPER)
        pen.rectangle((gx - 1, gy + 1, gx, gy + 2), fill=INK)
        pen.line([(13 + lean, 13 + bob), (gx - 1, gy + 1)], fill=SKIN, width=2)
    elif kind == "bow":
        shape([(9, 2), (13, 3), (15, 5), (13, 5), (10, 6), (9, 9), (7, 11), (5, 10), (6, 5)], INK)
        shape([(9, 3), (12, 4), (13, 5), (10, 5), (8, 7), (8, 9), (6, 10), (7, 5)], light)
        shape([(7, 10), (10, 11), (14, 10), (12, 13), (8, 14)], "#57694a")
        pen.line([(7 + lean, 17 + bob), (12 + lean, 12 + bob)], fill="#b88c61")
        x = (16, 16, 18, 17)[frame] if attack else 17
        y = 5 + bob
        string = x - (4 if attack and frame == 1 else 0)
        limb = [(x, y), (x + 3, y + 3), (x + 4, y + 6), (x + 3, y + 9), (x, y + 12)]
        pen.line([limb[0], (string, y + 6), limb[-1]], fill=PAPER)
        pen.line(limb, fill=INK, width=3)
        pen.line(limb, fill=WOOD)
        pen.line([(13 + lean, 13 + bob), (16, y + 7), (x + 3, y + 6)], fill=SKIN, width=2)
        if attack and frame in (1, 2):
            pen.line((string - 1, y + 6, 23, y + 6), fill=STEEL)
    elif kind == "potion":
        shape([(8, 3), (13, 3), (15, 5), (15, 7), (9, 7), (9, 10),
               (7, 10), (6, 8), (6, 5)], INK)
        box(8, 4, 13, 5, "#88728f")
        box(7, 6, 9, 8, "#71576c")
        box(10, 10, 14, 11, "#d2c4a0")
        shape([(8, 14), (13, 14), (15, 19), (6, 19)], cloth)
        if attack and frame == 2:
            box(14, 11, 19, 12, SKIN)
        else:
            x, y = ((16, 12), (14, 7), (16, 8), (16, 13))[frame] if attack else (16, 12 + bob)
            pen.polygon([(x, y), (x + 3, y), (x + 3, y + 2), (x + 5, y + 4),
                         (x + 4, y + 7), (x - 1, y + 7), (x - 2, y + 4), (x, y + 2)], fill=INK)
            pen.line((x, y, x + 3, y), fill=PAPER)
            pen.rectangle((x - 1, y + 4, x + 3, y + 6), fill="#bd6266")
            pen.point((x - 1, y + 4), fill="#f1dac9")
            pen.line([(12 + lean, 15 + bob), (x - 2, y + 4)], fill=SKIN, width=2)
    else:
        shape([(8, 4), (13, 4), (15, 6), (17, 6), (17, 8), (5, 8),
               (5, 6), (6, 6)], INK)
        box(7, 6, 15, 7, PAPER)
        box(7, 5, 14, 6, "#ac8557")
        box(11, 5, 13, 7, INK)
        box(12, 5, 13, 6, "#f0dcaf")
        box(8, 12, 9, 15, "#907956")
        box(9, 14, 13, 17, "#576978")
        grip, head = (((15, 16), (19, 7)), ((14, 14), (13, 4)),
                      ((17, 15), (20, 18)), ((16, 17), (19, 11)))[frame] if attack else (
                          (15, 18 + bob), (19, 8 + bob))
        hx, hy = head
        pen.line((grip, head), fill=INK, width=3)
        pen.line((grip, head), fill=WOOD)
        blade = [(hx - 4, hy), (hx + 1, hy - 1), (hx + 3, hy + 1), (hx + 3, hy + 3)]
        pen.line(blade, fill=INK, width=3)
        pen.line(blade, fill=STEEL)
        pen.line([(12 + lean, 15 + bob), grip], fill=SKIN, width=2)
    return ImageOps.mirror(image) if team == 1 else image


def build(assets):
    sheet = Image.new("RGBA", (12 * SIZE, 12 * SIZE))
    for team in range(3):
        for row, kind in enumerate(KINDS, start=team * len(KINDS)):
            for group, action in enumerate(("idle", "walk", "attack")):
                for frame in range(4):
                    sheet.paste(figure(kind, team, action, frame),
                                ((group * 4 + frame) * SIZE, row * SIZE))
    sheet.save(assets / "hand-drawn-units-v4.webp", lossless=True, method=6)


if __name__ == "__main__":
    build(Path(__file__).resolve().parents[1] / "assets")
