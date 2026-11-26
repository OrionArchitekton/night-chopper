# Visual, 3D, Font, and Transcoder Asset Provenance

SPDX-License-Identifier: CC0-1.0 OR MIT

Every runtime asset shipped by **Night Chopper: Afterlight 3D** is either 100% original first-party work generated deterministically by project tooling (`CC0-1.0` / `MIT` dual-compatible) or redistributable open-source runtime support accompanied by its full SPDX license text in `public/licenses/`. Zero paid asset packs, unverified scrapes, or copyleft-encumbered assets are present.

## Asset Directory Provenance Matrix

| Asset Surface | Count | Format(s) | Origin & Deterministic Build Script | SPDX License | License File Reference |
| :--- | ---: | :--- | :--- | :--- | :--- |
| `public/gp01` (`*.glb`, `lod1/*.glb`, `tex/*.webp`) | `34` GLB + `51` WebP | Quantized glTF 2.0 (`KHR_mesh_quantization`) + Cycles PBR sidecars | First-party procedural & sculpted Blender `5.2.2 LTS` (`seed=42`) Cycles OptiX bakes via `dev/atlas_blender/bake_aircraft_bosses.py` + `extract_sidecar_pbr.py` + `quantize_glb.py` (`public/gp01/manifest.json`) | `CC0-1.0 OR MIT` | `public/licenses/CC0-1.0.txt` |
| `public/atlas` (`fleet/`, `landmarks/`, `landmarks/lod1/`, `enemies/`, `props/`, `crew-survivor.glb`, `tex/*.webp`, `props/tex/*.webp`) | `51` GLB + `158` WebP | Quantized glTF 2.0 (`KHR_mesh_quantization`, `47` `TEXCOORD_1` UV2 meshes) + Cycles PBR sidecars | First-party Blender `5.2.2 LTS` (`seed=42`) Cycles OptiX bakes via `dev/atlas_blender/run_atlas.py` (`bake_landmarks_crew.py`, `bake_living_world_pbr.py`, `bake_enemies_pbr.py`, `bake_special_enemies_pbr.py`, `bake_rooftops_pbr.py`; `public/atlas-bake-manifest.json`) | `CC0-1.0 OR MIT` | `public/licenses/CC0-1.0.txt` |
| `src/textures` (`atlas/*.webp`, `gp01/*.webp`, `skies/*.webp`, `skies/*-ibl.hdr`, `*.webp`) | `62` WebP + `10` HDR | WebP + 32-bit RLE Radiance RGBE `.hdr` (`256x128`) | First-party Blender `5.2.2 LTS` Nishita volumetric skies, HDR radiance probes, Mantaflow 6-way VFX flipbooks, Geometry Nodes botanical cards, ray-traced interior dioramas, and generated surface albedos (`dev/atlas_blender/bake_skies_hdr.py`, `bake_vfx_6way.py`, `bake_interiors_foliage.py`, `bake_biome_tiles.py`, `bake_facades_atlas.py`) | `CC0-1.0 OR MIT` | `public/licenses/CC0-1.0.txt` |
| `public/ktx2` (`*.ktx2`) | `271` KTX2 | Basis Universal KTX2 (`147` `UASTC` + Zstd, `124` `ETC1S`, `129.06 MiB` BC7 VRAM) | First-party deterministic transcodes of all `271` project `.webp` textures via `dev/bake-ktx2-atlases.mjs` (`UASTC` linear on all `-orm`, `-normal`, `vfx-*-pos/neg`; `UASTC` sRGB on `vfx-*-col` and `foliage-albedo`; `ETC1S` sRGB on diffuse/emissive/sky maps) | `CC0-1.0 OR MIT` | `public/licenses/CC0-1.0.txt` |
| `public/basis` (`basis_transcoder.js`, `basis_transcoder.wasm`) | `2` files | JS + WebAssembly | Binomial LLC / Khronos Group Basis Universal WebGL2 transcoder redistributed from `three@0.180.0` (`examples/jsm/libs/basis/`) | `Apache-2.0` | `public/licenses/Apache-2.0.txt` |
| `public/fonts` (`flight-display.woff2`, `flight-ui.woff2`) | `2` files | Subsetted WOFF2 webfonts | Subsetted Open Sans display and UI webfont binaries (`src/style.css`) | `Apache-2.0` | `public/licenses/Open-Sans.txt`, `public/licenses/Apache-2.0.txt` |
| `public/audio` (`*.ogg`) | `15` files | 48 kHz Opus `.ogg` | First-party physical-model procedural synthesis via `dev/audio_bake/build_acoustic_bank.py` | `CC0-1.0` | `public/licenses/AUDIO-PROVENANCE.md`, `public/licenses/CC0-1.0.txt` |
| `three@0.180.0` (`vendor-three` runtime chunk) | `1` package | ES Module bundle | Three.js 3D WebGL2 engine (`MeshoptDecoder`, `GLTFLoader`, `KTX2Loader`, `RGBELoader`) | `MIT` | `public/licenses/THREE.txt` |

## Blender Output Ownership Note

Blender `5.2.2 LTS` is licensed under `GNU GPL-2.0-or-later` for the application binary itself. Per the Blender Foundation license FAQ, all `.blend`, `.glb`, `.webp`, and `.hdr` files produced by Blender (including Geometry Nodes and Cycles OptiX bakes from first-party Python scripts) are independent creative/data outputs owned 100% by the project author with zero GPL copyleft propagation.

## Automated Verification

Run the deterministic repository asset and provenance gate at any time:

```bash
node dev/validate-assets.mjs --strict --require-arch-uv2
```
