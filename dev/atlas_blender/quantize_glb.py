"""Zero-decoder KHR_mesh_quantization optimizer for Night Chopper glTF GLBs.

Quantizes mesh accessors safely in Python while preserving exact node hierarchy,
pivot origins, and FLOAT32 vertex POSITIONs:
  - INDICES: UNSIGNED_INT (5125) -> UNSIGNED_SHORT (5123) when max <= 65534
  - NORMAL: VEC3 FLOAT32 (5126) -> normalized BYTE (5120), 4-byte padded
  - TEXCOORD_0 / TEXCOORD_1: VEC2 FLOAT32 (5126) -> normalized UNSIGNED_SHORT (5123) when UV in [0, 1]
  - POSITION remains FLOAT32 (5126) so transforms, rotor pivots, and Box3 stay exact
Idempotent: running a second time detects zero further optimizable accessors.
"""
from __future__ import annotations

import json
from pathlib import Path
import struct
import sys

import numpy as np


GLB_MAGIC = 0x46546C67
GLB_VERSION = 2
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942

COMP_BYTE = 5120
COMP_UBYTE = 5121
COMP_SHORT = 5122
COMP_USHORT = 5123
COMP_UINT = 5125
COMP_FLOAT = 5126

TYPE_COUNTS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}

COMP_DTYPES = {
    COMP_BYTE: np.dtype("<i1"),
    COMP_UBYTE: np.dtype("<u1"),
    COMP_SHORT: np.dtype("<i2"),
    COMP_USHORT: np.dtype("<u2"),
    COMP_UINT: np.dtype("<u4"),
    COMP_FLOAT: np.dtype("<f4"),
}


def _read_glb(path: Path):
    data = path.read_bytes()
    if len(data) < 20:
        raise ValueError(f"{path}: GLB too short ({len(data)} bytes)")
    magic, version, _ = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC or version != GLB_VERSION:
        raise ValueError(f"{path}: invalid GLB header")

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


def _write_glb(path: Path, gltf: dict, bin_bytes: bytes):
    json_raw = json.dumps(gltf, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    json_chunk = json_raw + b" " * (-len(json_raw) % 4)
    bin_chunk = bytes(bin_bytes) + b"\0" * (-len(bin_bytes) % 4)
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


def _decode_accessor(gltf: dict, bin_bytes: bytes, acc_idx: int):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][int(acc["bufferView"])]
    count = int(acc["count"])
    ncomp = TYPE_COUNTS[acc["type"]]
    dtype = COMP_DTYPES[int(acc["componentType"])]
    elem_bytes = ncomp * dtype.itemsize
    stride = int(bv.get("byteStride") or elem_bytes)
    start = int(bv.get("byteOffset", 0)) + int(acc.get("byteOffset", 0))

    if count == 0:
        return np.zeros((0, ncomp) if ncomp > 1 else (0,), dtype=dtype), bv.get("target")

    out = np.empty((count, ncomp), dtype=dtype)
    if stride == elem_bytes:
        flat = np.frombuffer(bin_bytes, dtype=dtype, count=count * ncomp, offset=start)
        out[:] = flat.reshape((count, ncomp))
    else:
        for i in range(count):
            row_off = start + i * stride
            out[i] = np.frombuffer(bin_bytes, dtype=dtype, count=ncomp, offset=row_off)
    if ncomp == 1:
        out = out.reshape((count,))
    return out, bv.get("target")


