"""Rebuild the two rescue helicopters. Run with python3 dev/aircraft_art/helicopter.py."""
from copy import deepcopy
from math import cos, hypot, sin, sqrt, tau
from pathlib import Path

from glb import Batch, materials_for, write_glb


PAINT, GRAPHITE, GLASS, IVORY, ALLOY, RED, GREEN, AMBER = range(8)
SKY_GLASS = 8
OUT = Path(__file__).resolve().parents[2] / 'public' / 'gp01'


def mix(a, b, t):
    return tuple(x + (y-x)*t for x, y in zip(a, b))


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


def loft(batch, sections, colors, caps, n=12):
    """Z, X/Y center, half-width and height of circular/elliptical nacelle stations."""
    rings = [[(x+rx*cos(t*tau/n), y+ry*sin(t*tau/n), z) for t in range(n)]
             for z, x, y, rx, ry in sections]
    for index in range(len(rings)-1):
        shell(batch, rings[index], rings[index+1], colors[index])
    polygon(batch, caps[0], rings[0][::-1])
    polygon(batch, caps[1], rings[-1])


# Each station carries a keel, lower chine, waist, window sill, upper post, brow and crown.
# Glazing uses the same shell as the paint so daylight never leaks around the windshield.
STATIONS = [
    (-2.22, .35, -.31, .00), (-1.92, .78, -.49, .32),
    (-.94, 1.08, -.64, .83), (-.52, 1.13, -.67, .90),
    (.51, 1.13, -.67, .89), (.98, 1.00, -.56, .76),
    (1.54, .58, -.28, .53), (1.74, .33, -.12, .49),
]
PROFILE = [(0,0), (.72,.06), (.97,.25), (1,.41), (.93,.80), (.71,.96), (0,1)]


def sample_panel(index, level, side, u, v, lift=0):
    def at(station):
        z, w, base, roof = station
        def point(layer):
            x, h = PROFILE[layer]
            return (side*w*x, base+(roof-base)*h, z)
        return mix(point(level), point(level+1), v)
    x, y, z = mix(at(STATIONS[index]), at(STATIONS[index+1]), u)
    return x + side*lift, y+lift*.1, z


def cabin(batch, niko):
    for side in (1,-1):
        def patch(index, level, coords, material, lift=0):
            p = [sample_panel(index,level,side,u,v,lift) for u,v in coords]
            polygon(batch,material,p if side>0 else p[::-1])
        # Order follows the shell outward, increasing section height then longitudinal station.
        rectangle = [(0,0),(0,1),(1,1),(1,0)]
        for i in range(len(STATIONS)-1):
            for k in range(len(PROFILE)-1):
                pane = (i in (1,2,3) and k in (3,4)) or (i == 1 and k == 5)
                if pane:
                    bevel = .06 if k == 3 else .035
                    # Shared perimeter positions and inset glass form thin structural pillars.
                    inner = [(bevel,.04), (bevel,.95), (.96,.95), (.96,.04)]
                    patch(i,k,inner,SKY_GLASS if i == 1 and k == 5 else GLASS)
                    # A broad cool reflection across the brow keeps the glass readable
                    # under Harbor Lights' night lighting, including Performance mode.
                    if k == 4:
                        patch(i,k,[(.13,.70),(.13,.88),(.80,.89),(.56,.78)],SKY_GLASS,.006)
                    for j in range(4):
                        nxt = (j+1)%4
                        patch(i,k,[rectangle[j],rectangle[nxt],inner[nxt],inner[j]],
                              GRAPHITE if j in (1,3) else PAINT)
                else:
                    patch(i,k,rectangle,GRAPHITE if k<2 else PAINT)
        # Ivory belt grows toward the nose, spanning the cabin doors just below the glass.
        for i in (0,1,2,3,4,5):
            patch(i,2,[(0,.61),(0,.91),(1,.91),(1,.61)],IVORY,.007)
        # Door closure and a dark recessed handle.
        patch(3,2,[(.965,.04),(.965,.55),(.987,.55),(.987,.04)],GRAPHITE,.007)
        patch(3,2,[(.72,.33),(.74,.46),(.94,.46),(.92,.33)],GRAPHITE,.011)
        # Sunbird's rising bars / Bluejay's folded chevrons on the aft service panels.
        bars = [[(.09,.14),(.12,.34),(.82,.83),(.75,.59)]]
        if not niko:
            bars.append([(.12,.44),(.15,.63),(.67,.98),(.72,.86)])
        for b in bars:
            patch(4,3,b,IVORY,.009)
    for i in (0,len(STATIONS)-1):
        def edge(side,k):
            z,w,base,roof = STATIONS[i]
            x,h=PROFILE[k]
            return (x*w*side,base+h*(roof-base),z)
        outline = [edge(1,k) for k in range(len(PROFILE))]
        outline += [edge(-1,k) for k in range(len(PROFILE)-2,0,-1)]
        polygon(batch, PAINT, outline[::-1] if i==0 else outline)


