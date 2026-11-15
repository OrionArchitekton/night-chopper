"""Rebuild the two rescue helicopters. Run with python3 dev/aircraft_art/helicopter.py."""
from copy import deepcopy
from math import cos, hypot, pi, sin, sqrt, tau
from pathlib import Path

from glb import Batch, materials_for, write_glb


PAINT, GRAPHITE, GLASS, IVORY, ALLOY, RED, GREEN, AMBER = range(8)
SKY, ENAMEL, GLINT = range(8, 11)
OUT = Path(__file__).resolve().parents[2] / 'public' / 'gp01'


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def unit(v):
    length = hypot(*v)
    return tuple(x/length for x in v)


def polygon(batch, material, points):
    """Convex, CCW face with flat shading."""
    for i in range(1, len(points)-1):
        batch.triangle(material, points[0], points[i], points[i+1])


def shell(batch, a, b, material):
    """Two equally sampled sections, CCW viewed from the positive station axis."""
    for i in range(len(a)):
        j = (i+1) % len(a)
        batch.quad(material, a[i], a[j], b[j], b[i])


def spar(batch, a, b, radius, material, end_radius=None, count=8):
    axis = unit(tuple(end-start for start, end in zip(a,b)))
    tangent = unit(cross((0,1,0) if abs(axis[1]) < .9 else (1,0,0), axis))
    bitangent = cross(axis, tangent)

    def section(p, r):
        return [tuple(p[k]+r*(cos(t*tau/count)*tangent[k]+sin(t*tau/count)*bitangent[k])
                      for k in range(3)) for t in range(count)]
    near, far = section(a, radius), section(b, radius if end_radius is None else end_radius)
    shell(batch, near, far, material)
    polygon(batch, material, near[::-1])
    polygon(batch, material, far)


# Longitudinal sections (z, breadth, keel, crown). A broad upright cabin on the utility
# machine; a narrow, deeper bubble and a pinched waist on the fenestron scout.
UTILITY = [
    (-2.22, .05, -.21, -.11), (-2.05, .54, -.44, .12),
    (-1.65, .93, -.59, .52), (-.95, 1.07, -.66, .85),
    (-.48, 1.10, -.67, .90), (.64, 1.10, -.65, .86),
    (1.13, .96, -.54, .75), (1.58, .61, -.29, .58), (1.88, .34, -.08, .48),
]
SCOUT = [
    (-2.22, .04, -.20, -.11), (-2.05, .46, -.46, .15),
    (-1.64, .81, -.60, .54), (-.93, .97, -.67, .89),
    (-.50, 1.00, -.63, .94), (.25, .98, -.58, .87),
    (.88, .83, -.49, .71), (1.48, .48, -.24, .50), (1.82, .26, -.03, .45),
]


