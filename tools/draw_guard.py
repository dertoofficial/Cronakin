"""Cronakin's watchman. The seven rows per side use the same timing as the lance atlas."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ART = Path(__file__).resolve().parents[1] / 'assets'
ink, iron, steel, silver, gleam = '#211e30', '#444558', '#717c90', '#b4c5cf', '#f5f3da'
cloths = [('#243963','#396dd2','#82c5ff'),('#67253b','#ce4646','#ff9260'),('#413347','#a14543','#ed7953')]
nearest = Image.Resampling.NEAREST

def shield():
    image = Image.new('RGBA',(14,15))
    d = ImageDraw.Draw(image)
    # Beaten steel rim with a dark bevel. Alternating planks keep a visible grain at 1:1.
    for y,cut in enumerate([5,3,2,1,1,0,0,0,0,0,1,1,2,3,5]):
        d.line((cut,y,13-cut,y),ink)
        if y not in (0,14):
            d.line((cut+1,y,12-cut,y),silver if y<8 else steel)
    for y,cut in enumerate([5,4,3,2,2,2,2,2,3,4,5],2):
        d.line((cut,y,13-cut,y),ink)
        if 2<y<12:
            colors = ['#693723','#bc6634','#e39145','#7a402b','#dc863e','#ffbb64','#763925','#c57033','#e39243','#804529']
            for x in range(max(3,cut),min(11,14-cut)):
                d.point((x,y),colors[x-2] if y<9 else ['#663126','#a65632','#c77735'][x%3])
    for x,y,c in [(4,4,'#ffe091'),(6,4,'#b9602c'),(10,6,'#ffb360'),(4,8,'#aa522b'),(7,9,'#6d322b'),(9,10,'#804127')]:
        d.point((x,y),c)
    d.line((4,2,6,1),gleam)
    d.line((1,6,1,8),gleam)
    for xy in [(2,4),(10,2),(12,7),(3,12),(9,12)]:
        d.point(xy,ink)
    d.rectangle((5,6,9,8),ink)
    d.rectangle((6,5,8,9),ink)
    d.rectangle((6,6,8,8),steel)
    d.line((6,6,8,6),silver)
    d.point((7,6),gleam)
    d.point((6,7),silver)
    d.point((8,8),iron)
    return image

def helm(colors):
    im = Image.new('RGBA',(17,14))
    d = ImageDraw.Draw(im)
    d.polygon([(0,8),(1,4),(5,0),(11,0),(15,3),(16,8),(15,13),(11,13),(10,11),(6,11),(5,13),(1,13)],ink)
    d.polygon([(2,6),(2,4),(5,1),(11,1),(14,4),(14,6)],steel)
    d.polygon([(3,5),(4,3),(7,1),(10,1),(8,4),(8,5)],silver)
    d.rectangle((4,3,7,3),gleam)
    d.rectangle((10,1,11,6),iron)
    d.line((9,1,9,5),gleam)
    d.rectangle((1,6,15,7),silver)
    d.line((3,6,12,6),gleam)
    d.rectangle((2,8,5,11),iron)
    d.rectangle((4,8,5,11),steel)
    d.rectangle((13,10,14,12),steel)
    d.rectangle((8,9,9,9),'#ffcf82')
    d.point((13,9),'#ffcf82')
    d.rectangle((10,7,11,12),steel)
    d.line((10,7,10,11),silver)
    d.rectangle((2,6,3,7),colors[1])
    return im

buckler = shield()

def frame(side,action,t):
    image = Image.new('RGBA',(32,32))
    d = ImageDraw.Draw(image)
    rect,line,poly = d.rectangle,d.line,d.polygon
    dark,mid,light = colors = cloths[side]
    bare = action>=4
    walking = action in (1,5)
    bash,punch,throw = action==2,action==6,action==3
    y = ([0,-1,0,0,-1,0] if walking else [0,1,0,-1,0,0] if bash or punch or throw else [0,0,-1,-1,-1,0])[t]
    x = 13 + ([0,-2,0,3,2,0][t] if punch else [0,-1,0,2,1,0][t] if bash else [0,-1,1,1,0,0][t] if throw else 0)
    # Cape, leather boots and greaves
    flap = [0,1,2,0,1,0][t] if walking else int(t>2)
    poly([(x-6,12+y),(x+1,14+y),(x-4,25),(x-10-flap,26),(x-8,19)],ink)
    poly([(x-5,14+y),(x-2,17+y),(x-5,24),(x-9-flap,25)],dark)
    line((x-6,15+y,x-8-flap,23),mid)
    for leg in (1,-1):
        stride = [0,3,2,0,-3,-2][t]*leg if walking else 0
        lift = 2 if walking and ((leg==1 and t==1) or (leg==-1 and t==4)) else 0
        a = 13+leg*4+stride
        b = 29-lift
        rect((a-2,21,a+2,b),ink)
        rect((a-2,b-2,a+3,b),ink)
        rect((a-1,23,a+1,b-2),iron)
        rect((a-1,b-4,a+1,b-4),steel)
        line((a,b-2,a+2,b-2),'#865337')
    rect((x-6,12+y,x+6,23+y),ink)
    rect((x-5,15+y,x+5,21+y),steel)
    rect((x-4,14+y,x+3,16+y),silver)
    rect((x-3,18+y,x+5,19+y),'#603328')
    rect((x,18+y,x+1,19+y),'#fbc165')
    rect((x-1,20+y,x+2,23+y),mid)
    # Raised second fist, extending along the strike
    extension = [0,-2,2,6,4,0][t] if punch else 0
    glove = x + 5 + extension
    rect((x+2,14+y,glove+3,19+y),ink)
    rect((x+3,15+y,glove+2,18+y),iron)
    rect((glove,15+y,glove+2,17+y),steel)
    line((glove,15+y,glove+2,15+y),silver)
    image.alpha_composite(helm(colors),(x-7,2+y))
    line((x-5,14+y,x+1,14+y),mid,2)
    line((x-4,13+y,x-1,13+y),light)
    # Pauldron and glove
    sx = x-6
    rect((sx-2,15+y,sx+4,20+y),ink)
    rect((sx-1,14+y,sx+3,19+y),steel)
    line((sx-1,15+y,sx+3,15+y),silver)
    line((sx-1,18+y,sx+3,18+y),mid)
    fx = x-3 + ([0,0,2,1,0,0][t] if bare else 3)
    rect((fx-3,18+y,fx+2,22+y),ink)
    rect((fx-2,19+y,fx+1,21+y),iron)
    line((fx-2,19+y,fx,19+y),silver)
    if not bare and not (throw and 2<=t<=4):
        dx = [0,-2,1,4,3,0][t] if bash else 0
        dy = [0,0,-1,-2,-1,0][t] if bash else 0
        h = 6 if throw and t==1 else 15
        layer = buckler if h==15 else buckler.resize((15,h),nearest)
        image.alpha_composite(layer,(x-3+dx,13+y+dy+(15-h)//2))
    if side==1: image=ImageOps.mirror(image)
    return image

def scene():
    im=Image.new('RGB',(112,64),'#635b97')
    d=ImageDraw.Draw(im)
    box,line,poly=d.rectangle,d.line,d.polygon
    for y,c in [(8,'#9681b3'),(16,'#d5969d'),(24,'#f7aa78'),(31,'#ffce82')]:
        box((0,y,111,63),c)
    d.ellipse((68,12,89,33),'#fff1bb')
    for x,y in [(0,13),(11,10),(77,20),(91,6),(31,20)]:
        box((x,y,x+20,y+1),'#ffcfad')
        box((x+4,y-2,x+11,y),'#f1abba')
    for height,color in [(28,'#ae6875'),(37,'#764c70')]:
        for j,x in enumerate(range(-10,126,23)):
            y=height+(j*17%9)
            poly([(x-12,y+18),(x+7,y),(x+33,y+18)],color)
    for x,y in [(22,18),(85,24),(12,9),(103,12)]:
        box((x-6,y,x+6,50),'#3e365a')
        box((x+2,y,x+6,50),'#795175')
        box((x+6,y,x+6,46),'#d08072')
        for p in range(-7,7,5):
            box((x+p,y-2,x+p+3,y+1),'#393354')
        line((x-7,y+2,x+7,y+2),'#b66f72')
        for offset in (7,15):
            box((x-3,y+offset,x-2,y+offset+3),'#ffbf65')
    for x in range(0,112,11):
        box((x,39,x+6,45),'#453556')
        line((x,39,x+6,39),'#ffac6a')
    box((0,45,111,52),'#39314e')
    line((0,45,111,45),'#d08072')
    box((0,53,111,63),'#72516b')
    for i,y in enumerate((53,57,62)):
        line((0,y,111,y),'#412f4b')
        for x in range(-6+i*4,112,17):
            line((x,y,x+2,y+3),'#412f4b')
            line((x+1,y+1,x+12,y+1),'#b27975')
    im.save(ART/'guard-fort.png',optimize=True)

if __name__=='__main__':
    atlas=Image.new('RGBA',(6*32,21*32))
    for owner in range(3):
        for row in range(7):
            for col in range(6):
                atlas.paste(frame(owner,row,col),(col*32,(owner*7+row)*32))
    atlas.save(ART/'guard-frames.png',optimize=True)
    portrait=Image.new('RGBA',(32,32*12))
    for i,(action,t) in enumerate([(0,0),(0,2),(0,3),(0,5)]+[(2,j) for j in (0,1,1,2,3,3,4,5)]):
        portrait.paste(frame(2,action,t),(0,32*i))
    portrait.save(ART/'guard-portrait.png',optimize=True)
    buckler.save(ART/'guard-shield.png',optimize=True)
    helm(cloths[2]).save(ART/'guard-helm.png',optimize=True)
    scene()