def skids_and_rescue_gear(batch):
    for side in (-1,1):
        x=1.28*side
        rail=[(x*.93,-.77,-1.67),(x,-1.04,-1.38),(x,-1.07,-1.04),
              (x,-1.07,1.22),(x,-.98,1.47)]
        for i in range(len(rail)-1):
            spar(batch,rail[i],rail[i+1],.08,ALLOY if i in (0,3) else GRAPHITE)
        for z in (-.76,.78):
            spar(batch,(side*.75,-.44,z-.10),(x,-1.02,z+.14),.076,ALLOY)
            spar(batch,(x,-1.069,z+.02),(x,-1.069,z+.29),.091,IVORY)
        # Front and rear equipment on the chin and cabin.
        spar(batch,(side*.99,.04,.67),(side*1.15,.04,.67),.099,
             RED if side<0 else GREEN)
    spar(batch,(.31,-.42,-1.50),(.32,-.52,-1.72),.20,GRAPHITE)
    spar(batch,(.32,-.52,-1.72),(.33,-.53,-1.76),.14,AMBER)
    spar(batch,(1.01,.19,.2),(1.32,.19,.2),.17,ALLOY)
    spar(batch,(1.32,.19,.2),(1.32,-.08,.2),.042,GRAPHITE)


def engine_deck(batch):
    for side in (-1,1):
        x=side*.43
        # Flared forward intake lips, tapered turbine nacelles and hollow aft-facing exhausts.
        loft(batch,[
            (-.47,x,.78,.24,.17),(-.4,x,.81,.31,.20),(-.19,x,.84,.33,.24),
            (.53,x,.83,.35,.25),(.80,x,.79,.27,.19),(.91,x,.78,.22,.16),
        ],[ALLOY,PAINT,PAINT,PAINT,GRAPHITE],(GRAPHITE,GRAPHITE))
        loft(batch,[(.85,x,.78,.205,.144),(1.08,x,.81,.227,.158),
                    (1.09,x,.81,.167,.106),(1.03,x,.807,.15,.092)],
             [ALLOY,ALLOY,GRAPHITE],(GRAPHITE,GRAPHITE))
        # Directional slats at the forward face of the intake.
        for offset in (-.11,0,.11):
            spar(batch,(x+offset,.67,-.472),(x+offset,.89,-.472),.014,ALLOY,count=5)
    spar(batch,(0,.83,.1),(0,1.10,.1),.29,GRAPHITE,.21,12)
    spar(batch,(0,1.06,.1),(0,1.41,.1),.113,ALLOY,count=10)
    spar(batch,(0,1.23,.1),(0,1.29,.1),.165,GRAPHITE,count=10)


