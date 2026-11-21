"""Rebuild the 3 legacy boss GLBs and 10 stage-specific boss GLBs.

Local +Y points up and -Z points forward. All 17 GP01 GLBs are recorded in manifest.json.
"""
import json
from math import cos, pi, sin, sqrt, tau
from pathlib import Path

from airplane import loft
from glb import Batch, write_glb
from helicopter import _box, polygon, shell, solid_fin, spar

SKIN, DARK, EDGE, STRIPE, GLASS, SKY, LAMP, GASKET = range(8)
OUT = Path(__file__).resolve().parents[2] / 'public' / 'gp01'

STAGE_SLUGS = [
    'boss-stage-0-harbor-warden',
    'boss-stage-1-crosswind',
    'boss-stage-2-blackout',
    'boss-stage-3-ridgekeeper',
    'boss-stage-4-whiteout',
    'boss-stage-5-daybreak',
    'boss-stage-6-downpour',
    'boss-stage-7-firebrand',
    'boss-stage-8-borealis',
    'boss-stage-9-tempest',
]


def surface(name, color, roughness, metal, emission=0, glass=False):
    def linear(n):
        s = int(n, 16) / 255
        return s / 12.92 if s < .04045 else ((s + .055) / 1.055) ** 2.4

    rgb = [linear(color[i:i + 2]) for i in (0, 2, 4)]
    mat = {
        'name': name,
        'pbrMetallicRoughness': {
            'baseColorFactor': rgb + [1],
            'metallicFactor': metal,
            'roughnessFactor': roughness,
        },
        'doubleSided': True,
        'extras': {'previewSurfaceKind': 5 if glass else 0},
    }
    if emission:
        mat['emissiveFactor'] = [c * emission for c in rgb]
    return mat


def finishes(skin, stripe, signal):
    return [
        surface('Enamel upper panels', skin, .34, .27),
        surface('Carbon belly', '273038', .5, .36),
        surface('Machined alloy', 'A8AFAB', .28, .64),
        surface('Identity stripe', stripe, .4, .22),
        surface('Laminated cockpit glass', '2D4951', .16, .35, glass=True),
        surface('Reflected canopy glass', '719CA8', .16, .35, glass=True),
        surface('Recessed running lamps', signal, .35, .14, .7),
        surface('Intake shadow', '111921', .77, .12),
    ]


def plate(b, mat, footprint, height, thickness, side_mat=DARK):
    """Capped horizontal plate, with its outline supplied as (x, z) stations."""
    top = [(x, height, z) for x, z in footprint]
    bottom = [(x, height - thickness, z) for x, z in footprint]
    polygon(b, mat, top[::-1])
    polygon(b, side_mat, bottom)
    shell(b, bottom, top, side_mat)


def mirror(side, outline):
    return [(side * x, z) for x, z in outline][::side]


def fin(b, side, x, y, shape, cant, mat):
    """Tapered upright plate from side-profile (z, height) stations."""
    near = [(side * (x + cant * h - .04), y + h, z) for z, h in shape]
    far = [(side * (x + cant * h + .04), y + h, z) for z, h in shape]
    polygon(b, mat, near[::-1])
    polygon(b, mat, far)
    shell(b, near, far, EDGE)


def nacelle(b, x, y, nose, length, rad):
    """Open intake lip, compressor vanes and a recessed exhaust throat."""
    profile = [(0, .72), (.045, .95), (.15, 1), (.55, 1), (.8, .9), (.94, .72), (1, .65)]
    loft(
        b,
        [(nose + f * length, rad * r, y, rad * r * .92) for f, r in profile],
        lambda i, a: [EDGE, DARK, SKIN, SKIN, DARK, EDGE][i] if sin(a) > -.45 else DARK,
        x,
        20,
    )
    for z, r, sign in [(nose, rad * .72, -1), (nose + length, rad * .65, 1)]:
        center = (x, y, z + .012 * sign)
        ring = [(x + r * .85 * cos(t * tau / 20), y + r * .8 * sin(t * tau / 20), center[2]) for t in range(20)]
        polygon(b, GASKET, ring if sign > 0 else ring[::-1])
        for j in range(8):
            a = j * tau / 8

            def tip(rr, ang):
                return (x + r * rr * cos(ang), y + r * rr * .92 * sin(ang), z + .023 * sign)

            b.quad(DARK, tip(.24, a), tip(.27, a + .15), tip(.79, a + .43), tip(.73, a + .13))


def canopy(b, stations):
    def pane(i, a):
        if sin(a) < .12 or i in (0, len(stations) - 2):
            return DARK
        if i == 2 or abs(cos(a)) < .12:
            return EDGE
        return SKY if -.9 < cos(a) < -.35 and sin(a) > .43 else GLASS

    loft(b, stations, pane, segments=20)


def rotor_hub(radius=2.3, blades=4, tip_mat=STRIPE, hub_rad=.24, chord=.26):
    """Reusable multi-blade boss rotor/fan spinning around local +Y."""
    r = Batch()
    for blade in range(blades):
        angle = blade * tau / blades
        c0, s0 = cos(angle), sin(angle)
        corners = [
            (.14, -chord * .48),
            (radius * .22, -chord * .70),
            (radius * .95, chord * .08),
            (radius, chord * .95),
            (radius * .88, chord * 1.10),
            (radius * .22, chord * .45),
        ]

        def rotated(outline):
            return [(u * c0 - v * s0, u * s0 + v * c0) for u, v in outline]

        plate(r, DARK, rotated(corners), .02, .06, EDGE)
        tip_pts = [
            (radius * .80, -chord * .04),
            (radius * .90, chord * .02),
            (radius * .98, chord * .96),
            (radius * .87, chord * 1.04),
        ]
        plate(r, tip_mat, rotated(tip_pts), .028, .010)
    spar(r, (0, -.08, 0), (0, .12, 0), hub_rad, EDGE, hub_rad * .58, 12)
    return r


