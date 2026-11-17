"""Rebuild the three shared boss GLBs. Local +Y points up and -Z points forward."""
import json
from math import cos, pi, sin, tau
from pathlib import Path

from airplane import loft
from glb import Batch, write_glb
from helicopter import polygon, shell, spar

SKIN, DARK, EDGE, STRIPE, GLASS, SKY, LAMP, GASKET = range(8)
OUT = Path(__file__).resolve().parents[2] / 'public' / 'gp01'


def surface(name, color, roughness, metal, emission=0):
    def linear(n):
        s = int(n, 16) / 255
        return s / 12.92 if s < .04045 else ((s + .055) / 1.055)**2.4
    rgb = [linear(color[i:i + 2]) for i in (0, 2, 4)]
    mat = {'name': name, 'pbrMetallicRoughness': {
        'baseColorFactor': rgb + [1], 'metallicFactor': metal, 'roughnessFactor': roughness},
        'doubleSided': True}
    if emission:
        mat['emissiveFactor'] = [c * emission for c in rgb]
    return mat


def finishes(skin, stripe, signal):
    return [surface('Enamel upper panels',skin,.34,.27), surface('Carbon belly','273038',.5,.36),
            surface('Machined alloy','A8AFAB',.28,.64), surface('Identity stripe',stripe,.4,.22),
            surface('Laminated cockpit glass','2D4951',.15,.32),
            surface('Reflected canopy glass','719CA8',.17,.38),
            surface('Recessed running lamps',signal,.35,.14,.7),
            surface('Intake shadow','111921',.77,.12)]


def plate(b, mat, footprint, height, thickness, side_mat=DARK):
    """Capped horizontal plate, with its outline supplied as (x,z) stations."""
    top = [(x,height,z) for x,z in footprint]
    bottom = [(x,height-thickness,z) for x,z in footprint]
    polygon(b, mat, top[::-1])
    polygon(b, side_mat, bottom)
    shell(b, bottom, top, side_mat)


def mirror(side, outline):
    return [(side*x,z) for x,z in outline][::side]


def fin(b, side, x, y, shape, cant, mat):
    """Tapered upright plate from side-profile (z, height) stations."""
    near = [(side*(x+cant*h-.04), y+h, z) for z,h in shape]
    far = [(side*(x+cant*h+.04), y+h, z) for z,h in shape]
    polygon(b,mat,near[::-1]);polygon(b,mat,far);shell(b,near,far,EDGE)


def nacelle(b, x, y, nose, length, rad):
    """Open intake lip, compressor vanes and a recessed exhaust throat."""
    profile=[(0,.72),(.045,.95),(.15,1),(.55,1),(.8,.9),(.94,.72),(1,.65)]
    loft(b,[(nose+f*length,rad*r,y,rad*r*.92) for f,r in profile],
         lambda i,a: [EDGE,DARK,SKIN,SKIN,DARK,EDGE][i] if sin(a)>-.45 else DARK,x,20)
    for z,r,sign in [(nose,rad*.72,-1),(nose+length,rad*.65,1)]:
        center=(x,y,z+.012*sign)
        ring=[(x+r*.85*cos(t*tau/20),y+r*.8*sin(t*tau/20),center[2]) for t in range(20)]
        polygon(b,GASKET,ring if sign>0 else ring[::-1])
        for j in range(8):
            a=j*tau/8
            def tip(rr,ang):
                return (x+r*rr*cos(ang),y+r*rr*.92*sin(ang),z+.023*sign)
            b.quad(DARK,tip(.24,a),tip(.27,a+.15),tip(.79,a+.43),tip(.73,a+.13))


def canopy(b, stations):
    def pane(i,a):
        if sin(a)<.12 or i in (0,len(stations)-2): return DARK
        if i==2 or abs(cos(a))<.12: return EDGE
        return SKY if -.9<cos(a)<-.35 and sin(a)>.43 else GLASS
    loft(b,stations,pane,segments=20)


