"""Small heraldic medals for the local achievement book. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

atlas = Image.new("RGBA", (8 * 32, 36))
# One-bit motifs, with a second highlight colour.
motifs = [
    ("...w...w...", "...ww.ww...", ".wwgggggww.", ".wgg...ggw.", ".wg..w..gw.", ".wg..w..gw.", ".wg.www.gw.", ".wg..w..gw.", ".wgg...ggw.", "..wwgggww..", "....www...."),
    ("w.w.w.w.w.w","wwwww.wwwww","gggg...gggg","wwww..wwwww","www..gggwww","gggg..wgggg","wwwww..wwww","www..wwwwww","gg..ggggggg",".wwwwwwwww."),
    (".....w.....","..ww.w.ww..",".wgw.w.wgw.","wgwwwwwwwgw","...ggggg...","wwgg.w.ggww","gg...w...gg",".....w.....","....www....","....ggg...."),
    ("...wwwww...","....gwg....","....gwg....","...wwwww...","..ww...ww..",".ww..w..ww.",".w.ggggg.w.","wwgggwgggww",".wgggggggw.",".wwwwwwwww."),
    ("....www....","...wwgww...","..wwgggww..",".wwgggggww.","wwggwwwggww","gwwgggggwwg",".gwwgggwwg.","..gwwgwwg..","...gwwwg...","....ggg...."),
    (".....w.....","...wwwww...",".wwwgggwww.",".wggg.gggw.",".wggwwwggw.",".wgggwgggw.",".wwgggggww.","..wwgggww..","...wwgww...","....www...."),
    ("...wwwww...","..ww...ww..","..w.....w..",".wwwwwwwww.","wwgggggggww","wgggwwwgggw","wggggwggggw","wwgggwgggww",".wwwwwwwww."),
    (".....w.....","....www....","w....w....w","ww..www..ww","wwwggwggwww",".wwgggggww.",".wgggwgggw.",".wgggggggw.",".wwwwwwwww.",".ggggggggg."),
]
for i, motif in enumerate(motifs):
    tile = Image.new("RGBA", (32, 36))
    draw = ImageDraw.Draw(tile)
    shade, tone = [
        ("#3e3975","#9392ff"),("#723435","#ff864b"),("#3f3177","#be83ed"),
        ("#145655","#60e6a2"),("#553973","#ef89c6"),("#234c81","#67c1ff"),
        ("#48316b","#ee9ffb"),("#8d3c25","#ffd349")][i]
    for x in (6,17):
        draw.polygon([(x,19),(x+8,19),(x+8,34),(x+4,31),(x,34)],fill="#a83542")
        draw.rectangle((x+1,20,x+2,31),fill="#fa7950")
        draw.line((x+6,22,x+6,31),fill="#ea5352")
    for r,c in [(14,"#1b1228"),(13,"#b46533"),(12,"#ffdc79"),(10,"#6a342b"),(9,shade)]:
        a=15-r
        b=15+r
        n=r//2
        draw.polygon([(a+n,a),(b-n,a),(b,a+n),(b,b-n),(b-n,b),(a+n,b),(a,b-n),(a,a+n)],fill=c)
    for x,y in [(15,4),(4,15),(26,15),(15,26)]:
        draw.rectangle((x-1,y-1,x+1,y+1),fill="#fff6b6")
    for y,row in enumerate(motif):
        for x,p in enumerate(row):
            if p!='.':
                py=10+y
                draw.point((10+x,py+1),fill='#2f1b30')
                draw.point((10+x,py),fill="#fff6cb" if p=='w' else tone)
    atlas.paste(tile,(32*i,0))
atlas.save(Path(__file__).resolve().parents[1]/"assets"/"honours.png", optimize=True)