def shroud_ring(b, cx, cy, cz, r_in, r_out, height, mat_outer=SKIN, mat_inner=DARK, segs=24):
    """Closed annular ducted fan shroud centered around Y axis at (cx, cy, cz)."""
    y_bot, y_top = cy - height * .5, cy + height * .5
    rings = [
        [(cx + r_out * cos(t * tau / segs), y_top, cz + r_out * sin(t * tau / segs)) for t in range(segs)],
        [(cx + r_in * cos(t * tau / segs), y_top, cz + r_in * sin(t * tau / segs)) for t in range(segs)],
        [(cx + r_in * cos(t * tau / segs), y_bot, cz + r_in * sin(t * tau / segs)) for t in range(segs)],
        [(cx + r_out * cos(t * tau / segs), y_bot, cz + r_out * sin(t * tau / segs)) for t in range(segs)],
    ]
    mats = [EDGE, mat_inner, DARK, mat_outer]
    for k in range(4):
        u, v = rings[k], rings[(k + 1) % 4]
        for i in range(segs):
            j = (i + 1) % segs
            b.quad(mats[k], u[i], u[j], v[j], v[i])


def turret_pod(barrels=2, scale=1.0):
    """Destructible turret-0 sub-node centered at local origin with forward (-Z) barrels."""
    t = Batch()
    loft(t, [
        (-.36 * scale, .16 * scale, 0, .14 * scale),
        (-.18 * scale, .32 * scale, 0, .24 * scale),
        (.20 * scale, .34 * scale, 0, .24 * scale),
        (.38 * scale, .20 * scale, 0, .16 * scale),
    ], lambda i, a: EDGE if i == 0 else DARK if sin(a) < 0 else SKIN, segments=14)
    offsets = (0.0,) if barrels == 1 else (-.13 * scale, .13 * scale)
    for ox in offsets:
        spar(t, (ox, -.04 * scale, -.24 * scale), (ox, -.04 * scale, -.98 * scale), .055 * scale, EDGE, .042 * scale, 8)
        spar(t, (ox, -.04 * scale, -.96 * scale), (ox, -.04 * scale, -1.08 * scale), .064 * scale, LAMP, .052 * scale, 8)
    _box(t, STRIPE, -.22 * scale, .22 * scale, .12 * scale, .22 * scale, -.12 * scale, .14 * scale)
    return t


def armor_wing_plate(side, length=2.0, width=.55, height=.48):
    """Destructible reactive flank armor shield node (armor-l / armor-r) centered locally."""
    a = Batch()
    sx = side
    plate(a, SKIN, mirror(sx, [(.04, -length * .5), (width, -length * .35), (width * .92, length * .42), (.02, length * .5)]),
          height * .5, height, DARK)
    plate(a, STRIPE, mirror(sx, [(.10, -length * .34), (width * .82, -length * .24), (width * .78, length * .22), (.08, length * .28)]),
          height * .52, .035, EDGE)
    for z in (-length * .28, 0.0, length * .28):
        spar(a, (sx * width * .85, -height * .15, z), (sx * (width + .11), .06, z), .055, EDGE, count=6)
    return a


# ---------------------------------------------------------------------------
# 3 Legacy Boss Models (boss-gunship, boss-interceptor, boss-storm)
# ---------------------------------------------------------------------------

def gunship():
    b = Batch()
    stations = [
        (-3.8, .13, -.15, .28), (-3.53, .68, -.12, .6), (-2.87, 1.12, -.04, .92),
        (-1.8, 1.25, .02, 1.03), (-.9, 1.3, .04, 1.05), (1.62, 1.22, .1, .98),
        (2.55, .82, .17, .68), (3.36, .37, .35, .41), (3.64, .25, .39, .29),
    ]
    loft(b, stations, lambda i, a: DARK if sin(a) < -.24 else (STRIPE if -.24 < sin(a) < .12 else SKIN))
    canopy(b, [
        (-3.53, .24, .14, .18), (-3.15, .71, .27, .48), (-2.63, 1.0, .28, .76),
        (-2.53, 1.03, .31, .77), (-1.52, 1.05, .42, .74), (-1.28, .93, .52, .57),
    ])
    # Dorsal sensor fairing & twin chin sensor blisters.
    _box(b, EDGE, -.22, .22, 1.02, 1.24, -.45, .55)
    parts = [('Warden armored gondola', b, {})]
    for s in (-1, 1):
        plate(b, SKIN, mirror(s, [(.7, -.9), (2.75, -.58), (3.38, .14), (3.1, 1.18), (.85, .92)]), .51, .38)
        plate(b, STRIPE, mirror(s, [(1.73, -.7), (2.05, -.65), (2.37, 1.05), (2.0, 1.03)]), .522, .016)
        nacelle(b, s * 2.84, .43, -1.14, 2.22, .59)
        spar(b, (s * 2.84, .74, 0), (s * 2.84, 1.48, 0), .19, DARK, .15)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(2.42, 4, STRIPE, .26, .28), {'translation': [s * 2.84, 1.49, 0]}))
        spar(b, (s * 1.03, .63, -.8), (s * 1.03, .63, 1.43), .08, EDGE)
        for z in (-.35, .25, .85):
            spar(b, (s * 1.22, .05, z), (s * 1.15, .48, z + .17), .07, DARK)
        fin(b, s, .61, .18, [(1.65, 0), (2.32, .3), (3.26, 1.39), (3.59, 1.32), (3.3, .01)], .17, SKIN)
        plate(b, SKIN, mirror(s, [(.29, 2.12), (1.64, 2.75), (1.63, 3.07), (.23, 2.9)]), .47, .14)
        spar(b, (s * .65, -.54, -2.12), (s * .8, -1.12, -1.81), .075, EDGE)
        spar(b, (s * .8, -1.12, -2.33), (s * .8, -1.12, .41), .105, DARK)
        spar(b, (s * .8, -1.12, .24), (s * .78, -.69, .75), .08, EDGE)
        spar(b, (s * .79, -.26, -3.06), (s * .92, -.18, -2.8), .085, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 1.85, .36, .42), {'translation': [-1.22, .12, -.10]}),
        ('armor-r', armor_wing_plate(1, 1.85, .36, .42), {'translation': [1.22, .12, -.10]}),
        ('turret-0', turret_pod(2, .95), {'translation': [0, -.92, -2.28]}),
    ])
    return finishes('8A968E', 'F1A247', 'FF843E'), parts


