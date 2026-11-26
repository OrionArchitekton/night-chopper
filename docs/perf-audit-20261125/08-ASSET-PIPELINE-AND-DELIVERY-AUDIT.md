# Deliverable 9: Asset Pipeline and Delivery Audit

This audit quantifies every artifact emitted into the production `dist/` build at commit `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`501` files, **`24,819,916 B`** / `23.67 MiB` raw, **`19,123,940 B`** / `18.24 MiB` gzip, **`18,834,362 B`** / `17.96 MiB` brotli). Full per-file data lives in [`data/asset-census.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/asset-census.json).

---

## 1. Current Asset & Bundle Inventory (`dist/`)

| Asset Class | Count | Raw Bytes | Gzip Bytes | Brotli Bytes | Est Runtime Decoded / GPU Size & Notes |
| --- | --- | --- | --- | --- | --- |
| **JavaScript Bundles** | `6` | `2,207,519 B` (`2.11 MiB`) | `723,083 B` | `670,382 B` | Parsed on main thread (`index` `415 KB`, `vendor-three` `793 KB`, `world-scenery` `551 KB`, `view` `357 KB`, `game-shared` `33 KB`, `basis_transcoder.js` `58 KB`) |
| **WASM (`basis_transcoder.wasm`)** | `1` | `527,333 B` | `244,553 B` | `229,495 B` | Required for KTX2 UASTC/ETC1S transcoding to desktop BC7 / mobile ASTC/ETC2 |
| **CSS & HTML** | `2` | `139,669 B` | `31,179 B` | `29,578 B` | `index.css` `117,380 B`, `index.html` `22,289 B` |
| **KTX2 Compressed Textures (`public/ktx2/`)** | `138` | `7,100,577 B` (`6.77 MiB`) | `7,062,244 B` | `7,072,197 B` | `~27.47 MiB` (`28,801,661 B`) desktop BC7 VRAM (4:1 savings vs `109.87 MiB` RGBA8) |
| **Duplicate Fallback WebPs (`public/atlas/tex/`)** | `138` | `2,635,030 B` (`2.51 MiB`) | `2,635,030 B` | `2,635,030 B` | **100% name-matched by `/ktx2/*.ktx2`**; kept for fallback, never stripped or pre-excluded from builds when KTX2 succeeds |
| **GP01 Aircraft & Boss WebPs (`public/gp01/tex/`)** | `51` | `1,617,542 B` (`1.54 MiB`) | `~1.6 MiB` | `~1.6 MiB` | **0 KTX2 coverage** -> expands to **`~88.00 MiB`** (`92,274,675 B`) uncompressed RGBA8+mips VRAM in `gp01-assets.js` |
| **Src-Bundled WebPs (`src/textures/` via Vite)** | `59` | `3,104,196 B` (`2.96 MiB`) | `~3.1 MiB` | `~3.1 MiB` | **0 KTX2 coverage** (incl. 12x 1024px `vfx-*`, `foliage-*`, `biome-*`, skies) -> expands up to **`~301.33 MiB`** (`315,970,890 B`) RGBA8+mips VRAM if all decoded |
| **GLB 3D Models (`public/atlas/`, `public/gp01/`)** | `70` | `6,415,888 B` (`6.12 MiB`) | `2,814,169 B` | `2,584,195 B` | `133,660` vertices / `136,254` tris; `70/70` `KHR_mesh_quantization`, **`0/70` `EXT_meshopt_compression`**, `0/70` Draco |
| **Environment HDRIs (`public/*.hdr`)** | `10` | `552,199 B` | `441,246 B` | `438,700 B` | `RGBELoader` + `PMREMGenerator` at mission switch (`mission-lighting.js`) |
| **Audio Cues (`public/audio/*.ogg`)** | `15` | `412,144 B` (`402 KiB`) | `411,616 B` | `411,526 B` | `25.84s` total Opus duration; **`~9.46 MiB`** (`9,921,600 B`) decoded `Float32` Web Audio `AudioBuffer` RAM; cleanly lazy-loaded post-gesture |
| **Fonts / Misc (`woff2`, `json`, `svg`, `md`, `txt`)** | `8` | `107,819 B` | `46,473 B` | `43,775 B` | `Space Grotesk` + `JetBrains Mono` subset `woff2` (`19.5 KB`), manifests (`70 KB`) |

---

## 2. Specific Pipeline Gaps & Measured Waste

### 2.1 Uncompressed WebP Texture VRAM Bloat (`~389 MiB` RGBA8 Potential)

