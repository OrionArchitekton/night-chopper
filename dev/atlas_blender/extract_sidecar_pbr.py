"""Extract embedded WebP PBR textures from glTF GLBs into shared sidecar files.

three@0.180.0's GLTFLoader synchronously accesses `self.URL` whenever `json.images`
is non-empty, which fails in bare Node unit tests without a browser DOM. Moving
baked PBR maps into shared sidecar `.webp` files keeps all GLBs zero-dependency
Node-parseable while letting browser loaders bind the full Cycles maps with
`flipY = false` and share one texture set between LOD0 and LOD1.
"""
import io
import json
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image


GLB_MAGIC = 0x46546C67
GLB_VERSION = 2
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942

DIELECTRIC_PREFIXES = ("helicopter-", "airplane-")

LEGACY_ATLAS_TEX_STEMS = frozenset({
    "crew-survivor",
    "fleet-cutter", "fleet-telar", "fleet-tender", "fleet-train",
    "enemy-drone", "enemy-dropship", "enemy-flak", "enemy-gunship",
    "enemy-interceptor", "enemy-jammer", "enemy-pylon",
    "canal-hero", "canyon-hero", "citadel-hero", "glacier-hero", "harbor-hero",
    "islands-hero", "rain-hero", "snow-hero", "volcano-hero", "wildfire-hero",
    "roof-dish", "roof-hvac", "roof-penthouse", "roof-tank",
    "prop-destructible-capacitor", "prop-destructible-cryo",
    "prop-destructible-fuel", "prop-destructible-radar",
    "prop-harbor-tug", "prop-rescue-basket", "prop-shipping-container",
    "prop-vehicle-sedan", "prop-vehicle-truck", "prop-vehicle-van",
})


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _resolve_target(repo_root, glb_path):
    rel = glb_path.resolve().relative_to(repo_root.resolve()).as_posix()
    name = glb_path.stem
    if rel.startswith("public/gp01/lod1/") and name.endswith("-lod1"):
        base_key = name[:-5]
        return {
            "key": base_key,
            "is_lod1": True,
            "tex_dir": repo_root / "public" / "gp01" / "tex",
            "url_prefix": f"/gp01/tex/{base_key}",
            "dielectric_cap": base_key.startswith(DIELECTRIC_PREFIXES),
        }
    if rel.startswith("public/gp01/"):
        return {
            "key": name,
            "is_lod1": False,
            "tex_dir": repo_root / "public" / "gp01" / "tex",
            "url_prefix": f"/gp01/tex/{name}",
            "dielectric_cap": name.startswith(DIELECTRIC_PREFIXES),
        }
    if rel.startswith("public/atlas/landmarks/lod1/") and name.endswith("-lod1"):
        base_key = name[:-5]
        return {
            "key": base_key,
            "is_lod1": True,
            "tex_dir": repo_root / "public" / "atlas" / "tex",
            "url_prefix": f"/atlas/tex/{base_key}",
            "dielectric_cap": False,
        }
    if rel.startswith("public/atlas/props/") and name not in LEGACY_ATLAS_TEX_STEMS:
        return {
            "key": name,
            "is_lod1": False,
            "tex_dir": repo_root / "public" / "atlas" / "props" / "tex",
            "url_prefix": f"/atlas/props/tex/{name}",
            "dielectric_cap": False,
        }
    if rel.startswith("public/atlas/"):
        return {
            "key": name,
            "is_lod1": False,
            "tex_dir": repo_root / "public" / "atlas" / "tex",
            "url_prefix": f"/atlas/tex/{name}",
            "dielectric_cap": False,
        }
    return None