def interceptor():
    b = Batch()
    loft(
        b,
        [
            (-5.15, .05, -.02, .07), (-4.3, .38, -.01, .29), (-3.02, .69, .02, .51),
            (-1.38, .91, .08, .61), (.11, 1.02, .08, .7), (1.01, .98, .06, .61),
            (2.6, .63, .03, .47), (3.41, .34, .1, .29),
        ],
        lambda i, a: DARK if sin(a) < -.12 else (EDGE if i == 0 else SKIN),
    )
    canopy(b, [
        (-3.65, .18, .18, .15), (-3.05, .4, .28, .39), (-2.38, .59, .34, .62),
        (-2.26, .61, .35, .64), (-1.18, .56, .42, .55), (-.67, .4, .45, .37), (-.42, .19, .43, .1),
    ])
    for s in (-1, 1):
        top = [(.55, -2.53), (1.48, -1.46), (4.29, 1.54), (4.97, 1.89), (4.72, 2.42), (2.62, 1.82), (.76, 1.27)]
        plate(b, SKIN, mirror(s, top), .10, .24)
        plate(b, STRIPE, mirror(s, [(1.65, -1.17), (2.07, -.66), (3.17, 1.65), (2.80, 1.51)]), .107, .012)
        plate(b, EDGE, mirror(s, [(3.57, .80), (4.30, 1.55), (4.97, 1.89), (4.7, 1.94)]), .111, .014)
        plate(b, DARK, mirror(s, [(.50, 1.47), (1.30, 1.72), (2.46, 3.33), (1.42, 3.16), (.49, 2.68)]), .27, .16)
        nacelle(b, s * .97, .04, -1.17, 3.98, .43)
        fin(b, s, 1.04, .31, [(.64, 0), (1.22, .48), (2.39, 1.66), (2.77, 1.62), (2.57, .04)], .30, SKIN)
        fin(b, s, 1.04 + .30 * 1.34, .31 + 1.34, [(2.11, 0), (2.39, .32), (2.77, .28), (2.72, .02)], .30, STRIPE)
        spar(b, (s * 3.94, .09, 1.91), (s * 4.56, .11, 2.11), .047, LAMP)
        for i in range(4):
            z = -.1 + .25 * i
            spar(b, (s * .77, .49, z), (s * 1.10, .42, z + .18), .044, GASKET)
    parts = [
        ('Interceptor cranked airframe', b, {}),
        ('armor-l', armor_wing_plate(-1, 1.7, .48, .22), {'translation': [-1.45, .14, -.05]}),
        ('armor-r', armor_wing_plate(1, 1.7, .48, .22), {'translation': [1.45, .14, -.05]}),
        ('turret-0', turret_pod(2, .78), {'translation': [0, -.64, -1.75]}),
    ]
    return finishes('984957', 'EDAB78', 'FF9160'), parts


def storm():
    b = Batch()
    rings = [
        (.18, .92), (.89, 1.03), (1.55, .82), (2.31, .52), (3.02, .24), (3.56, .10), (3.67, -.05),
        (3.36, -.21), (2.71, -.37), (1.72, -.60), (.9, -.82), (.21, -.88),
    ]
    for j in range(48):
        a = j * tau / 48
        c = (j + 1) * tau / 48

        def at(r, y, t):
            return (r * cos(t), y, r * sin(t))

        for i, ((r1, y1), (r2, y2)) in enumerate(zip(rings, rings[1:])):
            mat = [GLASS, SKY if j % 12 < 3 else GLASS, EDGE if j % 8 == 0 else SKIN, SKIN, DARK, EDGE, DARK, GASKET, DARK, SKIN, GASKET][i]
            b.quad(mat, at(r1, y1, a), at(r1, y1, c), at(r2, y2, c), at(r2, y2, a))
        b.triangle(GLASS, (0, .92, 0), at(.18, .92, c), at(.18, .92, a))
        b.triangle(DARK, (0, -.88, 0), at(.21, -.88, a), at(.21, -.88, c))
    for sector in range(3):
        center = -pi / 2 + sector * tau / 3
        for t in (-.56, .56):
            a = center + t
            spar(b, at(3, .11, a), at(4.26, -.15, a), .14, DARK, .13)
        for j in range(14):
            a = center - .78 + 1.56 * j / 14
            c = a + 1.56 / 14

            def section(t):
                return [
                    at(3.76, .04, t), at(4.14, .24, t), at(4.61, .14, t), at(4.80, -.10, t),
                    at(4.51, -.43, t), at(4.10, -.46, t), at(3.76, -.19, t),
                ]

            u, v = section(a), section(c)
            for k, mat in enumerate((DARK, SKIN, EDGE, STRIPE if j in (0, 13) else SKIN, DARK, LAMP if j % 4 < 2 else GASKET, GASKET)):
                n = (k + 1) % len(u)
                b.quad(mat, u[k], v[k], v[n], u[n])
            if j == 0:
                polygon(b, DARK, u)
            if j == 13:
                polygon(b, DARK, v[::-1])
        for j in range(6):
            a = center - .44 + j * .174
            b.quad(GASKET, at(1.83, .72, a), at(1.83, .72, a + .065),
                   at(2.37, .51, a + .10), at(2.37, .51, a + .02))
    parts = [
        ('Storm shield and outriggers', b, {}),
        ('armor-l', armor_wing_plate(-1, 1.5, .42, .34), {'translation': [-3.65, .04, .25]}),
        ('armor-r', armor_wing_plate(1, 1.5, .42, .34), {'translation': [3.65, .04, .25]}),
        ('turret-0', turret_pod(2, .85), {'translation': [0, -.92, -1.65]}),
    ]
    return finishes('8297B2', 'D1CE9C', '70D7FF'), parts