def gunship():
    b=Batch()
    stations=[(-3.8,.13,-.15,.28),(-3.53,.68,-.12,.6),(-2.87,1.12,-.04,.92),
              (-1.8,1.25,.02,1.03),(-.9,1.3,.04,1.05),(1.62,1.22,.1,.98),
              (2.55,.82,.17,.68),(3.36,.37,.35,.41),(3.64,.25,.39,.29)]
    loft(b,stations,lambda i,a:DARK if sin(a)<-.24 else (STRIPE if -.24<sin(a)<.12 else SKIN))
    canopy(b,[(-3.53,.24,.14,.18),(-3.15,.71,.27,.48),(-2.63,1.0,.28,.76),
              (-2.53,1.03,.31,.77),(-1.52,1.05,.42,.74),(-1.28,.93,.52,.57)])
    parts=[('Warden armored gondola',b,{})]
    for s in (-1,1):
        plate(b,SKIN,mirror(s,[(.7,-.9),(2.75,-.58),(3.38,.14),(3.1,1.18),(.85,.92)]),.51,.38)
        plate(b,STRIPE,mirror(s,[(1.73,-.7),(2.05,-.65),(2.37,1.05),(2.0,1.03)]),.522,.016)
        nacelle(b,s*2.84,.43,-1.14,2.22,.59)
        spar(b,(s*2.84,.74,0),(s*2.84,1.48,0),.19,DARK,.15)
        rotor=Batch()
        for blade in range(4):
            angle=blade*pi/2
            corners=[(.15,-.13),(.48,-.20),(2.34,.02),(2.46,.29),(2.17,.34),(.48,.13)]
            def rotated(outline):
                return [(u*cos(angle)-v*sin(angle),u*sin(angle)+v*cos(angle)) for u,v in outline]
            plate(rotor,DARK,rotated(corners),.02,.07,EDGE)
            plate(rotor,STRIPE,rotated([(1.97,-.012),(2.16,.003),(2.36,.315),(2.16,.334)]),.027,.008)
        spar(rotor,(0,-.08,0),(0,.12,0),.26,EDGE,.14,12)
        parts.append(('boss-rotor-'+('port' if s<0 else 'starboard'),rotor,{'translation':[s*2.84,1.49,0]}))
        # Side entrance frame, short armor ribs and roof rails; large enough to catch rim light.
        spar(b,(s*1.03,.63,-.8),(s*1.03,.63,1.43),.08,EDGE)
        for z in (-.35,.25,.85):
            spar(b,(s*1.22,.05,z),(s*1.15,.48,z+.17),.07,DARK)
        fin(b,s,.61,.18,[(1.65,0),(2.32,.3),(3.26,1.39),(3.59,1.32),(3.3,.01)],.17,SKIN)
        plate(b,SKIN,mirror(s,[(.29,2.12),(1.64,2.75),(1.63,3.07),(.23,2.9)]),.47,.14)
        spar(b,(s*.65,-.54,-2.12),(s*.8,-1.12,-1.81),.075,EDGE)
        spar(b,(s*.8,-1.12,-2.33),(s*.8,-1.12,.41),.105,DARK)
        spar(b,(s*.8,-1.12,.24),(s*.78,-.69,.75),.08,EDGE)
        spar(b,(s*.79,-.26,-3.06),(s*.92,-.18,-2.8),.085,LAMP)
    return finishes('8A968E','F1A247','FF843E'),parts


def interceptor():
    b=Batch()
    loft(b,[(-5.15,.05,-.02,.07),(-4.3,.38,-.01,.29),(-3.02,.69,.02,.51),
            (-1.38,.91,.08,.61),(.11,1.02,.08,.7),(1.01,.98,.06,.61),(2.6,.63,.03,.47),
            (3.41,.34,.1,.29)],lambda i,a:DARK if sin(a)<-.12 else (EDGE if i==0 else SKIN))
    canopy(b,[(-3.65,.18,.18,.15),(-3.05,.4,.28,.39),(-2.38,.59,.34,.62),
              (-2.26,.61,.35,.64),(-1.18,.56,.42,.55),(-.67,.4,.45,.37),(-.42,.19,.43,.1)])
    for s in (-1,1):
        # A thick wedge leading edge and a sharp notch between wing and tail.
        top=[(.55,-2.53),(1.48,-1.46),(4.29,1.54),(4.97,1.89),(4.72,2.42),(2.62,1.82),(.76,1.27)]
        plate(b,SKIN,mirror(s,top),.10,.24)
        plate(b,STRIPE,mirror(s,[(1.65,-1.17),(2.07,-.66),(3.17,1.65),(2.80,1.51)]),.107,.012)
        plate(b,EDGE,mirror(s,[(3.57,.80),(4.30,1.55),(4.97,1.89),(4.7,1.94)]),.111,.014)
        plate(b,DARK,mirror(s,[(.50,1.47),(1.30,1.72),(2.46,3.33),(1.42,3.16),(.49,2.68)]),.27,.16)
        nacelle(b,s*.97,.04,-1.17,3.98,.43)
        fin(b,s,1.04,.31,[(.64,0),(1.22,.48),(2.39,1.66),(2.77,1.62),(2.57,.04)],.30,SKIN)
        fin(b,s,1.04+.30*1.34,.31+1.34,[(2.11,0),(2.39,.32),(2.77,.28),(2.72,.02)],.30,STRIPE)
        spar(b,(s*3.94,.09,1.91),(s*4.56,.11,2.11),.047,LAMP)
        for i in range(4):
            z=-.1+.25*i
            spar(b,(s*.77,.49,z),(s*1.10,.42,z+.18),.044,GASKET)
    return finishes('984957','EDAB78','FF9160'),[('Interceptor cranked airframe',b,{})]


