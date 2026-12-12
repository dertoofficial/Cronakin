"""Draw the spearman's sprites, card portrait, and guide icon."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from draw_units import INK, METAL, SIZE, SKIN, TEAMS

ACTIONS = ("idle", "walk", "thrust", "throw", "bridge", "mountain", "vault")
FRAMES = 6
WOOD = "#956044"
WOOD_LIGHT = "#d29b62"
HAIR = "#493038"
HIDE = "#ca893e"
HIDE_LIGHT = "#efbe69"
SPOTS = "#674038"


def spear(pen, base, tip, bend=None):
    points = [base, bend, tip] if bend else [base, tip]
    pen.line(points, fill=INK, width=3)
    pen.line(points, fill=WOOD_LIGHT, width=1)
    tx, ty = tip
    if abs(base[0] - tx) > abs(base[1] - ty):
        pen.polygon([(tx - 3, ty - 2), (tx + 1, ty), (tx - 3, ty + 2)], fill=METAL[1], outline=INK)
        pen.point((tx - 2, ty - 1), fill=METAL[2])
    else:
        pen.polygon([(tx - 2, ty + 3), (tx, ty - 2), (tx + 2, ty + 3)], fill=METAL[1], outline=INK)
        pen.point((tx, ty + 1), fill=METAL[2])


def frame_image(team, action, frame):
    image = Image.new("RGBA", (SIZE, SIZE))
    pen = ImageDraw.Draw(image)
    thrusting = action == "thrust"
    shift = (0, -2, 3, 4, 1, 0)[frame] if thrusting else 0
    lift = {
        "idle": (0, 0, -1, -1, 0, 0),
        "walk": (0, -1, 0, 0, -1, 0),
        "thrust": (0, 2, 1, 1, 0, 0),
        "throw": (0, 1, 0, -1, 0, 0),
        "bridge": (0, 1, 0, -1, 0, 0),
        "mountain": (0, 1, -3, -5, -3, 0),
        "vault": (0, 2, -3, -7, -5, 0),
    }[action][frame]
    # Keep the airborne head inside the tile while the feet rise.
    head_lift = max(-3, lift)

    def shape(points, color, dy=lift):
        pen.polygon([(x + shift, y + dy) for x, y in points], fill=color)

    def box(coords, color, dy=lift):
        x, y, right, bottom = coords
        pen.rectangle((x + shift, y + dy, right + shift, bottom + dy), fill=color)

    if action == "bridge" and frame in (1, 2, 3, 4):
        spear(pen, (2, 28), (29, 27))
    elif action == "vault" and frame in (1, 2, 3):
        spear(pen, (27, 29), (19 + frame, 7), (29, 20) if frame != 3 else (27, 18))

    stride = (0, 2, 1, 0, -2, -1)[frame] if action in ("walk", "bridge") else 0
    rear, front = stride, -stride
    if thrusting:
        rear = (0, -1, -4, -5, -2, 0)[frame]
        front = (0, -1, 4, 5, 2, 0)[frame]
    for x, step, color in ((12, rear, SKIN[0]), (18, front, SKIN[1])):
        toes = x + step
        knee = 23 - int(action in ("mountain", "vault") and 2 <= frame <= 4)
        floor = 29 - lift if thrusting else 29
        shape([(x - 2, 21), (x + 2, 21), (toes + 1, knee + 3),
               (toes + 4, floor - 1), (toes + 4, floor), (toes - 2, floor), (toes - 2, 26)], INK)
        shape([(x - 1, 22), (x + 1, 22), (toes, 26), (toes + 3, floor - 1), (toes - 1, floor - 1)], color)

    shape([(10, 11), (17, 11), (22, 14), (24, 18), (21, 20),
           (21, 24), (17, 25), (14, 23), (10, 24), (8, 20), (6, 18), (7, 14)], INK)
    shape([(10, 12), (17, 12), (21, 14), (21, 16), (19, 19), (11, 20),
           (10, 17), (9, 19), (7, 18), (8, 15)], SKIN[1])
    box((10, 13, 13, 14), SKIN[2])
    # A single pelt at the hip, with an open chest and bare shoulders.
    shape([(10, 18), (19, 18), (21, 23), (18, 24), (15, 22), (12, 24), (9, 22)], HIDE)
    shape([(10, 18), (18, 18), (18, 19), (11, 20)], HIDE_LIGHT)
    for x, y in ((12, 20), (16, 21), (18, 23)):
        box((x, y, x + 1, y), SPOTS)
    box((18, 18, 20, 19), TEAMS[team][1])

    shape([(11, 4), (14, 3), (17, 4), (19, 3), (21, 6), (21, 10),
           (19, 13), (14, 13), (10, 10), (10, 6)], INK, head_lift)
    shape([(13, 6), (18, 6), (20, 8), (20, 10), (18, 12), (14, 11), (12, 9)], SKIN[1], head_lift)
    box((16, 8, 19, 9), SKIN[2], head_lift)
    box((19, 9, 19, 9), INK, head_lift)
    shape([(11, 5), (14, 4), (17, 5), (19, 4), (20, 6),
           (16, 6), (14, 8), (11, 8)], HAIR, head_lift)

    hand_x = 23 + shift + (1 if action in ("thrust", "throw") and frame in (2, 3) else 0)
    hand_y = 16 + lift - int(action == "throw" and frame in (1, 2)) * 4
    if thrusting and 1 <= frame <= 4:
        shaft_start, shaft_tip = ((1, 22), (9, 30), (10, 30), (5, 26))[frame - 1]
        hand_x = (16, 26, 27, 22)[frame - 1]
        hand_y = (19, 16, 16, 17)[frame - 1]
        spear(pen, (shaft_start, hand_y), (shaft_tip, hand_y))
        if frame == 2:
            pen.line((23, 13, 29, 13), fill="#efbe69")
            pen.line((27, 19, 31, 19), fill="#d29b62")
    elif action == "throw" and frame in (1, 2):
        spear(pen, (7, hand_y + 2), (28, hand_y))
    elif action == "throw" and frame == 3:
        spear(pen, (12, hand_y + 1), (30, hand_y - 3))
    elif action == "throw" and frame == 4:
        pass  # The shaft has left the hand and reappears on recovery.
    elif not (action == "bridge" and 1 <= frame <= 4 or action == "vault" and 1 <= frame <= 3):
        spear(pen, (26, 29 + lift), (26, 5 + head_lift))
        hand_x = 26
    elbow_y = hand_y + (1 if thrusting and frame in (2, 3) else 3)
    arm = [(20 + shift, 15 + lift), (hand_x - 2, elbow_y), (hand_x, hand_y)]
    pen.line(arm, fill=INK, width=4)
    pen.line(arm, fill=SKIN[1], width=2)
    pen.point((hand_x, hand_y - 1), fill=SKIN[2])
    return ImageOps.mirror(image) if team == 1 else image


def build(output):
    atlas = Image.new("RGBA", (FRAMES * SIZE, len(TEAMS) * len(ACTIONS) * SIZE))
    for team in range(len(TEAMS)):
        for row, action in enumerate(ACTIONS, start=team * len(ACTIONS)):
            for frame in range(FRAMES):
                atlas.paste(frame_image(team, action, frame), (frame * SIZE, row * SIZE))
    atlas.save(output / "spearman-animations-v2.webp", lossless=True, method=6)
    projectile = Image.new("RGBA", (32, 8))
    spear(ImageDraw.Draw(projectile), (2, 4), (29, 4))
    projectile.save(output / "spearman-projectile-v1.png")


if __name__ == "__main__":
    build(Path(__file__).resolve().parent.parent / "assets")
