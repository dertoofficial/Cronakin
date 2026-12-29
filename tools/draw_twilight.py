"""Draw Cronakin's shared title landscape. Run with Python 3 and Pillow."""
from math import hypot, sin, cos, pi
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

ART = Path(__file__).resolve().parents[1] / "assets"
rng = Random(3671)
rnd = rng.randint
pick = rng.choice
W, H = 640, 320
sky = Image.new("RGB", (W, H))
pen = ImageDraw.Draw(sky)


def box(x, y, w, h, color):
    pen.rectangle((x, y, x+w-1, y+h-1), fill="#" + color)


def line(points, color, width=1):
    pen.line(points, fill="#" + color, width=width)


def poly(points, color):
    pen.polygon(points, fill="#" + color)


def ramp(a, b, t):
    t = min(1, max(0, t))
    return "".join(f"{round(int(a[i:i+2], 16)*(1-t)+int(b[i:i+2], 16)*t):02x}" for i in (0, 2, 4))


def ridge(anchors, roughness=1):
    heights = []
    for (a, y), (b, z) in zip(anchors, anchors[1:]):
        for x in range(a, b):
            wave = sin(.41*x)+sin(.73*x)*.6+sin(.143*x)*1.7+sin(x*2.6)*.32
            heights.append(round(y+(z-y)*(x-a)/(b-a)+wave*roughness))
    return heights


