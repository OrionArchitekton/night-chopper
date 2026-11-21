"""Bake deterministic 1024x1024 WebP PBR texture maps for GP01 aircraft and boss armor.

Run with: python3 dev/aircraft_art/pbr_bake.py
Outputs 5 maps under src/textures/gp01/ with total size <= 2.5 MB.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SIZE = 1024
QUALITY = 82
MAX_TOTAL_BYTES = int(2.5 * 1024 * 1024)
OUT = Path(__file__).resolve().parents[2] / 'src' / 'textures' / 'gp01'


def _smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _tile_noise(rng, coarse_h, coarse_w, out_size=SIZE):
    """Seamless bilinear-upsampled tileable value noise."""
    grid = rng.random((coarse_h, coarse_w), dtype=np.float32)
    y = np.linspace(0, coarse_h, out_size, endpoint=False, dtype=np.float32)
    x = np.linspace(0, coarse_w, out_size, endpoint=False, dtype=np.float32)
    y0 = np.floor(y).astype(np.int32) % coarse_h
    x0 = np.floor(x).astype(np.int32) % coarse_w
    y1 = (y0 + 1) % coarse_h
    x1 = (x0 + 1) % coarse_w
    fy = (y - np.floor(y))[:, None]
    fx = (x - np.floor(x))[None, :]
    fy = fy * fy * (3.0 - 2.0 * fy)
    fx = fx * fx * (3.0 - 2.0 * fx)
    top = grid[np.ix_(y0, x0)] * (1.0 - fx) + grid[np.ix_(y0, x1)] * fx
    bot = grid[np.ix_(y1, x0)] * (1.0 - fx) + grid[np.ix_(y1, x1)] * fx
    return top * (1.0 - fy) + bot * fy


def _fbm(rng, base_octaves):
    acc = np.zeros((SIZE, SIZE), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for ch, cw in base_octaves:
        acc += amp * _tile_noise(rng, ch, cw)
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def _height_to_normal(height, strength):
    """Compute seamless tangent-space normal map RGB uint8 for flipY=True WebGL textures."""
    dx = 0.5 * (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = 0.5 * (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nx = -dx
    ny = dy
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([
        (nx * inv_len * 0.5 + 0.5),
        (ny * inv_len * 0.5 + 0.5),
        (nz * inv_len * 0.5 + 0.5),
    ], axis=-1)
    return np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)


def _seam_groove(dist_px, width=3.2, depth=0.90):
    """V/U recessed panel seam with slight pillowed bevel shoulders."""
    groove = -depth * (1.0 - _smoothstep(0.6, width, dist_px))
    shoulder = 0.10 * np.exp(-((dist_px - width * 1.45) / (width * 0.8)) ** 2)
    return groove + shoulder


def _stamp_rivets(height, ao, metal, coords_px, radius=3.0):
    """Stamp countersunk flush aircraft rivets at integer/float pixel centers."""
    pad = int(radius * 2 + 2)
    yy, xx = np.mgrid[-pad:pad + 1, -pad:pad + 1].astype(np.float32)
    rr = np.hypot(xx, yy)
    ring = -0.35 * np.exp(-((rr - radius * 0.92) / 0.85) ** 2)
    head = 0.24 * (1.0 - _smoothstep(radius * 0.35, radius * 0.78, rr))
    delta_h = ring + head
    delta_ao = -0.22 * np.exp(-((rr - radius * 0.85) / 1.05) ** 2)
    delta_m = 0.55 * (1.0 - _smoothstep(radius * 0.35, radius * 0.82, rr))

    for cx, cy in coords_px:
        ix0 = int(round(cx)) - pad
        iy0 = int(round(cy)) - pad
        ys = (np.arange(iy0, iy0 + 2 * pad + 1) % SIZE)[:, None]
        xs = (np.arange(ix0, ix0 + 2 * pad + 1) % SIZE)[None, :]
        height[ys, xs] += delta_h
        ao[ys, xs] = np.minimum(ao[ys, xs], 1.0 + delta_ao)
        metal[ys, xs] = np.maximum(metal[ys, xs], delta_m)


def _stamp_bolts(height, ao, metal, rough, coords_px, radius=7.5):
    """Stamp heavy hex-style recessed washer + raised bolt heads for boss armor."""
    pad = int(radius * 1.8 + 2)
    yy, xx = np.mgrid[-pad:pad + 1, -pad:pad + 1].astype(np.float32)
    rr = np.hypot(xx, yy)
    ang = np.arctan2(yy, xx)
    hex_r = rr / np.cos(((ang + np.pi / 6.0) % (np.pi / 3.0)) - np.pi / 6.0)
    pocket = -0.55 * np.exp(-((rr - radius * 1.12) / 1.7) ** 2)
    bolt = 0.78 * (1.0 - _smoothstep(radius * 0.62, radius * 0.90, hex_r))
    recess = -0.25 * (1.0 - _smoothstep(radius * 0.25, radius * 0.42, rr))
    delta_h = pocket + bolt + recess
    delta_ao = 1.0 - 0.58 * np.exp(-((rr - radius * 1.05) / 2.2) ** 2)
    bolt_mask = 1.0 - _smoothstep(radius * 0.70, radius * 0.96, hex_r)

    for cx, cy in coords_px:
        ix0 = int(round(cx)) - pad
        iy0 = int(round(cy)) - pad
        ys = (np.arange(iy0, iy0 + 2 * pad + 1) % SIZE)[:, None]
        xs = (np.arange(ix0, ix0 + 2 * pad + 1) % SIZE)[None, :]
        height[ys, xs] += delta_h
        ao[ys, xs] = np.minimum(ao[ys, xs], delta_ao)
        metal[ys, xs] = np.maximum(metal[ys, xs], 0.88 * bolt_mask)
        rough[ys, xs] = rough[ys, xs] * (1.0 - 0.24 * bolt_mask)


def bake_airframe(rng):
    """Generate airframe-normal.webp and airframe-orm.webp."""
    px = np.arange(SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(px, px)

    brushed = _fbm(rng, [(16, 4), (48, 12), (192, 24), (512, 64)])
    grime = _fbm(rng, [(4, 4), (8, 8), (16, 16), (48, 48)])
    soot = _fbm(rng, [(6, 2), (14, 4), (28, 10)])

    height = (brushed - 0.5) * 0.14
    ao = np.full((SIZE, SIZE), 0.98, dtype=np.float32)
    rough = 0.90 + (brushed - 0.5) * 0.08 + (grime - 0.5) * 0.10
    metal = np.full((SIZE, SIZE), 0.06, dtype=np.float32)

    # Seamless staggered aircraft skin panels (512 px major bays + cross seams).
    dx_major = np.minimum(np.abs(xx - 0.0), np.minimum(np.abs(xx - 512.0), np.abs(xx - 1024.0)))
    dy_major = np.minimum(np.abs(yy - 0.0), np.minimum(np.abs(yy - 512.0), np.abs(yy - 1024.0)))
    dx_sub_top = np.where(yy < 512.0, np.abs(xx - 256.0), 999.0)
    dx_sub_bot = np.where(yy >= 512.0, np.abs(xx - 768.0), 999.0)
    dy_sub_left = np.where(xx < 512.0, np.abs(yy - 256.0), 999.0)
    dy_sub_right = np.where(xx >= 512.0, np.abs(yy - 768.0), 999.0)

    seam_dist = np.minimum.reduce([dx_major, dy_major, dx_sub_top, dx_sub_bot, dy_sub_left, dy_sub_right])

    # Inspection hatch (left-upper bay) & louver panel (right-lower bay).
    hx0, hy0, hx1, hy1 = 84.0, 72.0, 212.0, 200.0
    in_hx = (xx >= hx0) & (xx <= hx1)
    in_hy = (yy >= hy0) & (yy <= hy1)
    hatch_edge = np.minimum(
        np.where(in_hy, np.minimum(np.abs(xx - hx0), np.abs(xx - hx1)), 999.0),
        np.where(in_hx, np.minimum(np.abs(yy - hy0), np.abs(yy - hy1)), 999.0),
    )
    seam_dist = np.minimum(seam_dist, hatch_edge)

    lx0, ly0, lx1, ly1 = 588.0, 588.0, 716.0, 716.0
    in_lx = (xx >= lx0) & (xx <= lx1)
    in_ly = (yy >= ly0) & (yy <= ly1)
    louver_edge = np.minimum(
        np.where(in_ly, np.minimum(np.abs(xx - lx0), np.abs(xx - lx1)), 999.0),
        np.where(in_lx, np.minimum(np.abs(yy - ly0), np.abs(yy - ly1)), 999.0),
    )
    seam_dist = np.minimum(seam_dist, louver_edge)

    # Slight panel oil-canning pillow inside 256-px quarters.
    pillow = 0.08 * np.sin(np.pi * (xx % 256.0) / 256.0) * np.sin(np.pi * (yy % 256.0) / 256.0)
    height += pillow + _seam_groove(seam_dist, width=3.2, depth=0.92)

    # Recessed louver slats inside lower-right access hatch.
    for slot_y in range(608, 704, 16):
        mask_x = (xx >= 604.0) & (xx <= 700.0)
        dy_slot = yy - slot_y
        slot = np.where(mask_x & (dy_slot >= -4.5) & (dy_slot <= 4.5), 1.0 - np.abs(dy_slot) / 4.5, 0.0)
        height -= 0.72 * slot
        ao = np.minimum(ao, 1.0 - 0.55 * slot)

    # Seam occlusion, edge burnish, and aerodynamic soot streaks.
    seam_mask = 1.0 - _smoothstep(1.2, 5.2, seam_dist)
    ao = np.minimum(ao, 1.0 - 0.48 * seam_mask)
    ao *= 0.92 + 0.08 * grime
    rough += 0.06 * seam_mask + 0.05 * np.maximum(0.0, soot - 0.55)
    edge_wear = np.exp(-((seam_dist - 4.2) / 2.2) ** 2) * _smoothstep(0.45, 0.85, grime)
    rough -= 0.14 * edge_wear
    metal = np.maximum(metal, 0.62 * edge_wear)

    # Rivet rows along major seams, sub-seams, and hatch perimeters.
    rivets = []
    step = 24
    for x in range(12, SIZE, step):
        for y_line in (0, 512):
            rivets.append((x, y_line - 9))
            rivets.append((x, y_line + 9))
    for y in range(12, SIZE, step):
        for x_line in (0, 512):
            rivets.append((x_line - 9, y))
            rivets.append((x_line + 9, y))
    for x in range(12, 512, step):
        rivets.append((x, 256 - 9))
        rivets.append((x, 256 + 9))
    for x in range(524, 1024, step):
        rivets.append((x, 768 - 9))
        rivets.append((x, 768 + 9))
    for y in range(12, 512, step):
        rivets.append((256 - 9, y))
        rivets.append((256 + 9, y))
    for y in range(524, 1024, step):
        rivets.append((768 - 9, y))
        rivets.append((768 + 9, y))
    for p0x, p0y, p1x, p1y in [(hx0, hy0, hx1, hy1), (lx0, ly0, lx1, ly1)]:
        for t in range(int(p0x) + 12, int(p1x), 20):
            rivets.append((t, p0y + 8))
            rivets.append((t, p1y - 8))
        for t in range(int(p0y) + 12, int(p1y), 20):
            rivets.append((p0x + 8, t))
            rivets.append((p1x - 8, t))
    _stamp_rivets(height, ao, metal, rivets, radius=2.9)

    normal_rgb = _height_to_normal(height, strength=3.4)
    orm_rgb = np.stack([
        np.clip(ao * 255.0, 95, 255),
        np.clip(rough * 255.0, 172, 254),
        np.clip(metal * 255.0, 10, 220),
    ], axis=-1).astype(np.uint8)
    return Image.fromarray(normal_rgb, 'RGB'), Image.fromarray(orm_rgb, 'RGB')


def bake_boss_armor(rng):
    """Generate boss-armor-normal.webp and boss-armor-orm.webp."""
    px = np.arange(SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(px, px)

    fine = _fbm(rng, [(16, 16), (48, 48), (128, 128), (256, 256)])
    scorch = _fbm(rng, [(4, 4), (10, 10), (24, 24)])
    grain = _fbm(rng, [(32, 8), (96, 24)])

    height = (fine - 0.5) * 0.22 + (grain - 0.5) * 0.12
    ao = np.full((SIZE, SIZE), 0.98, dtype=np.float32)
    rough = 0.85 + (scorch - 0.5) * 0.14 + (fine - 0.5) * 0.08
    metal = np.full((SIZE, SIZE), 0.30, dtype=np.float32)

    # Heavy reactive armor slabs on a seamless 341.3 px (SIZE / 3) staggered layout.
    step = SIZE / 3.0
    dx_grid = np.minimum(xx % step, step - (xx % step))
    dy_grid = np.minimum(yy % step, step - (yy % step))
    # Staggered vertical seams inside alternating rows (clean brick-pattern reactive slabs).
    row_idx = (yy // step).astype(np.int32)
    offset_x = (xx + (row_idx % 2) * (step * 0.5)) % step
    dx_stagger = np.minimum(offset_x, step - offset_x)
    seam_dist = np.minimum(dy_grid, dx_stagger)

    # Chamfered raised armor slab plateau + deep seam channels.
    bevel = _smoothstep(4.0, 15.0, seam_dist)
    height += bevel * 0.65 + _seam_groove(seam_dist, width=4.6, depth=1.15)

    # Weld bead ripples along horizontal structural seams.
    weld_band = np.exp(-((dy_grid - 4.0) / 2.8) ** 2)
    weld_ripple = 0.5 + 0.5 * np.sin(xx * 0.35 + fine * 2.0)
    height += 0.32 * weld_band * weld_ripple
    metal = np.maximum(metal, 0.78 * weld_band)

    # Ballistic scorch marks and micro-gouges.
    gouge_mask = _smoothstep(0.76, 0.90, scorch)
    height -= 0.38 * gouge_mask * (0.4 + 0.6 * fine)
    ao *= 1.0 - 0.55 * (1.0 - _smoothstep(2.0, 11.0, seam_dist))
    ao *= 0.88 + 0.12 * fine
    rough = np.where(scorch > 0.64, rough + 0.10 * (scorch - 0.64), rough)
    edge_polish = np.exp(-((seam_dist - 12.0) / 4.0) ** 2)
    rough -= 0.18 * edge_polish
    metal = np.maximum(metal, 0.72 * edge_polish)

    # Heavy corner hex bolts on every armor tile.
    bolts = []
    for r in range(3):
        y0 = r * step
        shift = (r % 2) * (step * 0.5)
        for c in range(3):
            x0 = (c * step + shift) % SIZE
            for ox, oy in ((24, 24), (step - 24, 24), (24, step - 24), (step - 24, step - 24), (step * 0.5, 24), (step * 0.5, step - 24)):
                bolts.append(((x0 + ox) % SIZE, (y0 + oy) % SIZE))
    _stamp_bolts(height, ao, metal, rough, bolts, radius=7.5)

    normal_rgb = _height_to_normal(height, strength=4.2)
    orm_rgb = np.stack([
        np.clip(ao * 255.0, 85, 255),
        np.clip(rough * 255.0, 155, 254),
        np.clip(metal * 255.0, 65, 235),
    ], axis=-1).astype(np.uint8)
    return Image.fromarray(normal_rgb, 'RGB'), Image.fromarray(orm_rgb, 'RGB')


def bake_cockpit_mfd():
    """Generate high-contrast glowing dual avionics MFD texture (1024x1024)."""
    img = Image.new('RGB', (SIZE, SIZE), (10, 16, 22))
    draw = ImageDraw.Draw(img)

    # Outer metallic bezel & subtle mounting screws.
    draw.rectangle([16, 48, 1008, 976], outline=(42, 62, 74), width=6)
    draw.rectangle([28, 60, 496, 964], fill=(6, 18, 24), outline=(36, 118, 116), width=4)
    draw.rectangle([528, 60, 996, 964], fill=(4, 16, 22), outline=(36, 118, 116), width=4)

    # Left Screen: Primary Flight Display (Artificial Horizon + Tapes).
    pfd_x0, pfd_y0, pfd_x1, pfd_y1 = 44, 80, 480, 900
    cx, cy = (pfd_x0 + pfd_x1) // 2, (pfd_y0 + pfd_y1) // 2 - 20
    draw.rectangle([pfd_x0, pfd_y0, pfd_x1, cy], fill=(16, 62, 102))
    draw.rectangle([pfd_x0, cy, pfd_x1, pfd_y1], fill=(56, 36, 18))
    draw.line([pfd_x0, cy, pfd_x1, cy], fill=(80, 255, 215), width=5)

    # Pitch ladder rungs.
    for offset, half_w in ((-180, 86), (-120, 56), (-60, 74), (60, 74), (120, 56), (180, 86)):
        y = cy + offset
        draw.line([cx - half_w, y, cx - 22, y], fill=(92, 248, 210), width=3)
        draw.line([cx + 22, y, cx + half_w, y], fill=(92, 248, 210), width=3)
    # Roll bank arc and boresight symbol.
    draw.arc([cx - 150, cy - 190, cx + 150, cy + 110], start=210, end=330, fill=(92, 248, 210), width=3)
    draw.line([cx - 42, cy, cx - 12, cy, cx, cy + 14, cx + 12, cy, cx + 42, cy], fill=(255, 220, 90), width=5)

    # Speed & altitude vertical tapes.
    draw.rectangle([pfd_x0 + 6, pfd_y0 + 36, pfd_x0 + 58, pfd_y1 - 60], fill=(8, 24, 34), outline=(58, 210, 186), width=2)
    draw.rectangle([pfd_x1 - 58, pfd_y0 + 36, pfd_x1 - 6, pfd_y1 - 60], fill=(8, 24, 34), outline=(58, 210, 186), width=2)
    for y in range(pfd_y0 + 56, pfd_y1 - 76, 28):
        draw.line([pfd_x0 + 42, y, pfd_x0 + 58, y], fill=(104, 248, 220), width=2)
        draw.line([pfd_x1 - 58, y, pfd_x1 - 42, y], fill=(104, 248, 220), width=2)
    draw.polygon([(pfd_x0 + 58, cy), (pfd_x0 + 74, cy - 10), (pfd_x0 + 74, cy + 10)], fill=(255, 220, 90))
    draw.polygon([(pfd_x1 - 58, cy), (pfd_x1 - 74, cy - 10), (pfd_x1 - 74, cy + 10)], fill=(255, 220, 90))

    # Bottom heading tape.
    draw.rectangle([pfd_x0 + 20, pfd_y1 - 48, pfd_x1 - 20, pfd_y1 - 8], fill=(8, 28, 36), outline=(80, 245, 212), width=2)
    for x in range(pfd_x0 + 40, pfd_x1 - 30, 24):
        draw.line([x, pfd_y1 - 48, x, pfd_y1 - 34], fill=(110, 250, 220), width=2)

    # Right Screen: Tactical Radar & Turbine Telemetry.
    rad_cx, rad_cy = 740, 440
    for r, col in ((190, (36, 178, 158)), (135, (28, 148, 134)), (80, (24, 128, 118))):
        draw.ellipse([rad_cx - r, rad_cy - r, rad_cx + r, rad_cy + r], outline=col, width=3)
    draw.line([rad_cx - 200, rad_cy, rad_cx + 200, rad_cy], fill=(22, 116, 108), width=2)
    draw.line([rad_cx, rad_cy - 200, rad_cx, rad_cy + 200], fill=(22, 116, 108), width=2)
    # Radar sweep sector wedge + bright leading ray.
    draw.pieslice([rad_cx - 190, rad_cy - 190, rad_cx + 190, rad_cy + 190], start=232, end=274, fill=(18, 88, 78))
    draw.line([rad_cx, rad_cy, rad_cx + 14, rad_cy - 188], fill=(120, 255, 225), width=4)
    for r in (190, 135, 80):
        draw.ellipse([rad_cx - r, rad_cy - r, rad_cx + r, rad_cy + r], outline=(58, 232, 198), width=2)

    # Hostile blips (red-amber) & rescue beacons (emerald).
    for bx, by in ((rad_cx - 88, rad_cy - 102), (rad_cx + 94, rad_cy - 54), (rad_cx + 42, rad_cy + 118)):
        draw.polygon([(bx, by - 12), (bx + 12, by), (bx, by + 12), (bx - 12, by)], fill=(255, 92, 68), outline=(255, 210, 140))
    for rx, ry in ((rad_cx - 118, rad_cy + 72), (rad_cx + 110, rad_cy + 24)):
        draw.ellipse([rx - 10, ry - 10, rx + 10, ry + 10], outline=(98, 255, 152), width=3)

    # Engine torque & thermal bar graphs below radar + side gauges.
    for idx, (label_col, fill_h) in enumerate((((72, 248, 210), 188), ((255, 178, 72), 148), ((98, 255, 152), 204), ((72, 248, 210), 172))):
        bx0 = 564 + idx * 96
        draw.rectangle([bx0, 688, bx0 + 58, 912], fill=(8, 22, 28), outline=(44, 156, 148), width=2)
        draw.rectangle([bx0 + 6, 906 - fill_h, bx0 + 52, 906], fill=label_col)

    # Soft-key LED indicators along bottom edge of both MFDs.
    for sx in range(66, 466, 56):
        draw.rectangle([sx, 922, sx + 32, 944], fill=(42, 196, 172))
    for sx in range(564, 964, 56):
        col = (255, 168, 64) if sx == 732 else (42, 196, 172)
        draw.rectangle([sx, 922, sx + 32, 944], fill=col)

    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rng_air = np.random.default_rng(20261120)
    rng_boss = np.random.default_rng(20261121)

    air_n, air_orm = bake_airframe(rng_air)
    boss_n, boss_orm = bake_boss_armor(rng_boss)
    mfd = bake_cockpit_mfd()

    outputs = {
        'airframe-normal.webp': air_n,
        'airframe-orm.webp': air_orm,
        'cockpit-mfd.webp': mfd,
        'boss-armor-normal.webp': boss_n,
        'boss-armor-orm.webp': boss_orm,
    }
    total = 0
    for name, image in outputs.items():
        target = OUT / name
        image.save(target, 'WEBP', quality=QUALITY, method=6)
        size = target.stat().st_size
        total += size
        print(f'{name}: {image.size[0]}x{image.size[1]}, {size} bytes')

    print(f'Total size: {total} bytes ({total / (1024 * 1024):.3f} MB)')
    if total > MAX_TOTAL_BYTES:
        raise SystemExit(f'Texture budget exceeded: {total} > {MAX_TOTAL_BYTES}')


if __name__ == '__main__':
    main()