# ---------------------------------------------------------------------------
# 10 Stage-Specific Boss Archetypes (stages 0..9)
# ---------------------------------------------------------------------------

def stage0_harbor_warden():
    """Twin-rotor maritime patrol gunship + tall radar mast + twin chin cannons."""
    b = Batch()
    loft(b, [
        (-4.05, .18, -.16, .24), (-3.65, .72, -.12, .56), (-2.85, 1.16, -.02, .88),
        (-1.65, 1.28, .05, .98), (.20, 1.26, .08, .96), (1.75, 1.06, .14, .80),
        (2.85, .56, .28, .48), (3.72, .22, .38, .25),
    ], lambda i, a: DARK if sin(a) < -.28 else (STRIPE if -.28 < sin(a) < .10 else SKIN))
    canopy(b, [
        (-3.60, .26, .14, .18), (-3.12, .74, .28, .46), (-2.42, 1.04, .32, .72),
        (-1.52, 1.06, .42, .68), (-1.22, .90, .50, .50),
    ])
    # Tall maritime search radar mast + rotating radar bar dome.
    _box(b, EDGE, -.20, .20, .94, 1.72, .10, .86)
    _box(b, STRIPE, -.92, .92, 1.66, 1.84, .34, .58)
    _box(b, LAMP, -.94, -.76, 1.68, 1.82, .32, .60)
    _box(b, LAMP, .76, .94, 1.68, 1.82, .32, .60)
    parts = [('Harbor Warden patrol hull', b, {})]
    for s in (-1, 1):
        plate(b, SKIN, mirror(s, [(.75, -1.05), (2.78, -.68), (3.45, .15), (3.12, 1.24), (.88, .96)]), .48, .36)
        plate(b, STRIPE, mirror(s, [(1.45, -.82), (2.15, -.70), (2.42, 1.06), (1.72, .98)]), .50, .025)
        nacelle(b, s * 2.90, .42, -1.18, 2.30, .58)
        spar(b, (s * 2.90, .70, 0), (s * 2.90, 1.44, 0), .20, DARK, .15)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(2.35, 4, STRIPE, .25, .28), {'translation': [s * 2.90, 1.46, 0]}))
        fin(b, s, .65, .20, [(1.95, 0), (2.55, .36), (3.35, 1.38), (3.68, 1.30), (3.40, .02)], .18, SKIN)
        spar(b, (s * .82, -.26, -3.18), (s * .96, -.16, -2.86), .095, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.0, .44, .44), {'translation': [-1.32, .10, -.18]}),
        ('armor-r', armor_wing_plate(1, 2.0, .44, .44), {'translation': [1.32, .10, -.18]}),
        ('turret-0', turret_pod(2, 1.08), {'translation': [0, -.92, -2.42]}),
    ])
    return finishes('748794', 'F4963D', 'FF7E3A'), parts


def stage1_crosswind():
    """Stealth angular twin-fan urban interceptor with faceted chines and V-tails."""
    b = Batch()
    loft(b, [
        (-4.90, .06, -.02, .06), (-4.05, .52, -.02, .20), (-2.65, 1.05, .02, .38),
        (-1.05, 1.24, .06, .48), (.65, 1.18, .05, .44), (2.25, .86, .04, .34), (3.45, .42, .06, .20),
    ], lambda i, a: DARK if sin(a) < -.15 else (EDGE if i in (0, 1) else SKIN), segments=8)
    canopy(b, [
        (-3.35, .20, .14, .14), (-2.65, .46, .24, .36), (-1.75, .64, .30, .54),
        (-.85, .60, .34, .48), (-.25, .28, .30, .20),
    ])
    parts = [('Crosswind stealth fuselage', b, {})]
    for s in (-1, 1):
        # Swept delta wing surrounding shrouded lift-fan bays.
        plate(b, SKIN, mirror(s, [(.95, -2.10), (4.45, .55), (4.75, 1.65), (2.15, 1.55), (.90, 1.15)]), .14, .20)
        plate(b, STRIPE, mirror(s, [(1.35, -1.55), (3.95, .65), (3.85, 1.05), (1.30, -1.10)]), .155, .016)
        shroud_ring(b, s * 2.55, .14, -.05, 1.12, 1.46, .40, SKIN, DARK, 24)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(1.06, 6, STRIPE, .20, .18), {'translation': [s * 2.55, .14, -.05]}))
        fin(b, s, .88, .22, [(1.35, 0), (2.05, .55), (3.12, 1.42), (3.44, 1.36), (3.15, .04)], .42, SKIN)
        spar(b, (s * 4.25, .14, 1.25), (s * 4.68, .16, 1.58), .055, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 1.95, .46, .26), {'translation': [-1.32, .12, -.15]}),
        ('armor-r', armor_wing_plate(1, 1.95, .46, .26), {'translation': [1.32, .12, -.15]}),
        ('turret-0', turret_pod(2, .90), {'translation': [0, -.52, -2.05]}),
    ])
    return finishes('35414E', '5EE5F5', '72F3FF'), parts