class Cabin:
    """Closed shell with separate, continuous flight-deck panes and curved coach lines."""
    def __init__(self, batch, niko):
        self.batch = batch
        self.stations = UTILITY if niko else SCOUT
        self.exponent = .73 if niko else .95

    def sample(self, z, angle, side):
        end = len(self.stations)-1
        index = next((i for i in range(end) if z <= self.stations[i+1][0]), end-1)
        a, b = self.stations[index:index+2]
        prev = self.stations[max(0,index-1)]
        following = self.stations[min(end,index+2)]
        width = b[0]-a[0]
        f = min(1, max(0, (z-a[0])/width))
        # Hermite slopes follow the neighboring stations, including the nose knuckle.
        def cubic(k):
            slope0 = width * (b[k]-prev[k])/(b[0]-prev[0])
            slope1 = width * (following[k]-a[k])/(following[0]-a[0])
            return ((2*f**3-3*f**2+1)*a[k] + (f**3-2*f**2+f)*slope0
                    + (-2*f**3+3*f**2)*b[k] + (f**3-f**2)*slope1)
        w, low, high = (cubic(k) for k in (1,2,3))
        t = (angle-.5)*pi
        sn, cs = sin(t), max(0, cos(t))
        x = w*cs**self.exponent if abs(t) < pi/2-1e-8 else 0
        y = (high+low)/2 + (high-low)/2 * (1 if sn >= 0 else -1)*abs(sn)**self.exponent
        return (side*x, y, z)

    def vertex(self, z, t, side, lift):
        p = self.sample(z,t,side)
        def delta(a,b):
            return tuple(av-bv for av,bv in zip(a,b))
        along = delta(self.sample(z+.002,t,side), self.sample(z-.002,t,side))
        around = delta(self.sample(z,min(1,t+.002),side), self.sample(z,max(0,t-.002),side))
        n = unit(tuple(side*x for x in cross(around, along)))
        return tuple(x+lift*y for x,y in zip(p,n)), n

    def patch(self, side, z0, z1, t0, t1, material, lift=0, slices=1, levels=1):
        """Swept quadrilateral. End heights may vary for slash livery and reflected horizons."""
        if not isinstance(t0, tuple):
            t0 = (t0,t0)
        if not isinstance(t1, tuple):
            t1 = (t1,t1)
        rings = []
        for i in range(slices+1):
            u = i/slices
            lower = t0[0]+(t0[1]-t0[0])*u
            upper = t1[0]+(t1[1]-t1[0])*u
            rings.append([self.vertex(z0+(z1-z0)*u,lower+(upper-lower)*j/levels,side,lift)
                          for j in range(levels+1)])
        for i in range(slices):
            for j in range(levels):
                corners=[rings[i][j],rings[i][j+1],rings[i+1][j+1],rings[i+1][j]]
                for tri in ((0,1,2),(0,2,3)):
                    inds = tri if side>0 else tri[::-1]
                    verts, normals = zip(*(corners[k] for k in inds))
                    self.batch.triangle(material,*verts,normals=normals)

    def skin(self, niko):
        # All the glass replaces the skin. There is no transparent overlapping shell or
        # coplanar windshield. Three shades describe the dark interior, sky, and horizon.
        nose, end = self.stations[0][0], self.stations[-1][0]
        front = (-2.06, -.53 if niko else -.49)
        side_window = (front[1]+.085, .60 if niko else .42)
        rear = (side_window[1]+.11, 1.05 if niko else .90)
        inside = [front, side_window, rear]
        z_breaks = sorted({nose, end, *(s[0] for s in self.stations), *(z for p in inside for z in p)})
        sill = .515 if niko else .495
        # Both sides meet an actual enamel center post at the top of the bubble.
        levels = [0,.15,.30,.365,sill,.655,.715,.77,.824,.915,.979,1.]
        for side in (-1,1):
            for a,b in zip(z_breaks,z_breaks[1:]):
                z=(a+b)/2
                pane=next((i for i,(lo,hi) in enumerate(inside) if lo<=z<=hi),None)
                top = (.979, .824, .77)[pane] if pane is not None else 0
                for lo,hi in zip(levels,levels[1:]):
                    t=(lo+hi)/2
                    material = GRAPHITE if t<.15 else (ENAMEL if t<.30 else PAINT)
                    if pane is not None and sill<t<top:
                        material=GLASS if t<.655 else SKY if t<.915 else GLINT
                    elif pane == 0 and t>=.979:
                        material=GRAPHITE
                    elif front[1]<z<side_window[0] and t>sill:
                        material=GRAPHITE
                    self.patch(side,a,b,lo,hi,material,slices=max(1,round((b-a)/.22)))
            # A fine raised rubber gasket and a metal drip rail cast separate highlights.
            for index,(a,b) in enumerate(inside):
                top=(.979,.824,.77)[index]
                for lower,upper in [(sill,sill+.017),(top-.019,top)]:
                    self.patch(side,a,b,lower,upper,GRAPHITE,.009,8)
                self.patch(side,a+.025,b-.035,top-.032,top-.021,ALLOY,.013,7)
                self.patch(side,a,a+.036,sill,top,GRAPHITE,.009,1,5)
                self.patch(side,b-.033,b,sill,top,GRAPHITE,.009,1,5)
                # Slanted two-tone horizon across front glass. Its single highlight keeps
                # the canopy readable when all of the cockpit fits in a few screen pixels.
                if index==0:
                    self.patch(side,a+.10,b-.08,(.68,.72),(.765,.756),GLINT,.013,9,2)
            # Continuous shoulder stripe and a dogleg at the aft door.
            self.patch(side,nose+.12,-.54,(.36,.42),(.425,.484),IVORY,.012,8)
            self.patch(side,-.54,side_window[1],.42,.484,IVORY,.012,6)
            self.patch(side,side_window[1],1.33,(.42,.525),(.484,.64),IVORY,.011,6)
            self.patch(side,1.33,end-.06,(.525,.50),(.64,.55),IVORY,.011,4)
            self.patch(side,.22,.48,.455,.495,GRAPHITE,.020,3)
            self.patch(side,side_window[1]+.035,side_window[1]+.063,.30,.514,GRAPHITE,.010,1,4)
            self.patch(side,.94,1.31,(.715,.67),(.762,.75),ENAMEL,.012,4)
        for z in (nose,end):
            ring = [self.sample(z,k/16,1) for k in range(17)]
            ring += [self.sample(z,k/16,-1) for k in range(15,0,-1)]
            polygon(self.batch,PAINT,ring[::-1] if z==nose else ring)


