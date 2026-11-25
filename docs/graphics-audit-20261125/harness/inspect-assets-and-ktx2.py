#!/usr/bin/env python3
"""Deterministic binary inspector for Night Chopper GLB, WebP, KTX2, and HDR assets."""

import json
import math
import os
import struct
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[3]
OUT_PATH = Path(__file__).resolve().parents[1] / "telemetry" / "asset-inventory.json"

COMPONENT_SIZES = {
    5120: ("b", 1),   # BYTE
    5121: ("B", 1),   # UNSIGNED_BYTE
    5122: ("h", 2),   # SHORT
    5123: ("H", 2),   # UNSIGNED_SHORT
    5125: ("I", 4),   # UNSIGNED_INT
    5126: ("f", 4),   # FLOAT
}
TYPE_COUNTS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67:
        raise ValueError(f"Invalid GLB magic in {path}")
    offset = 12
    gltf = None
    bin_chunk = b""
    while offset < length:
        chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
        offset += 8
        chunk_data = data[offset:offset + chunk_len]
        offset += chunk_len
        if chunk_type == 0x4E4F534A:  # JSON
            gltf = json.loads(chunk_data.decode("utf-8"))
        elif chunk_type == 0x004E4942:  # BIN
            bin_chunk = chunk_data
    return gltf, bin_chunk