def stage2_blackout():
    """Ring-shrouded EMP storm carrier with glowing capacitor pylons."""
    b = Batch()
    rings = [
        (.20, 1.02), (.92, 1.12), (1.62, .88), (2.38, .54), (3.08, .24), (3.58, .08), (3.65, -.08),
        (3.28, -.26), (2.60, -.44), (1.68, -.68), (.88, -.88), (.20, -.94),
    ]
    for j in range(48):
        a = j * tau / 48
        c = (j + 1) * tau / 48

        def at(r, y, t):
            return (r * cos(t), y, r * sin(t))

        for i, ((r1, y1), (r2, y2)) in enumerate(zip(rings, rings[1:])):
            mat = [GLASS, SKY if j % 10 < 3 else GLASS, EDGE if j % 8 == 0 else SKIN, SKIN, DARK, EDGE, DARK, GASKET, DARK, SKIN, GASKET][i]
            b.quad(mat, at(r1, y1, a), at(r1, y1, c), at(r2, y2, c), at(r2, y2, a))
        b.triangle(GLASS, (0, 1.02, 0), at(.20, 1.02, c), at(.20, 1.02, a))
        b.triangle(DARK, (0, -.94, 0), at(.20, -.94, a), at(.20, -.94, c))
    # Outer ring shroud & 6 vertical glowing EMP capacitor pylons.
    shroud_ring(b, 0, -.04, 0, 3.85, 4.48, .52, SKIN, DARK, 36)
    for k in range(6):
        ang = k * tau / 6 + pi / 6
        px, pz = 4.18 * cos(ang), 4.18 * sin(ang)
        spar(b, (px, -.58, pz), (px, .72, pz), .18, DARK, .14, 8)
        spar(b, (px, .46, pz), (px, .86, pz), .22, LAMP, .10, 8)
        spar(b, (3.45 * cos(ang), 0, 3.45 * sin(ang)), (px, 0, pz), .13, EDGE, count=6)
    parts = [
        ('Blackout EMP storm carrier', b, {}),
        ('boss-rotor-core', rotor_hub(3.55, 6, LAMP, .35, .24), {'translation': [0, -.32, 0]}),
        ('armor-l', armor_wing_plate(-1, 1.8, .48, .40), {'translation': [-4.45, .04, 0]}),
        ('armor-r', armor_wing_plate(1, 1.8, .48, .40), {'translation': [4.45, .04, 0]}),
        ('turret-0', turret_pod(2, .96), {'translation': [0, -.98, -1.78]}),
    ]
    return finishes('3F456E', 'B68EFF', 'C9A3FF'), parts


def stage3_ridgekeeper():
    """Armored mining crane-gunship with overhead truss gantry & rotary rock-blaster pods."""
    b = Batch()
    # Heavy forward armored flight cab + long twin-boom crane spine.
    loft(b, [
        (-4.10, .30, -.08, .28), (-3.55, .98, .02, .72), (-2.35, 1.25, .14, .88),
        (-1.20, 1.15, .18, .80), (-.40, .74, .28, .54), (2.75, .58, .36, .42), (3.55, .28, .42, .26),
    ], lambda i, a: DARK if sin(a) < -.20 else (STRIPE if i in (1, 3) else SKIN), segments=14)
    canopy(b, [
        (-3.62, .34, .20, .20), (-3.08, .82, .36, .48), (-2.20, .94, .44, .58), (-1.55, .74, .50, .42),
    ])
    # Exposed crane gantry box-truss & winch boom.
    _box(b, EDGE, -.45, .45, .78, 1.06, -1.80, 2.20)
    for z in (-1.2, -.2, .8, 1.8):
        _box(b, STRIPE, -.52, .52, .74, 1.10, z - .12, z + .12)
    parts = [('Ridgekeeper mining crane hull', b, {})]
    for s in (-1, 1):
        # Outrigger crane arms & rotary rock-blaster drum pods.
        spar(b, (s * .85, .36, -.65), (s * 2.55, .42, -.35), .20, EDGE, .16, 8)
        nacelle(b, s * 2.65, .35, -1.85, 2.75, .64)
        spar(b, (s * 2.65, .35, -2.05), (s * 2.65, .35, -1.80), .28, LAMP, .22, 10)
        spar(b, (s * 2.65, .72, -.25), (s * 2.65, 1.48, -.25), .20, DARK, .16)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(2.25, 4, STRIPE, .26, .28), {'translation': [s * 2.65, 1.50, -.25]}))
        fin(b, s, .68, .32, [(2.25, 0), (2.75, .48), (3.42, 1.25), (3.65, 1.18), (3.48, .02)], .12, SKIN)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.15, .50, .52), {'translation': [-1.45, .14, -.65]}),
        ('armor-r', armor_wing_plate(1, 2.15, .50, .52), {'translation': [1.45, .14, -.65]}),
        ('turret-0', turret_pod(2, 1.18), {'translation': [0, -.95, -2.45]}),
    ])
    return finishes('7A614F', 'F09644', 'FFAD58'), parts