def nacelle(batch, sections, colors, caps, count=16):
    """Smooth across the circumference while retaining crisp axial shoulder rings."""
    rings = [[(x+rx*cos(i*tau/count), y+ry*sin(i*tau/count), z) for i in range(count)]
             for z,x,y,rx,ry in sections]
    for k, (a,b) in enumerate(zip(rings,rings[1:])):
        normals = []
        for i in range(count):
            width = tuple(a[(i+1)%count][c]-a[(i-1)%count][c] for c in range(3))
            length = tuple(b[i][c]-a[i][c] for c in range(3))
            normals.append(unit(cross(width,length)))
        for i in range(count):
            j=(i+1)%count
            batch.triangle(colors[k],a[i],a[j],b[j],normals=(normals[i],normals[j],normals[j]))
            batch.triangle(colors[k],a[i],b[j],b[i],normals=(normals[i],normals[j],normals[i]))
    polygon(batch,caps[0],rings[0][::-1])
    polygon(batch,caps[1],rings[-1])


def skids(batch, niko):
    for side in (-1,1):
        x=(1.28 if niko else 1.09)*side
        rail=[(x*.89,-.78,-1.65),(x*.96,-.99,-1.42),(x,-1.07,-1.12),
              (x,-1.07,1.14),(x*.98,-.99,1.43)]
        for i,(a,b) in enumerate(zip(rail,rail[1:])):
            spar(batch,a,b,.075,GRAPHITE if i==2 else ALLOY)
        for z in (-.84,.76):
            spar(batch,(side*.66,-.39,z-.12),(x,-1.02,z+.18),.073,ALLOY)
            spar(batch,(x,-1.07,z+.01),(x,-1.07,z+.30),.090,IVORY)
        # Utility float fairings have a broad amber shoulder and contrasting band;
        # the scout keeps the skid runner and cabin completely separate in silhouette.
        if niko:
            nacelle(batch,[(-1.25,side*1.01,-.34,.065,.08),
                           (-.93,side*1.045,-.31,.235,.19),
                           (-.76,side*1.055,-.30,.26,.20),
                           (-.58,side*1.055,-.30,.26,.20),
                           (.77,side*1.055,-.29,.265,.21),
                           (.92,side*1.05,-.28,.24,.19),
                           (1.18,side*1.00,-.25,.10,.12)],
                    [ENAMEL,PAINT,IVORY,PAINT,ENAMEL,PAINT], (ENAMEL,ENAMEL),12)
        x = side*(1.22 if niko else .91)
        spar(batch,(x-.04*side,-.02,.72),(x+.055*side,-.02,.72),.085,RED if side<0 else GREEN)
    # A forward-facing landing light on a gimballed chin housing.
    nacelle(batch,[(-1.95,.32,-.48,.125,.115),(-1.91,.32,-.48,.18,.16),
                   (-1.73,.32,-.48,.19,.16),(-1.63,.30,-.41,.13,.10)],
            [ALLOY,GRAPHITE,ENAMEL],(AMBER,GRAPHITE),12)


