"""Open and closed timber barracks for the 26:14 Cronakin board. Run with Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

W, H, S = 200, 150, 3
TEAM = [
    ('#3659a0', '#5689e3', '#b7e1ff', '#273760'),
    ('#b63f3b', '#f4644d', '#ffd6ae', '#722d38'),
]
BEAM = ('#9b6241', '#5a3329', '#402633')
SILL = ('#c28853', '#80452f', '#533231')
STONE = ('#908186', '#726173', '#44384d')
INK = '#302234'
IRON = ('#9393a3', '#525169', '#33324a')
atlas = Image.new('RGBA', (3 * W * S, 2 * H * S))

def start():
    global image, d
    image = Image.new('RGBA', (W*S, H*S))
    d = ImageDraw.Draw(image)

def point(x, y, z):
    return (100 + (x - y - .5)*26, 93 + (x + y - 3.5)*14 - z)

def screen(color, *pts):
    d.polygon([(round(x*S), round(y*S)) for x,y in pts], fill=color)

def poly(color, *pts):
    screen(color, *(point(*p) for p in pts))

def block(x, y, w, h, lo, hi, palette):
    top, front, side = palette
    a,b = x+w, y+h
    poly(front, (x,b,lo),(a,b,lo),(a,b,hi),(x,b,hi))
    poly(side, (a,y,lo),(a,b,lo),(a,b,hi),(a,y,hi))
    poly(top, (x,y,hi),(a,y,hi),(a,b,hi),(x,b,hi))

def post(x, y, top):
    for width, bottom, end, colors in [
        (.23,1,6,STONE), (.17,6,top,BEAM), (.19,7,9,IRON),
        (.195,top-5,top-3,IRON), (.21,top-1,top+1,SILL)]:
        block(x-width/2,y-width/2,width,width,bottom,end,colors)

def wall(x, y, length, axis, rows):
    def plank(z, height, width, palette):
        w,h = (length,width) if axis=='x' else (width,length)
        block(x-w/2, y-h/2, w,h,z,z+height,palette)
    plank(0,4,.19,STONE)
    plank(4,rows*4,.135,(INK, INK, INK))
    for i in range(rows):
        plank(4+i*4,3.46,.15,[('#956042','#814633','#573035'),
                               ('#865336','#703d30','#4a2c31')][i%2])
    plank(4+rows*4,2.5,.19,SILL)

def banner(x,y,z,team,side=False):
    dark, bright, light, _ = TEAM[team]
    def face(color, *coords):
        def vertex(u,h):
            return (x,y-u,z-h) if side else (x+u,y,z-h)
        poly(color, *(vertex(*p) for p in coords))
    face(dark,(-.245,0),(.245,0),(.245,12),(0,17),(-.245,12))
    face(bright,(-.215,0),(.175,0),(.175,11),(0,14),(-.215,11))
    face('#f7c16a',(-.27,0),(.27,0),(.27,2),(-.27,2))
    face(light,(-.14,5),(-.06,7),(0,4),(.06,7),(.14,5),(.10,10),(-.10,10))

def rack(team):
    # A separately lit shield and paired pikes against the far wall.
    block(2.87,.25,.64,.26,4,9,BEAM)
    for u,h in [(2.98,28),(3.2,32),(3.40,26)]:
        x,y=point(u,.32,h)
        screen('#321d2b',(x-1,y),(x+1,y),(x+1,y+h-7),(x-1,y+h-7))
        screen('#f1c073',(x-.5,y),(x+.5,y),(x+.5,y+h-7),(x-.5,y+h-7))
        screen('#d7e1e9',(x-2.3,y),(x,y-6),(x+2.3,y),(x,y+3))
        screen('#8694ab',(x,y-6),(x+2.3,y),(x,y+3))
    x,y=point(3.22,.52,13)
    for rad,c in [(6,INK),(5,'#e1a65c'),(4,TEAM[team][0]),(1.5,'#ffd98d')]:
        d.ellipse(((x-rad*.86)*S,(y-rad)*S,(x+rad*.86)*S,(y+rad)*S),fill=c)

def lantern(closed=False):
    # Fixed centres also anchor the animated pool of light in the live view.
    x,y = (42,79) if closed else (36,59)
    def lamp(c,*pts):
        screen(c,*[(x+a,y+b) for a,b in pts])
    lamp(INK,(-14,-6),(-14,-9),(1,-12),(1,-6),(-1,-6),(-1,-10))
    lamp('#c58c54',(-14,-9),(1,-12),(-1,-10))
    lamp('#563029',(-5,5),(-5,-5),(5,-5),(5,5),(0,7))
    lamp('#ff8c27',(-4,-4),(4,-4),(3,4),(0,5),(-3,4))
    lamp('#fff4a1',(-3,-3),(2,-3),(2,3),(-2,3))
    lamp('#ffffdb',(-2,-2),(0,-2),(0,2),(-2,2))
    lamp(INK,(-6,-4),(0,-9),(6,-4))
    lamp('#e29445',(-5,-5),(0,-9),(1,-7))

def interior(team):
    dark, bright, light, shadow = TEAM[team]
    block(.09,.09,3.82,2.82,0,2,STONE)
    block(.13,.13,3.74,2.74,2,3,BEAM)
    woods = ['#bb7850','#b16e49','#c07a51','#ac6847']
    for i in range(13):
        y = .17 + i*.205
        block(.15,y,3.70,.193,3,3.5,(woods[i%4],'#6e3a2f','#66382e'))
        block(.58 + i*1.23%2.9,y,.027,.193,3.5,3.6,BEAM)
    poly('#744234',(.15,.15,4),(3.87,.15,4),(3.87,.35,4),(.48,.42,4),(.41,2.85,4),(.15,2.85,4))
    # Woven runner framed by a thin brass-coloured thread.
    block(.78,.97,2.47,1.13,3.5,4,(shadow,INK,INK))
    block(.84,1.03,2.35,1.01,4,4.1,('#dc9e61',INK,INK))
    block(.88,1.07,2.27,.93,4.1,4.2,(dark,INK,INK))
    for i in [1.06,2.96]:
        block(i,1.08,.065,.92,4.2,4.3,(bright,dark,dark))
    wall(.21,1.5,2.62,'y',6)
    wall(2,.21,3.62,'x',6)
    # Structural braces and an amber slit window.
    for x in [.38,2.32]:
        poly('#4c2827',(x,.298,6),(x+.16,.298,6),(x+1.21,.298,27),(x+1,.298,27))
    for y in [1.29,2.36]:
        block(.285,y-.22,.028,.44,10,23,BEAM)
        block(.317,y-.15,.026,.30,12,21,('#c8834a','#cc7830','#ffb742'))
        block(.345,y-.035,.02,.07,12,21,BEAM)
        block(.335,y-.22,.07,.44,10,12,SILL)
    for x,y in [(.21,.21),(.21,1.83),(1.55,.21),(2.66,.21)]:
        post(x,y,30)
    banner(2.1,.32,29,team)
    rack(team)
    # Low storage chest behind the entry.
    block(.4,.45,.60,.47,4,11,BEAM)
    block(.38,.43,.64,.51,10,12,SILL)
    for u in [.45,.85]:
        block(u,.42,.045,.53,5,12.2,IRON)
    block(.65,.945,.11,.035,8,11,('#ffcf6b','#e0a648','#9d5e37'))

def frontage(team,closed=False):
    rows = 6 if closed else 1
    wall(.79,2.79,1.16,'x',rows)
    wall(3.14,2.79,1.30,'x',rows)
    wall(3.79,1.5,2.58,'y',rows)
    if closed:
        block(1.37,2.72,1.12,.14,2,28,(INK,INK,INK))
        for i in range(6):
            block(1.42+i*.175,2.79,.155,.08,3,25,BEAM)
        for z in (6,17):
            block(1.40,2.88,1.07,.04,z,z+2,IRON)
        for x in [1.90,2.03]:
            block(x,2.92,.07,.03,11,14,('#ffd585','#f0a23b','#c87939'))
        banner(3.88,1.55,27,team,True)
    else:
        block(1.35,2.56,1.14,.31,2,4,SILL)
        block(1.39,2.87,1.06,.12,0,2.5,BEAM)
    for x,y in [(.21,2.79),(3.79,.21),(1.37,2.79),(2.49,2.79),(3.79,1.52),(3.79,2.79)]:
        post(x,y,31 if closed or x==.21 or y==.21 else 14)
    if not closed:
        banner(3.88,.215,28,team,True)
    if not closed:
        lantern()

def roof(team):
    dark, bright, light, shadow = TEAM[team]
    x = 3.87
    poly('#482738',(x,.07,28),(x,1.5,47),(x,2.93,28))
    poly('#8b5037',(x,.35,30),(x,1.5,44),(x,2.65,30))
    def panel(y0,y1,z0,z1,c):
        poly(c,(.035,y0,z0),(3.965,y0,z0),(3.965,y1,z1),(.035,y1,z1))
    panel(.04,1.5,29,48,shadow)
    panel(1.5,2.96,48,29,'#352334')
    for i in range(6):
        y=1.50+.24*i
        panel(y,y+.22,48-i*3,45.35-i*3,['#774038','#884838','#955138'][i%3])
        panel(y,y+.035,48-i*3,47.64-i*3,'#b66c40')
    block(.03,1.42,3.94,.16,47,50,(bright,dark,shadow))
    block(.02,2.90,3.96,.13,27,30,SILL)
    for x in [.12,1.14,2.88,3.91]:
        poly('#492b32',(x,1.44,49),(x+.10,1.44,49),(x+.10,2.95,30),(x,2.95,30))
    banner(3.90,1.51,42,team,True)
    lantern(True)

for team in (0,1):
    start()
    interior(team)
    atlas.paste(image,(0,team*H*S))
    start()
    frontage(team)
    atlas.paste(image,(W*S,team*H*S))
    start()
    interior(team)
    frontage(team,True)
    roof(team)
    atlas.paste(image,(2*W*S,team*H*S))

atlas.save(Path(__file__).resolve().parents[1] / 'assets' / 'barracks.webp', lossless=True, method=6)
