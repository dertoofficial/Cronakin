"""Draw the pixel coronet shown over a captured throne and on its victory banner."""
from pathlib import Path

from PIL import Image, ImageDraw


def draw_crown():
    image = Image.new("RGBA", (40, 32))
    pen = ImageDraw.Draw(image)
    ink, bronze, gold, light = "#392f32", "#a26b42", "#e4b565", "#fff0b3"
    pen.polygon([(2, 7), (8, 7), (12, 13), (17, 6), (17, 3), (22, 3),
                 (22, 6), (27, 13), (32, 7), (37, 7), (34, 24), (34, 28),
                 (31, 30), (8, 30), (5, 28), (5, 24)], fill=ink)
    pen.polygon([(5, 10), (8, 11), (12, 17), (19, 8), (21, 8), (27, 17),
                 (34, 10), (31, 24), (8, 24)], fill=bronze)
    pen.polygon([(5, 10), (12, 17), (20, 7), (27, 17), (34, 10), (31, 20),
                 (9, 20)], fill=gold)
    pen.rectangle((8, 23, 31, 26), fill=gold)
    pen.rectangle((9, 27, 30, 27), fill=bronze)
    pen.line((10, 23, 29, 23), fill=light)
    pen.rectangle((18, 4, 21, 6), fill=light)
    pen.rectangle((4, 8, 7, 10), fill=light)
    pen.rectangle((32, 8, 35, 10), fill=light)
    pen.polygon([(19, 15), (22, 17), (20, 20), (17, 18)], fill="#425e85")
    pen.rectangle((19, 16, 20, 17), fill="#a9d7e3")
    return image


if __name__ == "__main__":
    output = Path(__file__).resolve().parents[1] / "assets" / "throne-crown-v1.png"
    draw_crown().save(output, optimize=True)