def stage4_whiteout():
    """Polar heavy tilt-rotor gunship with thick high wings, tip nacelles & nose floodlights."""
    b = Batch()
    loft(b, [
        (-4.15, .20, -.12, .22), (-3.68, .78, -.08, .58), (-2.65, 1.18, 0, .86),
        (-1.10, 1.28, .04, .92), (1.35, 1.18, .08, .84), (2.65, .72, .20, .56), (3.65, .28, .36, .28),
    ], lambda i, a: DARK if sin(a) < -.25 else (STRIPE if sin(a) > .62 else SKIN))
    canopy(b, [
        (-3.65, .28, .18, .18), (-3.05, .78, .30, .48), (-2.18, .98, .38, .64), (-1.42, .88, .44, .50),
    ])
    # Nose polar search/floodlight pods.
    for s in (-1, 1):
        nacelle(b, s * .62, -.42, -3.55, 1.10, .24)
        spar(b, (s * .62, -.42, -3.65), (s * .62, -.42, -3.50), .18, LAMP, .18, 10)
    parts = [('Whiteout polar tilt-rotor hull', b, {})]
    for s in (-1, 1):
        plate(b, SKIN, mirror(s, [(.72, -1.15), (3.45, -.72), (3.55, .68), (.82, .95)]), .76, .34)
        plate(b, STRIPE, mirror(s, [(2.15, -.90), (2.85, -.80), (2.92, .65), (2.20, .78)]), .78, .02)
        # Massive wingtip tilt-rotor nacelles.
        nacelle(b, s * 3.65, .64, -1.25, 2.55, .68)
        spar(b, (s * 3.65, .94, -.10), (s * 3.65, 1.56, -.10), .24, EDGE, .18)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(2.52, 4, STRIPE, .28, .30), {'translation': [s * 3.65, 1.58, -.10]}))
        fin(b, s, .72, .28, [(2.20, 0), (2.78, .42), (3.55, 1.38), (3.85, 1.32), (3.55, .02)], .22, SKIN)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.05, .44, .46), {'translation': [-1.38, .12, -.15]}),
        ('armor-r', armor_wing_plate(1, 2.05, .44, .46), {'translation': [1.38, .12, -.15]}),
        ('turret-0', turret_pod(2, 1.05), {'translation': [0, -.92, -2.35]}),
    ])
    return finishes('B6C8D4', 'FF8B47', '9DF2FF'), parts


def stage5_daybreak():
    """Ornate dorsal-fin royal guard citadel gunship with terraced prow and twin wings."""
    b = Batch()
    loft(b, [
        (-4.55, .10, -.06, .16), (-3.88, .66, -.04, .48), (-2.65, 1.15, .04, .82),
        (-.85, 1.30, .08, .92), (1.15, 1.18, .12, .80), (2.75, .68, .22, .48), (3.65, .26, .34, .24),
    ], lambda i, a: DARK if sin(a) < -.20 else (STRIPE if abs(cos(a)) > .82 else SKIN))
    canopy(b, [
        (-3.65, .22, .20, .16), (-2.95, .64, .32, .44), (-1.95, .86, .42, .60), (-1.15, .74, .46, .46),
    ])
    # Ornate tall royal dorsal citadel fin & spire.
    solid_fin(b, [(-1.05, .82), (.15, 1.72), (1.85, 1.88), (2.75, 1.15), (2.45, .72)], 0, .28, SKIN)
    solid_fin(b, [(.15, 1.72), (.55, 2.15), (1.75, 2.18), (1.85, 1.88)], 0, .20, STRIPE)
    parts = [('Daybreak citadel gunship', b, {})]
    for s in (-1, 1):
        plate(b, SKIN, mirror(s, [(.82, -1.35), (3.15, -.40), (3.55, .95), (1.85, 1.25), (.88, .92)]), .22, .28)
        plate(b, STRIPE, mirror(s, [(1.35, -1.05), (2.65, -.52), (2.88, .85), (1.52, .95)]), .24, .02)
        shroud_ring(b, s * 2.75, .36, .15, 1.18, 1.54, .46, SKIN, DARK, 24)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(1.12, 5, STRIPE, .22, .20), {'translation': [s * 2.75, .36, .15]}))
        fin(b, s, 1.02, .26, [(1.40, 0), (2.05, .45), (3.10, 1.35), (3.42, 1.30), (3.10, .02)], .26, SKIN)
        spar(b, (s * 3.45, .24, .45), (s * 3.85, .26, .68), .065, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.10, .46, .40), {'translation': [-1.36, .10, -.12]}),
        ('armor-r', armor_wing_plate(1, 2.10, .46, .40), {'translation': [1.36, .10, -.12]}),
        ('turret-0', turret_pod(2, 1.06), {'translation': [0, -.86, -2.28]}),
    ])
    return finishes('946646', 'F4D078', 'FFD27E'), parts