def quantize_glb(path: Path):
    gltf, bin_bytes = _read_glb(path)
    accessors = gltf.get("accessors") or []
    meshes = gltf.get("meshes") or []
    if not accessors or not meshes:
        return {"changed": False, "before": path.stat().st_size, "after": path.stat().st_size}

    # Refuse sparse accessors gracefully without altering them.
    if any("sparse" in acc or "bufferView" not in acc for acc in accessors):
        return {"changed": False, "before": path.stat().st_size, "after": path.stat().st_size}

    role_sets: dict[int, set[str]] = {}
    for mesh in meshes:
        for prim in mesh.get("primitives") or []:
            if "indices" in prim:
                role_sets.setdefault(int(prim["indices"]), set()).add("INDICES")
            attrs = prim.get("attributes") or {}
            for attr_name, acc_idx in attrs.items():
                role_sets.setdefault(int(acc_idx), set()).add(attr_name)
            for tgt in prim.get("targets") or []:
                for acc_idx in tgt.values():
                    role_sets.setdefault(int(acc_idx), set()).add("KEEP")
    for skin in gltf.get("skins") or []:
        if "inverseBindMatrices" in skin:
            role_sets.setdefault(int(skin["inverseBindMatrices"]), set()).add("KEEP")
    for anim in gltf.get("animations") or []:
        for sampler in anim.get("samplers") or []:
            for k in ("input", "output"):
                if k in sampler:
                    role_sets.setdefault(int(sampler[k]), set()).add("KEEP")

    old_bvs = gltf.get("bufferViews") or []
    acc_bv_indices = {int(acc["bufferView"]) for acc in accessors}

    before_bytes = path.stat().st_size
    any_changed = False
    used_khr_quant = "KHR_mesh_quantization" in (gltf.get("extensionsUsed") or [])
    new_bvs = []
    new_bin = bytearray()

    bv_remap: dict[int, int] = {}
    for old_idx, bv in enumerate(old_bvs):
        if old_idx in acc_bv_indices:
            continue
        new_bin.extend(b"\0" * (-len(new_bin) % 4))
        off = len(new_bin)
        src_off = int(bv.get("byteOffset", 0))
        src_len = int(bv["byteLength"])
        new_bin.extend(bin_bytes[src_off : src_off + src_len])
        preserved = dict(bv)
        preserved["buffer"] = 0
        if off:
            preserved["byteOffset"] = off
        else:
            preserved.pop("byteOffset", None)
        bv_remap[old_idx] = len(new_bvs)
        new_bvs.append(preserved)

    for img in gltf.get("images") or []:
        if "bufferView" in img:
            img["bufferView"] = bv_remap[int(img["bufferView"])]

    for acc_idx, acc in enumerate(accessors):
        roles = role_sets.get(acc_idx, {"KEEP"})
        arr, target = _decode_accessor(gltf, bin_bytes, acc_idx)
        comp = int(acc["componentType"])
        atype = acc["type"]
        bv_stride = None
        raw_chunk = None

        if roles == {"INDICES"} and comp == COMP_UINT and atype == "SCALAR":
            if arr.size == 0 or int(arr.max()) <= 65534:
                u16 = arr.astype("<u2")
                if u16.size >= 9 and u16.size % 3 == 0:
                    tris = u16.reshape((-1, 3))
                    # Reorder triangles by min-vertex / topological locality for GPU post-transform vertex cache
                    sort_key = tris.min(axis=1).astype(np.int64) * 65536 + np.median(tris, axis=1).astype(np.int64)
                    u16 = tris[np.argsort(sort_key, kind="stable")].reshape((-1,)).astype("<u2")
                acc["componentType"] = COMP_USHORT
                acc.pop("normalized", None)
                if "min" in acc and u16.size > 0:
                    acc["min"] = [int(u16.min())]
                if "max" in acc and u16.size > 0:
                    acc["max"] = [int(u16.max())]
                raw_chunk = u16.tobytes()
                target = 34963
                any_changed = True

        elif roles == {"NORMAL"} and comp == COMP_FLOAT and atype == "VEC3":
            norms = np.nan_to_num(arr.astype(np.float32), nan=0.0, posinf=1.0, neginf=-1.0)
            lengths = np.linalg.norm(norms, axis=1, keepdims=True)
            valid = lengths[:, 0] > 1e-6
            norms[valid] /= lengths[valid]
            norms[~valid] = np.array([0.0, 1.0, 0.0], dtype=np.float32)
            q = np.clip(np.rint(np.clip(norms, -1.0, 1.0) * 127.0), -127, 127).astype("<i1")
            padded = np.zeros((q.shape[0], 4), dtype="<i1")
            padded[:, :3] = q
            acc["componentType"] = COMP_BYTE
            acc["normalized"] = True
            acc.pop("min", None)
            acc.pop("max", None)
            raw_chunk = padded.tobytes()
            bv_stride = 4
            target = 34962
            used_khr_quant = True
            any_changed = True

        elif roles and roles.issubset({"TEXCOORD_0", "TEXCOORD_1"}) and comp == COMP_FLOAT and atype == "VEC2":
            if arr.size == 0 or (
                np.all(np.isfinite(arr))
                and float(arr.min()) >= -1e-4
                and float(arr.max()) <= 1.0001
            ):
                uv = np.clip(arr.astype(np.float32), 0.0, 1.0)
                q = np.clip(np.rint(uv * 65535.0), 0, 65535).astype("<u2")
                acc["componentType"] = COMP_USHORT
                acc["normalized"] = True
                acc.pop("min", None)
                acc.pop("max", None)
                raw_chunk = q.tobytes()
                target = 34962
                used_khr_quant = True
                any_changed = True

        if raw_chunk is None:
            # Copy exact existing elements tightly packed
            if roles == {"NORMAL"} and comp == COMP_BYTE and acc.get("normalized"):
                padded = np.zeros((arr.shape[0], 4), dtype="<i1")
                padded[:, :3] = arr
                raw_chunk = padded.tobytes()
                bv_stride = 4
                used_khr_quant = True
            else:
                raw_chunk = arr.tobytes()

        new_bin.extend(b"\0" * (-len(new_bin) % 4))
        off = len(new_bin)
        new_bin.extend(raw_chunk)
        bv_entry = {"buffer": 0, "byteLength": len(raw_chunk)}
        if off:
            bv_entry["byteOffset"] = off
        if bv_stride is not None:
            bv_entry["byteStride"] = bv_stride
        if target is not None:
            bv_entry["target"] = int(target)

        acc["bufferView"] = len(new_bvs)
        acc.pop("byteOffset", None)
        new_bvs.append(bv_entry)

    if not any_changed:
        return {"changed": False, "before": before_bytes, "after": before_bytes}

    gltf["bufferViews"] = new_bvs
    gltf["buffers"] = [{"byteLength": len(new_bin)}]
    if used_khr_quant:
        ext_used = gltf.setdefault("extensionsUsed", [])
        if "KHR_mesh_quantization" not in ext_used:
            ext_used.append("KHR_mesh_quantization")
        ext_req = gltf.setdefault("extensionsRequired", [])
        if "KHR_mesh_quantization" not in ext_req:
            ext_req.append("KHR_mesh_quantization")

    _write_glb(path, gltf, new_bin)
    return {"changed": True, "before": before_bytes, "after": path.stat().st_size}


def process_repo(repo_root: Path | str):
    root = Path(repo_root)
    glbs = sorted(
        list((root / "public" / "gp01").rglob("*.glb"))
        + list((root / "public" / "atlas").rglob("*.glb"))
    )
    quantized = 0
    total_before = 0
    total_after = 0
    for p in glbs:
        res = quantize_glb(p)
        total_before += res["before"]
        total_after += res["after"]
        if res["changed"]:
            quantized += 1
    return {
        "glbs_scanned": len(glbs),
        "glbs_quantized": quantized,
        "bytes_before": total_before,
        "bytes_after": total_after,
    }


def main(argv=None):
    repo_root = Path(argv[0]) if argv else Path(__file__).resolve().parents[2]
    summary = process_repo(repo_root)
    print(
        f"GLB_QUANTIZE_OK scanned={summary['glbs_scanned']} quantized={summary['glbs_quantized']} "
        f"before={summary['bytes_before']}B after={summary['bytes_after']}B"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
