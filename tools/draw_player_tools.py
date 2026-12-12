"""Draw the 24-pixel emblems for the field journal and player controls."""
from pathlib import Path

from PIL import Image, ImageDraw

INK, STEEL, LIGHT = "#263541", "#789aae", "#ccdee2"
PAPER, GOLD, WARM = "#eddfb9", "#d6aa65", "#966b45"
LACQUER, SHADE = "#a94f43", "#673934"
sheet = Image.new("RGBA", (72, 72))


def tile(index, draw):
    cell = Image.new("RGBA", (24, 24))
    draw(ImageDraw.Draw(cell))
    sheet.paste(cell, (index % 3 * 24, index // 3 * 24))


def journal(p):
    p.polygon([(2,5),(15,2),(21,5),(21,20),(8,23),(2,20)], fill=INK)
    p.polygon([(3,5),(16,3),(20,5),(8,8)], fill=PAPER)
    p.polygon([(4,7),(7,9),(7,20),(4,19)], fill=SHADE)
    p.polygon([(8,9),(20,6),(20,18),(8,21)], fill=LACQUER)
    p.line([(10,10),(17,8)],fill=GOLD,width=2)
    p.rectangle((13,12,15,15),fill=GOLD)


def camera(p):
    p.polygon([(2,8),(6,8),(8,4),(15,4),(17,8),(21,8),(21,20),(2,20)], fill=INK)
    p.rectangle((3,9,20,17),fill=STEEL)
    p.rectangle((8,5,14,7),fill=LIGHT)
    p.rectangle((4,10,6,11),fill=PAPER)
    p.ellipse((8,8,18,18),fill=INK)
    p.ellipse((10,10,16,16),fill=LIGHT)
    p.rectangle((12,12,15,15),fill=STEEL)


def flag(p):
    p.rectangle((4,3,6,21),fill=WARM)
    p.rectangle((4,2,5,20),fill=GOLD)
    p.polygon([(7,4),(11,3),(17,5),(21,4),(20,13),(16,14),(11,12),(7,13)],fill=STEEL)
    p.polygon([(7,4),(11,3),(17,5),(20,4),(19,11),(16,12),(11,10),(7,11)],fill=PAPER)


def screen(p):
    p.rectangle((1,4,22,18),fill=INK)
    p.rectangle((2,4,21,17),outline=LIGHT,width=2)
    p.rectangle((5,8,18,14),fill=STEEL)
    p.rectangle((10,18,13,20),fill=STEEL)
    p.rectangle((7,21,16,21),fill=LIGHT)


def motion(p):
    for y,x in [(6,2),(10,1),(14,3)]:
        p.line((x,y,8,y),fill=STEEL,width=2)
    p.polygon([(10,3),(21,12),(10,21),(10,16),(15,12),(10,8)],fill=PAPER)


def contrast(p):
    p.ellipse((2,2,21,21),fill=INK,outline=LIGHT,width=2)
    p.pieslice((4,4,19,19),90,270,fill=PAPER)


def copy(p):
    p.rectangle((3,3,15,16),fill=STEEL,outline=INK)
    p.rectangle((7,7,19,21),fill=PAPER,outline=INK)
    for y in (11,14,17):
        p.line((10,y,16 if y<17 else 14,y),fill=WARM)


def leave(p):
    p.rectangle((3,3,12,21),outline=GOLD,width=2)
    p.polygon([(10,10),(15,10),(15,6),(22,12),(15,18),(15,14),(10,14)],fill=PAPER)


def scale(p):
    p.rectangle((2,5,20,20),outline=STEEL,width=2)
    p.rectangle((3,12,11,19),fill=GOLD)
    p.line((12,12,19,5),fill=PAPER,width=2)
    p.line([(14,5),(19,5),(19,10)],fill=PAPER,width=2)


if __name__ == "__main__":
    for index, draw in enumerate((journal,camera,flag,screen,motion,contrast,copy,leave,scale)):
        tile(index, draw)
    sheet.save(Path(__file__).resolve().parents[1] / "assets" / "player-tools-v1.png", optimize=True)