def stage6_downpour():
    """Twin-hull amphibious storm-carrier gunship with hydro pontoons."""
    b = Batch()
    # Raised central command bridge spanning the twin catamaran hulls.
    _box(b, SKIN, -1.65, 1.65, .08, .86, -1.65, 1.45)
    _box(b, STRIPE, -1.45, 1.45, .86, .98, -1.25, 1.05)
    canopy(b, [
        (-1.75, .32, .62, .18), (-1.35, .78, .72, .42), (-.55, .94, .76, .48), (.25, .72, .74, .36),
    ])
    parts = [('Downpour twin-hull carrier', b, {})]
    for s in (-1, 1):
        # Twin catamaran hulls & hydro-pontoons.
        loft(b, [
            (-4.20, .14, -.45, .22), (-3.55, .64, -.32, .56), (-2.15, .82, -.24, .68),
            (.95, .84, -.22, .68), (2.75, .66, -.18, .54), (3.65, .28, -.10, .28),
        ], lambda i, a: DARK if sin(a) < -.15 else (STRIPE if i == 1 else SKIN), x=s * 1.92, segments=16)
        # Hydro pontoons slung below outer catamaran flanks.
        nacelle(b, s * 2.55, -.86, -2.85, 5.20, .36)
        spar(b, (s * 1.92, .48, -.20), (s * 1.92, 1.38, -.20), .20, EDGE, .15)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(2.25, 4, STRIPE, .25, .26), {'translation': [s * 1.92, 1.40, -.20]}))
        fin(b, s, 1.92, .42, [(1.95, 0), (2.48, .36), (3.32, 1.24), (3.62, 1.18), (3.35, .02)], .08, SKIN)
        spar(b, (s * 1.92, -.16, -3.72), (s * 1.92, -.12, -3.45), .10, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.25, .44, .48), {'translation': [-2.82, -.14, -.30]}),
        ('armor-r', armor_wing_plate(1, 2.25, .44, .48), {'translation': [2.82, -.14, -.30]}),
        ('turret-0', turret_pod(2, 1.05), {'translation': [0, -.12, -1.95]}),
    ])
    return finishes('356E78', 'E8D14A', '7CF6EA'), parts


def stage7_firebrand():
    """Heavy swept-wing incendiary command bomber with ventral bay & turbofan pods."""
    b = Batch()
    loft(b, [
        (-4.85, .14, -.04, .18), (-4.05, .64, -.02, .50), (-2.65, 1.08, .04, .76),
        (-.65, 1.24, .06, .84), (1.35, 1.08, .08, .72), (2.95, .62, .16, .44), (3.95, .24, .24, .22),
    ], lambda i, a: DARK if sin(a) < -.18 else (STRIPE if sin(a) > .72 else SKIN))
    canopy(b, [
        (-4.10, .24, .24, .18), (-3.35, .58, .36, .42), (-2.25, .82, .44, .58), (-1.25, .72, .46, .46),
    ])
    # Tall swept center vertical tail.
    solid_fin(b, [(1.85, .36), (2.65, 1.05), (3.55, 1.92), (3.92, 1.88), (3.65, .28)], 0, .24, SKIN)
    parts = [('Firebrand incendiary command bomber', b, {})]
    for s in (-1, 1):
        # Broad swept bomber wings + twin underslung turbofan pods.
        plate(b, SKIN, mirror(s, [(.75, -1.85), (4.85, 1.15), (4.95, 2.05), (2.15, 1.65), (.80, 1.25)]), .18, .26)
        plate(b, STRIPE, mirror(s, [(1.35, -1.25), (4.25, 1.10), (4.30, 1.55), (1.42, -.75)]), .20, .02)
        nacelle(b, s * 2.15, -.38, -1.35, 2.85, .52)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(.46, 8, EDGE, .14, .10), {'translation': [s * 2.15, -.38, -1.22], 'rotation': [sqrt(.5), 0, 0, sqrt(.5)]}))
        plate(b, SKIN, mirror(s, [(.25, 2.25), (1.75, 2.95), (1.75, 3.45), (.25, 3.25)]), .26, .16)
        spar(b, (s * 4.55, .18, 1.45), (s * 4.92, .20, 1.78), .06, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.10, .48, .36), {'translation': [-1.42, -.12, -.10]}),
        ('armor-r', armor_wing_plate(1, 2.10, .48, .36), {'translation': [1.42, -.12, -.10]}),
        ('turret-0', turret_pod(2, 1.12), {'translation': [0, -.92, -1.55]}),
    ])
    return finishes('45383B', 'F26430', 'FF8B3D'), parts


def stage8_borealis():
    """Hypersonic forward-swept arctic interceptor-bomber with canards & canted fins."""
    b = Batch()
    loft(b, [
        (-5.30, .05, 0, .06), (-4.35, .42, .02, .30), (-2.85, .88, .06, .56),
        (-.95, 1.12, .08, .66), (.95, 1.04, .06, .58), (2.75, .64, .08, .38), (3.75, .28, .12, .20),
    ], lambda i, a: DARK if sin(a) < -.16 else (EDGE if i == 0 else SKIN))
    canopy(b, [
        (-3.60, .20, .22, .16), (-2.85, .48, .34, .44), (-1.85, .64, .40, .60), (-.85, .52, .40, .46),
    ])
    parts = [('Borealis forward-swept interceptor', b, {})]
    for s in (-1, 1):
        # Canard foreplanes.
        plate(b, SKIN, mirror(s, [(.55, -2.95), (1.85, -2.15), (1.85, -1.65), (.62, -1.95)]), .14, .12)
        # Forward-swept main wings!
        plate(b, SKIN, mirror(s, [(.88, -.35), (4.65, -2.15), (4.90, -1.25), (1.95, 1.05), (.85, 1.35)]), .10, .22)
        plate(b, STRIPE, mirror(s, [(1.30, -.15), (4.20, -1.75), (4.35, -1.35), (1.42, .45)]), .115, .016)
        nacelle(b, s * 1.08, .08, -1.20, 3.85, .44)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(.36, 8, EDGE, .12, .09), {'translation': [s * 1.08, .08, -1.08], 'rotation': [sqrt(.5), 0, 0, sqrt(.5)]}))
        fin(b, s, 1.05, .30, [(.85, 0), (1.55, .48), (2.72, 1.55), (3.12, 1.48), (2.82, .02)], .34, SKIN)
        spar(b, (s * 4.55, .12, -1.85), (s * 4.85, .14, -1.45), .055, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 1.95, .46, .28), {'translation': [-1.45, .10, -.18]}),
        ('armor-r', armor_wing_plate(1, 1.95, .46, .28), {'translation': [1.45, .10, -.18]}),
        ('turret-0', turret_pod(2, .92), {'translation': [0, -.64, -1.95]}),
    ])
    return finishes('668299', '7CF5E2', '98FAFF'), parts