def pine(x, y, h, dark, light):
    # Short angular branches with irregular tufts on the sunlit side.
    box(x, y-h, max(1, h//28), h, dark)
    for level in range(1, h*9//10, max(h//13, 2)):
        cy = y-h+level
        span = max(1, int(level*.23*rnd(7, 12)/10))
        for side in (-1, 1):
            length = span+rnd(0, h//20)
            end = x+length*side
            tip = cy+rnd(1, max(2, length))
            poly([(x, cy-h//10), (end, tip), (x, cy+h//11)], dark)
            if h > 11 and (x-373)*side < 0:
                line([(end, tip), (end-side*length//2, cy-h//20)], light)
            if h > 24:
                for k in range(3):
                    box(end-side*rnd(0, length//2), tip-rnd(0, 2), 2, rnd(1, 4), dark)


def clouds(x, y, w, height, color, edge):
    for i in range(w//3):
        k = rnd(-w, w)
        m = int((1-abs(k)/w)*height)
        h = rnd(1, 2+int(m*(.58+.33*cos(k*.22))))
        box(x+k, y-h, rnd(5, 17), h, color)
    for i in range(w//4):
        k = rnd(-w, w)
        box(x+k, y+rnd(0, 2), rnd(3, 13), 1, edge)


# A stepped, luminous sky with distant wisps of altocumulus.
for y in range(H):
    for x in range(0, W, 2):
        r = hypot((x-378)*.65, y-132)
        t = (y+rnd(-1, 1))/145
        base = ramp("302658", "ad5781", t*1.6) if t < .625 else ramp("ad5781", "ffa561", (t-.625)/.375)
        box(x, y, 2, 1, ramp(base, "ffca72", round(13*max(0, 1-r/120)**2)/13))

for i in range(206):
    x, y = rnd(0, 639), rnd(0, 85)
    color = pick(["cea1af", "9577ad", "ffcba4", "8264a3"])
    box(x, y, 1, 1, color)
    if i%32 == 0:
        box(x-1, y, 3, 1, color)
        box(x, y-2, 1, 5, color)
for cloud in [(602,49,77,25),(70,65,85,26),(289,59,39,13),(319,95,56,13),(466,92,56,12),
              (147,102,79,15),(549,111,58,17),(261,119,42,7),(437,121,24,6),(362,78,18,4)]:
    x,y,w,h = cloud
    clouds(*cloud, ramp("51386d","e57d72",y/137), ramp("945482","ffd385",y/130))
pen.ellipse((349, 96, 407, 154),fill="#ffea9e")
for y,x,w in [(106,336,29),(121,391,23),(125,398,29),(132,315,54),(135,353,38),(143,355,65)]:
    box(x, y, w, 2, "ffbd71")
for x,y,w in [(403,74,3),(416,71,2),(394,84,2),(393,78,1),(371,64,2),(355,69,1),(422,84,1)]:
    line([(x-w,y-1),(x,y+1),(x+w,y-1)],"4c3159")

for layer, anchors, color, edge in [
    (0,[(0,87),(106,111),(178,67),(243,116),(286,83),(314,121),(337,105),(365,145),(404,129),(428,102),(467,125),(555,89),(590,117),(640,76)],"aa5573","f48b6b"),
    (1,[(0,133),(105,91),(182,143),(253,104),(304,137),(314,129),(359,162),(393,149),(441,132),(513,153),(562,127),(640,90)],"774469","bc5f71"),
    (2,[(0,131),(223,111),(302,159),(336,154),(371,177),(451,142),(570,150),(640,125)],"553769","855076")
]:
    heights=ridge(anchors,1.45 if layer==0 else .88)
    for x,y in enumerate(heights):
        box(x,y,1,H-y,color)
        if layer<2:
            if heights[min(639,x+2)]>y and x<378 or heights[min(639,x+2)]<y and x>=378:
                box(x,y,1,rnd(2,6),edge)
        elif rnd(0,3)==0:
            pine(x,y+2,rnd(4,12),color,edge)

# Lake and reflection below the cliffs.
for y in range(168, 290):
    box(0,y,W,1,ramp("ce6f78","362b5f",(y-168)/88))
    for _ in range(18):
        x = rnd(170,550)
        box(x,y,rnd(2,18),1,ramp("f69276","644578",(y-168)/84))
    for _ in range(4):
        x = 374+rnd(-9,9)*(y-144)//25
        box(x, y, rnd(3, 12), 1, ramp("ffd482","b0567c",(y-168)/92))


def island(anchors, face, rock, sun, turf, top):
    left = anchors[0][0]
    heights = ridge(anchors,.6)
    for i,y in enumerate(heights):
        box(left+i,y,1,H-y,face)
    for _ in range(len(heights)//2):
        i=rnd(0,len(heights)-1)
        x,y=left+i,heights[i]
        w=rnd(4,17)
        h=rnd(9,60)
        y+=rnd(2,35)
        poly([(x,y),(x+w,y-2),(x+w//2,y+h-4),(x-4,y+h)],pick([rock,face,face]))
        if rnd(0,2)==0:
            poly([(x,y),(x+2,y),(x-4,y+h//2)],sun)
    for i,y in enumerate(heights):
        x=left+i
        box(x,y,1,rnd(4,9),turf)
        if rnd(1,3)!=1:
            box(x,y,1,rnd(1,3),top)
        if rnd(1,6)==1:
            box(x,y-2,1,2,turf)


island([(0,155),(196,163),(262,149),(310,174),(335,181),(358,206),(370,278)],
       "362756","4b3267","75406c","453062","714169")
for x in range(30,333,3):
    pine(x,round(152+max(0,x-250)*.57),rnd(9,42),"352855","69406d")

# Arched causeway, drawn from the underside upwards.
for a in range(282,448,22):
    for i in range(22):
        y=165+int((1-((i-10)/11)**2)**.5*-11)
        box(a+i,148,1,y-147,"49294e")
        box(a+i,y-2,1,2,"67324d")
    box(a+19,151,5,62,"49294e")
    box(a+19,164,1,43,"b85b55")
    box(a+17,182,9,3,"49294e")
box(280,147,178,3,"452643")
box(280,146,178,1,"ffb968")
for x in range(280,460,5):
    box(x,144,2,3,"633047")
    box(x,144,2,1,"ffb568")

# Cliff and the curtain wall with hand-lit towers.
island([(394,201),(411,167),(423,145),(457,138),(533,127),(571,144),(599,167),(640,134)],
       "342348","52304f","a34e55","794058","da7855")
for x in range(530,635,3):
    pine(x,150+(x-530)//6,rnd(12,51),"36284e","945262")


def pennant(x, y, w):
    box(x,y,1,14,"38203d")
    box(x,y-1,1,1,"fedc84")
    poly([(x+1,y+1),(x+w//2,y),(x+w,y+2),(x+w-5,y+4),(x+w-1,y+6),
          (x+w//2,y+5),(x+1,y+7)],"c23749")
    line([(x+1,y+1),(x+w//2,y),(x+w,y+2)],"ff8453")


def stone(x,y,w,h,lit=0):
    shade, cold, warm, rim = [
        ("35203c","53304f","8a424e","ed8053"),
        ("4c2a4b","693555","b65355","ffad62"),
        ("633151","84415a","c96657","ffb963")
    ][lit]
    box(x,y,w,h,shade)
    box(x,y,w*3//5,h,cold)
    box(x,y,max(1,w//4),h,warm)
    box(x,y,1,h,rim)
    for _ in range(w*h//29):
        a,b=rnd(1,w-2),rnd(1,h-2)
        box(x+a,y+b,min(w-a,rnd(1,4)),1,pick([warm if a < w//3 else cold,shade]))
    box(x-1,y,w+2,2,shade)
    box(x-1,y-1,w+2,1,rim)
    for i in range(0,w-1,4):
        box(x+i-1,y-4,3,4,cold)
        box(x+i-1,y-4,1,3,rim)
        box(x+i-1,y-4,3,1,rim)


def tower(x,y,w,h,roof,lit=0,flag=False):
    stone(x,y,w,h,lit)
    m=x+w//2
    for level in range(y+5,y+h-3,10):
        for k in range(x+3,x+w-1,5):
            box(k,level,2,5,"271d37")
            if rnd(0,3)!=0:
                box(k,level,1,4,"feb457")
                box(k,level+2,1,2,"ffed8c")
    if roof:
        poly([(x-3,y-2),(m,y-roof),(x+w+2,y-2)],"2d2040")
        poly([(x-3,y-2),(m,y-roof),(m-1,y-5)],"743558")
        line([(x-3,y-2),(m,y-roof)],"fb804e")
        box(x-3,y-3,w+6,2,"361f3c")
        box(m,y-roof-3,1,6,"281a37")
    if flag:
        pennant(m,y-roof-14,17 if w<20 else 22)


tower(449,88,15,39,24,2,True)
tower(473,67,16,51,36,1)
tower(510,79,13,48,27,1,True)
tower(484,57,23,51,0,1,True)
tower(466,87,48,49,0,1)
tower(459,93,13,31,25,1)
tower(515,93,18,40,0,0)
tower(433,105,14,36,22,1)
tower(533,105,11,33,19,0)
stone(425,121,127,20)
for x in (436,451,495,512,536):
    box(x,126,2,7,"301d37")
    box(x,127,1,5,"ffb355")
tower(420,113,14,33,0,1,True)
tower(545,114,13,29,0)
tower(452,108,13,35,0,0)
tower(485,105,15,37,0,0)
stone(464,116,21,26,1)
for wid,col in [(15,"341c36"),(11,"cd5945"),(9,"ff9941"),(7,"ffdd73")]:
    x=474-wid//2
    pen.ellipse((x,131-wid//2,x+wid,131+wid//2),fill="#"+col)
    box(x,131,wid+1,12,col)
for x in [456,489,549,425,519]:
    y=118 if x in (456,489) else 125
    poly([(x,y),(x+5,y),(x+5,y+12),(x+3,y+15),(x,y+13)],"ac3141")
    box(x,y,1,13,"fc6a45")
    box(x,y+1,6,1,"ffbe56")
line([(474,142),(459,146),(444,145),(425,149),(410,150)],"f99e59",2)

# Spruce-covered banks and dark foreground.
for x in range(426,640,4):
    y=int(171+14*sin(x/27))
    pine(x,y,rnd(7,25),"352344","874055")
for x in range(415,646,6):
    y=int(199+23*sin(x/24))
    pine(x,y,rnd(13,52),"251d3e","533053")
for side in [0,1]:
    for i in range(50):
        x=rnd(0,320) if side==0 else rnd(536,639)
        y = 222+rnd(-12,18)
        pine(x,y,rnd(10,66),"231a3a","492a52")
island([(0,190),(185,202),(275,266),(318,279),(336,255),(402,259),(492,254),(538,262),(640,226)],
       "16152d","221936","3a2244","392143","6d3350")
for x in [599,618,632,638,589,608]:
    pine(x,rnd(241,260),rnd(99,222) if x>610 else rnd(55,108),"17152e","352044")
for x in [9,14,39,73,102,190,235,284,304,323]:
    pine(x,rnd(257,290),rnd(76,192) if x<120 else rnd(53,118),"1a1631","342049")
for _ in range(740):
    x=rnd(325,610)
    y=rnd(258,277)-max(0,x-523)//4
    box(x,y,rnd(1,6),1,pick(["281936","56304a","302042","4e2840"]))
for _ in range(220):
    x=pick([rnd(315,374),rnd(548,641)])
    y=260+rnd(-4,8)-max(0,x-523)//4
    h=rnd(1,9)
    line([(x,y),(x+rnd(-3,3),y-h)],pick(["24162d","392039","9e4650"]))
    if rnd(0,5)==0:
        box(x,y-h,2,2,pick(["ff9a42","e35742","c84355"]))
for x in range(W):
    opacity=.91*min(1, max(0,(360-x)/146))
    for y in range(H):
        color=sky.getpixel((x,y))
        mute=max(opacity,.57*max(0,(y-267)/55))
        sky.putpixel((x,y),tuple(round(channel*(1-mute)+deep*mute)
                     for channel,deep in zip(color,(19,16,37))))
sky.save(ART/"twilight.webp",lossless=True,method=6)


# Six individually shaped frames share the same log bed and embers.
fire = Image.new("RGBA", (6 * 24, 24))
for index, (tip, height, side) in enumerate(((10, 5, 9), (12, 3, 10), (14, 5, 7),
                                              (12, 6, 9), (9, 4, 8), (8, 6, 10))):
    frame = Image.new("RGBA", (24, 24))
    f = ImageDraw.Draw(frame)
    f.ellipse((1,17,22,22), "#24182b")
    f.ellipse((4,16,20,20), "#b73b2b")
    f.polygon([(4,17),(6,side),(9,13),(tip,height),(14,11),(18,side-1),
               (17,13),(20,15),(17,18),(8,19)], "#ea4b26")
    f.polygon([(6,17),(7,13),(10,15),(tip,height+3),(14,13),(16,12),
               (17,17),(13,19)], "#ff9428")
    f.polygon([(9,17),(11,11+index%3),(13,15),(15,14),(14,18)], "#ffed8c")
    for x, y in ((4,19), (15,20), (9,21)):
        f.line((x,y,x+4,y-1), "#71383a", 2)
        f.point((x+2,y-1), "#ef8842")
    for x, y in ((5, (10-index*2)%12), (17, (5-index)%8)):
        f.point((x,y), "#ffc055")
    fire.paste(frame, (index*24, 0))
fire.save(ART/"campfire.png", optimize=True)
