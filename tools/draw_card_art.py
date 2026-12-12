"""Paint the five transparent muster portraits and the royal and guide heraldry."""
from pathlib import Path

from PIL import Image, ImageDraw

from draw_spearman import frame_image
from draw_units_minimal import figure
from draw_units import INK, LEATHER, METAL, SKIN


def portrait(kind):
    if kind == "spear":
        return frame_image(2, "idle", 0).resize((24, 24), Image.Resampling.NEAREST)
    return figure(kind, 2, "idle", 0)


def symbols():
    names = ("blue", "red", "race", "ground", "standing", "mortal", "troops", "magic", "harvest", "staff")
    atlas = Image.new("RGBA", (len(names)*16,16))
    for i, kind in enumerate(names):
        icon = Image.new("RGBA", (16,16))
        d = ImageDraw.Draw(icon)
        brass, gold, white = "#a67c48", "#e6be77", "#e2dfce"
        if kind in ("blue", "red"):
            base, light = ("#405d98", "#80a6d0") if kind == "blue" else ("#984f48","#d98d6b")
            d.polygon([(1,2),(14,2),(14,10),(11,13),(8,15),(5,14),(1,10)],fill=INK)
            d.polygon([(2,3),(13,3),(13,9),(11,12),(8,14),(5,12),(2,9)],fill=light)
            d.polygon([(3,4),(12,4),(12,9),(8,12),(4,10)],fill=base)
            if kind == "blue":
                d.polygon([(4,5),(6,7),(8,4),(10,7),(12,5),(11,9),(5,9)],fill=gold)
                d.line((6,10,10,10),fill=white)
            else:
                d.polygon([(4,6),(6,7),(9,4),(12,5),(10,7),(12,8),(9,8),(7,11),(7,8),(4,9)],fill=gold)
        elif kind == "race":
            d.polygon([(4,6),(5,3),(8,2),(11,3),(12,5),(11,9),(8,11),(5,9)],fill=SKIN[1],outline=INK)
            d.line([(5,5),(7,3),(10,4)],fill=LEATHER[0],width=2)
            d.polygon([(1,14),(3,11),(6,10),(8,12),(10,10),(13,11),(15,14)],fill="#829cb0",outline=INK)
        elif kind == "ground":
            d.polygon([(0,9),(8,5),(15,9),(15,11),(8,15),(0,11)], fill=LEATHER[1],outline=INK)
            d.polygon([(1,9),(8,6),(14,9),(8,12)],fill="#9aa673")
            d.line([(7,8),(6,4),(7,6),(9,3)],fill="#7c9566")
        elif kind == "standing":
            d.polygon([(4,2),(10,2),(9,8),(10,10),(14,11),(14,14),(3,14),(2,12),(4,8)],fill=LEATHER[1],outline=INK)
            d.line((4,3,9,3),fill=gold,width=2); d.line((4,12,12,12),fill=LEATHER[2])
        elif kind == "mortal":
            d.polygon([(2,4),(5,2),(8,4),(10,2),(13,3),(15,6),(14,9),(8,14),(2,9),(1,6)],fill="#b06963",outline=INK)
            d.line([(2,8),(5,8),(7,5),(8,10),(10,7),(13,7)],fill=white)
        elif kind == "troops":
            d.polygon([(2,4),(8,2),(13,4),(13,9),(8,14),(2,9)],fill=METAL[1],outline=INK)
            d.line([(4,11),(12,3)],fill=INK,width=4); d.line([(5,10),(12,3)],fill=white,width=2)
            d.line((3,8,7,12),fill=gold,width=2)
        elif kind == "magic":
            d.polygon([(8,1),(10,5),(13,8),(9,13),(7,15),(3,9),(3,6)],fill="#a47caa",outline=INK)
            d.line([(8,4),(6,7),(6,10)],fill="#ecd2db")
        elif kind == "harvest":
            d.line((3,14,10,5),fill=INK,width=4); d.line((3,13,10,5),fill=LEATHER[2],width=2)
            d.polygon([(2,7),(4,3),(9,2),(12,4),(15,8),(11,6),(8,5),(5,5)],fill=METAL[1],outline=INK)
            d.line((5,4,8,3),fill=white)
        else:
            d.rounded_rectangle((4,2,11,10),2,fill=brass,outline=INK)
            d.rectangle((6,3,9,7),fill=INK)
            d.rectangle((1,7,14,14),fill=LEATHER[1],outline=INK)
            d.rectangle((2,8,13,10),fill=LEATHER[2]); d.rectangle((7,10,9,12),fill=gold)
        atlas.paste(icon, (16*i,0))
    return atlas


if __name__ == "__main__":
    output = Path(__file__).resolve().parents[1] / "assets"
    sheet = Image.new("RGBA", (120,24))
    for i, name in enumerate(("sword","bow","potion","miner","spear")):
        sheet.paste(portrait(name), (24*i,0))
    sheet.save(output / "muster-portraits-v3.png", optimize=True)
    symbols().save(output / "royal-insignia.png", optimize=True)
