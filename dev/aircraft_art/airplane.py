"""Regenerate the two SF-12 player airplanes. Run with Python 3 from any directory.

Station coordinates are measured from the unchanged fuselage origin: +X starboard,
+Y up, -Z forward. Main wingspan is 7.90 m before the game's art-only scale.
"""
from pathlib import Path
from math import cos, sin, pi, sqrt
from bisect import bisect_right
from glb import Batch, materials_for, write_glb

PAINT, BELLY, GLASS, IVORY, PORT, STARBOARD, METAL = range(7)
OUTPUT = Path(__file__).resolve().parents[2] / 'public' / 'gp01'


def interpolate(stations, u):
    """Linear interpolation of a cross section at a design station."""
    i = max(0, min(len(stations)-2, bisect_right([r[0] for r in stations], u)-1))
    a, b = stations[i:i+2]
    t = (u-a[0]) / (b[0]-a[0])
    return [lo+(hi-lo)*t for lo, hi in zip(a[1:], b[1:])]


def loft(batch, stations, choose, x=0, segments=20):
    """Smooth longitudinal shell. Each station specifies z, beam, center y, height."""
    rows = []
    normals = []
    for i, (z, width, y, height) in enumerate(stations):
        prev, nxt = stations[max(0, i-1)], stations[min(i+1, len(stations)-1)]
        dz, dw, dy, dh = [v-u for u, v in zip(prev, nxt)]
        row, normal = [], []
        for j in range(segments):
            a = j*2*pi/segments
            c, s = cos(a), sin(a)
            row.append((x+width*c, y+height*s, z))
            n = (height*c*dz, width*s*dz, -width*s*(dy+dh*s)-height*dw*c*c)
            length = sqrt(sum(k*k for k in n))
            normal.append(tuple(k/length for k in n))
        rows.append(row)
        normals.append(normal)
    for i in range(len(rows)-1):
        for j in range(segments):
            k = (j+1) % segments
            m = choose(i, (j+.5)*2*pi/segments)
            for corners in (((i,j),(i,k),(i+1,k)), ((i,j),(i+1,k),(i+1,j))):
                batch.triangle(m, *(rows[r][c] for r,c in corners),
                               normals=[normals[r][c] for r,c in corners])
    for i in (0,len(rows)-1):
        z, _, y, _ = stations[i]
        for j in range(segments):
            a, b = rows[i][j], rows[i][(j+1) % segments]
            if i == 0:
                a, b = b, a
            batch.triangle(choose(max(0,i-1), 0), (x,y,z), a,b)


def powerplant(batch, sunbird):
    # Distinct annular cooling mouth, inset dark face, then spinner ahead of the blades.
    loft(batch, [(-2.87,.42,.0,.40),(-2.81,.51,0,.49),(-2.68,.54,0,.53),
                 (-2.47,.61,.01,.57),(-2.38,.62,.01,.57),(-1.64,.65,.03,.61),
                 (-1.54,.65,.03,.61)], lambda i,a: (METAL, METAL, BELLY, IVORY, PAINT, BELLY)[i])
    for j in range(12):
        a = j*pi/6
        def vane(r,theta):
            return (r*cos(theta),r*.96*sin(theta),-2.874)
        batch.quad(METAL, vane(.24,a),vane(.27,a+.08),vane(.41,a+.19),vane(.39,a+.07))
    loft(batch, [(-3.225,.035,0,.035),(-3.17,.16,0,.16),(-3.03,.27,0,.27),
                 (-2.965,.305,0,.305)], lambda i,a: IVORY if sunbird else PAINT)
    for side in (-1,1):
        # Three overlapping aft-facing exhaust shrouds per cheek.
        for j in range(3):
            z=-2.13+j*.19
            loft(batch, [(z,.04,-.20,.045),(z+.07,.085,-.18,.105),(z+.21,.091,-.14,.11)],
                 lambda i,a: METAL if sin(a)>.25 else BELLY, side*(.57+j*.018), 10)


def body(batch, sunbird):
    stations=[(-1.55,.652,.03,.606),(-.93,.676,.005,.615),(-.25,.681,-.005,.585),
              (.66,.61,0,.52),(1.13,.51,.015,.44),(1.82,.335,.08,.336),
              (2.35,.21,.11,.24),(2.70,.12,.12,.155),(2.78,.034,.13,.066)]
    def paint(i,a):
        h=sin(a)
        if h<-.47 or (i<1 and h>.72):
            return BELLY
        if -.47<=h<-.16 or (i==5 and h>-.16):
            return IVORY
        return PAINT
    loft(batch, stations, paint)
    powerplant(batch, sunbird)
    # Raised faceted greenhouse with a raked windshield, paired arches and shallow rear fairing.
    glass=[(-1.33,.31,.32,.17),(-1.20,.46,.31,.33),(-.79,.54,.30,.67),
           (-.71,.55,.30,.69),(-.09,.545,.28,.76),(-.025,.54,.28,.76),
           (.56,.48,.27,.59),(.63,.46,.27,.56),(.95,.34,.27,.34),(1.35,.19,.25,.18)]
    def canopy(i,a):
        if sin(a)<.15:
            return BELLY
        if i in (2,6):
            return IVORY
        if i in (0,4) or (sin(a)>.97 and i>2):
            return METAL
        if i==8:
            return PAINT
        return GLASS
    loft(batch, glass, canopy, segments=20)


