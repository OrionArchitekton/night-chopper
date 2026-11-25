#!/usr/bin/env python3
"""Generate high-DPI annotated diagnostic plates from live captures."""

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

AUDIT_DIR = Path(__file__).resolve().parents[1]
RAW_DIR = AUDIT_DIR / "evidence" / "raw"
OUT_DIR = AUDIT_DIR / "evidence" / "annotated"
TELEMETRY_PATH = AUDIT_DIR / "telemetry" / "live-render-metrics.json"


def load_font(size: int, bold: bool = False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


FONT_TITLE = load_font(22, bold=True)
FONT_SUB = load_font(15, bold=False)
FONT_BADGE = load_font(15, bold=True)
FONT_BODY = load_font(14, bold=False)
FONT_MONO = load_font(13, bold=True)


def compute_lum_hist(img: Image.Image):
    rgb = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    hist, _ = np.histogram(lum, bins=32, range=(0.0, 1.0))
    return hist, float(lum.mean()), float(np.percentile(lum, 5)), float(np.percentile(lum, 95))


def draw_histogram_panel(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, img: Image.Image, label: str):
    hist, mean_lum, p5, p95 = compute_lum_hist(img)
    draw.rectangle([x, y, x + w, y + h], fill=(11, 20, 30), outline=(64, 96, 120), width=1)
    draw.text((x + 10, y + 8), f"LUMINANCE PROFILE: {label}", fill=(162, 214, 238), font=FONT_MONO)
    stats = f"mean {mean_lum:.3f} | P05 {p5:.3f} | P95 {p95:.3f} | DR {p95 / max(p5, 0.004):.1f}x"
    draw.text((x + 10, y + 26), stats, fill=(214, 229, 240), font=FONT_MONO)
    gx, gy = x + 12, y + 50
    gw, gh = w - 24, h - 62
    max_val = max(int(hist.max()), 1)
    bw = gw / len(hist)
    for i, count in enumerate(hist):
        bh = int((count / max_val) * gh)
        bx0 = int(gx + i * bw)
        bx1 = int(gx + (i + 1) * bw - 1)
        color = (240, 120, 90) if i >= 30 else ((100, 155, 220) if i <= 1 else (96, 205, 190))
        draw.rectangle([bx0, gy + gh - bh, max(bx0 + 1, bx1), gy + gh], fill=color)
    draw.line([gx, gy + gh, gx + gw, gy + gh], fill=(95, 125, 145), width=1)


def wrap_text(text: str, width_chars: int):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        if len(cur) + len(w) + 1 <= width_chars:
            cur = f"{cur} {w}".strip()
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def build_plate(spec: dict, telemetry_map: dict):
    src_path = RAW_DIR / spec["src"]
    if not src_path.exists():
        print(f"SKIP missing {src_path}")
        return False

    raw = Image.open(src_path).convert("RGB")
    rw, rh = raw.size

    # Normalize main viewport to 1080x608 on a 1680x1040 dark slate diagnostic canvas
    canvas_w, canvas_h = 1680, 1040
    canvas = Image.new("RGB", (canvas_w, canvas_h), (8, 14, 22))
    draw = ImageDraw.Draw(canvas)

    # Top banner
    draw.rectangle([0, 0, canvas_w, 64], fill=(13, 24, 36))
    draw.text((24, 10), spec["title"], fill=(242, 247, 250), font=FONT_TITLE)
    draw.text((24, 38), f"Source: evidence/raw/{spec['src']} ({rw}x{rh}) | Baseline: main @ 4d15f59 | {spec['subtitle']}", fill=(140, 185, 210), font=FONT_SUB)

    # Paste main image resized preserving aspect ratio inside 1060x596 at (24, 80)
    main_box_w, main_box_h = 1060, 596
    scale = min(main_box_w / rw, main_box_h / rh)
    mw, mh = int(rw * scale), int(rh * scale)
    mx = 24 + (main_box_w - mw) // 2
    my = 80 + (main_box_h - mh) // 2
    main_resized = raw.resize((mw, mh), Image.Resampling.LANCZOS)
    canvas.paste(main_resized, (mx, my))
    draw.rectangle([mx - 1, my - 1, mx + mw + 1, my + mh + 1], outline=(72, 108, 134), width=2)

    # Draw ROI boxes + numbered badges on main image + zoomed crops on the right column
    right_x = 1104
    right_w = canvas_w - right_x - 24
    crop_y = 80
    for idx, callout in enumerate(spec["callouts"], start=1):
        rx0, ry0, rx1, ry1 = callout["roi"]  # normalized [0..1]
        color = tuple(callout.get("color", (255, 168, 76)))

        # Box on main image
        bx0 = mx + int(rx0 * mw)
        by0 = my + int(ry0 * mh)
        bx1 = mx + int(rx1 * mw)
        by1 = my + int(ry1 * mh)
        draw.rectangle([bx0, by0, bx1, by1], outline=color, width=3)
        draw.rectangle([bx0, max(my, by0 - 22), bx0 + 102, max(my + 22, by0)], fill=color)
        draw.text((bx0 + 6, max(my + 2, by0 - 20)), f"[{idx}] {callout['id']}", fill=(10, 14, 18), font=FONT_MONO)

        # Extract zoom crop from original resolution
        cx0 = max(0, min(rw - 16, int(rx0 * rw)))
        cy0 = max(0, min(rh - 16, int(ry0 * rh)))
        cx1 = max(cx0 + 16, min(rw, int(rx1 * rw)))
        cy1 = max(cy0 + 16, min(rh, int(ry1 * rh)))
        crop = raw.crop((cx0, cy0, cx1, cy1))

        panel_h = 212
        draw.rectangle([right_x, crop_y, right_x + right_w, crop_y + panel_h], fill=(13, 22, 33), outline=color, width=2)
        crop_target_w, crop_target_h = 250, 150
        c_scale = min(crop_target_w / crop.width, crop_target_h / crop.height)
        cw_r, ch_r = max(1, int(crop.width * c_scale)), max(1, int(crop.height * c_scale))
        resample = Image.Resampling.NEAREST if c_scale >= 2.0 else Image.Resampling.LANCZOS
        crop_resized = crop.resize((cw_r, ch_r), resample)
        canvas.paste(crop_resized, (right_x + 10, crop_y + 38))
        draw.text((right_x + 10, crop_y + 8), f"[{idx}] {callout['id']}: {callout['label']}", fill=color, font=FONT_BADGE)

        # Finding text beside crop
        tx = right_x + 272
        ty = crop_y + 38
        for line in wrap_text(callout["note"], 36)[:7]:
            draw.text((tx, ty), line, fill=(224, 234, 242), font=FONT_BODY)
            ty += 19

        crop_y += panel_h + 14

    # Telemetry & diagnostic summary strip at bottom-left under main viewport
    sum_x, sum_y, sum_w, sum_h = 24, 694, 1060, 322
    draw.rectangle([sum_x, sum_y, sum_x + sum_w, sum_y + sum_h], fill=(12, 21, 31), outline=(64, 96, 120), width=1)
    draw.text((sum_x + 14, sum_y + 12), "DIAGNOSTIC SUMMARY AND RENDER TELEMETRY", fill=(162, 214, 238), font=FONT_BADGE)

    ty = sum_y + 42
    tel = telemetry_map.get(spec.get("telemetryRef", ""), {})
    ren = str(tel.get("unmaskedRenderer", "N/A"))
    if len(ren) > 34:
        ren = ren[:31] + "..."
    tel_line = (
        f"GPU: {ren} | "
        f"Draws: {tel.get('renderCalls', 'N/A')} | Tris: {tel.get('renderTriangles', 'N/A')} | "
        f"HDR: {tel.get('hdrProbeStatus', 'None')} | Exp: {tel.get('toneMappingExposure', 'N/A')} | "
        f"WaterRefl: {tel.get('waterReflectionActive', 'N/A')}"
    )
    draw.text((sum_x + 14, ty), tel_line, fill=(130, 235, 195), font=FONT_MONO)
    ty += 28
    for line in wrap_text(spec["summary"], 112)[:9]:
        draw.text((sum_x + 14, ty), line, fill=(225, 235, 242), font=FONT_BODY)
        ty += 22

    # Luminance histogram on bottom-right
    draw_histogram_panel(draw, right_x, 760, right_w, 256, raw, spec["src"])

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / spec["out"]
    canvas.save(out_path, format="PNG")
    print(f"Wrote {out_path}")
    return True


PLATES = [
    {
        "out": "diag-01-harbor-water-clipping.png",
        "src": "stage-01-clean-vista.png",
        "telemetryRef": "stage-1-vista",
        "title": "DIAGNOSTIC PLATE 01: STAGE 01 HARBOR LIGHTS, WATER CLIPPING & SCALE",
        "subtitle": "Severity: BLOCKING (Water Grid Clipping + Miniature Vessel Scale + Giant Boulders)",
        "summary": (
            "Stage 01 Harbor Lights merges two incompatible fidelity tiers on the same shoreline. "
            "First, the 96x96 segment 1000x1000m water plane (10.42m triangles) drops up to -0.49m in wave troughs "
            "from y=-0.75m down to -1.24m, clipping along submerged quay skirts and diagonal reflection tears. "
            "Second, fleet-cutter.glb measures 7.90m (shorter than 7.95m Niko) while oversized faceted boulders ring the quay."
        ),
        "callouts": [
            {"id": "GFX-001", "label": "Water Clipping & Tear", "roi": [0.60, 0.64, 0.98, 0.98], "color": (255, 108, 92),
             "note": "Coarse 10.42m water vertices and diagonal reflection cut expose sawtooth discontinuities along harbor seawalls."},
            {"id": "GFX-010", "label": "Inverted Vessel Scale", "roi": [0.43, 0.62, 0.72, 0.90], "color": (255, 196, 86),
             "note": "7.95m Sunbird helicopter nearly matches entire 7.90m cutter ship and dwarfs 2-story harbor blocks and cars."},
            {"id": "GFX-018", "label": "UFO Drone & Legacy Boxes", "roi": [0.46, 0.36, 0.76, 0.62], "color": (122, 224, 240),
             "note": "Retro flying-saucer shield drone, jagged sky clouds, and bare background towers clash with Cycles storefronts."},
        ],
    },
    {
        "out": "diag-02-canal-backdrop-and-reflections.png",
        "src": "stage-02-clean-vista.png",
        "telemetryRef": "stage-2-vista",
        "title": "DIAGNOSTIC PLATE 02: STAGE 02 CANAL DISTRICT, SKY SEAM & WATER REFLECTION",
        "subtitle": "Severity: WARNING (180deg Sky Repeat Seam + 512px Reflector + Legacy Box Collisions)",
        "summary": (
            "Canal District shows crisp parallax interior windows on foreground brick blocks, yet suffers three jarring "
            "artifacts: repeating circular polka-dot ring ripples tiled uniformly across the canal floor, a diagonal "
            "planar reflection cutoff seam at left center, and coarse faceted rocks bordering the quay beside flying-saucer "
            "shield drones."
        ),
        "callouts": [
            {"id": "GFX-003", "label": "Polka-Dot Canal Ring Grid", "roi": [0.34, 0.45, 0.72, 0.90], "color": (255, 196, 86),
             "note": "district-water.js / world water stamps uniform concentric ring ripples in a grid across the entire canal floor."},
            {"id": "GFX-001", "label": "Planar Reflector Seam", "roi": [0.24, 0.34, 0.48, 0.78], "color": (122, 224, 240),
             "note": "512x288 Reflector target clips diagonally along bridge shadow geometry without smooth Fresnel roughness masking."},
            {"id": "GFX-018", "label": "Genre Mismatch & Coarse Rocks", "roi": [0.38, 0.14, 0.80, 0.46], "color": (255, 128, 110),
             "note": "Flying-saucer shield UFO and solid wire bars sit beside rough non-indexed boulders and miniature trains."},
        ],
    },
    {
        "out": "diag-03-islands-foliage-and-shoreline.png",
        "src": "stage-03-low-hover-closeup.png",
        "telemetryRef": "stage-3-closeup",
        "title": "DIAGNOSTIC PLATE 03: STAGE 03 SCORCHED ISLANDS, SHORE STEP & FOLIAGE",
        "subtitle": "Severity: BLOCKING (Submerged Water Checkerboard + Mixed Primitive/Card Foliage)",
        "summary": (
            "Scorched Islands highlights both the high-contrast tropical palette potential and the collision between coarse "
            "terrain/water grids and multi-generation foliage. Wave trough excursion drops water triangles beneath island bases "
            "while legacy geometric trees (vegetation-geometry.js) and crisp foliage-cards.js sprites share the same ridge."
        ),
        "callouts": [
            {"id": "GFX-001", "label": "Shoreline Wave Clipping", "roi": [0.12, 0.55, 0.48, 0.88], "color": (255, 108, 92),
             "note": "Shallow terrain perimeter drops under water troughs, exposing polygonal triangle cutouts along island beaches."},
            {"id": "GFX-015", "label": "Polyhedral vs Card Foliage", "roi": [0.54, 0.32, 0.86, 0.64], "color": (255, 196, 86),
             "note": "Coarse 280-tri faceted canopies coexist with alpha-tested foliage-albedo.webp billboards bypassed by KTX2 loader."},
            {"id": "GFX-027", "label": "Weak Rotor Wash & Contact", "roi": [0.36, 0.28, 0.62, 0.54], "color": (122, 224, 240),
             "note": "Low hover over water produces faint rotor disturbance; ContactShadowPass fades beyond 62m horizontal range."},
        ],
    },
    {
        "out": "diag-04-canyon-faceted-buttes.png",
        "src": "stage-04-clean-vista.png",
        "telemetryRef": "stage-4-vista",
        "title": "DIAGNOSTIC PLATE 04: STAGE 04 CANYON SUNSET, FACETED BUTTES & WASHED ALBEDO",
        "subtitle": "Severity: BLOCKING (9-Sided Non-Indexed Cliffs + applyAlbedo:false + Fog Compression)",
        "summary": (
            "Ember Ridge displays steep boxy 90-degree canyon pit walls with vertically stretched planar rock UVs, foreground "
            "rock monolith occlusion (`35%` of left frame), disabled terrain biome albedo (`applyAlbedo:false`), and coarse "
            "faceted distant ridges with flattened dynamic range (`2.42x`)."
        ),
        "callouts": [
            {"id": "GFX-017", "label": "Stretched Vertical Canyon UVs", "roi": [0.02, 0.14, 0.38, 0.86], "color": (255, 108, 92),
             "note": "Foreground monolith and 90deg pit walls stretch planar noise textures vertically without triplanar cliff projection."},
            {"id": "GFX-002", "label": "Boxy Canyon Pit & Smooth Valley", "roi": [0.38, 0.44, 0.88, 0.88], "color": (255, 196, 86),
             "note": "Straight rectangular ravine cutout and smooth beige trough lack eroded talus slopes and natural geological flow."},
            {"id": "GFX-022", "label": "Faceted Horizon & 2.42x Contrast", "roi": [0.46, 0.04, 0.92, 0.38], "color": (122, 224, 240),
             "note": "Background canyon ridges show flat triangle shading compressed by fog density (0.0048) and pale sky wash."},
        ],
    },
    {
        "out": "diag-05-snow-haze-and-contrast.png",
        "src": "stage-05-clean-vista.png",
        "telemetryRef": "stage-5-vista",
        "title": "DIAGNOSTIC PLATE 05: STAGE 05 FROZEN PASS, MILKY FOG & FROST WASH-OUT",
        "subtitle": "Severity: WARNING (Specular-Free Snow Sheet + Excessive Ambient/Fill Ratio)",
        "summary": (
            "Frozen Pass shows dramatic histogram compression in the upper midtones: high HemisphereLight intensity, fill light, "
            "and pale FogExp2 combine with white terrain slabs to erase ridge shadows and foreground separation, while uniform "
            "greenish spruce cards pop harshly without snow accumulation modulation."
        ),
        "callouts": [
            {"id": "GFX-022", "label": "White-Out Luminance Stacking", "roi": [0.10, 0.18, 0.55, 0.58], "color": (255, 196, 86),
             "note": "Bright hemisphere + fill + fog wash out ridge shadow relief, leaving distant mountains nearly indistinguishable from mist."},
            {"id": "GFX-016", "label": "Flat Frosted Foliage Cards", "roi": [0.56, 0.34, 0.88, 0.70], "color": (122, 224, 240),
             "note": "Crossed spruce cards repeat identical silhouettes at uniform scale without snow-cap normal blending."},
            {"id": "GFX-002", "label": "Blocky Rounded-Box Terrain", "roi": [0.14, 0.62, 0.54, 0.92], "color": (255, 108, 92),
             "note": "roundedBoxSdf terrain plinths reveal stepped terrace corners and flat faceted snow aprons."},
        ],
    },
    {
        "out": "diag-06-citadel-primitive-cylinders.png",
        "src": "stage-06-clean-vista.png",
        "telemetryRef": "stage-6-vista",
        "title": "DIAGNOSTIC PLATE 06: STAGE 06 DAWN CITADEL, CYLINDER TOWERS & SCALE",
        "subtitle": "Severity: BLOCKING (Untextured Cylinder Towers Colliding With Hero Monument)",
        "summary": (
            "Dawn Citadel suffers the sharpest asset-generation contrast in the campaign: bespoke warm golden-hour rim lighting "
            "illuminates bare untextured smooth CylinderGeometry battlements and BoxGeometry window strips standing meters away "
            "from the 1258-tri Cycles-baked citadel-hero.glb landmark."
        ),
        "callouts": [
            {"id": "GFX-005", "label": "Untextured Cylinder Towers", "roi": [0.18, 0.24, 0.50, 0.64], "color": (255, 108, 92),
             "note": "world-themes.js creates bare vertex-color CylinderGeometry(4.6, 4.6, 9.3) citadel drums with zero stone masonry relief."},
            {"id": "GFX-011", "label": "Sub-9m Monument Scale", "roi": [0.50, 0.30, 0.84, 0.68], "color": (255, 196, 86),
             "note": "citadel-hero.glb measures ~8.8m tall, reading as an ornamental courtyard prop rather than a fortified hilltop citadel."},
            {"id": "GFX-012", "label": "Raw Box Window Emissives", "roi": [0.22, 0.56, 0.60, 0.88], "color": (122, 224, 240),
             "note": "Legacy world.js window/warm rectangles sit visibly flush over masonry without depth jambs or sills."},
        ],
    },
    {
        "out": "diag-07-rain-flood-checkerboard.png",
        "src": "stage-07-clean-vista.png",
        "telemetryRef": "stage-7-vista",
        "title": "DIAGNOSTIC PLATE 07: STAGE 07 FLOODED CITY, FLOOD-BOX Z-FIGHTING",
        "subtitle": "Severity: BLOCKING (Rectilinear Flood-Slab Z-Clipping Across Entire City Floor)",
        "summary": (
            "Flooded City shows the clearest geometric defect in the engine: world-themes.js places a solid flood BoxGeometry "
            "whose top surface sits at y=-0.78m, only 0.03m below the y=-0.75m water plane whose Gerstner displacement drops "
            "to -1.24m. Every wave trough reveals diagonal wireframe-like checkerboard triangles across the flooded streets."
        ),
        "callouts": [
            {"id": "GFX-001", "label": "Severe Flood-Box Checkerboard", "roi": [0.06, 0.42, 0.52, 0.90], "color": (255, 108, 92),
             "note": "Flood floor at y=-0.78m cuts directly through wave troughs (y=-1.24m), producing glaring 10.4m grid diamonds."},
            {"id": "GFX-028", "label": "Sparse Rain & Dry Facades", "roi": [0.48, 0.16, 0.88, 0.54], "color": (255, 196, 86),
             "note": "Building roofs and lower masonry show minimal puddle roughness contrast or directional rain-streak depth cues."},
            {"id": "GFX-013", "label": "Repeating Window Blocks", "roi": [0.56, 0.52, 0.92, 0.88], "color": (122, 224, 240),
             "note": "Repeated facade tiles and un-anchored floating boats lack wake foam and mooring dock wet-line darkening."},
        ],
    },
    {
        "out": "diag-08-wildfire-smoke-and-embers.png",
        "src": "stage-08-boss-and-vfx.png",
        "telemetryRef": "stage-8-boss",
        "title": "DIAGNOSTIC PLATE 08: STAGE 08 WILDFIRE RIDGE, FLAT FLAME & DOUBLE TONEMAP",
        "subtitle": "Severity: WARNING (Double Tone-Mapping Clamps Fire Peaks + Smooth Burnt Cylinders)",
        "summary": (
            "Wildfire Ridge displays dramatic orange-amber atmosphere undercut by double tone-mapping in water/fog forward "
            "shaders (clipping bright fire HDR luminance before Bloom/FilmGrade) and simplified burnt tree cones beside "
            "sparse emissive fire cones and soft-edged smoke puffs."
        ),
        "callouts": [
            {"id": "GFX-006", "label": "Pre-Composer Tone Clipping", "roi": [0.22, 0.34, 0.62, 0.72], "color": (255, 108, 92),
             "note": "Forward height-fog/water toneMapping compresses HDR emissive peaks prior to EffectComposer AgX and UnrealBloom."},
            {"id": "GFX-029", "label": "Low-Detail Smoke & Ember Plumes", "roi": [0.52, 0.18, 0.88, 0.58], "color": (255, 196, 86),
             "note": "Smoke plumes lack soft depth-faded intersections and dynamic fire-light bounce onto nearby terrain rocks."},
            {"id": "GFX-005", "label": "Untextured Firebreak Tower", "roi": [0.08, 0.24, 0.34, 0.62], "color": (122, 224, 240),
             "note": "Cylinder watchtower and smooth tree cones weaken wildfire realism during close-range rescue hovering."},
        ],
    },
    {
        "out": "diag-09-glacier-facets-and-probe.png",
        "src": "stage-09-clean-vista.png",
        "telemetryRef": "stage-9-vista",
        "title": "DIAGNOSTIC PLATE 09: STAGE 09 POLAR GLACIER, 8-SIDED ICEBERGS & IBL GAP",
        "subtitle": "Severity: BLOCKING (8-Sided Prismatic Icebergs + Missing Software/Review HDR Probe)",
        "summary": (
            "Polar Glacier reveals 8-sided createIcebergGeometry cylinders with flat caps jutting from compressed cyan-washed "
            "terrain. Because view.js skips hdrProbe when isSoftwareGl is true (without checking reviewsHighEffects), "
            "glacier ice and metallic hulls lack crisp environment specular reflections in software/review captures."
        ),
        "callouts": [
            {"id": "GFX-002", "label": "8-Sided Faceted Icebergs", "roi": [0.06, 0.22, 0.44, 0.60], "color": (255, 108, 92),
             "note": "createIcebergGeometry creates coarse 8-sided faceted prisms with sharp vertical edges instead of fractured glacier shelves."},
            {"id": "GFX-007", "label": "Disabled HDR IBL Probe", "roi": [0.38, 0.36, 0.66, 0.66], "color": (255, 196, 86),
             "note": "view.js:862 gates hdrProbe on !isSoftwareGl without reviewsHighEffects bypass, starving glossy ice & cockpit reflections."},
            {"id": "GFX-022", "label": "Cyan-Washed Dynamic Range", "roi": [0.58, 0.18, 0.94, 0.56], "color": (122, 224, 240),
             "note": "Blue fog + uBiomeTint 0.22 + high ambient floor push the glacier palette into a narrow low-contrast cyan band."},
        ],
    },
    {
        "out": "diag-10-volcano-and-boss-vfx.png",
        "src": "stage-10-clean-vista.png",
        "telemetryRef": "stage-10-vista",
        "title": "DIAGNOSTIC PLATE 10: STAGE 10 STORMBREAK CALDERA, PAPER LAVA & BASALT FACETS",
        "subtitle": "Severity: BLOCKING (Flat Cardboard Magma Cones + Plastic Crater Rim + Telegraph Rings)",
        "summary": (
            "Stormbreak Caldera reveals a centerpiece magma pit constructed from solid flat-shaded orange triangles hovering "
            "inside a smooth playdough maroon rim with octagonal lava floor and glaring white outline circles. Replacing planar "
            "cutout cones with animated glowing lava shaders and sculpted basalt shelves will transform the final boss arena."
        ),
        "callouts": [
            {"id": "GFX-029", "label": "Flat Cardboard Magma Cones", "roi": [0.36, 0.12, 0.72, 0.78], "color": (255, 108, 92),
             "note": "Center caldera flame plume uses flat unshaded solid orange triangle wedges lacking volumetric glow or particle turbulence."},
            {"id": "GFX-002", "label": "Smooth Rim & Octagon Floor", "roi": [0.06, 0.36, 0.42, 0.88], "color": (255, 196, 86),
             "note": "Caldera lip renders like smooth clay with flat polygon floor rings instead of fractured volcanic basalt strata."},
            {"id": "GFX-025", "label": "Hard Wire Telegraph Rings", "roi": [0.18, 0.04, 0.86, 0.42], "color": (122, 224, 240),
             "note": "Harsh flat concentric danger rings and solid arc shield strip float above terrain rather than projecting heat decals."},
        ],
    },
    {
        "out": "diag-11-hero-aircraft-rotors-shield.png",
        "src": "asset-heli-shield-and-rotors.png",
        "telemetryRef": "asset-shield",
        "title": "DIAGNOSTIC PLATE 11: HERO AIRCRAFT MATERIALS, ROTOR BLADES & SHIELD ORB",
        "subtitle": "Severity: WARNING (Merged Vertex-Color PBR + Opaque 0.74 Rotors + Milky 4.55m Globe)",
        "summary": (
            "Inspecting Niko at close range exposes three hero-asset downgrades: (1) optimizeGp01Template collapses airframe "
            "metals, rivets, and matte pods into one vertex-colored Standard material without panel-line roughness contrast; "
            "(2) opaque 0.74-alpha blades freeze visually like dark sticks across a faint disc; (3) the 4.55m shield sphere "
            "washes the silhouette in uniform milky cyan opacity."
        ),
        "callouts": [
            {"id": "GFX-024", "label": "Milky 4.55m Shield Sphere", "roi": [0.22, 0.14, 0.78, 0.86], "color": (255, 108, 92),
             "note": "Additive 4.55m translucent sphere fills center pixels with haze, obscuring crisp airframe fuselage & cockpit canopy."},
            {"id": "GFX-023", "label": "Opaque Frozen Rotor Cross", "roi": [0.26, 0.25, 0.74, 0.46], "color": (255, 196, 86),
             "note": "Main rotor blades at 0.74 opacity slice harshly over a thin disc instead of using radial motion-blur blades."},
            {"id": "GFX-008", "label": "Flattened Multi-Material Finish", "roi": [0.34, 0.48, 0.64, 0.76], "color": (122, 224, 240),
             "note": "Single merged material loses clearcoat painted cowling vs brushed titanium exhaust vs deep tinted cockpit glass."},
        ],
    },
    {
        "out": "diag-12-hud-desktop-overlay-audit.png",
        "src": "stage-01-gameplay-hud.png",
        "telemetryRef": "stage-1-vista",
        "title": "DIAGNOSTIC PLATE 12: DESKTOP GAMEPLAY HUD DENSITY & OVERLAY CHROME",
        "subtitle": "Severity: WARNING (Excessive Panel Chrome, Keycap Legend Overlap, World Pill Stacking)",
        "summary": (
            "Live Stage 01 desktop gameplay HUD stacks a full-width top header, multi-badge #rescue-strip, bottom-left "
            "hull panel, floating keyboard shortcut ribbon overlapping the 3D playfield, 4-5 READY weapon tiles, "
            "minimap + radar legend, and world-space beacon labels simultaneously, fragmenting focal hierarchy."
        ),
        "callouts": [
            {"id": "GFX-030", "label": "Header & Rescue Strip Clutter", "roi": [0.01, 0.01, 0.99, 0.16], "color": (255, 108, 92),
             "note": "Top bar plus #rescue-strip stacks BVI analyzer, buttons, counters, and badges across the critical horizon band."},
            {"id": "GFX-031", "label": "Intrusive Bottom Keycap Ribbon", "roi": [0.16, 0.82, 0.62, 0.99], "color": (255, 196, 86),
             "note": "Persistent .flight-shortcuts bar and chunky READY cards block lower 3D terrain even after training ends."},
            {"id": "GFX-032", "label": "Chunky World-Space Label Pills", "roi": [0.30, 0.24, 0.74, 0.68], "color": (122, 224, 240),
             "note": "Opaque CSS pill tags plus oversized directional arrows compete with boss silhouettes and rescue pads."},
        ],
    },
    {
        "out": "diag-13-ui-modals-and-webgl-feedback-bug.png",
        "src": "bug-high-effects-landscape-artifact.png",
        "telemetryRef": "stage-1-vista",
        "title": "DIAGNOSTIC PLATE 13: HIGH-EFFECTS DEPTH FEEDBACK SMEAR & SETTINGS CLIPPING",
        "subtitle": "Severity: BLOCKING (DepthTexture Read/Write Feedback Loop + Settings Footer Clipping)",
        "summary": (
            "Captured under ?highEffects=1&autostart=1&stage=0 at 1280x720, the full EffectComposer pipeline emits "
            "horizontal brightness bands and ghost smear across the 3D canvas while DepthAoPass, ContactShadowPass, "
            "and waterMaterial sample sharedDepthUniforms.uDepthTex simultaneously with DepthTexture attachment writes. "
            "Additionally, toast banners in this frame inject literal em-dashes and mobile/settings layouts clip controls."
        ),
        "callouts": [
            {"id": "GFX-036", "label": "Horizontal Post-Pass Banding", "roi": [0.18, 0.22, 0.78, 0.76], "color": (255, 108, 92),
             "note": "Full-screen horizontal bands + ghosting when highEffects=1 EffectComposer + sharedDepthUniforms runs in landscape."},
            {"id": "GFX-035", "label": "Banned Em-Dash in Live Toast", "roi": [0.70, 0.11, 0.98, 0.22], "color": (255, 196, 86),
             "note": "Level intro toast renders literal U+2014 em-dash ('HARBOR LIGHTS \\u2014 HARBOR WARDEN') and NC-07 uses U+2013."},
            {"id": "GFX-031", "label": "Layered Weapon & Legend Crowding", "roi": [0.40, 0.78, 0.98, 0.99], "color": (122, 224, 240),
             "note": "Oversized READY tiles plus radar legend consume bottom perimeter while Settings modal clips Visual quality control."},
        ],
    },
]


def main():
    telemetry_map = {}
    if TELEMETRY_PATH.exists():
        data = json.loads(TELEMETRY_PATH.read_text(encoding="utf-8"))
        for st in data.get("stages", []):
            n = st.get("stage")
            for mode in ("vista", "closeup", "boss"):
                t = st.get("modes", {}).get(mode, {}).get("telemetry")
                if t:
                    telemetry_map[f"stage-{n}-{mode}"] = t
        for k, v in data.get("heroAssets", {}).items():
            t = v.get("telemetry")
            if t and "shield" in k:
                telemetry_map["asset-shield"] = t

    written = 0
    for spec in PLATES:
        if build_plate(spec, telemetry_map):
            written += 1
    print(f"Generated {written}/{len(PLATES)} annotated diagnostic plates in {OUT_DIR}")


if __name__ == "__main__":
    main()