def engines(batch, niko):
    if niko:
        # Paired rescue turbines, flared lips, inset inlet/exhaust faces and an ivory
        # thermal collar perpendicular to the thrust axis. Visible from above and aft.
        for side in (-1,1):
            x=side*.47
            sections=[(-.60,x,.82,.225,.15),(-.53,x,.85,.31,.23),(-.42,x,.86,.32,.24),
                      (-.28,x,.87,.34,.255),(.46,x,.85,.335,.25),
                      (.64,x,.85,.30,.218),(.84,x,.83,.245,.18),
                      (1.08,x,.85,.227,.16),(1.11,x,.85,.176,.115),
                      (1.04,x,.85,.162,.10)]
            nacelle(batch,sections,[ALLOY,ENAMEL,IVORY,PAINT,ENAMEL,GRAPHITE,ALLOY,ALLOY,GRAPHITE],
                    (GRAPHITE,GRAPHITE))
            for offset in (-.105,0,.105):
                spar(batch,(x+offset,.71,-.604),(x+offset,.93,-.604),.018,ALLOY,count=5)
    else:
        # Single teardrop transmission cowl with a dark dorsal intake and a bifurcated
        # exhaust. The sculpted center spine and voids replace the paired utility pods.
        nacelle(batch,[(-.66,0,.84,.18,.10),(-.40,0,.89,.38,.16),
                       (-.23,0,.92,.42,.20),(.52,0,.85,.41,.24),
                       (.88,0,.75,.30,.20),(1.32,0,.62,.12,.12)],
                [ENAMEL,IVORY,ENAMEL,PAINT,PAINT],(GRAPHITE,ENAMEL))
        for side in (-1,1):
            nacelle(batch,[(.31,.32*side,.82,.14,.12),(.57,.39*side,.84,.16,.14),
                           (.84,.43*side,.84,.155,.13),(.86,.43*side,.84,.11,.088),
                           (.78,.42*side,.84,.105,.08)],
                    [ENAMEL,ALLOY,ALLOY,GRAPHITE],(ENAMEL,GRAPHITE),12)
    # Fixed mast, stationary swashplate collar and pitch links. Only the rotor yokes spin.
    spar(batch,(0,.92,.10),(0,1.18,.10),.245,GRAPHITE,.18,12)
    spar(batch,(0,1.15,.10),(0,1.431,.10),.108,ALLOY,count=10)
    spar(batch,(0,1.25,.10),(0,1.30,.10),.19,ENAMEL,count=12)


def solid_fin(batch, outline, x, thickness, color):
    """A convex extruded silhouette in the (z,y) plane."""
    a=[(x-thickness/2,y,z) for z,y in outline]
    b=[(x+thickness/2,y,z) for z,y in outline]
    shell(batch,a,b,color)
    polygon(batch,color,a[::-1])
    polygon(batch,color,b)


