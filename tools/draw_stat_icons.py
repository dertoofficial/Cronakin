"""Draw the compact 16px symbols shared by the field guide and battle HUD."""
from pathlib import Path

from PIL import Image, ImageDraw


def draw_atlas():
    sheet = Image.new("RGBA", (64, 48))
    ink, edge = "#182438", "#4b5869"
    silver, light = "#91a9bf", "#e0e8ea"
    brass, gold = "#ad8041", "#f0c880"
    amethyst, lilac = "#986b9d", "#ddbbd8"

    def tile(column, row, paint):
        icon = Image.new("RGBA", (16, 16))
        paint(ImageDraw.Draw(icon))
        sheet.paste(icon, (16 * column, 16 * row))

    def health(d):
        d.polygon([(1,4),(4,2),(6,2),(8,4),(10,2),(13,2),(15,4),(15,8),(8,15),(1,8)],fill=ink)
        d.polygon([(2,4),(5,3),(8,6),(11,3),(14,4),(14,8),(8,13),(2,8)],fill="#ad524f")
        d.polygon([(2,5),(5,4),(8,7),(11,4),(13,5),(11,8),(7,10),(3,8)],fill="#e37d71")
        d.line((3,5,5,5),fill="#ffe2bd")

    def damage(d):
        d.polygon([(10,2),(15,1),(14,6),(7,11),(9,13),(7,15),(5,12),(2,15),(0,13),(3,10),(1,8),(3,6),(5,8)],fill=ink)
        d.polygon([(13,3),(12,6),(6,10),(5,9),(10,4)],fill=silver)
        d.line((6,8,12,3),fill=light)
        d.line((2,7,8,13),fill=gold,width=2)
        d.line((2,13,5,10),fill=brass,width=2)

    def reach(d):
        for x in [1,7,13]:
            d.rectangle((x,10,x+2,13),fill=silver)
        d.line((2,6,13,6),fill=gold,width=2)
        d.polygon([(1,6),(5,2),(5,10)],fill=gold)
        d.polygon([(15,6),(11,2),(11,10)],fill=gold)

    def durability(d):
        d.polygon([(1,3),(8,1),(14,3),(14,9),(12,12),(8,15),(4,13),(1,9)],fill=ink)
        d.polygon([(2,4),(8,2),(13,4),(13,9),(11,12),(8,14),(5,12),(2,9)],fill=silver)
        d.polygon([(8,4),(12,5),(12,9),(8,12)],fill=edge)
        d.line((4,5,7,4),fill=light)

    def mana(d):
        d.polygon([(8,0),(11,5),(14,9),(14,12),(11,15),(5,15),(2,12),(2,9),(5,5)],fill=ink)
        d.polygon([(8,2),(10,6),(13,9),(13,11),(10,14),(6,14),(3,11),(3,9)],fill=amethyst)
        d.polygon([(8,4),(8,8),(6,11),(4,10),(5,8)],fill=lilac)

    def income(d):
        d.polygon([(5,1),(10,8),(10,12),(7,14),(3,14),(1,12),(1,8)],fill=ink)
        d.polygon([(5,3),(9,9),(9,12),(6,13),(3,12),(2,9)],fill=amethyst)
        d.line((4,7,3,9),fill=lilac)
        d.polygon([(8,7),(12,2),(15,7),(13,7),(13,12),(11,12),(11,7)],fill="#b7cf92")

    def time(d):
        d.rectangle((3,1,12,14),fill=ink)
        d.rectangle((2,1,13,2),fill=brass)
        d.rectangle((2,13,13,14),fill=brass)
        for pts in [[(4,3),(11,3),(8,7),(7,7)],[(7,8),(8,8),(11,12),(4,12)]]:
            d.polygon(pts,fill=silver)
        d.line((5,4,10,4),fill=gold)
        d.polygon([(7,9),(8,9),(10,12),(5,12)],fill=gold)

    def standard(d):
        d.line((3,1,3,14),fill=brass,width=2)
        d.polygon([(4,2),(14,2),(12,5),(14,8),(4,8)],fill=silver)
        d.line((5,3,12,3),fill=light)
        d.rectangle((2,14,5,15),fill=gold)

    def medals(d):
        d.polygon([(2,2),(6,2),(9,7),(7,9)],fill=silver)
        d.polygon([(10,2),(14,2),(9,9),(6,8)],fill=edge)
        d.polygon([(8,6),(12,9),(12,12),(8,15),(4,12),(4,9)],fill=brass)
        d.polygon([(8,8),(11,10),(10,12),(8,13),(6,12),(6,10)],fill=gold)

    def cargo(d):
        d.polygon([(4,2),(11,2),(9,6),(13,9),(14,12),(12,15),(3,15),(1,12),(2,9),(6,6)],fill=ink)
        d.polygon([(4,8),(7,6),(10,8),(12,11),(11,13),(4,13),(3,11)],fill=brass)
        d.polygon([(5,2),(10,2),(9,5),(6,5)],fill=brass)
        d.line((5,6,10,6),fill=lilac)
        d.line((4,11,6,9),fill=gold)

    def build(d):
        d.line((3,13,10,6),fill=ink,width=4)
        d.line((3,13,10,6),fill=brass,width=2)
        d.polygon([(5,3),(8,1),(14,6),(14,9),(11,10),(9,7),(8,6),(6,6)],fill=silver)
        d.line((8,2,13,6),fill=light)

    def capacity(d):
        d.rectangle((1,5,14,14),fill=ink)
        d.rectangle((2,6,13,13),fill=brass)
        d.rectangle((1,4,14,6),fill=gold)
        for x in (3,11):
            d.rectangle((x,4,x+1,13),fill=silver)
        d.rectangle((7,7,8,9),fill=ink)

    for i, paint in enumerate((health, damage, reach, durability, mana, income,
                               time, standard, medals, cargo, build, capacity)):
        tile(i % 4, i // 4, paint)
    return sheet


if __name__ == "__main__":
    draw_atlas().save(Path(__file__).resolve().parents[1] / "assets" / "stat-icons-v1.png", optimize=True)
