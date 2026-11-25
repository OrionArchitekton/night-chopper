"""Atlas-01 GPU0 guard, remote Blender 5.2.2 LTS runner, syncer, and manifest ledger."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shlex
import struct
import subprocess
import sys
import time

EX_TEMPFAIL = 75
QUIET_STREAK_REQUIRED = 3
QUIET_STEP_SECONDS = 15

REPO_ROOT = Path(__file__).resolve().parents[2]
LOCAL_SCRIPTS_DIR = REPO_ROOT / "dev" / "atlas_blender"
if str(LOCAL_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_SCRIPTS_DIR))

import extract_sidecar_pbr  # noqa: E402
import quantize_glb  # noqa: E402

SLICE_SPECS = {
    "b0": {
        "steps": [("bake_smoke.py", [])],
        "sync": False,
        "description": "Smoke rotor hub high-to-low bake (remote out/smoke/ only)",
    },
    "b1": {
        "steps": [
            ("bake_aircraft_bosses.py", ["--mode", "aircraft"]),
            ("bake_aircraft_bosses.py", ["--mode", "bosses"]),
        ],
        "sync": True,
        "description": "Cycles-baked 4 player aircraft + 13 bosses (LOD0 + LOD1)",
    },
    "b1_aircraft": {
        "steps": [
            ("bake_aircraft_bosses.py", ["--mode", "aircraft", "--samples", "48"]),
        ],
        "sync": True,
        "description": "Cycles-baked 4 weathered hero player aircraft (LOD0 + LOD1)",
    },
    "b1_bosses": {
        "steps": [
            ("bake_aircraft_bosses.py", ["--mode", "bosses", "--samples", "40"]),
        ],
        "sync": True,
        "description": "Cycles-baked 13 weathered heavy-metal bosses (LOD0 + LOD1)",
    },
    "b1b": {
        "steps": [("bake_aircraft_bosses.py", ["--mode", "fleet", "--samples", "40"])],
        "sync": True,
        "description": "Cycles-baked 4 weathered hero fleet targets (out/atlas/fleet/)",
    },
    "b2": {
        "steps": [("bake_skies_hdr.py", [])],
        "sync": True,
        "description": "Volumetric Nishita skies and HDR IBL radiance probes",
    },
    "b3": {
        "steps": [("bake_vfx_6way.py", [])],
        "sync": True,
        "description": "Mantaflow 6-way directional VFX flipbooks",
    },
    "b4": {
        "steps": [("bake_interiors_foliage.py", [])],
        "sync": True,
        "description": "Ray-traced room interior atlas and Geometry Nodes foliage cards",
    },
    "b4_interiors": {
        "steps": [("bake_interiors_foliage.py", ["--only", "interiors", "--samples", "48"])],
        "sync": True,
        "description": "Ray-traced 3x2 room interior parallax atlas only",
    },
    "b5": {
        "steps": [("bake_landmarks_crew.py", [])],
        "sync": True,
        "description": "Sculpted biome landmarks and SAR survivor GLB",
    },
    "b5_landmarks": {
        "steps": [("bake_landmarks_crew.py", ["--only", "landmarks", "--samples", "40"])],
        "sync": True,
        "description": "Weathered Cycles-baked 10 biome hero landmarks (out/atlas/landmarks/)",
    },
    "b6": {
        "steps": [("bake_biome_tiles.py", [])],
        "sync": True,
        "description": "Seamless 768x768 Cycles PBR biome terrain and surface tile sets",
    },
    "b7_facades": {
        "steps": [("bake_facades_atlas.py", ["--samples", "40", "--quality", "84"])],
        "sync": True,
        "description": "Cycles 3D sculpted 1024x1024 architectural relief facade atlas (building-facades.webp)",
    },
    "b8_living_world": {
        "steps": [("bake_living_world_pbr.py", ["--samples", "36"])],
        "sync": True,
        "description": "Cycles-baked living-world 3D props: traffic vehicles, destructible silos, harbor tug, shipping container, rescue basket (out/atlas/props/)",
    },
    "b8_rescue_basket": {
        "steps": [("bake_living_world_pbr.py", ["--samples", "36", "--only", "prop-rescue-basket"])],
        "sync": True,
        "description": "Cycles-baked SAR steel hoist rescue basket (out/atlas/props/prop-rescue-basket.glb)",
    },
    "p4_enemies": {
        "steps": [("bake_enemies_pbr.py", [])],
        "sync": True,
        "description": "Cycles-baked standard enemy archetype GLBs (out/atlas/enemies/)",
    },
    "p4b_rooftops": {
        "steps": [("bake_rooftops_pbr.py", [])],
        "sync": True,
        "description": "Cycles-baked modular rooftop architecture GLBs (out/atlas/props/)",
    },
    "p8_special_enemies": {
        "steps": [("bake_special_enemies_pbr.py", [])],
        "sync": True,
        "description": "Cycles-baked jammer, dropship, and pylon enemy GLBs (out/atlas/enemies/)",
    },
}

SYNC_MAP = [
    ("gp01", REPO_ROOT / "public" / "gp01"),
    ("atlas", REPO_ROOT / "public" / "atlas"),
    ("textures/skies", REPO_ROOT / "src" / "textures" / "skies"),
    ("textures/atlas", REPO_ROOT / "src" / "textures" / "atlas"),
]

ORDERED_GP01_GLBS = [
    "helicopter-niko.glb",
    "helicopter-kyrie.glb",
    "airplane-niko.glb",
    "airplane-kyrie.glb",
    "boss-gunship.glb",
    "boss-storm.glb",
    "boss-interceptor.glb",
    "boss-stage-0-harbor-warden.glb",
    "boss-stage-1-crosswind.glb",
    "boss-stage-2-blackout.glb",
    "boss-stage-3-ridgekeeper.glb",
    "boss-stage-4-whiteout.glb",
    "boss-stage-5-daybreak.glb",
    "boss-stage-6-downpour.glb",
    "boss-stage-7-firebrand.glb",
    "boss-stage-8-borealis.glb",
    "boss-stage-9-tempest.glb",
]


def _run_cmd(cmd, *, timeout=60, check=True):
    return subprocess.run(
        cmd,
        text=True,
        capture_output=True,
        timeout=timeout,
        check=check,
    )


def _ssh(host, remote_cmd, *, timeout=60, check=True):
    return _run_cmd(["ssh", "-o", "BatchMode=yes", host, remote_cmd], timeout=timeout, check=check)


def probe_gpu0(host, *, min_free_mib=8192, max_temp_c=84, max_util=85, wait_gpu0=False):
    """Run one read-only SSH probe checking Wan processes, GPU0 metrics, and compute apps."""
    probe_script = (
        "echo '---WAN---'; "
        "pgrep -af '[o]rion-art-wan-film.*supervisor\\.py|[W]anGP/wgp\\.py' || true; "
        "echo '---GPU---'; "
        "nvidia-smi -i 0 --query-gpu=utilization.gpu,memory.free,temperature.gpu "
        "--format=csv,noheader,nounits; "
        "echo '---APPS---'; "
        "nvidia-smi -i 0 --query-compute-apps=pid --format=csv,noheader || true"
    )
    res = _ssh(host, probe_script, timeout=30, check=True)
    sections = {"WAN": [], "GPU": [], "APPS": []}
    cur = None
    for raw in res.stdout.splitlines():
        line = raw.strip()
        if line == "---WAN---":
            cur = "WAN"
        elif line == "---GPU---":
            cur = "GPU"
        elif line == "---APPS---":
            cur = "APPS"
        elif cur is not None and line:
            sections[cur].append(line)

    wan_pids = sections["WAN"]
    if not sections["GPU"]:
        raise RuntimeError(f"Empty nvidia-smi GPU0 output on {host}: {res.stdout!r}")
    parts = [int(x.strip()) for x in sections["GPU"][0].split(",")]
    if len(parts) != 3:
        raise RuntimeError(f"Unexpected nvidia-smi GPU0 format on {host}: {sections['GPU'][0]!r}")
    util, free_mib, temp_c = parts
    apps = [a for a in sections["APPS"] if a.isdigit()]

    reasons = []
    if wan_pids:
        reasons.append(f"wan active ({len(wan_pids)} proc)")
    if util >= int(max_util):
        reasons.append(f"gpu util {util}% >= {max_util}%")
    if free_mib < int(min_free_mib):
        reasons.append(f"free VRAM {free_mib} MiB < {min_free_mib} MiB")
    if temp_c > int(max_temp_c):
        reasons.append(f"temp {temp_c} C > {max_temp_c} C")
    if wait_gpu0 and apps:
        reasons.append(f"compute apps active on GPU0 ({len(apps)} pids: {', '.join(apps)})")

    return {
        "clean": len(reasons) == 0,
        "util": util,
        "free_mib": free_mib,
        "temp_c": temp_c,
        "wan_pids": wan_pids,
        "apps": apps,
        "reasons": reasons,
    }


def wait_for_quiet_gpu0(args):
    """Require 3 consecutive clean probes 15s apart or exit cleanly with EX_TEMPFAIL (75)."""
    deadline = time.monotonic() + float(args.max_wait_minutes) * 60.0
    streak = 0
    while True:
        info = probe_gpu0(
            args.host,
            min_free_mib=args.min_free_mib,
            max_temp_c=args.max_temp_c,
            max_util=args.max_util,
            wait_gpu0=args.wait_gpu0,
        )
        ts = datetime.now(timezone.utc).strftime("%H:%M:%SZ")
        if info["clean"]:
            streak += 1
            print(
                f"[{ts}] GPU0 quiet probe {streak}/{QUIET_STREAK_REQUIRED}: "
                f"util={info['util']}% free={info['free_mib']}MiB temp={info['temp_c']}C "
                f"apps={len(info['apps'])}"
            )
            if streak >= QUIET_STREAK_REQUIRED:
                return info
            step = QUIET_STEP_SECONDS
        else:
            streak = 0
            print(
                f"[{ts}] GPU0 busy ({'; '.join(info['reasons'])}): "
                f"util={info['util']}% free={info['free_mib']}MiB temp={info['temp_c']}C"
            )
            step = int(args.poll_seconds)

        remaining = deadline - time.monotonic()
        if remaining <= 0 or (streak == 0 and remaining < 1):
            print(
                f"GPU0 remained busy past --max-wait-minutes={args.max_wait_minutes}; "
                f"exiting with code {EX_TEMPFAIL}."
            )
            raise SystemExit(EX_TEMPFAIL)
        if streak > 0 and remaining < QUIET_STEP_SECONDS:
            print(
                f"Wait budget expired during quiet confirmation window; "
                f"exiting with code {EX_TEMPFAIL}."
            )
            raise SystemExit(EX_TEMPFAIL)
        time.sleep(min(step, max(0.0, remaining)))


def _glb_tri_count(path):
    data = path.read_bytes()
    if len(data) < 20 or data[:4] != b"glTF":
        return None
    chunk_len, chunk_type = struct.unpack("<I4s", data[12:20])
    if chunk_type != b"JSON":
        return None
    doc = json.loads(data[20 : 20 + chunk_len].decode("utf-8"))
    accessors = doc.get("accessors", [])
    mesh_tris = []
    for mesh in doc.get("meshes", []):
        tris = 0
        for prim in mesh.get("primitives", []):
            if "indices" in prim:
                tris += accessors[prim["indices"]]["count"] // 3
            elif "POSITION" in prim.get("attributes", {}):
                tris += accessors[prim["attributes"]["POSITION"]]["count"] // 3
        mesh_tris.append(tris)
    total = 0
    for node in doc.get("nodes", []):
        if "mesh" in node:
            total += mesh_tris[node["mesh"]]
    return total


def _sha256_file(path):
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while True:
            chunk = fh.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def _query_blender_metadata(host, blender_bin):
    res = _ssh(host, f"{shlex.quote(blender_bin)} --version", timeout=20, check=False)
    text = (res.stdout or "") + "\n" + (res.stderr or "")
    ver_match = re.search(r"Blender\s+([0-9]+\.[0-9]+\.[0-9]+[^\r\n]*)", text)
    hash_match = re.search(r"build hash:\s*([0-9a-fA-F]+)", text)
    return {
        "blenderVersion": ver_match.group(1).strip() if ver_match else "5.2.2",
        "blenderBuildHash": hash_match.group(1).strip() if hash_match else "d13f752e3b9c",
    }


def _update_local_gp01_manifest():
    gp01_dir = REPO_ROOT / "public" / "gp01"
    if not gp01_dir.exists():
        return None
    manifest_path = gp01_dir / "manifest.json"
    if manifest_path.exists():
        doc = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        doc = {
            "build": "GP01",
            "coordinateSystem": "Right-handed, Y up, aircraft nose -Z",
            "unit": "meters (nominal art scale)",
            "animation": "Rotors and propellers are separately named nodes. No baked animation clips; rotate in the host game.",
            "assets": [],
        }
    by_name = {row["name"]: row for row in doc.get("assets", [])}
    for name in ORDERED_GP01_GLBS:
        p = gp01_dir / name
        if p.exists():
            by_name[name] = {"name": name, "bytes": p.stat().st_size}
    doc["assets"] = [by_name[name] for name in ORDERED_GP01_GLBS if name in by_name]
    manifest_path.write_text(json.dumps(doc, indent=2), encoding="utf-8")
    return manifest_path


def _write_atlas_bake_manifest(slices_receipts, blender_meta):
    tracked_roots = [
        REPO_ROOT / "public" / "gp01",
        REPO_ROOT / "public" / "atlas",
        REPO_ROOT / "src" / "textures" / "skies",
        REPO_ROOT / "src" / "textures" / "atlas",
    ]
    assets = []
    for root in tracked_roots:
        if not root.exists():
            continue
        for p in sorted(root.rglob("*")):
            if not p.is_file():
                continue
            if p.name == "manifest.json":
                continue
            rel = p.relative_to(REPO_ROOT).as_posix()
            entry = {
                "path": rel,
                "bytes": p.stat().st_size,
                "sha256": _sha256_file(p),
            }
            if p.suffix.lower() == ".glb":
                entry["tris"] = _glb_tri_count(p)
            assets.append(entry)

    gp01_dir = REPO_ROOT / "public" / "gp01"
    gp01_total = sum(p.stat().st_size for p in gp01_dir.rglob("*") if p.is_file()) if gp01_dir.exists() else 0
    lod1_count = len(list((gp01_dir / "lod1").glob("*.glb"))) if (gp01_dir / "lod1").exists() else 0

    out_path = REPO_ROOT / "public" / "atlas-bake-manifest.json"
    merged_slices = {}
    if out_path.exists():
        try:
            prev = json.loads(out_path.read_text(encoding="utf-8"))
            if isinstance(prev.get("slices"), dict):
                merged_slices.update(prev["slices"])
        except (OSError, ValueError):
            pass
    merged_slices.update(slices_receipts)

    doc = {
        "schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "host": "atlas-01",
        "blenderVersion": blender_meta["blenderVersion"],
        "blenderBuildHash": blender_meta["blenderBuildHash"],
        "seed": 42,
        "slices": merged_slices,
        "gp01Summary": {
            "lod0Count": sum(1 for n in ORDERED_GP01_GLBS if (gp01_dir / n).exists()),
            "lod1Count": lod1_count,
            "totalBytes": gp01_total,
        },
        "assets": assets,
    }
    out_path.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")
    return out_path


def _parse_slices(raw):
    items = [s.strip() for s in raw.split(",") if s.strip()]
    unknown = [s for s in items if s not in SLICE_SPECS]
    if unknown:
        raise ValueError(f"Unknown slice(s): {', '.join(unknown)}. Valid: {', '.join(SLICE_SPECS)}")
    return items


def _print_plan(args, slices):
    print("Night Chopper Atlas Bake Plan:")
    print(f"  host        : {args.host}")
    print(f"  remote dir  : {args.remote_dir}")
    print(f"  blender     : {args.blender_bin}")
    print(
        f"  GPU0 guard  : wait_gpu0={args.wait_gpu0}, min_free={args.min_free_mib} MiB, "
        f"max_temp={args.max_temp_c} C, max_util={args.max_util}%, "
        f"streak={QUIET_STREAK_REQUIRED}x{QUIET_STEP_SECONDS}s, poll={args.poll_seconds}s, "
        f"max_wait={args.max_wait_minutes}m"
    )
    print("  slices:")
    for sl in slices:
        spec = SLICE_SPECS[sl]
        step_strs = []
        for script_name, extra in spec["steps"]:
            present = (LOCAL_SCRIPTS_DIR / script_name).exists()
            status = "present" if present else "MISSING"
            cmd = f"{script_name} -- --out-dir {args.remote_dir}/out {' '.join(extra)}".strip()
            step_strs.append(f"{cmd} [{status}]")
        print(f"    - {sl}: {spec['description']} -> {'; '.join(step_strs)}")
    print("  sync targets:")
    for sub, dest in SYNC_MAP:
        print(f"    - {args.remote_dir}/out/{sub}/ -> {dest.relative_to(REPO_ROOT).as_posix()}/")


def _run_remote_slice(args, slice_name):
    spec = SLICE_SPECS[slice_name]
    remote_out = f"{args.remote_dir}/out"
    remote_scripts = f"{args.remote_dir}/scripts"
    remote_logs = f"{args.remote_dir}/logs"
    log_path = f"{remote_logs}/{slice_name}.log"
    t0 = time.monotonic()

    step_outputs = []
    for idx, (script_name, extra_args) in enumerate(spec["steps"]):
        remote_script = f"{remote_scripts}/{script_name}"
        cmd_parts = [
            shlex.quote(args.blender_bin),
            "-b",
            "--python-exit-code",
            "1",
            "--python",
            shlex.quote(remote_script),
            "--",
            "--out-dir",
            shlex.quote(remote_out),
            *(shlex.quote(a) for a in extra_args),
        ]
        blender_cmd = " ".join(cmd_parts)
        tee_flag = "" if idx == 0 else "-a "
        inner = (
            f"set -o pipefail; "
            f"flock -x /tmp/night-chopper-atlas-bake.lock "
            f"{blender_cmd} 2>&1 | tee {tee_flag}{shlex.quote(log_path)}"
        )
        wrapped = f"bash -lc {shlex.quote(inner)}"
        res = _ssh(args.host, wrapped, timeout=int(args.slice_timeout), check=False)
        output = (res.stdout or "") + "\n" + (res.stderr or "")
        step_outputs.append(output)
        if res.returncode != 0:
            raise RuntimeError(
                f"Slice {slice_name} ({script_name}) failed with exit code {res.returncode}.\n{output[-2000:]}"
            )
        if "Traceback (most recent call last):" in output:
            raise RuntimeError(
                f"Slice {slice_name} ({script_name}) emitted a Python traceback.\n{output[-2000:]}"
            )

    combined = "\n".join(step_outputs)
    receipt = {
        "slice": slice_name,
        "status": "ok",
        "scripts": [s for s, _ in spec["steps"]],
        "durationSeconds": round(time.monotonic() - t0, 2),
        "remoteLog": log_path,
    }

    if slice_name == "b0":
        if "SMOKE_GLB_OK" not in combined:
            raise RuntimeError(f"Smoke slice b0 did not emit SMOKE_GLB_OK.\n{combined[-1000:]}")
        stat_res = _ssh(
            args.host,
            f"stat -c '%s' {shlex.quote(remote_out + '/smoke/smoke-test.glb')}",
            timeout=20,
            check=True,
        )
        smoke_bytes = int(stat_res.stdout.strip())
        if smoke_bytes <= 0:
            raise RuntimeError("Smoke GLB exists but is 0 bytes.")
        receipt["smokeBytes"] = smoke_bytes
        print(f"Smoke check passed: {smoke_bytes} bytes at {remote_out}/smoke/smoke-test.glb")

    return receipt


def _sync_outputs_back(args):
    for sub, local_dest in SYNC_MAP:
        remote_src = f"{args.remote_dir}/out/{sub}/"
        chk = _ssh(args.host, f"test -d {shlex.quote(remote_src)}", timeout=20, check=False)
        if chk.returncode != 0:
            continue
        local_dest.mkdir(parents=True, exist_ok=True)
        _run_cmd(
            ["rsync", "-azc", f"{args.host}:{remote_src}", f"{local_dest}/"],
            timeout=300,
            check=True,
        )
    # Sync top-level Cycles-baked facade atlas if present
    facade_remote = f"{args.remote_dir}/out/textures/building-facades.webp"
    chk_f = _ssh(args.host, f"test -f {shlex.quote(facade_remote)}", timeout=20, check=False)
    if chk_f.returncode == 0:
        dest_f = REPO_ROOT / "src" / "textures" / "building-facades.webp"
        dest_f.parent.mkdir(parents=True, exist_ok=True)
        _run_cmd(["rsync", "-azc", f"{args.host}:{facade_remote}", str(dest_f)], timeout=120, check=True)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Orchestrate Night Chopper Blender bakes on atlas-01.")
    parser.add_argument("--slices", default="b0,b1,b1b,b2,b3,b4,b5,b6", help="Comma-separated slice IDs")
    parser.add_argument("--wait-gpu0", action="store_true", help="Require GPU0 compute-apps list to be empty")
    parser.add_argument("--poll-seconds", type=int, default=20, help="Seconds between busy GPU0 polls")
    parser.add_argument("--max-wait-minutes", type=int, default=60, help="Max minutes to wait for GPU0 before EX_TEMPFAIL (75)")
    parser.add_argument("--min-free-mib", type=int, default=8192, help="Minimum free VRAM on GPU0 in MiB")
    parser.add_argument("--max-temp-c", type=int, default=84, help="Maximum GPU0 temperature in Celsius")
    parser.add_argument("--max-util", type=int, default=85, help="Maximum GPU0 utilization percent (strict <)")
    parser.add_argument("--dry-run", action="store_true", help="Print plan and run one read-only SSH GPU0 probe")
    parser.add_argument("--resync-manifest", action="store_true", help="Extract sidecar PBR maps locally and refresh manifests without running Blender")
    parser.add_argument("--host", default="atlas-01", help="SSH host for Blender GPU worker")
    parser.add_argument("--remote-dir", default="/home/orion/work/night-chopper-atlas-bake", help="Remote scratch root")
    parser.add_argument("--blender-bin", default="/home/orion/opt/blender-5.2.2-linux-x64/blender", help="Remote Blender executable")
    parser.add_argument("--slice-timeout", type=int, default=1800, help="Per-step wall-clock timeout in seconds")
    args = parser.parse_args(argv)

    if args.resync_manifest:
        sidecar_summary = extract_sidecar_pbr.process_repo(REPO_ROOT)
        print(
            f"Extracted sidecar PBR maps: scanned={sidecar_summary['glbs_scanned']} "
            f"stripped={sidecar_summary['glbs_stripped']} sidecars={sidecar_summary['sidecars']}"
        )
        quant_summary = quantize_glb.process_repo(REPO_ROOT)
        print(
            f"Quantized GLBs: scanned={quant_summary['glbs_scanned']} quantized={quant_summary['glbs_quantized']} "
            f"before={quant_summary['bytes_before']}B after={quant_summary['bytes_after']}B"
        )
        _update_local_gp01_manifest()
        blender_meta = {"blenderVersion": "5.2.2 LTS", "blenderBuildHash": "d13f752e3b9c"}
        manifest_out = _write_atlas_bake_manifest({}, blender_meta)
        print(f"Updated {manifest_out.relative_to(REPO_ROOT).as_posix()} cleanly.")
        return 0

    slices = _parse_slices(args.slices)

    if args.dry_run:
        _print_plan(args, slices)
        info = probe_gpu0(
            args.host,
            min_free_mib=args.min_free_mib,
            max_temp_c=args.max_temp_c,
            max_util=args.max_util,
            wait_gpu0=args.wait_gpu0,
        )
        print(
            f"Dry-run GPU0 probe ({args.host}): clean={info['clean']} "
            f"util={info['util']}% free={info['free_mib']}MiB temp={info['temp_c']}C "
            f"wan_procs={len(info['wan_pids'])} compute_apps={len(info['apps'])}"
        )
        if info["reasons"]:
            print("  busy reasons:", "; ".join(info["reasons"]))
        return 0

    missing = []
    for sl in slices:
        for script_name, _ in SLICE_SPECS[sl]["steps"]:
            if not (LOCAL_SCRIPTS_DIR / script_name).exists():
                missing.append(f"{sl}:{script_name}")
    if missing:
        raise FileNotFoundError(f"Missing slice script(s) under {LOCAL_SCRIPTS_DIR}: {', '.join(missing)}")

    wait_for_quiet_gpu0(args)

    _ssh(
        args.host,
        f"mkdir -p {shlex.quote(args.remote_dir + '/scripts')} "
        f"{shlex.quote(args.remote_dir + '/out')} "
        f"{shlex.quote(args.remote_dir + '/logs')}",
        timeout=30,
        check=True,
    )

    py_files = sorted(str(p) for p in LOCAL_SCRIPTS_DIR.glob("*.py"))
    _run_cmd(
        ["rsync", "-az", *py_files, f"{args.host}:{args.remote_dir}/scripts/"],
        timeout=60,
        check=True,
    )

    receipts = {}
    for sl in slices:
        print(f"Running slice {sl}: {SLICE_SPECS[sl]['description']}...")
        receipts[sl] = _run_remote_slice(args, sl)

    if any(SLICE_SPECS[sl]["sync"] for sl in slices):
        _sync_outputs_back(args)

    sidecar_summary = extract_sidecar_pbr.process_repo(REPO_ROOT)
    print(
        f"Extracted sidecar PBR maps: scanned={sidecar_summary['glbs_scanned']} "
        f"stripped={sidecar_summary['glbs_stripped']} sidecars={sidecar_summary['sidecars']}"
    )
    quant_summary = quantize_glb.process_repo(REPO_ROOT)
    print(
        f"Quantized GLBs: scanned={quant_summary['glbs_scanned']} quantized={quant_summary['glbs_quantized']} "
        f"before={quant_summary['bytes_before']}B after={quant_summary['bytes_after']}B"
    )
    _update_local_gp01_manifest()
    blender_meta = _query_blender_metadata(args.host, args.blender_bin)
    manifest_out = _write_atlas_bake_manifest(receipts, blender_meta)
    print(f"Updated {manifest_out.relative_to(REPO_ROOT).as_posix()} cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
