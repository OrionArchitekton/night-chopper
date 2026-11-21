"""Build the Sunbird and Bluejay rescue aircraft. Run with Python 3.

Art units are metres, +Y is up and -Z is forward. Both aircraft retain a
7.90 m span and the handedness, local Y spin axis and mount of the SF-12 prop.
"""
from bisect import bisect_right
from math import cos, hypot, pi, sin, sqrt
from pathlib import Path

from glb import Batch, materials_for, write_glb
from helicopter import _box, nacelle, solid_fin, spar

PAINT, NAVY, GLASS, PEARL, PORT, STARBOARD, STEEL, SKY, ACCENT, MFD, FLIGHTSUIT, VISOR = range(12)
OUTPUT = Path(__file__).resolve().parents[2] / "public" / "gp01"


def lacquer(materials, index, name, hex_color, roughness, metallic, glass=False, alpha=None, emission=None):
    def linear(component):
        v = int(component, 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4

    rgb = [linear(hex_color[s:s + 2]) for s in (0, 2, 4)]
    material = dict(name=name, doubleSided=True,
                    pbrMetallicRoughness=dict(baseColorFactor=rgb + [1 if alpha is None else alpha],
                                              roughnessFactor=roughness,
                                              metallicFactor=metallic),
                    extras=dict(previewSurfaceKind=5 if glass else 0))
    if alpha is not None and alpha < 1.0:
        material["alphaMode"] = "BLEND"
    if emission is not None:
        material["emissiveFactor"] = [v * emission for v in rgb]
        material["extensions"] = {"KHR_materials_emissive_strength": dict(emissiveStrength=1.4)}
    if index == len(materials):
        materials.append(material)
    else:
        materials[index] = material


def palette(sunbird):
    mats = materials_for("niko" if sunbird else "kyrie", "airplane")
    lacquer(mats, PAINT, "Flight amber" if sunbird else "Glacier cyan",
            "F4A337" if sunbird else "35D2E6", .32, .22)
    lacquer(mats, NAVY, "Carbon blue", "172D43", .42, .20)
    lacquer(mats, GLASS, "Canopy deep glass", "224E63", .16, .35, True, alpha=.36)
    lacquer(mats, PEARL, "Rescue ivory", "FFF0CC" if sunbird else "DAF3F3", .42, .12)
    lacquer(mats, STEEL, "Brushed alloy", "829499", .32, .63)
    lacquer(mats, SKY, "Canopy sky glass", "8EBCC7", .16, .35, True, alpha=.44)
    lacquer(mats, ACCENT, "Burnt copper" if sunbird else "Deep ocean",
            "AD4C22" if sunbird else "246580", .35, .28)
    lacquer(mats, MFD, "Cockpit MFD", "0E3834", .22, .12, emission=.85)
    lacquer(mats, FLIGHTSUIT, "Pilot flight suit", "2B3A42" if sunbird else "23354A", .74, .05)
    lacquer(mats, VISOR, "Pilot visor", "0C1620", .16, .45)
    return mats


def sample(stations, coordinate):
    """Interpolate a spanwise or longitudinal cross-section."""
    i = max(0, min(len(stations) - 2,
                   bisect_right([row[0] for row in stations], coordinate) - 1))
    a, b = stations[i:i + 2]
    t = (coordinate - a[0]) / (b[0] - a[0])
    return tuple(lo + (hi - lo) * t for lo, hi in zip(a[1:], b[1:]))


def loft(batch, stations, skin, x=0, segments=24, depress=None):
    """Smooth oval shell from sections (z, half-width, center-y, half-height)."""
    rings, normals = [], []
    for i, (z, radius, y, height) in enumerate(stations):
        prev, nxt = stations[max(0, i - 1)], stations[min(i + 1, len(stations) - 1)]
        dz, dr, dy, dh = [v - u for u, v in zip(prev, nxt)]
        ring, ring_normals = [], []
        for j in range(segments):
            angle = j * 2 * pi / segments
            c, s = cos(angle), sin(angle)
            py = y + height * s
            if depress is not None:
                py -= depress(i, s)
            ring.append((x + radius * c, py, z))
            n = (height * c * dz, radius * s * dz,
                 -radius * s * (dy + dh * s) - height * dr * c * c)
            ring_normals.append(tuple(v / hypot(*n) for v in n))
        rings.append(ring)
        normals.append(ring_normals)
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for j in range(segments):
            k = (j + 1) % segments
            material = skin(i, (j + .5) * 2 * pi / segments)
            for verts in (((i, j), (i, k), (i + 1, k)), ((i, j), (i + 1, k), (i + 1, j))):
                batch.triangle(material, *(rings[r][c] for r, c in verts),
                               normals=[normals[r][c] for r, c in verts])
    for i, ring in enumerate((rings[0], rings[-1])):
        z, _, y, _ = stations[-1 if i else 0]
        for j, a in enumerate(ring):
            b = ring[(j + 1) % segments]
            batch.triangle(skin(len(stations) - 2 if i else 0, 0),
                           (x, y, z), *((a, b) if i else (b, a)))


BODY = [
    (-2.84, .43, .00, .42), (-2.76, .52, .00, .50), (-2.63, .57, .01, .54),
    (-2.46, .63, .01, .58), (-1.72, .64, .00, .60), (-1.30, .69, .01, .62),
    (-.54, .73, -.01, .60), (.36, .67, .02, .55), (.98, .53, .02, .44),
    (1.57, .39, .08, .34), (2.20, .24, .10, .23), (2.64, .14, .12, .15),
    (2.78, .05, .12, .08),
]


def fuselage(batch, sunbird):
    def livery(i, a):
        s = sin(a)
        if i == 0:
            return STEEL
        if i in (1, 2):
            return NAVY if i == 1 else PEARL
        if s < -.52:
            return NAVY
        if -.52 <= s < -.23:
            return ACCENT
        if i == 9:
            return PEARL
        if i in (3, 4) and s > .73:
            return ACCENT if sunbird else NAVY
        return PAINT

    def cockpit_well(i, s):
        if i in (5, 6) and s > .58:
            return .34 * ((s - .58) / .42)
        return 0.0

    loft(batch, BODY, livery, depress=cockpit_well)
    # The ring lips and radial shutters read as a recessed intake at the nose.
    loft(batch, [(-2.854, .34, 0, .33), (-2.845, .415, 0, .40)],
         lambda i, a: NAVY, segments=24)
    for i in range(12):
        a = i * pi / 6

        def point(radius, angle):
            return (radius * cos(angle), radius * sin(angle), -2.858)

        batch.quad(STEEL, point(.26, a), point(.27, a + .09),
                   point(.393, a + .19), point(.384, a + .06))

    for side in (-1, 1):
        for i in range(3):
            z = -2.24 + .20 * i
            loft(batch, [(z, .060, -.10, .072), (z + .08, .097, -.07, .11),
                         (z + .17, .094, -.055, .104), (z + .18, .069, -.055, .075)],
                 lambda ring, a: NAVY if ring == 2 else STEEL, side * (.57 + .017 * i), 10)


def canopy(batch, sunbird):
    # The open sky and horizon are two complementary lacquer patches on the
    # same compound surface. They stay legible in the game's night lighting.
    if sunbird:
        rows = [(-1.53,.35,.34,.15), (-1.30,.51,.35,.34), (-.82,.58,.35,.66),
                (-.74,.58,.35,.69), (-.09,.58,.35,.75), (.52,.51,.32,.65),
                (.61,.49,.32,.61), (.96,.35,.31,.40), (1.23,.21,.27,.24)]
    else:
        rows = [(-1.59,.26,.34,.15), (-1.33,.44,.35,.36), (-.86,.53,.36,.67),
                (-.80,.54,.36,.70), (-.12,.55,.36,.74), (.54,.45,.32,.62),
                (.61,.43,.32,.58), (.91,.30,.31,.40), (1.30,.18,.26,.21)]

    def panels(i, a):
        elevation = sin(a)
        if elevation < .36:
            return NAVY
        if i in (2, 5) or (sunbird and abs(cos(a)) < .095 and i in (3, 4)):
            return STEEL
        if i in (0, 7):
            return PAINT if i == 7 else NAVY
        # Reflection runs from the windshield onto the port shoulder of the
        # canopy. Keep a broad uninterrupted dark center pane on both birds.
        threshold = .49 if i < 4 else .64
        if cos(a) < -.22 and threshold < elevation < .98:
            return SKY
        return GLASS

    loft(batch, rows, panels, segments=32)


# Span, leading and trailing edge, dihedral height, section thickness.
SUN_WING = [
    (0, -1.33, 1.44, .03, .34), (.50, -1.32, 1.45, -.04, .34),
    (.90, -1.17, 1.18, -.22, .29), (1.31, -1.11, .97, -.31, .23),
    (2.05, -1.03, .91, -.12, .19), (2.94, -.86, .83, .12, .15),
    (3.48, -.66, .73, .21, .11), (3.78, -.43, .59, .25, .08),
    (3.92, -.21, .43, .27, .06), (3.95, -.03, .25, .28, .05),
]
JAY_WING = [
    (0, -1.50, 1.37, .02, .35), (.52, -1.48, 1.37, -.02, .34),
    (.89, -1.25, 1.05, -.09, .26), (1.30, -1.19, .85, -.08, .18),
    (2.12, -.83, .95, -.02, .16), (3.18, -.15, 1.06, .11, .12),
    (3.65, .18, 1.18, .20, .09), (3.79, .37, 1.21, .28, .07),
    (3.95, .70, 1.29, .57, .044),
]
SUN_STAB = [(0, 1.30, 2.72, .16, .13), (.57, 1.51, 2.74, .18, .12),
            (1.24, 1.78, 2.69, .23, .08), (1.59, 2.02, 2.56, .27, .06),
            (1.70, 2.19, 2.43, .29, .05)]
JAY_STAB = [(0, 1.32, 2.68, .16, .14), (.61, 1.48, 2.71, .18, .12),
            (1.13, 1.81, 2.74, .23, .09), (1.68, 2.25, 2.78, .28, .06)]
SECTION = [(0, 0), (.10, .56), (.30, .79), (.69, .45), (.76, .35), (1, 0)]


def skin_point(rows, side, span, chord, top=True, offset=0):
    lead, trail, y, depth = sample(rows, span)
    camber, = sample(SECTION, chord)
    return (side * span, y + depth * camber * (1 if top else -.56) + offset,
            lead + (trail - lead) * chord)


def wing(batch, rows, side, sunbird, stabilizer=False):
    # Paint boundaries follow spanwise dihedral and share vertices with the
    # underlying airfoil. No overlays are used for the recognition bands.
    if stabilizer:
        bands = [.76, .86, 1.18, 1.29]
    elif sunbird:
        bands = [.93, 1.23, 2.43, 2.78, 2.97, 3.34, 3.52]
    else:
        bands = [.94, 1.28, 2.31, 2.46, 2.70, 3.09, 3.42]
    span = sorted(set([row[0] for row in rows] + bands))
    chords = [0, .10, .30, .69, .706, .76, 1]
    for x0, x1 in zip(span, span[1:]):
        for c0, c1 in zip(chords, chords[1:]):
            for top in (True, False):
                material = PAINT
                if stabilizer:
                    if .76 <= x0 < .86 or x0 >= 1.29:
                        material = PEARL if sunbird else NAVY
                elif sunbird:
                    if x0 >= 3.52 or .93 <= x0 < 1.23:
                        material = NAVY
                    elif 2.43 <= x0 < 2.78 or 2.97 <= x0 < 3.34:
                        material = PEARL
                    elif c1 <= .10 and x0 < 2.43:
                        material = ACCENT
                else:
                    if x0 >= 3.42 or .94 <= x0 < 1.28 or (c0 >= .76 and x0 > 1.28):
                        material = NAVY
                    elif 2.31 <= x0 < 2.46 or 2.70 <= x0 < 3.09:
                        material = PEARL
                if not top and c0 >= .76:
                    material = ACCENT
                if .69 == c0 and x0 > .86:
                    material = NAVY
                corners = [(x0, c0), (x0, c1), (x1, c1), (x1, c0)]
                if (side > 0) != top:
                    corners.reverse()
                batch.quad(material, *(skin_point(rows, side, x, c, top) for x, c in corners))
    x = span[-1]
    for c, d in zip(chords, chords[1:]):
        poly = [skin_point(rows, side, x, c), skin_point(rows, side, x, d),
                skin_point(rows, side, x, d, False), skin_point(rows, side, x, c, False)]
        poly = list(dict.fromkeys(poly))
        if side < 0:
            poly.reverse()
        for i in range(1, len(poly) - 1):
            batch.triangle(NAVY, poly[0], poly[i], poly[i + 1])


def wing_insignia(batch, rows, side, sunbird):
    """Stencil the inboard upper panel. Split polygons along every skin fold."""
    # Both wings carry the rescue service insignia. One strong graphic and
    # one paired numeral survive better here than a field of fine stencils.
    def clip(poly, axis, boundary, keep_above):
        result = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            inside = p[axis] >= boundary if keep_above else p[axis] <= boundary
            q_inside = q[axis] >= boundary if keep_above else q[axis] <= boundary
            if inside:
                result.append(p)
            if inside != q_inside:
                t = (boundary - p[axis]) / (q[axis] - p[axis])
                result.append(tuple(a + t*(b-a) for a, b in zip(p, q)))
        return result

    def stencil(color, outline):
        # Stay on the broad, near-planar segment behind maximum camber. The
        # starboard Sunbird glyph crosses a span station, so split it there.
        poly = [(1.34 + .92*x, .31 + .355*y) for x, y in outline]
        for start, end in zip(rows, rows[1:]):
            cells = clip(clip(poly, 0, start[0], True), 0, end[0], False)
            verts = [skin_point(rows, side, x, y, offset=.012) for x, y in cells]
            for i in range(1,len(verts)-1):
                a,b,c = verts[0],verts[i],verts[i+1]
                area = (b[2]-a[2])*(c[0]-a[0]) - (c[2]-a[2])*(b[0]-a[0])
                if abs(area) > 1e-8:
                    batch.triangle(color, a, *((b,c) if area > 0 else (c,b)))

    if side < 0:
        if sunbird:
            # Winged sun, the copper roundel framed in swept cream feathers.
            stencil(NAVY,[(.04,.29),(.45,.41),(.50,.84),(.15,.63)])
            stencil(NAVY,[(.96,.29),(.55,.41),(.50,.84),(.85,.63)])
            stencil(PEARL,[(.02,.15),(.43,.34),(.50,.57),(.13,.42)])
            stencil(PEARL,[(.98,.15),(.57,.34),(.50,.57),(.87,.42)])
            stencil(PEARL,[(.50,.14),(.62,.33),(.50,.52),(.38,.33)])
        else:
            # Angular jay head with a swept-back crest and sharp pale beak.
            stencil(NAVY,[(.05,.08),(.69,.31),(.88,.74),(.39,.60)])
            stencil(PEARL,[(.33,.18),(.73,.20),(.94,.54),(.68,.46)])
            stencil(PEARL,[(.37,.65),(.82,.71),(.66,.87),(.49,.81)])
    else:
        # Pairs set in an original open, squared stencil face.
        for digit,origin in [('0',.03),('1' if sunbird else '2',.52)]:
            def bar(x, y, w, h):
                stencil(NAVY,[(origin+x,y),(origin+x+w,y),(origin+x+w,y+h),(origin+x,y+h)])
            if digit == '0':
                bar(0,.08,.40,.18)
                bar(0,.26,.12,.51)
                bar(.28,.26,.12,.51)
                bar(0,.77,.40,.18)
            elif digit == '1':
                bar(.14,.08,.14,.70)
                bar(.02,.19,.12,.16)
                bar(.02,.78,.38,.17)
            else:
                bar(0,.08,.40,.17)
                bar(.28,.25,.12,.18)
                bar(0,.43,.40,.16)
                bar(0,.59,.12,.19)
                bar(0,.78,.40,.17)


def fillet(batch, side, sunbird):
    # Saddle between the upper flank and the wing. Shoulder narrows toward
    # its nose and tapers into a long trailing-edge fairing.
    rows = [(-1.49,.52,.56,.40,.26),(-1.14,.42,.84,.52,.15),
            (-.67,.41,.99,.52,.06),(-.07,.42,1.08,.47,.00),
            (.64,.42,1.06,.39,-.06),(1.12,.38,.78,.32,-.085),
            (1.47,.31,.44,.28,-.085)]
    for a, b in zip(rows, rows[1:]):
        def point(row, t):
            z, inner, outer, height, lip = row
            return (side*(inner + (outer-inner)*t), lip+(height-lip)*(1-t)**1.75, z)
        for u, v in zip((0,.32,.70,.87),(.32,.70,.87,1.)):
            color = PAINT if u < .70 else ACCENT if u == .70 else NAVY
            pts = [point(a,u),point(b,u),point(b,v),point(a,v)]
            if side < 0:
                pts.reverse()
            batch.quad(color, *pts)


def tail_fin(batch, side, sunbird):
    # The Sunbird's tall single rudder balances its broad gull wing. Two
    # outward-canted foils over the Bluejay's tail booms split its rear outline.
    if sunbird:
        rows = [(0,.84,2.76),(.32,1.24,2.76),(.90,1.76,2.69),
                (1.21,2.00,2.59),(1.43,2.21,2.47),(1.46,2.30,2.42)]
        x0, y0, rake = 0., .23, 0.
    else:
        rows = [(0,1.29,2.73),(.28,1.48,2.75),(.60,1.81,2.74),
                (.86,1.98,2.68),(1.04,2.13,2.55)]
        x0, y0, rake = side * .90, .22, side * .42

    def point(flank, row, chord):
        h, lead, trail = row
        width = .083 * (1 - .70*h/rows[-1][0]) * (1 - .54*chord)
        return (x0+rake*h+flank*width, y0+h, lead+(trail-lead)*chord)

    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for flank in (-1, 1):
            for c,d in ((0,.63),(.63,.66),(.66,1)):
                color = NAVY if c == .63 or (not sunbird and i == 2) else PAINT
                if i == len(rows)-2:
                    color = PEARL
                pts = [point(flank,a,c),point(flank,b,c),point(flank,b,d),point(flank,a,d)]
                batch.quad(color, *(pts if flank > 0 else pts[::-1]))
        for c, order in ((0,1),(1,-1)):
            pts = [point(-1,a,c),point(-1,b,c),point(1,b,c),point(1,a,c)]
            batch.quad(PAINT, *pts[::order])
    cap = rows[-1]
    batch.quad(PEARL,point(-1,cap,0),point(-1,cap,1),point(1,cap,1),point(1,cap,0))


def cockpit_interior(batch):
    """Recessed cockpit tub floor, side consoles, aft bulkhead, and front glare shield."""
    _box(batch, NAVY, -.39, .39, .31, .36, -1.32, .38)
    for side in (-1, 1):
        _box(batch, NAVY, side * .26, side * .41, .35, .51, -1.26, .34)
        # Side switch console trim.
        _box(batch, STEEL, side * .28, side * .37, .51, .535, -.95, .05)
    # Aft cockpit pressure bulkhead behind ejection seat.
    _box(batch, NAVY, -.38, .38, .35, .74, .28, .40)
    # Forward glare shield cowl & HUD glass combiner frame.
    _box(batch, NAVY, -.31, .31, .48, .66, -1.24, -.94)
    batch.quad(GLASS, (-.11, .67, -1.04), (.11, .67, -1.04), (.09, .78, -.97), (-.09, .78, -.97))


def cockpit_mfd_node():
    """Dedicated named cockpit-mfd child node with explicit UV-mapped dual avionics screen."""
    mfd = Batch()
    hw, hh = .21, .085
    tilt = .06
    _box(mfd, NAVY, -hw - .02, hw + .02, -hh - .015, hh + .015, -.03, .02)
    mfd.quad(
        MFD,
        (-hw, -hh, .022 + tilt * .5),
        (hw, -hh, .022 + tilt * .5),
        (hw, hh, .022 - tilt * .5),
        (-hw, hh, .022 - tilt * .5),
        uvs=((0, 0), (1, 0), (1, 1), (0, 1)),
    )
    return mfd


def pilot_seat_node(sunbird):
    """Dedicated named pilot-seat child node with ejection seat, stick, pilot torso & helmet."""
    seat = Batch()
    # Ejection seat bucket, tall armored backrest & twin headrest rails.
    _box(seat, NAVY, -.16, .16, 0, .07, -.15, .14)
    _box(seat, STEEL, -.15, .15, .07, .48, .08, .16)
    _box(seat, NAVY, -.10, .10, .48, .61, .06, .15)
    _box(seat, ACCENT, -.03, .03, .61, .645, .04, .11)
    # Center control stick.
    spar(seat, (0, .04, -.22), (0, .24, -.27), .020, STEEL, count=6)
    spar(seat, (0, .24, -.27), (0, .29, -.24), .026, NAVY, count=6)
    # Pilot legs, flight-suit torso, rescue harness & arms.
    _box(seat, FLIGHTSUIT, -.13, .13, .07, .17, -.14, .06)
    _box(seat, FLIGHTSUIT, -.135, .135, .17, .43, -.05, .09)
    _box(seat, PAINT if sunbird else PEARL, -.10, .10, .24, .44, -.065, -.02)
    for side in (-1, 1):
        spar(seat, (side * .135, .38, .01), (side * .09, .26, -.18), .038, FLIGHTSUIT, .030, 6)
    # Neck, flight helmet & wrap-around visor.
    spar(seat, (0, .43, .01), (0, .49, 0), .044, FLIGHTSUIT, count=8)
    nacelle(seat, [
        (-.105, 0, .55, .068, .068),
        (-.05, 0, .55, .104, .104),
        (.04, 0, .55, .108, .108),
        (.105, 0, .55, .078, .078),
    ], [PEARL, PEARL, PEARL], (PEARL, PEARL), 12)
    _box(seat, ACCENT, -.022, .022, .58, .664, -.06, .08)
    nacelle(seat, [
        (-.112, 0, .545, .072, .045),
        (-.06, 0, .545, .102, .054),
        (-.015, 0, .545, .098, .048),
    ], [VISOR, VISOR], (VISOR, VISOR), 12)
    return seat


def airframe_details(batch, main, sunbird):
    """Riveted hull spine, ventral radiator scoop, cowl blisters, and wing flap actuator pods."""
    # Dorsal avionics spine & VHF blade antenna behind canopy.
    _box(batch, NAVY, -.07, .07, .33, .45, 1.15, 1.65)
    for side in (-1, 1):
        # Lower cowl cheek sensor/cannon blisters.
        nacelle(batch, [
            (-2.34, side * .54, -.24, .055, .045),
            (-2.05, side * .57, -.24, .095, .075),
            (-1.62, side * .55, -.24, .065, .055),
        ], [STEEL, NAVY], (STEEL, NAVY), 10)
        # Underwing flap actuator fairings & control-surface hinge pods along trailing flap seam.
        for span in (1.42, 2.30, 3.12):
            p_lead = skin_point(main, side, span, .62, top=False)
            p_mid = skin_point(main, side, span, .73, top=False)
            p_aft = skin_point(main, side, span, .86, top=False)
            nacelle(batch, [
                (p_lead[2], p_lead[0], p_lead[1] - .025, .024, .022),
                (p_mid[2], p_mid[0], p_mid[1] - .042, .048, .040),
                (p_aft[2], p_aft[0], p_aft[1] - .018, .018, .016),
            ], [NAVY, STEEL], (NAVY, NAVY), 8)
    # Ventral intercooler scoop fairing under center fuselage.
    nacelle(batch, [
        (-1.62, 0, -.58, .12, .06),
        (-1.42, 0, -.61, .21, .11),
        (-.74, 0, -.60, .20, .10),
        (-.18, 0, -.52, .11, .05),
    ], [STEEL, NAVY, PAINT if sunbird else ACCENT], (NAVY, NAVY), 12)
    # Dorsal blade antenna behind cockpit.
    solid_fin(batch, [(1.30, .42), (1.45, .70), (1.62, .68), (1.56, .42)], 0, .036, STEEL)


def propeller(sunbird):
    rotor = Batch()
    count = 3 if sunbird else 4
    # Cambered paddles widen near mid-span and sweep back into a short high-
    # contrast tip. All surfaces live on the original propeller pivot.
    sections = [(.18,-.075,.082,.043),(.38,-.106,.14,.052),
                (.68,-.099,.212,.043),(.86,-.050,.227,.032),
                (.94,.005,.213,.021),(1.046,.105,.170,.012)]
    for i in range(count):
        angle = .18 + i*2*pi/count

        def section(row):
            r, l, h, depth = row
            def vertex(t, y):
                return (r*cos(angle)-t*sin(angle), y, r*sin(angle)+t*cos(angle))
            return [vertex(l,-depth),vertex(h,0),vertex(h,depth),vertex(l,0)]
        for j,(a,b) in enumerate(zip(sections,sections[1:])):
            p,q = section(a),section(b)
            color = PEARL if j >= 3 else STEEL if j == 0 else NAVY
            for k in range(4):
                rotor.quad(color,p[k],p[(k+1)%4],q[(k+1)%4],q[k])
        rotor.quad(PEARL,*section(sections[-1]))
        # Pitch collar cuff at blade root.
        spar(rotor, (.08 * cos(angle), 0, .08 * sin(angle)),
             (.19 * cos(angle), 0, .19 * sin(angle)), .048, STEEL, .042, 8)
    spar(rotor, (0, -.04, 0), (0, .04, 0), .13, NAVY, .11, 12)
    return rotor


def generate(pilot):
    sunbird = pilot == "niko"
    airframe = Batch()
    fuselage(airframe, sunbird)
    cockpit_interior(airframe)
    canopy(airframe, sunbird)
    # Static spinner is a solid of revolution centered on the spinning hub.
    loft(airframe, [(-3.225,.033,0,.033),(-3.17,.166,0,.166),
                    (-3.05,.265,0,.265),(-2.98,.296,0,.296),(-2.961,.295,0,.295)],
         lambda i,a: (PEARL if sunbird else PAINT) if i < 3 else STEEL)
    main = SUN_WING if sunbird else JAY_WING
    for side in (-1,1):
        wing(airframe, main, side, sunbird)
        wing_insignia(airframe, main, side, sunbird)
        wing(airframe, SUN_STAB if sunbird else JAY_STAB, side, sunbird, stabilizer=True)
        fillet(airframe, side, sunbird)
        lead, trail, height, depth = sample(main, 3.87)
        z = lead + (trail - lead)*.33
        loft(airframe, [(z-.059,.020,height+.032,.018),(z-.02,.051,height+.040,.046),
                        (z+.05,.047,height+.040,.043),(z+.071,.020,height+.028,.018)],
             lambda i,a: PORT if side < 0 else STARBOARD, side*3.88, 8)
        if not sunbird:
            loft(airframe, [(1.59,.035,.22,.04),(1.80,.095,.23,.115),
                            (2.36,.091,.25,.11),(2.72,.038,.27,.05)],
                 lambda i,a: ACCENT if sin(a) < .60 else PAINT, side*.90, 12)
            tail_fin(airframe, side, False)
    if sunbird:
        tail_fin(airframe, 0, True)
    airframe_details(airframe, main, sunbird)
    name = "SF-12 " + ("Sunbird 01" if sunbird else "Bluejay 02")
    airframe_children = [
        ("cockpit-mfd", cockpit_mfd_node(), dict(translation=[0, .57, -.96])),
        ("pilot-seat", pilot_seat_node(sunbird), dict(translation=[0, .34, -.22])),
    ]
    write_glb(OUTPUT / f"airplane-{pilot}.glb", "airplane-" + pilot.title(), palette(sunbird), [
        (name, airframe, {}, airframe_children),
        ("propeller", propeller(sunbird), dict(translation=[0,0,-2.950000047683716],
                                                rotation=[sqrt(.5),0,0,sqrt(.5)])),
    ])


if __name__ == "__main__":
    for pilot_name in ("niko", "kyrie"):
        generate(pilot_name)
