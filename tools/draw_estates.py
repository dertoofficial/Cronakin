"""Pixel icons and pieces for Cronakin. Pillow, no source images required."""
from pathlib import Path
from PIL import Image, ImageDraw

atlas = Image.new("RGBA", (24 * 12, 24))
ink, shade, slate, stone, white = "#211b38", "#493751", "#79738e", "#c3bbba", "#fff1d3"
rust, wood, gold, lit = "#844139", "#be6942", "#f5ad43", "#ffe58a"
dark, gem, violet, ice = "#563172", "#a34ad1", "#dc8bff", "#ffdefe"
navy, blue, sky, mint = "#253763", "#4765b0", "#8badf4", "#69dab2"

def begin():
    global tile, d
    tile = Image.new("RGBA", (24, 24))
    d = ImageDraw.Draw(tile)

def rect(x,y,a,b,c):
    d.rectangle((x,y,a,b),fill=c)

def poly(c,*pts):
    d.polygon(pts,fill=c)

def line(c,*pts):
    d.line(pts,fill=c)

def finish(i):
    atlas.paste(tile,(24*i,0))

def shard(x,y):
    poly(dark,(x-4,y+1),(x,y-6),(x+4,y+1),(x+2,y+4),(x-2,y+4))
    poly(gem,(x,y-5),(x+3,y+1),(x,y+3),(x-3,y+1))
    poly(violet,(x,y-5),(x,y+1),(x-3,y+1))
    line(ice,(x,y-4),(x-2,y))
    rect(x-1,y,x,y+1,white)

def pennant(x,y):
    rect(x,y,x,y+7,ink)
    rect(x+1,y,x+6,y+3,rust)
    rect(x+1,y,x+5,y+1,gold)
    rect(x,y-1,x,y,lit)

def base():
    poly(ink,(1,17),(11,13),(22,17),(22,20),(12,23),(1,20))
    poly(slate,(1,17),(11,13),(22,17),(12,21))

def keep(x,y):
    rect(x,y,x+5,y+11,ink)
    rect(x+1,y+1,x+4,y+10,stone)
    rect(x+1,y+2,x+1,y+9,white)
    rect(x+2,y+3,x+3,y+5,shade)
    rect(x-1,y,x+6,y+1,navy)
    poly(blue,(x-1,y),(x+2,y-6),(x+6,y))
    poly(sky,(x-1,y),(x+2,y-6),(x+2,y-1))

begin()  # Keep seal
base()
rect(5,10,18,18,slate)
rect(5,9,18,11,white)
for x in [5,11,17]:
    rect(x,8,x+1,9,stone)
keep(3,8)
keep(15,8)
pennant(11,2)
rect(9,13,14,19,ink)
rect(10,14,13,18,wood)
rect(11,14,11,19,rust)
finish(0)

begin()  # Treasury
base()
rect(3,11,20,19,ink)
rect(4,11,19,18,slate)
for x in [4,8,14,18]:
    rect(x,11,x+1,17,white)
    rect(x,16,x+1,18,stone)
rect(10,13,13,19,dark)
rect(11,13,12,18,gem)
rect(2,9,21,11,wood)
poly(ink,(1,10),(11,2),(12,2),(22,10))
poly(gold,(2,10),(12,3),(21,10))
poly(rust,(6,10),(12,5),(18,10))
shard(12,6)
rect(2,19,21,19,gold)
rect(4,20,19,20,wood)
finish(1)

begin()  # Frame and hammer
base()
for x in [4,17]:
    rect(x,6,x+2,19,ink)
    rect(x,6,x+1,18,wood)
    rect(x,6,x,18,gold)
rect(2,8,21,10,rust)
rect(2,8,21,8,lit)
rect(2,15,21,16,wood)
line(gold,(6,15),(16,10))
line(gold,(6,10),(17,15))
poly(ink,(20,2),(22,5),(11,17),(8,15))
line(wood,(10,15),(19,5))
poly(slate,(12,2),(15,1),(22,8),(20,11),(17,10),(10,4))
line(white,(13,2),(15,2),(21,8))
finish(2)