def tailplane(batch, side, niko):
    # A squared utility stabilizer and a swept scout stabilizer with canted tip fins.
    sections = ([(.06,2.74,3.52,.43),(.97,2.86,3.50,.46),(1.31,2.91,3.46,.48)]
                if niko else [(.06,2.71,3.30,.47),(.88,3.14,3.61,.62),(1.32,3.42,3.72,.74)])
    rings=[]
    for x,front,back,h in sections:
        rings.append([(side*x,h,front),(side*x,h+.08,front+.13),
                      (side*x,h+.035,back),(side*x,h-.028,back-.04)])
    for j,(a,b) in enumerate(zip(rings,rings[1:])):
        for k in range(4):
            n=(k+1)%4
            color = IVORY if j==1 and niko else ENAMEL if j==1 or k==3 else PAINT
            quad=[a[k],a[n],b[n],b[k]]
            batch.quad(color,*(quad if side>0 else quad[::-1]))
    polygon(batch,ENAMEL,rings[-1] if side>0 else rings[-1][::-1])
    if not niko:
        x=side*1.31
        solid_fin(batch,[(3.40,.74),(3.63,1.07),(3.77,1.08),(3.72,.71)],x,.06,IVORY)


def tail(batch, niko):
    nacelle(batch,[(1.33,0,.22,.57,.38),(1.75,0,.27,.38,.29),
                   (2.52,0,.36,.255,.225),(3.22,0,.45,.165,.17),
                   (3.35,0,.46,.16,.16),(3.60,0,.48,.145,.145),
                   (3.73,0,.49,.14,.138),(4.34 if niko else 3.90,0,.54,.10,.10)],
            [PAINT,PAINT,PAINT,IVORY,ENAMEL,IVORY,PAINT],(PAINT,ENAMEL),12)
    for side in (-1,1):
        tailplane(batch,side,niko)
    if niko:
        # Tall, stepped rescue fin leaves the mechanical counter-rotor in clear air.
        solid_fin(batch,[(3.33,.42),(3.91,1.44),(4.47,1.53),(4.61,.50),(4.45,.21)],0,.17,PAINT)
        solid_fin(batch,[(3.91,1.44),(4.13,1.79),(4.49,1.81),(4.47,1.53)],0,.17,IVORY)
        for side in (-1,1):
            points=[(side*.087,y,z) for z,y in [(3.79,.88),(3.95,1.18),(4.48,1.26),(4.51,1.01)]]
            polygon(batch,ENAMEL,points if side>0 else points[::-1])
        spar(batch,(0,.55,4.28),(.26,.55,4.28),.11,ALLOY)
    else:
        # Genuine open fenestron: four annular rings form the shroud. The original
        # X-offset pivot lies inside its tunnel. There is no backing disk over the fan.
        rings=[]
        for x,r in [(-.19,.50),(-.19,.376),(.32,.376),(.32,.50)]:
            # Fair the aft half of the outside lip into a teardrop. The inner tunnel
            # stays circular; the trailing edge reaches the original tail-rotor station.
            ring=[]
            for i in range(32):
                angle=i*tau/32
                aft=.0799165368080139*max(0,cos(angle))**2 if r==.50 else 0
                ring.append((x,.55+r*sin(angle),4.28+r*cos(angle)+aft))
            rings.append(ring)
        for k in range(4):
            a,b=rings[k],rings[(k+1)%4]
            for i in range(32):
                j=(i+1)%32
                material=GRAPHITE if k==1 else IVORY if k in (0,2) else PAINT
                batch.quad(material,a[i],a[j],b[j],b[i])
        solid_fin(batch,[(3.56,.47),(3.88,.97),(4.10,1.19),(4.47,1.03),(4.27,1.02),(3.82,.65)],
                  0,.16,PAINT)
        solid_fin(batch,[(3.89,.98),(4.29,1.65),(4.70,1.84),(4.63,1.45),(4.47,1.01)],
                  0,.16,ENAMEL)
        solid_fin(batch,[(4.12,1.37),(4.29,1.65),(4.70,1.84),(4.67,1.62)],
                  0,.165,PAINT)
        for i in range(3):
            t=i*tau/3+.23
            spar(batch,(-.15,.55,4.28),(-.15,.55+.377*cos(t),4.28+.377*sin(t)),
                 .031,GRAPHITE,.020,6)
        spar(batch,(-.16,.55,4.28),(.26,.55,4.28),.08,ALLOY)


