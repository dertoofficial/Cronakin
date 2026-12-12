"""Draw the game's pixel sprites with Pillow. Run from any directory."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

SIZE = 32
KINDS = ("sword", "bow", "potion", "miner")
TEAMS = (
    ("#345391", "#577fc7", "#95bee9"),
    ("#873738", "#bc5948", "#f18e64"),
    ("#7d5736", "#b58246", "#eabb72"),
)

INK = "#262435"
METAL = ("#4b566e", "#879eaf", "#d8e0da")
LEATHER = ("#573638", "#925c40", "#ce8e54")
SKIN = ("#945a4c", "#cb8862", "#efbb83")


def field_sprite(kind, team, action, frame):
    """Paint a single 32 px frame. The boots sit at y=29 in the idle pose."""
    image = Image.new("RGBA", (SIZE, SIZE))
    pen = ImageDraw.Draw(image)
    cloth_dark, cloth, cloth_light = TEAMS[team]
    light_metal = METAL[2]
    duck = {"idle": (0, 0, 1, 0), "walk": (1, 0, 1, 0), "attack": (0, 1, 0, 1)}[action][frame]
    drive = (0, -2, 2, 1)[frame] if action == "attack" else 0
    left_step = (2, 0, -2, 0)[frame] if action == "walk" else 0
    right_step = -left_step

    def pixel_box(coords, color):
        pen.rectangle(coords, fill=color)

    def pixel_shape(points, color):
        pen.polygon(points, fill=color)

    # Tapered boots and two readable legs.
    for center, step, light in ((12, left_step, False), (19, right_step, True)):
        toe = center + int(light) + step
        heel = center - 3 + step
        lifted = action == "walk" and frame == (1 if light else 3)
        sole = 29 - (2 if lifted else int(step < 0))
        top = 22 + duck
        pixel_shape([(center - 2, top), (center + 2, top), (toe + 1, sole - 3),
                     (toe + 3, sole - 2), (toe + 3, sole), (heel, sole),
                     (heel, sole - 3)], INK)
        if top + 1 <= sole - 3:
            pixel_shape([(center - 1, top + 1), (center + 1, top + 1), (toe, sole - 3),
                         (heel + 1, sole - 3)], cloth if light else cloth_dark)
        pixel_box((heel + 1, sole - 2, toe + 2, sole - 1), LEATHER[1] if light else LEATHER[0])

    def body(points, color):
        pixel_shape([(x + drive, y + duck) for x, y in points], color)

    def block(coords, color):
        x0, y0, x1, y1 = coords
        pixel_box((x0 + drive, y0 + duck, x1 + drive, y1 + duck), color)

    # Outer tunic, contrasting scarf and belt.
    body([(11, 12), (19, 12), (24, 15), (24, 22), (22, 24),
          (10, 24), (7, 22), (8, 16)], INK)
    body([(11, 14), (19, 13), (22, 15), (22, 21), (20, 23),
          (10, 22), (9, 19), (9, 16)], cloth_dark)
    body([(11, 14), (19, 14), (21, 16), (21, 19), (13, 20), (10, 18)], cloth)
    block((11, 15, 14, 16), cloth_light)
    block((10, 21, 22, 22), LEATHER[0])
    block((16, 21, 18, 22), "#dfb365")

    # Face. Hair and hoods use solid clusters, with the eye protected at 1×.
    body([(12, 4), (19, 4), (22, 7), (22, 11), (20, 14),
          (13, 14), (10, 11), (10, 7)], INK)
    body([(13, 6), (19, 6), (21, 8), (21, 11), (19, 13),
          (14, 13), (12, 10), (12, 8)], SKIN[1])
    block((14, 8, 19, 9), SKIN[2])
    block((19, 10, 20, 10), SKIN[2])
    block((16, 9, 16, 10), INK)
    block((20, 9, 20, 10), INK)
    block((17, 12, 19, 12), SKIN[0])

    if kind == "sword":
        body([(12, 3), (19, 3), (22, 6), (22, 8), (12, 8), (12, 11),
              (10, 12), (9, 10), (10, 6)], INK)
        body([(12, 4), (18, 4), (21, 6), (21, 7), (11, 7), (11, 10), (10, 10), (10, 7)], METAL[1])
        block((13, 4, 16, 5), light_metal)
        block((12, 13, 21, 14), "#cc9960")
        block((8, 16, 11, 20), METAL[0])
        block((9, 16, 11, 17), METAL[2])
        scarf_tip = 9 if action == "idle" else 8 - int(frame in (0, 2))
        body([(13, 13), (11, 15), (scarf_tip, 16), (scarf_tip - 2, 15), (10, 13)], "#b07850")
        if action == "attack" and frame:
            grip, tip = (
                ((22, 13), (17, 3)),
                ((24, 15), (31, 12)),
                ((23, 17), (30, 23)),
            )[frame - 1]
            pen.line([grip, tip], fill=INK, width=4)
            pen.line([grip, tip], fill=METAL[1], width=2)
            pen.line([(grip[0], grip[1] - 1), tip], fill=light_metal)
            pixel_box((grip[0] - 1, grip[1] - 1, grip[0] + 1, grip[1] + 1), "#d4a65b")
            if frame == 2:
                pen.line([(26, 8), (30, 9), (31, 10)], fill="#e8d4a4")
        else:
            x = 25 + int(action == "walk" and frame in (1, 3))
            pixel_shape([(x, 5), (x + 2, 8), (x + 2, 17), (x, 18), (x - 1, 16), (x - 1, 7)], INK)
            pixel_box((x, 7, x, 15), light_metal)
            pixel_box((x + 1, 9, x + 1, 16), METAL[1])
            pixel_box((x - 2, 16, x + 3, 17), "#d4a65b")
            pixel_box((x, 18, x + 1, 20), LEATHER[0])
    elif kind in ("bow", "potion"):
        hood = ("#51552f", "#818447", "#b3a968") if kind == "bow" else ("#493453", "#765271", "#a5728b")
        body([(13, 2), (18, 3), (22, 5), (23, 8), (21, 8), (19, 6),
              (15, 7), (13, 10), (13, 13), (9, 13), (8, 11), (9, 6)], INK)
        body([(13, 3), (18, 4), (21, 6), (21, 7), (18, 5), (14, 7),
              (12, 10), (12, 12), (9, 12), (9, 10), (10, 6)], hood[1])
        block((12, 4, 15, 4), hood[2])
        body([(9, 14), (12, 13), (15, 15), (12, 19), (8, 19)], hood[0])
        if kind == "bow":
            shooting = action == "attack"
            bow_x = (23, 25, 25, 24)[frame] if shooting else 23 + int(action == "walk" and frame in (1, 3))
            bow_y = (9, 7, 7, 9)[frame] if shooting else 9 + duck
            bow = [(bow_x, bow_y), (bow_x + 3, bow_y + 3), (bow_x + 4, bow_y + 7),
                   (bow_x + 3, bow_y + 11), (bow_x, bow_y + 14)]
            pen.line(bow, fill=INK, width=3)
            pen.line(bow, fill="#c69250", width=1)
            draw = (0, 6, 1, 0)[frame] if shooting else 0
            pen.line([bow[0], (bow_x - draw, bow_y + 7), bow[-1]],
                     fill="#eddb9c", width=1)
            if shooting and frame in (1, 2):
                tip = 29 + int(frame == 2) * 2
                pen.line((20, bow_y + 7, tip, bow_y + 7), fill=light_metal, width=1)
        else:
            block((15, 11, 20, 12), "#ded2ad")
            casting = action == "attack"
            px, py = ((23, 15), (20, 7), (25, 9), (23, 16))[frame] if casting else (23, 15 + duck)
            if casting and frame == 2:
                # The actual projectile is drawn separately along its path.
                body([(20, 14), (23, 12), (26, 12), (26, 15), (22, 17)], SKIN[1])
                return ImageOps.mirror(image) if team == 1 else image
            pixel_shape([(px, py), (px+4, py), (px+4, py+3), (px+6, py+5),
                         (px+5, py+9), (px, py+9), (px-2, py+7), (px-1, py+4)], INK)
            pixel_box((px + 1, py, px + 3, py + 1), "#dcad69")
            pixel_shape([(px, py+4), (px+4, py+4), (px+5, py+6),
                         (px+4, py+8), (px, py+8), (px-1, py+6)], "#60af93")
            pixel_box((px, py+5, px+1, py+6), "#c5eed1")
    else:
        body([(11, 3), (19, 3), (22, 6), (22, 7), (23, 7), (23, 9),
              (9, 9), (9, 7), (10, 5)], INK)
        block((11, 5, 20, 7), "#b87542")
        block((11, 7, 22, 7), "#e09d5a")
        block((17, 4, 19, 6), "#f7d877" if frame % 3 else "#f4e9ad")
        body([(13, 11), (15, 12), (20, 12), (20, 14), (18, 15),
              (14, 14), (12, 12)], LEATHER[0])
        grip, head = (((22, 23), (26, 10)), ((21, 17), (23, 5)),
                      ((22, 19), (28, 23)), ((22, 22), (27, 15)))[frame] if action == "attack" else (
                          (22, 23 + duck), (26 + int(action == "walk" and frame in (0, 2)), 10 + duck))
        pen.line([grip, head], fill=INK, width=3)
        pen.line([grip, head], fill="#ad7445", width=1)
        hx, hy = head
        pixel_shape([(hx - 5, hy - 2), (hx, hy - 2), (hx + 3, hy + 1),
                     (hx + 4, hy + 4), (hx + 1, hy + 3), (hx - 1, hy), (hx - 4, hy)], METAL[0])
        pixel_box((hx - 4, hy - 2, hx, hy - 2), light_metal)
        if action == "attack" and frame == 2:
            pen.point([(29, 28), (26, 26), (31, 25)], fill="#d6a5e6")

    return ImageOps.mirror(image) if team == 1 else image


def build():
    file = Path(__file__).resolve().parent.parent / "assets" / "hand-drawn-units-v2.webp"
    sheet = Image.new("RGBA", (12 * SIZE, 12 * SIZE))
    for team in range(3):
        for row, kind in enumerate(KINDS, start=team * len(KINDS)):
            for group, action in enumerate(("idle", "walk", "attack")):
                for frame in range(4):
                    sheet.paste(field_sprite(kind, team, action, frame),
                                ((group * 4 + frame) * SIZE, row * SIZE))
    sheet.save(file, format="WEBP", lossless=True, method=6)


if __name__ == "__main__":
    build()