def read_accessor_positions(gltf, bin_chunk, accessor_idx):
    acc = gltf["accessors"][accessor_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    comp_fmt, comp_bytes = COMPONENT_SIZES[acc["componentType"]]
    n_comp = TYPE_COUNTS[acc["type"]]
    stride = bv.get("byteStride") or (comp_bytes * n_comp)
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    count = acc["count"]
    pts = []
    for i in range(count):
        pos = base + i * stride
        vals = struct.unpack_from(f"<{n_comp}{comp_fmt}", bin_chunk, pos)
        pts.append(vals[:3])
    return np.asarray(pts, dtype=np.float64), acc


def inspect_glb(path: Path):
    gltf, bin_chunk = read_glb(path)
    total_verts = 0
    total_tris = 0
    indexed_prims = 0
    non_indexed_prims = 0
    attr_counts = Counter()
    all_positions = []
    unique_pos_ratio_acc = []

    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            for k in attrs:
                attr_counts[k] += 1
            pos_idx = attrs.get("POSITION")
            v_count = 0
            if pos_idx is not None:
                pts, acc = read_accessor_positions(gltf, bin_chunk, pos_idx)
                v_count = len(pts)
                total_verts += v_count
                if len(pts):
                    all_positions.append(pts)
                    rounded = np.round(pts, 4)
                    uniq = len(np.unique(rounded, axis=0))
                    unique_pos_ratio_acc.append(uniq / max(1, len(pts)))
            idx_idx = prim.get("indices")
            if idx_idx is not None:
                indexed_prims += 1
                i_acc = gltf["accessors"][idx_idx]
                total_tris += i_acc["count"] // 3
            else:
                non_indexed_prims += 1
                total_tris += v_count // 3

    bbox_min = [0.0, 0.0, 0.0]
    bbox_max = [0.0, 0.0, 0.0]
    bbox_size = [0.0, 0.0, 0.0]
    if all_positions:
        merged = np.vstack(all_positions)
        bbox_min = [round(float(v), 3) for v in merged.min(axis=0)]
        bbox_max = [round(float(v), 3) for v in merged.max(axis=0)]
        bbox_size = [round(bbox_max[i] - bbox_min[i], 3) for i in range(3)]

    materials = []
    for mat in gltf.get("materials", []):
        pbr = mat.get("pbrMetallicRoughness", {})
        materials.append({
            "name": mat.get("name", ""),
            "baseColorFactor": pbr.get("baseColorFactor"),
            "metallicFactor": pbr.get("metallicFactor"),
            "roughnessFactor": pbr.get("roughnessFactor"),
            "doubleSided": bool(mat.get("doubleSided", False)),
            "extras": mat.get("extras", {}),
        })

    node_names = [n.get("name", "") for n in gltf.get("nodes", []) if n.get("name")]
    return {
        "path": str(path.relative_to(REPO_ROOT)),
        "bytes": path.stat().st_size,
        "meshes": len(gltf.get("meshes", [])),
        "nodes": len(gltf.get("nodes", [])),
        "nodeNamesSample": node_names[:24],
        "vertices": total_verts,
        "triangles": total_tris,
        "indexedPrims": indexed_prims,
        "nonIndexedPrims": non_indexed_prims,
        "attributes": dict(attr_counts),
        "hasTexcoord0": "TEXCOORD_0" in attr_counts,
        "hasTexcoord1": "TEXCOORD_1" in attr_counts,
        "hasTangent": "TANGENT" in attr_counts,
        "hasColor0": "COLOR_0" in attr_counts,
        "vertexSharingRatio": round(float(np.mean(unique_pos_ratio_acc)), 4) if unique_pos_ratio_acc else 1.0,
        "bboxMinM": bbox_min,
        "bboxMaxM": bbox_max,
        "bboxSizeM": bbox_size,
        "extensionsUsed": gltf.get("extensionsUsed", []),
        "extensionsRequired": gltf.get("extensionsRequired", []),
        "embeddedImages": len(gltf.get("images", [])),
        "materials": materials,
    }


def inspect_webp(path: Path):
    with Image.open(path) as im:
        w, h = im.size
        mode = im.mode
        rgba = np.asarray(im.convert("RGBA"), dtype=np.uint8)
    rgb = rgba[:, :, :3].astype(np.float32)
    alpha = rgba[:, :, 3]
    mean_rgb = [round(float(rgb[:, :, c].mean()), 2) for c in range(3)]
    std_rgb = [round(float(rgb[:, :, c].std()), 2) for c in range(3)]
    rgba8_vram_bytes = int(w * h * 4 * 1.333333)
    return {
        "path": str(path.relative_to(REPO_ROOT)),
        "bytes": path.stat().st_size,
        "width": w,
        "height": h,
        "mode": mode,
        "vramRgba8WithMipsBytes": rgba8_vram_bytes,
        "meanRgb": mean_rgb,
        "stdRgb": std_rgb,
        "alphaMin": int(alpha.min()),
        "alphaMax": int(alpha.max()),
        "alphaMean": round(float(alpha.mean()), 2),
    }


def inspect_ktx2(path: Path):
    data = path.read_bytes()
    # KTX2 identifier is 12 bytes
    if len(data) < 80 or data[:12] != b"\xabKTX 20\xbb\r\n\x1a\n":
        return {"path": str(path.relative_to(REPO_ROOT)), "valid": False, "bytes": len(data)}
    vk_format, type_size, w, h, d, layers, faces, levels, supercomp = struct.unpack_from("<9I", data, 12)
    dfd_off, dfd_len, kvd_off, kvd_len, sgd_off, sgd_len = struct.unpack_from("<IIIIIQ", data, 48)
    # Check DFD colorModel (byte offset 4 inside DFD header + 16 = 20 -> byte 20 of DFD? Basic DFD block starts after 4-byte totalSize)
    color_model = None
    transfer_fn = None
    if dfd_off + 24 <= len(data):
        # DFD totalSize (4), then first sample block: vendorId(2), descType(2), version(2), descBlockSize(2), colorModel(1), colorPrimaries(1), transferFunction(1), flags(1)
        color_model = data[dfd_off + 12]
        transfer_fn = data[dfd_off + 14]
    # BasisLZ/ETC1S = 1, ZSTD (often UASTC) = 2, None = 0; Basis colorModel = 163 (ETC1S) or 166 (UASTC)
    codec = "unknown"
    if color_model == 163 or supercomp == 1:
        codec = "ETC1S"
    elif color_model == 166 or supercomp == 2:
        codec = "UASTC"
    elif vk_format != 0:
        codec = f"vkFormat:{vk_format}"
    return {
        "path": str(path.relative_to(REPO_ROOT)),
        "valid": True,
        "bytes": len(data),
        "width": w,
        "height": h,
        "levels": levels,
        "vkFormat": vk_format,
        "supercompressionScheme": supercomp,
        "dfdColorModel": color_model,
        "dfdTransferFunction": transfer_fn,
        "codec": codec,
    }


def inspect_hdr(path: Path):
    raw = path.read_bytes()
    header_end = raw.find(b"\n\n")
    if header_end == -1:
        return {"path": str(path.relative_to(REPO_ROOT)), "bytes": len(raw), "valid": False}
    header_text = raw[:header_end].decode("ascii", errors="replace")
    rest = raw[header_end + 2:]
    nl = rest.find(b"\n")
    dim_line = rest[:nl].decode("ascii", errors="replace") if nl != -1 else ""
    parts = dim_line.split()
    h = int(parts[1]) if len(parts) >= 4 else 0
    w = int(parts[3]) if len(parts) >= 4 else 0
    # Decode RGBE scanlines
    pos = nl + 1
    lum_vals = []
    if w > 0 and h > 0:
        for _ in range(h):
            if pos + 4 > len(rest):
                break
            b0, b1, b2, b3 = rest[pos:pos + 4]
            pos += 4
            if b0 != 2 or b1 != 2 or ((b2 << 8) | b3) != w:
                break
            scan = [[0] * w for _ in range(4)]
            for ch in range(4):
                x = 0
                while x < w and pos < len(rest):
                    code = rest[pos]
                    pos += 1
                    if code > 128:
                        count = code - 128
                        val = rest[pos]
                        pos += 1
                        for _k in range(count):
                            if x < w:
                                scan[ch][x] = val
                                x += 1
                    else:
                        count = code
                        for _k in range(count):
                            if x < w and pos < len(rest):
                                scan[ch][x] = rest[pos]
                                pos += 1
                                x += 1
            for x in range(w):
                e = scan[3][x]
                if e == 0:
                    lum_vals.append(0.0)
                else:
                    scale = math.ldexp(1.0, e - 136)
                    r = scan[0][x] * scale
                    g = scan[1][x] * scale
                    b = scan[2][x] * scale
                    lum_vals.append(0.2126 * r + 0.7152 * g + 0.0722 * b)
    arr = np.asarray(lum_vals, dtype=np.float64) if lum_vals else np.asarray([0.0])
    return {
        "path": str(path.relative_to(REPO_ROOT)),
        "bytes": len(raw),
        "valid": True,
        "width": w,
        "height": h,
        "header": [ln for ln in header_text.splitlines() if ln and not ln.startswith("#")],
        "minLum": round(float(arr.min()), 4),
        "medianLum": round(float(np.median(arr)), 4),
        "p99Lum": round(float(np.percentile(arr, 99)), 4),
        "maxLum": round(float(arr.max()), 4),
        "pctAbove1": round(float((arr > 1.0).mean() * 100.0), 3),
    }


def main():
    glbs = sorted(list((REPO_ROOT / "public").rglob("*.glb")))
    webps = sorted(list((REPO_ROOT / "public").rglob("*.webp")) + list((REPO_ROOT / "src" / "textures").rglob("*.webp")))
    ktx2s = sorted(list((REPO_ROOT / "public").rglob("*.ktx2")))
    hdrs = sorted(list((REPO_ROOT / "src" / "textures").rglob("*.hdr")))

    glb_info = [inspect_glb(p) for p in glbs]
    webp_info = [inspect_webp(p) for p in webps]
    ktx2_info = [inspect_ktx2(p) for p in ktx2s]
    hdr_info = [inspect_hdr(p) for p in hdrs]

    ktx2_by_stem = {Path(k["path"]).stem: k for k in ktx2_info}
    orm_etc1s = [k["path"] for k in ktx2_info if k["path"].endswith("-orm.ktx2") and k["codec"] == "ETC1S"]
    normal_uastc = [k["path"] for k in ktx2_info if k["path"].endswith("-normal.ktx2") and k["codec"] == "UASTC"]
    webp_without_ktx2 = [w["path"] for w in webp_info if Path(w["path"]).stem not in ktx2_by_stem]

    summary = {
        "glbCount": len(glb_info),
        "glbTotalBytes": sum(g["bytes"] for g in glb_info),
        "glbTotalTriangles": sum(g["triangles"] for g in glb_info),
        "glbWithoutTexcoord1": sum(1 for g in glb_info if not g["hasTexcoord1"]),
        "webpCount": len(webp_info),
        "webpTotalBytes": sum(w["bytes"] for w in webp_info),
        "webpTotalRgba8VramBytes": sum(w["vramRgba8WithMipsBytes"] for w in webp_info),
        "ktx2Count": len(ktx2_info),
        "ktx2TotalBytes": sum(k["bytes"] for k in ktx2_info),
        "ktx2CodecCounts": dict(Counter(k["codec"] for k in ktx2_info)),
        "ktx2OrmEtc1sCount": len(orm_etc1s),
        "ktx2NormalUastcCount": len(normal_uastc),
        "webpWithoutKtx2Count": len(webp_without_ktx2),
        "hdrCount": len(hdr_info),
        "hdrTotalBytes": sum(h["bytes"] for h in hdr_info),
    }

    report = {
        "summary": summary,
        "ormEtc1sFiles": orm_etc1s,
        "webpWithoutKtx2Files": webp_without_ktx2,
        "glbs": glb_info,
        "webps": webp_info,
        "ktx2s": ktx2_info,
        "hdrs": hdr_info,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
