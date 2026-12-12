"""Draw the four research emblems as a transparent pixel atlas."""
from pathlib import Path

from PIL import Image, ImageColor

COLORS = {
    "S": "#64768d", "L": "#a2becb", "W": "#e4eded", "D": "#3e4c65",
    "T": "#995641", "G": "#d19455", "H": "#f6c583", "R": "#bc5049",
    "B": "#456f99", "C": "#78a7c3", "P": "#77569c", "V": "#b383c9",
    "F": "#edd2ea", "E": "#6f9673", "J": "#b0c68e",
}

ART = [
    [
        ".............FF.....", "............FVVV....", ".......VV..FVVPV....",
        "......FVP..VVPVP....", "......VPPVVVPPPP....", "...TTTVPPVVPPPPPGG..",
        "..GHHHHHHHHHHHHHHHT.", "..TGGTGGGGGTGGGGGT..", "...GTGTTTTGTGTTTGT..",
        "...TGTGGGGGTGGGGT...", "....TTTGGGGTGGGGT...", "....DSDDDDDDDSDD....",
        "....SLLS....SLLS....", "....SLDS....SLDS....", ".....SS......SS.....",
        "..GTTTTTTTTTTTTTTT..",
    ],
    [
        "....WWL.WWL.WWL.....", "....WLL.SLL.SLL.....", "....WLLLLLLLLLL.....",
        "....WDDSSDDSSSL.....", "....WHHHHHHHHHL.....", "....WHBCCBBBCHL.....",
        "....WHBCCBCCBHL.....", "....WHBBCCBCBHL.....", "....WHBBCCBCBHL.....",
        ".....WHBCCBBHL......", ".....WHBCCBBHL......", "......WHCCBHL.......",
        ".......WHCHL........", "........WHL.........", ".........L..........",
    ],
    [
        ".................WW.", "................WWL.", "...............WWLS.",
        "..............WWLS..", ".............WWLS...", "............WWLS....",
        "...........WWLS.....", "..........WWLS......", "....HH...WWLS.......",
        "....HGG.WWLS........", ".....HGGWLS.........", "......HGGG.RRR......",
        "......GTGGGRRTRRR...", ".....GTG.GGGTTR.....", "....GTG...HGRR......",
        "...GTG......TT......", "..HHG...............", "..HGG...............",
    ],
    [
        ".......GHHHG........", ".......TGGGT.....F..", "......WWLLLWL...FVF.",
        ".......W..WL.....V..", ".......W..WL........", "....F..W..WL........",
        "...FVFWL..LWLL......", "....VWL....LLWL.....", "....WL...PPVVLW.....",
        "...WLFVVPPVVVVLW....", "...WLFVVVVVVVPLW....", "...WLFFVVVVPPPLW....",
        "...WLVVVVPPPPPLW....", "....WLVVVPPPPWL.....", ".....WLLLLLLWL......",
        "......WWLLLLW.......",
    ],
]


def draw_emblems():
    sheet = Image.new("RGBA", (96, 24))
    for index, rows in enumerate(ART):
        top = (24 - len(rows)) // 2
        for outline in (True, False):
            for y, row in enumerate(rows):
                for x, letter in enumerate(row):
                    if letter == ".":
                        continue
                    px, py = index * 24 + x + 2, y + top
                    if outline:
                        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                            sheet.putpixel((px + dx, py + dy), (33, 39, 56, 255))
                    else:
                        sheet.putpixel((px, py), ImageColor.getrgb(COLORS[letter]) + (255,))
    return sheet


if __name__ == "__main__":
    draw_emblems().save(Path(__file__).resolve().parent.parent / "assets" / "research-emblems-v1.png")
