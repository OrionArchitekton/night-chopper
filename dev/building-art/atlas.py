"""Rebuild the NC-28 façade atlas with Python 3 and Pillow. No source images."""
from math import cos, sin, pi
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

SIZE, GUTTER = 128, 4
N = SIZE - 2 * GUTTER
atlas = Image.new("RGB", (SIZE * 4, SIZE * 4))
rng = Random(2809)

def surface(color, grain=5):
    coarse = Image.frombytes("L", (10, 10), bytes(rng.randrange(40,210) for _ in range(100)))
    coarse = coarse.resize((N,N), Image.Resampling.BICUBIC)
    pixels = []
    for v in coarse.tobytes():
        tone = (v - 128) * .12 + rng.gauss(0,grain)
        pixels.append(tuple(max(0,min(255,round(c+tone))) for c in color))
    tile = Image.new("RGB", (N,N))
    tile.putdata(pixels)
    return tile, ImageDraw.Draw(tile)

def store(index, im):
    # Four texels of edge extrusion protect the neighboring tile on oblique walls.
    x, y = index%4*SIZE, index//4*SIZE
    padded = im.resize((SIZE,SIZE))
    padded.paste(im,(GUTTER,GUTTER))
    for i in range(GUTTER):
        padded.paste(im.crop((0,0,1,N)),(i,GUTTER))
        padded.paste(im.crop((N-1,0,N,N)),(SIZE-1-i,GUTTER))
    for i in range(GUTTER):
        padded.paste(padded.crop((0,GUTTER,SIZE,GUTTER+1)),(0,i))
        padded.paste(padded.crop((0,SIZE-GUTTER-1,SIZE,SIZE-GUTTER)),(0,SIZE-1-i))
    atlas.paste(padded,(x,y))

def rivet(draw,x,y):
    draw.ellipse((x-1,y,x+1,y+2),fill=(73,76,72))
    draw.point((x,y),fill=(190,192,173))

# Enamel siding, stretcher-bond brick and insulated wall panels.
im,d=surface((193,196,179),3)
for x in range(1,N,10):
    d.line((x,0,x,N),fill=(131,146,141),width=2)
    d.line((x+2,0,x+2,N),fill=(214,213,192))
    for y in (11,104): rivet(d,x+4,y)
for i in range(20):
    x=rng.randrange(N); y=rng.choice([10,103]); d.line((x,y,x,y+rng.randint(1,10)), fill=(150,143,122))
store(0,im)
im,d=surface((123,114,104),3)
for row in range(9):
    for col in range(-1,5):
        x=col*34+(row%2)*17; y=row*15
        delta=rng.randint(-12,12)
        brick=tuple(v+delta for v in (191,158,136))
        d.rectangle((x+1,y+1,x+32,y+13),fill=brick)
        d.line((x+1,y+1,x+31,y+1),fill=tuple(v+9 for v in brick))
for _ in range(1900):
    x,y=rng.randrange(N),rng.randrange(N)
    c=im.getpixel((x,y)); g=rng.randint(-12,12); d.point((x,y),fill=tuple(v+g for v in c))
store(1,im)
im,d=surface((187,192,185))
for x in (0,59,119):
    d.line((x,0,x,N),fill=(103,120,118),width=2)
    for y in (9,42,107): rivet(d,min(x+3,118),y)
for y in (15,80): d.line((0,y,N,y),fill=(131,145,137))
for i in range(70):
    x=rng.randrange(N); y=rng.choice([16,81]); d.line((x,y,x,y+rng.randrange(1,12)),fill=(161,157,138))
store(2,im)
im,d=surface((189,180,158),6)
for _ in range(26):
    x,y=rng.randrange(N),rng.randrange(N); d.line((x,y,x+2,y+rng.randrange(2,12)),fill=(159,151,132))
store(3,im)

# Roof sheets, bituminous deck, roll-up freight door, painted edge markers.
im,d=surface((156,170,169))
for x in range(3,N,24):
    d.rectangle((x,0,x+2,N),fill=(94,115,119)); d.line((x+3,0,x+3,N),fill=(201,209,193))
