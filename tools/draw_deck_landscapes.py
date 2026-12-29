"""Five original 112 x 64 pixel backdrops for the experimental deck."""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

art = Path(__file__).resolve().parents[1] / 'assets'
w, h = 112, 64
atlas = Image.new('RGB', (w*5, h))
rng = Random(81)

def begin(colors):
    global d, tile, box, poly, line, spot
    tile = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(tile)
    box, poly, line, spot = d.rectangle, d.polygon, d.line, d.ellipse
    for y, color in colors:
        box((0,y,111,63), color)

def cloud(x,y,color):
    for a,b,c,k in ((0,0,20,1),(6,-2,16,0),(9,-4,13,-2),(15,-1,18,0),(25,0,29,0)):
        box((x+a,y+b,x+c,y+k),color)

def ridge(y, amplitude, color):
    pts = [(x,y+rng.randint(-amplitude,amplitude)) for x in range(-3,125,8)]
    poly(pts+[(116,64),(-3,64)],color)

def tower(x,y,roof,light,dark,flag=False):
    box((x-4,y,x+4,48),dark)
    box((x-4,y,x,y+20),light)
    for i in (6,13):
        box((x-2,y+i,x-1,y+i+2),dark)
        box((x+2,y+i,x+2,y+i+2),light)
    box((x-5,y+1,x+5,y+2),light)
    poly([(x-6,y),(x,y-10),(x+6,y)],roof)
    poly([(x,y-10),(x,y),(x+6,y)],dark)
    line((x,y-10,x,y-16),dark)
    if flag:
        box((x+1,y-16,x+5,y-14),'#fc6877')
        box((x+5,y-15,x+7,y-13),'#d34363')