def storm():
    b=Batch()
    # Shallow segmented lenticular armor, a deep undercut and open bays between
    # the three outer shoes; the gaps hold their silhouette from below as well.
    rings=[(.18,.92),(.89,1.03),(1.55,.82),(2.31,.52),(3.02,.24),(3.56,.10),(3.67,-.05),
           (3.36,-.21),(2.71,-.37),(1.72,-.60),(.9,-.82),(.21,-.88)]
    for j in range(48):
        a=j*tau/48;c=(j+1)*tau/48
        def at(r,y,t):return (r*cos(t),y,r*sin(t))
        for i,((r1,y1),(r2,y2)) in enumerate(zip(rings,rings[1:])):
            mat=[GLASS,SKY if j%12<3 else GLASS,EDGE if j%8==0 else SKIN,SKIN,DARK,EDGE,DARK,GASKET,DARK,SKIN,GASKET][i]
            b.quad(mat,at(r1,y1,a),at(r1,y1,c),at(r2,y2,c),at(r2,y2,a))
        b.triangle(GLASS,(0,.92,0),at(.18,.92,c),at(.18,.92,a))
        b.triangle(DARK,(0,-.88,0),at(.21,-.88,a),at(.21,-.88,c))
    for sector in range(3):
        center=-pi/2+sector*tau/3
        # A bridge at either end anchors a separate ceramic rim section.
        for t in (-.56,.56):
            a=center+t
            spar(b,at(3,.11,a),at(4.26,-.15,a),.14,DARK,.13)
        for j in range(14):
            a=center-.78+1.56*j/14;c=a+1.56/14
            def section(t):
                return [at(3.76,.04,t),at(4.14,.24,t),at(4.61,.14,t),at(4.80,-.10,t),
                        at(4.51,-.43,t),at(4.10,-.46,t),at(3.76,-.19,t)]
            u,v=section(a),section(c)
            for k,mat in enumerate((DARK,SKIN,EDGE,STRIPE if j in (0,13) else SKIN,DARK,LAMP if j%4<2 else GASKET,GASKET)):
                n=(k+1)%len(u)
                b.quad(mat,u[k],v[k],v[n],u[n])
            if j==0:polygon(b,DARK,u)
            if j==13:polygon(b,DARK,v[::-1])
        for j in range(6):
            a=center-.44+j*.174
            # Inset small stepped cooling slats interrupt the broad smooth hull.
            b.quad(GASKET,at(1.83,.72,a),at(1.83,.72,a+.065),
                   at(2.37,.51,a+.10),at(2.37,.51,a+.02))
    return finishes('8297B2','D1CE9C','70D7FF'),[('Storm shield and outriggers',b,{})]


if __name__=='__main__':
    models={'gunship':gunship,'storm':storm,'interceptor':interceptor}
    sizes={}
    for family,build in models.items():
        mats,parts=build()
        path=OUT/f'boss-{family}.glb'
        write_glb(path,'boss-'+family,mats,parts)
        sizes[path.name]=path.stat().st_size
    manifest=OUT/'manifest.json'
    original=manifest.read_text()
    doc=json.loads(original)
    for row in doc['assets']:
        if row['name'] in sizes:row['bytes']=sizes[row['name']]
    manifest.write_text(json.dumps(doc,indent=2)+('\n' if original.endswith('\n') else ''))