for y in (38,95): d.line((0,y,N,y),fill=(133,148,147))
store(4,im)
im,d=surface((121,131,132),7)
for x in (32,76): d.line((x,0,x,N),fill=(90,103,106),width=2)
d.line((0,72,32,72),fill=(89,103,103),width=2)
store(5,im)
im,d=surface((141,154,150))
for y in range(2,N,9):
    d.rectangle((0,y,N,y+2),fill=(81,101,104)); d.line((0,y+3,N,y+3),fill=(187,194,176))
for x in (1,115): d.rectangle((x,0,x+3,N),fill=(78,92,93))
d.rectangle((48,89,72,94),fill=(53,67,67))
store(6,im)
im,d=surface((72,78,75))
for x in range(-N,N,32): d.polygon([(x,N),(x+13,N),(x+N+13,0),(x+N,0)],fill=(214,165,88))
store(7,im)
# Window units have blinds, dark jambs, reflected sky, and selective interior light.
for idx, colors in enumerate([[(108,161,169),(58,98,111)],[(226,186,126),(154,116,78)]]):
    im,d=surface((52,64,67),2)
    top,bot=colors
    for box in [(4,4,56,114),(62,4,115,114)]:
        x,y,r,b=box
        for j in range(y,b):
            t=(j-y)/(b-y); rgb=tuple(round(a*(1-t)+c*t) for a,c in zip(top,bot))
            d.line((x,j,r,j), fill=rgb)
        if idx==0: d.polygon([(x,64),(r,31),(r,49),(x,83)],fill=(121,166,169))
        else:
            for j in range(y+2,41,7): d.line((x,j,r,j),fill=(139,113,80),width=2)
    d.rectangle((0,84,N,88),fill=(65,77,77)); store(8+idx,im)
im,d=surface((212,209,190),3); store(10,im)
im,d=surface((51,68,74),2)
for y in range(5,N-3,13):
    d.polygon([(4,y),(115,y),(111,y+5),(5,y+5)],fill=(142,154,147))
    d.line((5,y+6,111,y+6),fill=(87,105,105),width=3)
store(11,im)
im,d=surface((109,135,134))
d.rectangle((5,5,114,115),outline=(57,75,78),width=4)
d.rectangle((24,14,91,53),fill=(46,65,74))
d.rectangle((29,18,86,48),fill=(129,163,167));d.rectangle((85,67,99,71),fill=(204,198,167))
d.rectangle((12,101,110,113),fill=(137,146,135));store(12,im)
im,d=surface((140,151,145))
d.ellipse((8,8,112,112),fill=(48,63,65),outline=(184,187,170),width=4)
for blade in range(6):
    a=blade*pi/3
    def at(radius,turn): return (60+radius*cos(a+turn),60+radius*sin(a+turn))
    d.polygon([at(7,0),at(38,-.40),at(45,-.12),at(35,.31),at(10,.33)],fill=(130,148,143))
for radius in (19,32,44):
    d.ellipse((60-radius,60-radius,60+radius,60+radius),outline=(64,79,79),width=1)
d.ellipse((53,53,67,67),fill=(166,171,152));store(13,im)
im,d=surface((140,150,143))
d.rectangle((12,15,106,106),outline=(55,71,73),width=4)
for x in (24,89):d.rectangle((x,12,x+7,22),fill=(198,196,170))
d.rectangle((49,82,68,86),fill=(68,79,76)); store(14,im)
im,d=surface((57,84,90))
# Painted freight mark: three plain vertical crate boards beneath a sloped cap.
d.rectangle((9,9,110,110),outline=(197,190,160),width=3)
for x in (27,53,79): d.rectangle((x,48,x+15,89),fill=(228,207,158))
d.polygon([(24,45),(24,36),(96,25),(96,36)],fill=(228,207,158));store(15,im)

out=Path(__file__).resolve().parents[2]/'src/textures/building-facades.webp'
atlas.save(out, 'WEBP', quality=88, method=6)