begin()  # Courier with violet cargo
rect(5,20,16,22,ink)
rect(6,18,9,21,shade)
rect(13,18,15,21,shade)
rect(4,6,16,15,ink)
rect(6,5,15,13,wood)
rect(8,7,16,12,"#ecad77")
rect(14,8,14,9,ink)
rect(15,10,17,11,"#ffcd98")
rect(3,4,16,7,dark)
rect(6,2,13,4,gem)
rect(4,5,17,6,violet)
rect(6,12,15,18,dark)
rect(6,13,14,14,gem)
rect(10,15,17,16,gold)
rect(7,17,14,18,shade)
rect(3,12,8,18,wood)
rect(2,12,9,13,gold)
shard(18,12)
rect(15,15,19,16,"#ffd0a3")
finish(3)

begin()  # Barracks
base()
rect(5,10,19,19,ink)
rect(6,11,18,18,stone)
rect(7,12,10,18,white)
rect(11,13,15,19,shade)
rect(12,14,14,19,ink)
pennant(10,1)
poly(navy,(1,12),(9,5),(14,5),(22,12))
poly(blue,(2,11),(10,5),(13,5),(21,11))
for x in [5,9,13,17]:
    rect(x,10,x+1,12,lit)
rect(8,15,8,16,navy)
rect(17,14,17,17,navy)
finish(4)

begin()  # Ore cart
shard(7,8)
shard(16,6)
shard(11,9)
for x in [6,16]:
    d.ellipse((x-2,16,x+3,21),ink)
    rect(x,18,x+1,19,stone)
rect(2,10,21,12,shade)
rect(2,10,21,10,white)
rect(4,12,19,16,wood)
rect(4,14,19,14,rust)
for x in [6,16]:
    rect(x,11,x+1,17,slate)
    rect(x,12,x,13,white)
finish(5)

for i in (6,7):  # Transport arrows
    begin()
    shard(7,11)
    poly(mint if i==6 else gold,(10,9),(15,9),(15,5),(22,11),(15,17),(15,13),(10,13))
    if i == 7:
        tile = tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    finish(i)

begin()  # Open pavilion, leaving a gap for the resting miner
base()
rect(4,9,19,19,shade)
for x in [3,19]:
    rect(x,8,x+1,19,rust)
    rect(x,10,x,18,wood)
    rect(x-1,18,x+2,20,shade)
    rect(x-1,18,x+1,18,stone)
rect(5,17,18,18,wood)
rect(5,16,18,16,gold)
poly(rust,(1,9),(11,1),(22,9),(22,10),(1,10))
poly(gold,(1,8),(11,1),(22,8))
poly(lit,(7,8),(11,2),(12,2),(16,8))
for x in [2,6,10,14,18]:
    rect(x,8,x+2,9,lit if x%8==2 else wood)
rect(11,0,12,2,rust)
rect(11,0,11,1,gold)
finish(8)

begin()  # Wizard burst
poly(gold,(11,1),(14,8),(22,10),(15,14),(13,22),(9,15),(1,12),(9,8))
poly(white,(11,4),(13,10),(18,11),(12,13),(11,18),(10,13),(5,12),(10,10))
rect(18,4,19,5,lit)
rect(4,16,5,17,lit)
finish(9)

begin()  # Rally standard
pennant(7,3)
rect(6,2,7,21,gold)
poly(rust,(8,4),(20,5),(17,10),(20,14),(8,14))
poly(gold,(8,4),(19,5),(15,10),(8,9))
rect(9,7,13,8,white)
rect(11,6,11,10,white)
finish(10)

begin()
shard(12,11)
for x,y in [(4,9),(17,4),(19,14),(7,17)]:
    line(ice,(x-1,y),(x+1,y))
    line(ice,(x,y-1),(x,y+1))
finish(11)
atlas.save(Path(__file__).resolve().parents[1]/"assets"/"estates.png", optimize=True)
