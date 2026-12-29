"""Pixel artwork for Cronakin's card table. Run with Python 3 and Pillow."""
from pathlib import Path

from PIL import Image, ImageDraw

from draw_spearman import frame_image
from draw_units_minimal import figure

ART = Path(__file__).resolve().parents[1] / "assets"
INK = "#24192e"
PAPER = "#ffedb9"
GOLD = "#f6b653"
BRASS = "#b66e40"
STEEL = "#c5d4f8"
SLATE = "#7081b1"
GRAPE = "#9d6dce"
PINK = "#eab5fc"


def badges():
    atlas = Image.new("RGBA", (16 * 4, 16 * 4))

    def cell(column, row):
        icon = Image.new("RGBA", (16, 16))
        d = ImageDraw.Draw(icon)
        return icon, d

    def save(icon, column, row):
        atlas.paste(icon, (column * 16, row * 16))

    # Presets: keep, siege ram, potion and quill.
    icon, d = cell(0, 0)
    for x in (1, 6, 11):
        y = 3 if x == 6 else 6
        d.rectangle((x, y, x + 3, 13), STEEL)
        d.rectangle((x, y, x + 3, y + 2), PAPER)
        d.rectangle((x, y + 3, x, 13), SLATE)
    d.rectangle((2, 9, 13, 13), STEEL)
    d.rectangle((6, 10, 9, 13), INK)
    d.line((7, 2, 7, 0), BRASS)
    d.rectangle((8, 0, 12, 1), GOLD)
    save(icon, 0, 0)

    icon, d = cell(1, 0)
    d.line((3, 11, 6, 3, 11, 11), GOLD, 2)
    d.rectangle((1, 7, 13, 10), BRASS)
    d.line((1, 7, 11, 7), PAPER)
    d.rectangle((11, 6, 14, 10), STEEL)
    for x in (4, 10):
        d.rectangle((x - 1, 11, x + 1, 13), BRASS)
        d.point((x, 12), PAPER)
    save(icon, 1, 0)

    icon, d = cell(2, 0)
    d.polygon([(6, 3), (9, 3), (9, 6), (13, 10), (13, 12), (11, 14), (4, 14),
               (2, 12), (2, 10), (6, 6)], STEEL)
    d.polygon([(5, 8), (10, 8), (12, 10), (12, 12), (10, 13), (5, 13), (3, 11)], GRAPE)
    d.line((6, 9, 4, 11), PINK, 2)
    d.rectangle((5, 1, 10, 2), GOLD)
    d.point((12, 3), PINK)
    save(icon, 2, 0)

    icon, d = cell(3, 0)
    d.polygon([(4, 11), (4, 8), (10, 2), (14, 1), (13, 6), (11, 8), (8, 8), (9, 10)], SLATE)
    d.polygon([(4, 11), (4, 8), (10, 2), (14, 1)], STEEL)
    d.line((2, 13, 10, 5), PAPER)
    d.line((5, 13, 12, 13), GOLD)
    save(icon, 3, 0)

    # Table and field book.
    icon, d = cell(0, 1)
    for x, y, col in ((1, 4, GRAPE), (5, 1, GOLD), (9, 4, STEEL)):
        d.rectangle((x - 1, y - 1, x + 6, y + 10), INK)
        d.rectangle((x, y, x + 5, y + 9), col)
        d.rectangle((x + 1, y + 1, x + 4, y + 8), "#63577e")
        d.rectangle((x + 2, y + 3, x + 3, y + 5), PAPER)
    save(icon, 0, 1)

    icon, d = cell(1, 1)
    d.rectangle((0, 4, 15, 13), BRASS)
    for x in (1, 8):
        d.rectangle((x, 2, x + 5, 11), PAPER)
        d.rectangle((x + 5, 3, x + 6, 12), GOLD)
        d.line((x + 1, 5, x + 4, 5), BRASS)
        d.line((x + 1, 8, x + 3, 8), BRASS)
    d.line((8, 10, 8, 14), "#e4565b", 2)
    save(icon, 1, 1)

    # Drag/drop and undo.
    icon, d = cell(2, 1)
    for y, x, dx, col in ((5, 13, -1, GOLD), (10, 2, 1, STEEL)):
        d.line((3, y, 12, y), col, 2)
        d.polygon([(x, y), (x + dx * 4, y - 3), (x + dx * 4, y + 4)], col)
    save(icon, 2, 1)

    icon, d = cell(3, 1)
    d.polygon([(1, 6), (6, 1), (6, 4), (11, 4), (14, 7), (14, 10), (11, 13),
               (5, 13), (5, 11), (11, 11), (12, 10), (12, 8), (11, 7), (6, 7), (6, 10)], STEEL)
    d.line((3, 5, 5, 3), PAPER)
    save(icon, 3, 1)

    # Rarity pins: iron and amethyst.
    for i, (trim, light, core) in enumerate(((SLATE, "#f4f0ff", STEEL), ("#7347a3", "#ffeaff", PINK))):
        icon, d = cell(i, 2)
        d.polygon([(2, 3), (13, 3), (13, 10), (8, 14), (7, 14), (2, 10)], trim)
        d.polygon([(3, 3), (12, 3), (12, 9), (8, 12), (7, 12), (3, 9)], core)
        d.rectangle((2, 2, 13, 3), light)
        if i:
            d.polygon([(7, 4), (9, 6), (11, 7), (8, 10), (6, 8), (4, 7)], "#894396")
            d.point((7, 6), light)
        else:
            d.rectangle((5, 6, 10, 7), "#6a6a8e")
        save(icon, i, 2)

    for i, col in enumerate(("#86e5b7", "#3b2535")):
        icon, d = cell(2 + i, 2)
        d.polygon([(1, 8), (3, 6), (6, 9), (12, 2), (15, 4), (6, 14)], col)
        save(icon, 2 + i, 2)

    # Read entry, remove, and layout selector.
    icon, d = cell(0, 3)
    d.rectangle((3, 2, 12, 13), BRASS)
    d.rectangle((4, 2, 12, 11), PAPER)
    d.rectangle((6, 4, 10, 5), BRASS)
    d.rectangle((6, 7, 9, 7), BRASS)
    d.polygon([(8, 9), (11, 9), (11, 14), (9, 12), (8, 14)], "#db5b63")
    save(icon, 0, 3)

    icon, d = cell(1, 3)
    d.rectangle((1, 6, 14, 9), "#ff9d8f")
    d.line((1, 6, 14, 6), "#ffd0b9")
    save(icon, 1, 3)

    for i in (0, 1):
        icon, d = cell(i + 2, 3)
        for x in range(2):
            for y in range(2):
                left, top = 1 + x * 7, 1 + y * 7
                if i and x:
                    d.rectangle((left, top, left + 5, top + 1), STEEL)
                    d.rectangle((left, top + 3, left + 5, top + 4), STEEL)
                else:
                    d.rectangle((left, top, left + 5, top + 5), STEEL if x else PAPER)
                    d.rectangle((left + 1, top + 1, left + 4, top + 4), SLATE if x else BRASS)
        save(icon, i + 2, 3)
    atlas.save(ART / "deck-symbols.png", optimize=True)


def actors():
    """Four idle beats followed by one eight-beat attack gesture per unit."""
    atlas = Image.new("RGBA", (24 * 5, 24 * 12))
    for col, kind in enumerate(("sword", "bow", "potion", "miner", "spear")):
        for row in range(12):
            if kind == "spear":
                action = "idle" if row < 4 else "thrust"
                phase = (0, 2, 3, 5, 0, 1, 1, 2, 3, 4, 5, 5)[row]
                actor = frame_image(2, action, phase).resize((24, 24), Image.Resampling.NEAREST)
            else:
                action = "idle" if row < 4 or row == 11 else "attack"
                phase = (0, 1, 2, 3, 0, 1, 1, 2, 2, 3, 3, 0)[row]
                actor = figure(kind, 2, action, phase)
            atlas.paste(actor, (col * 24, row * 24))
    atlas.save(ART / "deck-gestures.png", optimize=True)


if __name__ == "__main__":
    badges()
    actors()