def rotor(niko, small=False):
    """Swept airfoils and high-contrast outer thirds stay visible as the host spins the hub."""
    batch=Batch()
    count= (3 if niko else 7) if small else 4
    if small:
        radius=.65 if niko else .353
        # The utility fan retains the NC-21 trailing-tip chord and full swept span.
        tip_half_width=(.075 + .034/radius) if niko else .105
        sections=[(.10,.033,0),(.34,.107,-.025),(.72,.12,.003),(1,tip_half_width,.075)]
    else:
        radius=3.34
        sections=[(.055,.030,0),(.15,.036,0),(.22,.061,-.014),
                  (.67,.060,-.018),(.72,.059,-.010),(.81,.058,.000),
                  (.95,.056,.030 if niko else .070),(1.0,.031,.068 if niko else .121)]
    for blade in range(count):
        theta=blade*tau/count
        def span(span_fraction,chord,height):
            r = radius*span_fraction
            return (r*cos(theta)+chord*sin(theta),height,-r*sin(theta)+chord*cos(theta))
        def ring(section):
            r,c,sweep = section
            c *= radius
            sweep *= radius
            return [span(r,sweep-c,0),span(r,sweep-c*.50,.025 if not small else .012),
                    span(r,sweep+c,0),span(r,sweep-c*.3,-.025 if not small else -.010)]
        for k,(a,b) in enumerate(zip(sections,sections[1:])):
            near,far=ring(a),ring(b)
            if small:
                color=GRAPHITE if k<2 else IVORY
            else:
                color=[ALLOY,GRAPHITE,GRAPHITE,IVORY,GRAPHITE,PAINT,IVORY][k]
            shell(batch,near,far,color)
            if k==len(sections)-2:
                polygon(batch,color,far)
    spar(batch,(0,-.052,0),(0,.057,0),.085 if small else .21,ALLOY,count=12)
    return batch


def finishes(niko):
    mats=materials_for('niko' if niko else 'kyrie','helicopter')
    def tint(template, name, color, roughness, metal):
        m=deepcopy(template)
        m['name']=name
        rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
        rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
        m['pbrMetallicRoughness'].update(baseColorFactor=rgb+[1],roughnessFactor=roughness,metallicFactor=metal)
        return m
    mats[PAINT]=tint(mats[PAINT],'Sunbird marigold' if niko else 'Bluejay cyan',
                     'EC972B' if niko else '19C3CF',.34,.25)
    mats[GRAPHITE]=tint(mats[GRAPHITE],'Sliding door and carbon frames','19282E',.41,.29)
    mats[GLASS]=tint(mats[GLASS],'Smoked cockpit glass','0F3B4A',.12,.42)
    mats[IVORY]=tint(mats[IVORY],'Rescue ivory','F4E5C8' if niko else 'DCEFEA',.38,.16)
    mats.append(tint(mats[GLASS],'Glass reflecting overcast sky','356D80',.12,.33))
    mats.append(tint(mats[PAINT],'Sunbird oxide' if niko else 'Bluejay ink',
                     '93441E' if niko else '184563',.40,.25))
    mats.append(tint(mats[GLASS],'Glass reflecting the horizon','79A9B3',.12,.32))
    return mats


def build(pilot):
    niko=pilot=='niko'
    body=Batch()
    Cabin(body,niko).skin(niko)
    skids(body,niko)
    engines(body,niko)
    tail(body,niko)
    parts=[('rescue-airframe',body,{}),
           ('main-rotor',rotor(niko),dict(translation=[0,1.47,.10])),
           ('tail-rotor',rotor(niko,small=True),
            dict(translation=[.26,.55,4.28],rotation=[0,0,sqrt(.5),sqrt(.5)]))]
    write_glb(OUT/f'helicopter-{pilot}.glb',f'helicopter-{pilot.capitalize()}',
              finishes(niko),parts)


if __name__=='__main__':
    for pilot in ('niko','kyrie'):
        build(pilot)