def fir(x,y,s,shade,light):
    line((x,y-s,x,y),shade,2)
    for i in (1,2,3):
        r = max(1, s*(i+2)//22)
        t = y-s+(i-1)*s//5
        b = t+s//2
        poly([(x,t),(x-r,b),(x+r,b)],shade)
        poly([(x,t),(x-r,b),(x,b-2)],light)

def field(ground, highlight, shadow, flowers):
    box((0,53,111,63),ground)
    for i in range(57):
        x,y=rng.randrange(112),rng.randrange(53,64)
        line((x,y,x+rng.randrange(2,9),y),rng.choice((shadow,highlight)))
    for x in list(range(0,33,3))+list(range(81,113,3)):
        y=rng.randint(51,55)
        line((x,y,x+2,54),ground,2)
        if rng.random() < .42:
            box((x,y-1,x+1,y),flowers)
    for x in (0,4,9,15,20,87,94,97,103,110):
        y=rng.randint(58,61)
        poly([(x-4,64),(x-6,y),(x-2,y+2),(x,y-2),(x+1,y+2),(x+5,y),(x+3,64)],shadow)

# Castle and fluttering pennants
begin([(0,'#5685de'),(14,'#70aaed'),(27,'#96cbf5'),(36,'#c1e4fb')])
for x,y in ((-6,13),(22,24),(61,9),(80,23),(93,30)):
    cloud(x,y,'#ecf6fe')
ridge(39,6,'#8eafe1')
ridge(46,4,'#6586bf')
box((3,33,35,48),'#7581ac')
for x in range(3,37,4):
    box((x,31,x+1,34),'#b7bed9')
for x,y in ((10,26),(21,17),(31,29),(102,36)):
    tower(x,y,'#3265c4','#e1dfdb','#6577a5',True)
ridge(47,2,'#527ca1')
for x,y in ((1,24),(6,17),(96,18),(103,24),(110,34)):
    fir(x,55,y,'#2d547e','#477c96')
field('#79ab71','#bece70','#47796d','#fff6c7')
atlas.paste(tile,(0,0))

# Woodland clearing
begin([(0,'#6aabaf'),(14,'#91c7bd'),(27,'#bedbc0'),(39,'#e6e9b9')])
spot((71,8,88,25),'#fff6c8')
ridge(36,6,'#89b7a3')
for x in range(0,119,6):
    fir(x,51,rng.randrange(12,30),'#538b85','#699b87')
for x,s in ((2,44),(18,38),(30,25),(88,34),(103,46),(111,27)):
    fir(x,54,s,'#265664','#417866')
for x,y in ((0,0),(99,-10)):
    box((x+4,0,x+9,55),'#39394b')
    for a,b in ((-7,2),(3,-4),(11,-9),(20,-11),(-4,12)):
        spot((x+a,y+b,x+a+18,y+b+14),'#215060')
        spot((x+a,y+b-1,x+a+14,y+b+9),'#33695a')
for x,y in ((26,14),(34,25),(72,32),(93,20),(18,31)):
    box((x,y,x+1,y+1),'#f2d874')
field('#77a859','#baca6e','#356560','#ffe080')
atlas.paste(tile,(w,0))

# Observatory at night
begin([(0,'#423775'),(14,'#61549c'),(24,'#8e72bb'),(33,'#b889c7'),(44,'#eba7bd')])
for k in range(33):
    x,y=rng.randrange(112),rng.randrange(30)
    d.point((x,y),'#e2d7ff')
    if k%6==0:
        line((x-1,y,x+1,y),'#f2dfff')
        line((x,y-2,x,y+2),'#f2dfff')
spot((20,7,36,23),'#fff3ce')
spot((25,4,38,18),'#5f509a')
cloud(8,27,'#b796d0')
cloud(68,22,'#a189cc')
ridge(42,7,'#9168ab')
ridge(48,6,'#615189')
for x,y in ((83,36),(94,20),(102,30),(9,37)):
    tower(x,y,'#432f6e','#7561a4','#473b72')
    for a in (6,13):
        box((x-2,y+a,x-1,y+a+2),'#ffcf88')
for x in (0,6,11,21,27,80,87,105,109):
    fir(x,55,rng.randrange(14,34),'#302e56','#493565')
field('#806198','#bc93bd','#4f3e77','#fdc4e4')
atlas.paste(tile,(2*w,0))

# Violet mana vein with a timber support and hanging lantern
begin([(0,'#44335a'),(18,'#755074'),(33,'#a36b82'),(43,'#cd8f87')])
for x,y in ((0,26),(11,18),(20,13),(33,6),(67,6),(78,12),(97,22),(110,36)):
    poly([(x-16,0),(x+13,0),(x+5,y-4),(x,y)],'#503756')
poly([(0,0),(13,0),(17,24),(23,32),(20,40),(29,51),(0,58)],'#302b48')
for x in (14,91):
    box((x,7,x+6,52),'#4e3143')
    box((x,10,x+1,52),'#a05a4b')
    line((x+3,22,x+(16 if x==14 else -10),8),'#7e4c4b',4)
box((0,3,111,9),'#583543')
box((0,3,111,5),'#945446')
line((29,10,29,21),'#492943',1)
box((26,21,32,30),'#603947')
box((27,22,31,28),'#f99352')
box((28,23,30,27),'#fff29e')
ridge(52,5,'#51364d')
for x,y,b in ((5,43,8),(13,35,13),(19,40,9),(23,46,6),(83,41,11),(93,34,17),(101,25,24),(110,34,18)):
    poly([(x-4,y+b),(x-4,y+5),(x,y),(x+4,y+5),(x+4,y+b)],'#9553db')
    poly([(x-4,y+b),(x-4,y+5),(x,y),(x,y+b)],'#d073f8')
    line((x-4,y+5,x,y),'#f7c7ff')
    line((x+3,y+5,x+3,y+b),'#663599')
field('#8b5d65','#d38d6e','#533c52','#dc89fa')
atlas.paste(tile,(3*w,0))

# Ember savanna
begin([(0,'#cf636b'),(12,'#ec8164'),(25,'#ffa660'),(38,'#ffc77e')])
spot((68,14,91,37),'#ffe4a1')
cloud(12,17,'#ffb579')
cloud(81,27,'#ffd391')
ridge(42,6,'#d7715a')
ridge(48,5,'#ad5457')
for x,y in ((17,24),(95,32),(107,22)):
    line((x,56,x-1,y+7),'#573848',3)
    for dx,dy in [(-10,2),(0,0),(8,3)]:
        line((x,y+14,x+dx,y+dy),'#573848',2)
        spot((x+dx-10,y+dy-3,x+dx+10,y+dy+3),'#77394b')
        line((x+dx-5,y+dy-3,x+dx+4,y+dy-3),'#aa4f4a')
field('#d97c48','#f8af53','#913c44','#ffdc6c')
atlas.paste(tile,(4*w,0))
atlas.save(art/'deck-landscapes.png',optimize=True)

# Only a few moving pixels per landscape. The still frames above also work
# standalone with reduced motion and do not require this transparent layer.
effects = Image.new('RGBA', (w*5, h*8))
for frame in range(8):
    d = ImageDraw.Draw(effects)
    y0 = frame*h

    def glint(column,x,y,phase,color):
        t = (phase+frame)%8
        px,py = column*w+x, y0+y
        if t<5:
            d.point((px,py),color)
        if t in (1,2,3):
            d.line((px,py-1,px,py+1),color)
        if t==2:
            d.line((px-1,py,px+1,py),color)

    glint(0,21,8,3,'#fffacd')
    glint(0,32,32,0,'#ffffff')
    for x,y,phase in ((22,20,3),(31,34,1),(90,40,0),(84,26,5),(14,43,6)):
        t=(phase+frame)%8
        if t < 6:
            d.point((w+x+t//3,y0+y-t),'#fffbbb')
    for x,y,phase in ((19,14,2),(38,7,6),(78,13,0),(86,24,5)):
        glint(2,x,y,phase,'#fff1d4')
    d.rectangle((3*w+28,y0+23,3*w+30,y0+27),['#ffffac','#ffe69b','#ffce79','#fff1b9'][frame%4])
    glint(3,101,25,1,'#ffffea')
    glint(3,16,40,6,'#f9cdff')
    for x,y,phase in ((27,46,2),(19,44,6),(86,39,3),(73,25,0)):
        t=(frame+phase)%8
        if t < 6:
            d.line((4*w+x+t,y0+y-t//2,4*w+x+t+1,y0+y-t//2),'#ffdc87')
effects.save(art/'deck-embers.png',optimize=True)