# Span, leading edge, trailing edge, vertical reference, maximum thickness.
def main_stations(sunbird):
    if sunbird:
        return [(0,-1.02,1.28,-.14,.31),(.55,-1.02,1.26,-.14,.31),
                (.99,-.90,.99,-.14,.24),(2.90,-.63,.94,.00,.155),
                (3.54,-.48,.88,.07,.12),(3.84,-.27,.74,.10,.09),
                (3.95,-.06,.52,.115,.065)]
    return [(0,-1.02,1.29,-.14,.31),(.55,-1.02,1.27,-.14,.31),
            (1.06,-.93,.96,-.14,.24),(2.61,-.64,.84,-.02,.17),
            (3.63,-.09,.92,.13,.105),(3.95,.17,.80,.28,.068)]


def airfoil_point(rows, side, x, chord, top=True, offset=0):
    lead, trail, y, depth = interpolate(rows,x)
    # Broad flattish upper section and narrow rolled leading edge.
    section=[(0,0),(.08,.50),(.27,.70),(.74,.34),(.81,.26),(1,0)]
    lift=interpolate(section,chord)[0]
    return (side*x, y+depth*(lift if top else -.65*lift)+offset, lead+(trail-lead)*chord)


def wing(batch, rows, side, sunbird, tail=False):
    stations={r[0] for r in rows}
    if tail:
        stations.update([.98,1.11,1.33])
    else:
        stations.update([.82,1.18,2.0,2.06,2.74,2.92,3.03,3.12,3.32,3.50,3.61,3.67,3.78])
    span=sorted(stations)
    chords=[0,.08,.27,.74,.755,.81,.979,1.]
    for x0,x1 in zip(span,span[1:]):
        x=(x0+x1)*.5
        for c0,c1 in zip(chords,chords[1:]):
            quad=[(x0,c0),(x0,c1),(x1,c1),(x1,c0)]
            for top in (True,False):
                color=PAINT
                if tail:
                    if .98<x<1.11 or (not sunbird and 1.11<x<1.33): color=IVORY
                    if x>.26 and c0==.74: color=BELLY
                else:
                    if x>3.03 and x<3.50 and (sunbird or x<3.12 or x>3.32): color=IVORY
                    if x>3.67: color=BELLY
                    if c0==0: color=METAL
                    if x>.82 and c0==.74: color=BELLY
                    if 2.0<x<2.06 and c0>=.74: color=BELLY
                    if c0>=.755 and not top: color=BELLY
                    if c0>=.979: color=METAL
                points=[airfoil_point(rows,side,*s,top) for s in quad]
                if (side>0) != top: points.reverse()
                batch.quad(color,*points)
    x=rows[-1][0]
    for c0,c1 in zip(chords,chords[1:]):
        # Ends pinch to a point at the leading and trailing edges.
        points=[airfoil_point(rows,side,x,c0),airfoil_point(rows,side,x,c1),
                airfoil_point(rows,side,x,c1,False),airfoil_point(rows,side,x,c0,False)]
        points=list(dict.fromkeys(points))
        if side<0: points.reverse()
        if len(points)==3: batch.triangle(BELLY,*points)
        else: batch.quad(BELLY,*points)


def wing_marks(batch, rows, side, sunbird):
    # Geometric stencils laid over the dorsal skin. Coordinates are span and chord fraction.
    def stencil(color, poly):
        pts=[airfoil_point(rows,side,x,c,offset=.017) for x,c in poly]
        for i in range(1,len(pts)-1):
            p,q,r=pts[0],pts[i],pts[i+1]
            upward=(q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2])
            batch.triangle(color,p,*((q,r) if upward>0 else (r,q)))

    if side==-1:
        if sunbird:
            # Rising sun and outstretched pinions.
            stencil(IVORY,[(1.45,.50),(1.61,.40),(2.39,.40),(2.56,.50)])
            for x,c,dx in [(1.56,.30,.16),(1.97,.19,.04),(2.38,.30,-.16)]:
                stencil(IVORY,[(x,c),(x+dx+.10,.38),(x+dx-.07,.38)])
            stencil(BELLY,[(1.66,.55),(2.44,.55),(2.32,.61),(1.77,.61)])
        else:
            # Angular jay in descent, split feather and the silhouette of a swept crest.
            for poly in [[(1.39,.23),(2.12,.43),(1.94,.52)],[(1.44,.38),(2.08,.51),(1.96,.58)],
                         [(1.96,.58),(2.11,.39),(2.38,.34),(2.53,.38),(2.25,.44)],
                         [(2.11,.39),(2.16,.30),(2.39,.34)]]:
                stencil(IVORY,poly)
        return

    # Chamfered squared numerals give the family flight numbers a readable 01/02.
    patterns={'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],
              '2':['111','001','111','100','111']}
    # At chase scale prioritize the negative space between strokes.
    for start,number in [(1.38,'0'),(1.91,'1' if sunbird else '2')]:
        for row,bits in enumerate(patterns[number]):
            for col,bit in enumerate(bits):
                if bit=='1':
                    x=start+col*.125
                    c=.22+row*.087
                    stencil(IVORY,[(x,c),(x+.124,c),(x+.124,c+.086),(x,c+.086)])