def _read_glb(path):
    data = path.read_bytes()
    if len(data) < 20:
        raise ValueError(f"{path}: GLB too short ({len(data)} bytes)")
    magic, version, length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC or version != GLB_VERSION:
        raise ValueError(f"{path}: invalid GLB header ({magic:#x}, v{version})")

    offset = 12
    json_bytes = None
    bin_bytes = b""
    while offset + 8 <= len(data):
        chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
        offset += 8
        chunk_data = data[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == CHUNK_JSON:
            json_bytes = chunk_data
        elif chunk_type == CHUNK_BIN:
            bin_bytes = chunk_data
    if json_bytes is None:
        raise ValueError(f"{path}: missing JSON chunk")
    gltf = json.loads(json_bytes.decode("utf-8").rstrip(" \t\r\n\0"))
    return gltf, bin_bytes


def _write_glb(path, gltf, bin_bytes):
    json_raw = json.dumps(gltf, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    json_pad = (-len(json_raw)) % 4
    json_chunk = json_raw + b" " * json_pad

    bin_pad = (-len(bin_bytes)) % 4
    bin_chunk = bytes(bin_bytes) + b"\0" * bin_pad

    has_bin = len(bin_chunk) > 0
    total_len = 12 + 8 + len(json_chunk) + (8 + len(bin_chunk) if has_bin else 0)
    out = bytearray()
    out.extend(struct.pack("<III", GLB_MAGIC, GLB_VERSION, total_len))
    out.extend(struct.pack("<II", len(json_chunk), CHUNK_JSON))
    out.extend(json_chunk)
    if has_bin:
        out.extend(struct.pack("<II", len(bin_chunk), CHUNK_BIN))
        out.extend(bin_chunk)
    path.write_bytes(bytes(out))


def _tex_source_index(gltf, tex_index):
    textures = gltf.get("textures") or []
    if tex_index < 0 or tex_index >= len(textures):
        return None
    tdef = textures[tex_index]
    ext = tdef.get("extensions") or {}
    if isinstance(ext.get("EXT_texture_webp"), dict) and "source" in ext["EXT_texture_webp"]:
        return int(ext["EXT_texture_webp"]["source"])
    if "source" in tdef:
        return int(tdef["source"])
    return None


def _extract_image_bytes(gltf, bin_bytes, image_index):
    images = gltf.get("images") or []
    if image_index < 0 or image_index >= len(images):
        return None
    idef = images[image_index]
    bv_idx = idef.get("bufferView")
    if bv_idx is None:
        return None
    bv = gltf["bufferViews"][int(bv_idx)]
    start = int(bv.get("byteOffset", 0))
    length = int(bv["byteLength"])
    raw = bin_bytes[start : start + length]
    if len(raw) < 12 or raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
        raise ValueError(f"Image {image_index} is not valid WebP ({raw[:12]!r})")
    return raw


def _optimize_sidecar_webp(raw_bytes, slot_name):
    im = Image.open(io.BytesIO(raw_bytes))
    quality = 80 if slot_name in ("normal", "orm") else 76
    buf = io.BytesIO()
    im.save(buf, format="WEBP", quality=quality, method=6)
    opt = buf.getvalue()
    return opt if len(opt) < len(raw_bytes) else raw_bytes


def _webp_mean_rgb(raw_bytes):
    arr = np.asarray(Image.open(io.BytesIO(raw_bytes)).convert("RGB"), dtype=np.float32) / 255.0
    means = arr.mean(axis=(0, 1))
    return float(means[0]), float(means[1]), float(means[2])


def process_glb(repo_root, glb_path):
    target = _resolve_target(repo_root, glb_path)
    if target is None:
        return {"changed": False, "sidecars": []}

    gltf, bin_bytes = _read_glb(glb_path)
    images = gltf.get("images") or []
    textures = gltf.get("textures") or []
    if not images and not textures:
        return {"changed": False, "sidecars": []}

    target["tex_dir"].mkdir(parents=True, exist_ok=True)
    sidecars = []

    for mat in gltf.get("materials") or []:
        pbr = mat.setdefault("pbrMetallicRoughness", {})
        slots = {}
        if isinstance(pbr.get("baseColorTexture"), dict):
            slots["albedo"] = pbr["baseColorTexture"]["index"]
        if isinstance(mat.get("normalTexture"), dict):
            slots["normal"] = mat["normalTexture"]["index"]
        if isinstance(pbr.get("metallicRoughnessTexture"), dict):
            slots["orm"] = pbr["metallicRoughnessTexture"]["index"]
        elif isinstance(mat.get("occlusionTexture"), dict):
            slots["orm"] = mat["occlusionTexture"]["index"]
        if isinstance(mat.get("emissiveTexture"), dict):
            slots["emissive"] = mat["emissiveTexture"]["index"]

        if not slots:
            continue

        atlas_pbr = {}
        for slot_name, tex_idx in slots.items():
            src_idx = _tex_source_index(gltf, tex_idx)
            if src_idx is None:
                continue
            raw_webp = _extract_image_bytes(gltf, bin_bytes, src_idx)
            if raw_webp is None:
                continue
            out_webp = target["tex_dir"] / f"{target['key']}-{slot_name}.webp"
            if not target["is_lod1"] or not out_webp.exists():
                out_webp.write_bytes(_optimize_sidecar_webp(raw_webp, slot_name))
            sidecars.append(out_webp)
            atlas_pbr[slot_name] = f"{target['url_prefix']}-{slot_name}.webp"

            if slot_name == "albedo" and "baseColorFactor" not in pbr:
                r, g, b = _webp_mean_rgb(raw_webp)
                pbr["baseColorFactor"] = [
                    round(_srgb_to_linear(r), 5),
                    round(_srgb_to_linear(g), 5),
                    round(_srgb_to_linear(b), 5),
                    1.0,
                ]
            elif slot_name == "orm":
                _, r_mean, m_mean = _webp_mean_rgb(raw_webp)
                if "roughnessFactor" not in pbr:
                    pbr["roughnessFactor"] = round(max(0.22, min(0.85, r_mean)), 4)
                if "metallicFactor" not in pbr:
                    cap = 0.28 if target["dielectric_cap"] else 0.88
                    pbr["metallicFactor"] = round(max(0.02, min(cap, m_mean)), 4)

        if atlas_pbr:
            extras = mat.setdefault("extras", {})
            if not isinstance(extras, dict):
                extras = {}
                mat["extras"] = extras
            extras["atlasPbr"] = atlas_pbr

        pbr.pop("baseColorTexture", None)
        pbr.pop("metallicRoughnessTexture", None)
        mat.pop("normalTexture", None)
        mat.pop("occlusionTexture", None)
        mat.pop("emissiveTexture", None)

    # Compact BIN bufferViews keeping only non-image data (accessors, sparse).
    used_bvs = set()
    for acc in gltf.get("accessors") or []:
        if "bufferView" in acc:
            used_bvs.add(int(acc["bufferView"]))
        sp = acc.get("sparse") or {}
        if isinstance(sp.get("indices"), dict) and "bufferView" in sp["indices"]:
            used_bvs.add(int(sp["indices"]["bufferView"]))
        if isinstance(sp.get("values"), dict) and "bufferView" in sp["values"]:
            used_bvs.add(int(sp["values"]["bufferView"]))

    old_bvs = gltf.get("bufferViews") or []
    new_bvs = []
    bv_remap = {}
    new_bin = bytearray()
    for old_idx in sorted(used_bvs):
        bv = dict(old_bvs[old_idx])
        old_off = int(bv.get("byteOffset", 0))
        length = int(bv["byteLength"])
        new_bin.extend(b"\0" * (-len(new_bin) % 4))
        new_off = len(new_bin)
        new_bin.extend(bin_bytes[old_off : old_off + length])
        bv["buffer"] = 0
        if new_off:
            bv["byteOffset"] = new_off
        else:
            bv.pop("byteOffset", None)
        bv_remap[old_idx] = len(new_bvs)
        new_bvs.append(bv)

    for acc in gltf.get("accessors") or []:
        if "bufferView" in acc:
            acc["bufferView"] = bv_remap[int(acc["bufferView"])]
        sp = acc.get("sparse") or {}
        if isinstance(sp.get("indices"), dict) and "bufferView" in sp["indices"]:
            sp["indices"]["bufferView"] = bv_remap[int(sp["indices"]["bufferView"])]
        if isinstance(sp.get("values"), dict) and "bufferView" in sp["values"]:
            sp["values"]["bufferView"] = bv_remap[int(sp["values"]["bufferView"])]

    if new_bvs:
        gltf["bufferViews"] = new_bvs
        gltf["buffers"] = [{"byteLength": len(new_bin)}]
    else:
        gltf.pop("bufferViews", None)
        gltf.pop("buffers", None)
        new_bin = bytearray()

    gltf.pop("images", None)
    gltf.pop("textures", None)
    gltf.pop("samplers", None)

    for ext_field in ("extensionsUsed", "extensionsRequired"):
        if ext_field in gltf and isinstance(gltf[ext_field], list):
            filtered = [e for e in gltf[ext_field] if e != "EXT_texture_webp"]
            if filtered:
                gltf[ext_field] = filtered
            else:
                gltf.pop(ext_field, None)

    _write_glb(glb_path, gltf, new_bin)
    return {"changed": True, "sidecars": sidecars}


def process_repo(repo_root):
    root = Path(repo_root)
    glbs = sorted(
        list((root / "public" / "gp01").rglob("*.glb"))
        + list((root / "public" / "atlas").rglob("*.glb"))
    )
    changed = 0
    written_sidecars = set()
    for p in glbs:
        res = process_glb(root, p)
        if res["changed"]:
            changed += 1
        for s in res["sidecars"]:
            written_sidecars.add(s)
    return {"glbs_scanned": len(glbs), "glbs_stripped": changed, "sidecars": len(written_sidecars)}


def main(argv=None):
    repo_root = Path(argv[0]) if argv else Path(__file__).resolve().parents[2]
    summary = process_repo(repo_root)
    print(f"SIDECAR_EXTRACT_OK scanned={summary['glbs_scanned']} stripped={summary['glbs_stripped']} sidecars={summary['sidecars']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
