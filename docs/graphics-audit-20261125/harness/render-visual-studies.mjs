#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const rawStudyDir = path.resolve(__dirname, '../evidence/studies/raw');

function startVite() {
  return new Promise((resolve, reject) => {
    const viteBin = path.join(repoRoot, 'node_modules', '.bin', 'vite');
    const proc = spawn(viteBin, ['--host', '127.0.0.1', '--port', '5174', '--strictPort'], {
      cwd: repoRoot,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const timeout = setTimeout(() => {
      try { process.kill(-proc.pid, 'SIGKILL'); } catch {}
      reject(new Error('Study Vite server startup timeout'));
    }, 20000);
    proc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('5174')) {
        clearTimeout(timeout);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (chunk) => process.stderr.write(chunk));
  });
}

function runPython(cmdArgs) {
  return new Promise((resolve, reject) => {
    const proc = spawn('python3', cmdArgs, { cwd: repoRoot, stdio: 'inherit' });
    proc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`python3 exited ${code}`))));
  });
}

async function main() {
  await mkdir(rawStudyDir, { recursive: true });
  const vite = await startVite();
  try {
    const pyScript = `
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

root = Path(${JSON.stringify(repoRoot)})
raw_dir = Path(${JSON.stringify(path.resolve(__dirname, '../evidence/raw'))})
study_raw = Path(${JSON.stringify(rawStudyDir)})
out_dir = Path(${JSON.stringify(path.resolve(__dirname, '../evidence/studies'))})

args = ["--headless=new", "--ignore-gpu-blocklist", "--enable-webgl"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=args)
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto("http://127.0.0.1:5174/docs/graphics-audit-20261125/harness/study-harness.html", wait_until="networkidle")
    page.wait_for_function("() => window.__studyHarnessReady === true", timeout=15000)
    tel = {}
    for key in ("water", "canyon", "aircraft"):
        tel[key] = page.evaluate(f"() => window.renderStudy({repr(key)})")
        page.wait_for_timeout(120)
        page.screenshot(path=str(study_raw / f"{key}-target.png"))
    b.close()

(out_dir / "study-telemetry.json").write_text(json.dumps(tel, indent=2), encoding="utf-8")

def load_font(sz, bold=False):
    p = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    return ImageFont.truetype(p, sz) if Path(p).exists() else ImageFont.load_default()

f_title = load_font(22, True)
f_sub = load_font(15, False)
f_badge = load_font(16, True)
f_body = load_font(14, False)

SPECS = [
    {
        "left": "stage-01-clean-vista.png",
        "right": "water-target.png",
        "out": "study-01-water-and-coastline-ab.png",
        "title": "VISUAL STUDY 01: WATER CLEARANCE, MARITIME SCALE & QUAY SHORELINE RELIEF",
        "leftLabel": "CURRENT v7.0.0 (4d15f59) LIVE GAME CAPTURE",
        "rightLabel": "ISOLATED REAL-TIME WEBGL2 TARGET PROTOTYPE (CONCEPT STUDY)",
        "leftNotes": "Coarse 10.42m grid clips under submerged shores; 7.9m cutter shorter than helicopter; double-tonemapped water shader.",
        "rightNotes": "Subdivided Gerstner + Schlick-Fresnel water (-0.65m) with +0.90m quay clearance, shoreline foam, 24m scaled vessel, single-pass AgX.",
    },
    {
        "left": "stage-04-clean-vista.png",
        "right": "canyon-target.png",
        "out": "study-02-canyon-glacier-lighting-relief-ab.png",
        "title": "VISUAL STUDY 02: INDEXED CANYON STRATA, CREVICE AO & ATMOSPHERIC CONTRAST",
        "leftLabel": "CURRENT v7.0.0 (4d15f59) LIVE GAME CAPTURE",
        "rightLabel": "ISOLATED REAL-TIME WEBGL2 TARGET PROTOTYPE (CONCEPT STUDY)",
        "leftNotes": "9-sided toNonIndexed() flat polygon walls; applyAlbedo:false strips surface detail; high fill + FogExp2 washes relief.",
        "rightNotes": "Indexed continuous strata geometry, vertex-blended rock bands + crevice AO, 0.44 hemisphere vs 3.4 sun ratio for deep canyon relief.",
    },
    {
        "left": "asset-heli-shield-and-rotors.png",
        "right": "aircraft-target.png",
        "out": "study-03-hero-aircraft-rotor-hud-ab.png",
        "title": "VISUAL STUDY 03: HERO AIRFRAME CLEARCOAT PBR, BLURRED ROTOR DISC & FRESNEL SHIELD",
        "leftLabel": "CURRENT v7.0.0 (4d15f59) LIVE GAME CAPTURE",
        "rightLabel": "ISOLATED REAL-TIME WEBGL2 TARGET PROTOTYPE (CONCEPT STUDY)",
        "leftNotes": "Single merged vertex-color Standard material; 0.74-alpha frozen rotor sticks; milky 4.55m sphere washing hull silhouette.",
        "rightNotes": "Split clearcoat paint + brushed skids + recessed dark canopy, radial swept rotor blur shader, transparent Fresnel rim shield.",
    },
]

def wrap_lines(text, width=88):
    words = text.split()
    out, cur = [], ""
    for w in words:
        if len(cur) + len(w) + 1 <= width:
            cur = f"{cur} {w}".strip()
        else:
            if cur:
                out.append(cur)
            cur = w
    if cur:
        out.append(cur)
    return out

for sp in SPECS:
    lp = raw_dir / sp["left"]
    rp = study_raw / sp["right"]
    if not lp.exists() or not rp.exists():
        raise FileNotFoundError(f"Missing study pair: {lp} / {rp}")
    li = Image.open(lp).convert("RGB").resize((840, 472), Image.Resampling.LANCZOS)
    ri = Image.open(rp).convert("RGB").resize((840, 472), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (1740, 740), (9, 15, 23))
    d = ImageDraw.Draw(canvas)
    d.rectangle([0, 0, 1740, 62], fill=(14, 25, 38))
    d.text((24, 10), sp["title"], fill=(242, 247, 250), font=f_title)
    d.text((24, 38), "Left: Actual Baseline v7.0.0 Capture | Right: Isolated Real-Time Three.js r180 WebGL2 Study (Not Live Game Build)", fill=(150, 195, 220), font=f_sub)

    d.rectangle([20, 78, 864, 554], outline=(245, 118, 92), width=3)
    canvas.paste(li, (22, 80))
    d.rectangle([22, 562, 862, 718], fill=(15, 23, 33), outline=(245, 118, 92), width=1)
    d.text((34, 574), sp["leftLabel"], fill=(255, 138, 110), font=f_badge)
    ly = 606
    for line in wrap_lines(sp["leftNotes"], 90)[:4]:
        d.text((34, ly), line, fill=(224, 232, 240), font=f_body)
        ly += 22

    d.rectangle([876, 78, 1720, 554], outline=(94, 224, 180), width=3)
    canvas.paste(ri, (878, 80))
    d.rectangle([878, 562, 1718, 718], fill=(15, 23, 33), outline=(94, 224, 180), width=1)
    d.text((890, 574), sp["rightLabel"], fill=(116, 238, 196), font=f_badge)
    ry = 606
    for line in wrap_lines(sp["rightNotes"], 90)[:4]:
        d.text((890, ry), line, fill=(224, 232, 240), font=f_body)
        ry += 22

    canvas.save(out_dir / sp["out"], format="PNG")
    print(f"Wrote {out_dir / sp['out']}")
`;
    const tmpRunner = path.resolve(__dirname, '_render_studies.py');
    await writeFile(tmpRunner, pyScript, 'utf8');
    try {
      await runPython([tmpRunner]);
    } finally {
      const { unlink } = await import('node:fs/promises');
      await unlink(tmpRunner).catch(() => {});
    }
  } finally {
    try { process.kill(-vite.pid, 'SIGKILL'); } catch {}
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