1. **`gp01` Units and Bosses (`src/gp01-assets.js`)**: All `51` albedo/normal/orm WebPs (`1.54 MiB` compressed) lack `.ktx2` siblings. Additionally, [`src/ktx2-loader.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/ktx2-loader.js) line 31 explicitly rewrites ONLY `/atlas/tex/<name>.webp` -> `/ktx2/<name>.ktx2`, ignoring `/gp01/tex/`. Decompressing every `gp01` hero + boss + LOD texture into `RGBA8` consumes **`88.00 MiB`** VRAM (`4x` larger than BC7 KTX2).
2. **Bundled `src/textures/` Atlases (`vfx-*`, foliage, biome facades)**: Vite inlines `59` WebPs totaling `2.96 MiB` on disk but expanding to **`301.33 MiB`** decoded RGBA8+mips when loaded (`12` VFX flipbooks are 1024x1024 uncompressed textures sampled every particle fragment).
3. **Zero Progressive Fallback Skipping Overhead**: Keeping both `138` `.ktx2` (`6.77 MiB`) and `138` `.webp` (`2.51 MiB`) keeps deployment weight inflated by `+2.51 MiB` even though WebGL2 KTX2 transcode works universally on desktop and modern mobile via `basis_transcoder.wasm`.

### 2.2 GLB Geometry Delivery & Runtime Vertex Expansion

- All `70` GLBs total `6.12 MiB` raw / `2.68 MiB` gzip and ALREADY enable `KHR_mesh_quantization` (good baseline hygiene!).
- **Missing `EXT_meshopt_compression`**: Converting `70` GLBs with `gltfpack -cc` preserves quantization while adding Meshopt vertex/index bitstream compression (compressing `.glb` payloads before HTTP gzip and eliminating heavy worker WASM overhead compared to Draco).
- **Runtime Non-Indexed Expansion in `gp01-assets.js`**: On load, `optimizeGp01Template()` converts indexed meshes via `geometry.toNonIndexed()`, multiplying vertex buffer sizes up to **~3x** for hard-edged low/mid-poly ships, destroying post-transform vertex cache locality, and inflating VBO uploads.

### 2.3 Startup Chunk Sequencing (`1200ms` Fixed Artificial Floor)

- In [`src/main.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/main.js), Hangar deferred boot separates `index-DgOqXgol.js` (`134.7 KB` gz) from `view-OEgrk9Ab.js` (`116.6 KB` gz) + `vendor-three` (`235.3 KB` gz) + `world-scenery` (`209.5 KB` gz), keeping interactive HTML `#menu` visible in **`25.5 ms`**.
- **Anti-pattern**: `main.js` uses a fixed `setTimeout(..., 1200)` hold before fetching/constructing `FlightView`, guaranteeing **`>= 1,249 ms`** to first WebGL frame even on fast warm cache where all chunks finish in `< 100 ms`. Scheduling via `requestIdleCallback` / `requestAnimationFrame` after `#menu` paint plus `modulepreload` prefetch cuts `deckReadyMs` by ~800-1000 ms while preserving instant UI interactivity.

### 2.4 Audio Delivery (Verified Good Discipline, Minor Tail Opportunity)

- [`data/lifecycle-soak.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/lifecycle-soak.json) (`audioLifecycleVerified`) proves **zero** `.ogg` requests occur before trusted user gesture (`#launch` click), after which all `15` Opus `.ogg` cues (`412 KB` total) fetch cleanly in `3.8 - 10.1 ms` each.
- Decoded Web Audio `AudioBuffer` footprint is bounded at `~9.46 MiB` (`25.84s` stereo Float32 at 48 kHz), leaving generous room for richer reactive stems if streamed or grouped per stage/biome (`rain_ambience_loop.ogg` `98.6 KB` is stage-conditional).

---

## 3. Recommended Repeatable Production Asset Pipeline

Instead of reducing texture resolution or deleting VFX/detail, a deterministic Node + OSS CLI pipeline (`assets:pack` + build-time verification) cuts download size and unlocks ~250 MiB desktop VRAM:

```text
Blender 5.2 LTS / Source PNGs
   ├──> gltfpack -cc -si 1.0 -kn -km     (keeps KHR_mesh_quantization + EXT_meshopt_compression, NO toNonIndexed())
   │       └──> Auto-generate LOD1/LOD2 + verify single material slot per mesh where possible
   ├──> ktx create --format UASTC / ETC1S --zstd 18 --generate-mipmap
   │       ├──> Cover all 51 gp01/tex + 59 src/textures (VFX, foliage, biome) -> ~4:1 to 8:1 GPU VRAM savings
   │       └──> Optional CDN split or strip legacy duplicate atlas/tex/*.webp (~2.51 MiB static savings)
   └──> asset-manifest.json (hash, tris, texDims, ktx2Coverage, maxBytes)
           └──> CI Gate fails on unquantized GLBs, >1024px uncompressed WebP, or orphan assets
```

### Compatibility, Decoding Cost & HTTP Caching Strategy

1. **Decoding Cost**: Switching from WebP CPU decode (`createImageBitmap`) + synchronous mipmap `gl.generateMipmap()` to pre-mipped **KTX2 UASTC + Zstd** shifts decode into `basis_transcoder.wasm` worker threads (`THREE.KTX2Loader.setWorkerLimit(...)`), cuts GPU upload bandwidth `4x`, and avoids runtime mipmap stalls.
2. **Meshopt vs Draco**: Keep `KHR_mesh_quantization` and add **`EXT_meshopt_compression`** (`MeshoptDecoder` ~18 KB WASM/JS), NOT Draco (`draco3d` >180 KB JS+WASM), for `136k` total triangle assets already quantized cleanly.
3. **Cache Policy & CDN**: Serve fingerprinted `assets/*` and manifest-hashed `.glb`/`.ktx2`/`.hdr`/`.ogg` with `Cache-Control: public, max-age=31536000, immutable` (`index.html` `no-cache` + `ETag`) rather than static paths lacking content hashes.