def fins(batch, sunbird):
    def fin(x, scale, y0, rake):
        rows=[(0,.99,2.72),(.22,1.27,2.74),(.73,1.85,2.71),
              (1.02,2.09,2.67),(1.23,2.25,2.61)]
        hknots=[0,.22,.73,.82,1.02,1.23]
        def point(side,h,c):
            leading,trailing=interpolate(rows,h)
            width=.105*(1-h/1.5)*(1-.60*c)
            return (x+rake*h+side*width*scale, y0+h*scale,leading+(trailing-leading)*c)
        for side in [-1,1]:
            for h0,h1 in zip(hknots,hknots[1:]):
                for c0,c1 in zip([0,.68,.71],[.68,.71,1]):
                    m=IVORY if h0>=1.02 else BELLY if c0==.68 or h0==.73 else PAINT
                    pts=[point(side,h0,c0),point(side,h1,c0),point(side,h1,c1),point(side,h0,c1)]
                    if side<0: pts.reverse()
                    batch.quad(m,*pts)
        for h0,h1 in zip(hknots,hknots[1:]):
            for c,order in [(0,1),(1,-1)]:
                p=[point(-1,h0,c),point(-1,h1,c),point(1,h1,c),point(1,h0,c)]
                batch.quad(PAINT,*p[::order])
        batch.quad(IVORY,point(-1,1.23,0),point(-1,1.23,1),point(1,1.23,1),point(1,1.23,0))
    if sunbird:
        fin(0,1.18,.24,0)
    else:
        for s in (-1,1):
            fin(s*.87,.85,.18,s*.17)


def blades(sunbird):
    rotor=Batch()
    count=3 if sunbird else 4
    for j in range(count):
        a=j*2*pi/count+.18
        def p(r,w,d):
            return (r*cos(a)-w*sin(a),d,r*sin(a)+w*cos(a))
        sections=[(.18,-.045,.05,.03),(.51,-.075,.13,.03),(.86,-.03,.17,.02),
                  (.98,.03,.155,.013),(1.05,.085,.145,.007)]
        for i,(s,t) in enumerate(zip(sections,sections[1:])):
            def section(q):
                r,l,h,d=q
                return [p(r,l,-d),p(r,h,0),p(r,h,d),p(r,l,0)]
            aa,bb=section(s),section(t)
            for k in range(4):
                rotor.quad(IVORY if i==3 else METAL if i==0 else BELLY,
                           aa[k],aa[(k+1)%4],bb[(k+1)%4],bb[k])
        rotor.quad(IVORY,*section(sections[-1]))
    return rotor


def generate(pilot):
    sunbird=pilot=='niko'
    airframe=Batch()
    body(airframe,sunbird)
    rows=main_stations(sunbird)
    tail=[(0,1.43,2.74,.17,.105),(.70,1.66,2.74,.195,.09),
          (1.35,1.98,2.69,.225,.065),(1.55,2.13,2.62,.24,.055)]
    for side in (-1,1):
        wing(airframe,rows,side,sunbird)
        wing_marks(airframe,rows,side,sunbird)
        wing(airframe,tail,side,sunbird,tail=True)
        lead,trail,height,_=interpolate(rows,3.87)
        z=lead+(trail-lead)*.34
        loft(airframe,[(z-.10,.022,height+.028,.025),(z-.06,.061,height+.031,.056),
                      (z+.04,.061,height+.031,.056),(z+.09,.019,height+.028,.023)],
             lambda i,a: PORT if side<0 else STARBOARD,side*3.875,8)
    fins(airframe,sunbird)
    write_glb(OUTPUT/f'airplane-{pilot}.glb', 'airplane-'+pilot.title(), materials_for(pilot,'airplane'), [
        ('SF-12 '+('Sunbird 01' if sunbird else 'Bluejay 02'), airframe, {}),
        ('propeller',blades(sunbird),dict(translation=[0,0,-2.950000047683716],
                                         rotation=[sqrt(.5),0,0,sqrt(.5)]))
    ])


if __name__=='__main__':
    for pilot in ('niko','kyrie'):
        generate(pilot)