def stage9_tempest():
    """Dreadnought command gunship with heavy twin thermal pods & dorsal armored citadel."""
    b = Batch()
    loft(b, [
        (-4.55, .18, -.12, .26), (-3.85, .86, -.06, .66), (-2.65, 1.38, .04, .98),
        (-.65, 1.54, .08, 1.10), (1.55, 1.36, .12, .94), (2.95, .86, .22, .60), (3.85, .36, .34, .30),
    ], lambda i, a: DARK if sin(a) < -.26 else (STRIPE if -.26 < sin(a) < .10 else SKIN))
    canopy(b, [
        (-3.82, .32, .20, .20), (-3.15, .84, .34, .50), (-2.25, 1.12, .40, .74), (-1.25, 1.05, .46, .64),
    ])
    # Dorsal armored citadel bridge + upper observation canopy + radar spire.
    _box(b, SKIN, -.72, .72, .88, 1.52, -1.15, 1.25)
    canopy(b, [
        (-1.12, .44, 1.32, .24), (-.55, .64, 1.38, .36), (.25, .58, 1.36, .32), (.68, .34, 1.32, .20),
    ])
    _box(b, STRIPE, -.36, .36, 1.52, 1.88, .15, .95)
    parts = [('Tempest dreadnought hull', b, {})]
    for s in (-1, 1):
        plate(b, SKIN, mirror(s, [(.85, -1.45), (3.35, -.78), (3.78, .45), (3.25, 1.48), (.95, 1.15)]), .46, .42)
        plate(b, STRIPE, mirror(s, [(1.65, -1.15), (2.85, -.70), (3.12, 1.15), (1.78, 1.02)]), .48, .025)
        # Massive twin thermal weapon pods on wingtips.
        nacelle(b, s * 3.35, .28, -2.05, 3.65, .72)
        spar(b, (s * 3.35, .28, -2.25), (s * 3.35, .28, -1.95), .32, LAMP, .24, 10)
        shroud_ring(b, s * 3.35, 1.22, -.05, 1.36, 1.72, .44, SKIN, DARK, 24)
        parts.append(('boss-rotor-' + ('port' if s < 0 else 'starboard'),
                      rotor_hub(1.30, 5, STRIPE, .26, .24), {'translation': [s * 3.35, 1.22, -.05]}))
        fin(b, s, .85, .36, [(1.75, 0), (2.45, .48), (3.45, 1.52), (3.80, 1.44), (3.48, .04)], .22, SKIN)
        spar(b, (s * .95, -.28, -3.45), (s * 1.12, -.16, -3.12), .11, LAMP)
    parts.extend([
        ('armor-l', armor_wing_plate(-1, 2.35, .52, .52), {'translation': [-1.62, .10, -.18]}),
        ('armor-r', armor_wing_plate(1, 2.35, .52, .52), {'translation': [1.62, .10, -.18]}),
        ('turret-0', turret_pod(2, 1.25), {'translation': [0, -1.04, -2.42]}),
    ])
    return finishes('33353D', 'FF6E38', 'FFA24D'), parts


STAGE_BUILDERS = {
    'boss-stage-0-harbor-warden': stage0_harbor_warden,
    'boss-stage-1-crosswind': stage1_crosswind,
    'boss-stage-2-blackout': stage2_blackout,
    'boss-stage-3-ridgekeeper': stage3_ridgekeeper,
    'boss-stage-4-whiteout': stage4_whiteout,
    'boss-stage-5-daybreak': stage5_daybreak,
    'boss-stage-6-downpour': stage6_downpour,
    'boss-stage-7-firebrand': stage7_firebrand,
    'boss-stage-8-borealis': stage8_borealis,
    'boss-stage-9-tempest': stage9_tempest,
}


if __name__ == '__main__':
    models = {
        'boss-gunship': gunship,
        'boss-storm': storm,
        'boss-interceptor': interceptor,
        **STAGE_BUILDERS,
    }
    sizes = {}
    for key, build in models.items():
        mats, parts = build()
        path = OUT / f'{key}.glb'
        write_glb(path, key, mats, parts)
        sizes[path.name] = path.stat().st_size

    manifest = OUT / 'manifest.json'
    original = manifest.read_text(encoding='utf-8')
    doc = json.loads(original)
    by_name = {row['name']: row for row in doc.get('assets', [])}
    for name, byte_len in sizes.items():
        by_name[name] = {'name': name, 'bytes': byte_len}

    ordered_names = [
        'helicopter-niko.glb',
        'helicopter-kyrie.glb',
        'airplane-niko.glb',
        'airplane-kyrie.glb',
        'boss-gunship.glb',
        'boss-storm.glb',
        'boss-interceptor.glb',
        *(f'{slug}.glb' for slug in STAGE_SLUGS),
    ]
    doc['assets'] = [by_name[n] for n in ordered_names if n in by_name]
    for n, row in by_name.items():
        if n not in ordered_names:
            doc['assets'].append(row)
    manifest.write_text(json.dumps(doc, indent=2) + ('\n' if original.endswith('\n') else ''), encoding='utf-8')
    print(f'Built {len(sizes)} boss GLBs; manifest now lists {len(doc["assets"])} assets.')