def tail(batch, niko):
    # Deep blended root and an upswept, narrowing rear spar.
    loft(batch,[(1.21,0,.22,.54,.42),(1.68,0,.25,.36,.29),
                (2.52,0,.35,.23,.23),(3.59,0,.47,.15,.15),(4.45,0,.55,.115,.12)],
         [PAINT,PAINT,PAINT,PAINT],(GRAPHITE,PAINT),n=8)

    def fin(points, color):
        # Polygon in (z,y); +X outward. Translate decals purely along X.
        a=[(-.071,y,z) for z,y in points]
        b=[(.071,y,z) for z,y in points]
        shell(batch,a,b,color)
        polygon(batch,color,a[::-1])
        polygon(batch,color,b)

    fin([(3.41,.45),(4.05,1.52),(4.54,1.50),(4.61,.47),(4.45,.29)],PAINT)
    if niko:
        fin([(4.05,1.52),(4.22,1.79),(4.60,1.81),(4.54,1.50)],IVORY)
    else:
        fin([(4.05,1.52),(4.39,1.84),(4.78,1.82),(4.54,1.50)],IVORY)

    # Tailplane carries the pilot code across the top, directly under the chase camera.
    for side in (-1,1):
        def face(coords, y, material):
            points=[(x*side,y,z) for x,z in coords]
            polygon(batch,material,points[::-1] if side>0 else points)
        profile=[(.07,3.05),(1.15,3.30),(1.27,3.44),(1.19,3.78),(.07,3.55)]
        top=[(x*side,.55,z) for x,z in profile]
        bottom=[(x*side,.45,z+.04) for x,z in profile]
        if side<0:
            top.reverse()
            bottom.reverse()
        polygon(batch,PAINT,top[::-1])
        polygon(batch,GRAPHITE,bottom)
        shell(batch,top,bottom,PAINT)
        marks=[(.84,1.04)] if niko else [(.66,.79),(.97,1.10)]
        for start,end in marks:
            def top_z(x): return 3.05+(x-.07)*.25/1.08
            face([(start,top_z(start)),(end,top_z(end)),(end-.08,top_z(end)+.44),
                  (start-.08,top_z(start)+.44)],.556,IVORY)
        # Large squad digits, set on the fin with a simple seven-stroke stencil.
        strokes=['abcedf','bc' if niko else 'abged']
        paths={'a':((.2,.92),(.8,.92)), 'b':((.85,.87),(.85,.54)),
               'c':((.85,.45),(.85,.10)), 'd':((.2,.07),(.8,.07)),
               'e':((.15,.45),(.15,.10)), 'f':((.15,.87),(.15,.54)),
               'g':((.2,.50),(.8,.50))}
        for digit,segments in enumerate(strokes):
            for key in segments:
                (x1,y1),(x2,y2)=paths[key]
                u=(x2-x1)*.21
                v=(y2-y1)*.32
                l=hypot(u,v)
                ox,oy=-v/l*.015,u/l*.015
                points=[]
                for xx,yy,sign in [(x1,y1,1),(x2,y2,1),(x2,y2,-1),(x1,y1,-1)]:
                    offset=(digit+xx)*.21+.015*digit+ox*sign
                    z=4.52-offset if side>0 else 4.09+offset
                    points.append((side*.075,1.09+yy*.32+oy*sign,z))
                # Digit direction reverses on port to keep each pair readable from outside.
                normal=cross(tuple(points[1][i]-points[0][i] for i in range(3)),
                             tuple(points[2][i]-points[0][i] for i in range(3)))
                polygon(batch,GRAPHITE,points if normal[0]*side>0 else points[::-1])

    spar(batch,(0,.55,4.28),(.26,.55,4.28),.105,ALLOY)


def rotor(blades, radius, niko, small=False):
    """Each blade has a tapered root, swept tip, topcoat and a contrasting tip band."""
    batch=Batch()
    spar(batch,(0,-.065,0),(0,.052,0),.105 if small else .23,ALLOY,count=10)
    for i in range(blades):
        theta=i*tau/blades
        def vertex(r, chord, y):
            return (r*cos(theta)+chord*sin(theta),y,-r*sin(theta)+chord*cos(theta))
        if small:
            stations=[(.10,.035,0),(.21,.072,-.02),(.46,.076,0),(radius,.064,.03)]
            thickness=.027
        else:
            stations=[(.18,.07,0),(.43,.075,0),(.71,.15,-.03),(2.42,.155,-.04),
                      (2.69,.15,-.03),(2.86,.15,-.025),(3.03,.145,-.01),(radius,.09,.13)]
            thickness=.048
        for k in range(len(stations)-1):
            a,b=stations[k:k+2]
            def ring(st):
                r,w,c=st
                return [vertex(r,c-w,thickness*.5),vertex(r,c+w,thickness*.5),
                        vertex(r,c+w,-thickness*.5),vertex(r,c-w,-thickness*.5)]
            near,far=ring(a),ring(b)
            if small:
                material=IVORY if k==2 else GRAPHITE
            else:
                material=ALLOY if k<2 else IVORY if (k==6 or (not niko and k==4)) else GRAPHITE
            shell(batch,near,far,material)
            if k==0:
                polygon(batch,material,near[::-1])
            if k==len(stations)-2:
                polygon(batch,material,far)
    return batch


def build(pilot):
    niko = pilot == 'niko'
    body=Batch()
    cabin(body,niko)
    skids_and_rescue_gear(body)
    engine_deck(body)
    tail(body,niko)
    parts=[('rescue-airframe',body,{}),
           ('main-rotor',rotor(4,3.34,niko),dict(translation=[0,1.47,.10])),
           ('tail-rotor',rotor(3,.65,niko,small=True),
            dict(translation=[.26,.55,4.28],rotation=[0,0,sqrt(.5),sqrt(.5)]))]
    materials = materials_for(pilot,'helicopter')
    reflection = deepcopy(materials[GLASS])
    reflection['name'] = 'cockpit-glass-sky'
    reflection['pbrMetallicRoughness']['baseColorFactor'] = [.14,.38,.46,1]
    reflection['emissiveFactor'] = [.009,.025,.031]
    materials.append(reflection)
    write_glb(OUT/f'helicopter-{pilot}.glb',f'helicopter-{pilot.capitalize()}',
              materials,parts)


if __name__=='__main__':
    for pilot in ('niko','kyrie'):
        build(pilot)
