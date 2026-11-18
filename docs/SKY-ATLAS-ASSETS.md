# Ten-mission sky atlas — asset provenance

Created for the isolated scenery and cloud pass based on commit `8c6cf22`, branch `art/ten-mission-landscape-sky`. These are AI-generated photographic-style LDR background images, not measured photographs or calibrated HDR lighting probes.

## Creation and encoding

- Generator: built-in `image_gen.imagegen`, using the `imagegen` skill in its default built-in mode.
- Use case: `photorealistic-natural`. Ten independent generation calls, one per mission; no reference images and no edits.
- Requested size: 3840 × 1920. Actual native output: **1774 × 887** for all ten, exactly 2:1. Native pixels were retained; none were upscaled.
- Full assets: WebP, quality 90, method 6; capped at 3072 × 1536 with aspect preserved. Actual output remains 1774 × 887.
- Reduced assets: WebP, quality 86, method 6; proportionally resized to 1280 × 640 using Lanczos. These encode-only delivery variants do not crop, repaint, recolor, blur, composite, or add imagery.
- Color: RGB LDR intended for sRGB texture decoding. The generator does not provide calibrated exposure or radiometry.
- Original PNGs remain in the local generated-images folder; final project assets are under `src/textures/skies/` and are self-contained.
- Combined transfer size: **889,032 bytes** for all 20 variants; full set 600,130 bytes, reduced set 288,902 bytes.

Each image was visually checked for sky-only content, fine cloud structure, a quiet zenith, mission-appropriate weather, and absence of ground, text, objects, sun/moon discs, or stars. All 20 delivered WebP files were decoded and their dimensions verified. Panorama edge matching is approximate; the renderer must blend the wrap seam and zenith. Image generation requested a consistent upper-hemisphere projection, but this is artistic imagery rather than a geometrically calibrated panorama.

## Runtime contract

The bottom row represents the horizon and the top row the zenith. By default the full width spans 360 degrees of azimuth. This is an upper hemisphere, not a full equirectangular sphere. The broad central light opening is aligned with the existing mission key bearing. The assets contain no celestial discs or stars; separate engine star and hazard objects remain unchanged.

The Neon Crossing panel is repeated twice around the azimuth (`azimuthRepeat: 2`): each copy spans 180 degrees horizontally and 90 degrees vertically. Native camera review exposed roughly twofold horizontal elongation in its 2:1 generated cloud forms when stretched over a 360-by-90-degree hemisphere. This artistic tiling restores their near-horizon angular proportions and doubles effective horizontal texel density without changing elevation mapping, camera, or the lighting probe. The opposite hemisphere repeats the cloud field and soft light opening; this is not a calibrated 360-degree capture. All other missions retain one wrap. Each wrap has a smooth fixed-edge seam blend and all azimuths converge through a quiet zenith cap.

Use these textures only in the background slot. Preserve the pre-existing mission key/fill/ambient lights, fog, exposure, bloom settings, water-light uniforms, shadow settings, and PMREM input/probe. The original Harbor image remains the pre-existing Harbor probe input. A planar reflection may naturally include the new visible sky without retuning indirect illumination.

Load one selected mission/quality variant at a time. A new request must supersede stale callbacks; late discarded textures must be disposed. Keep an immediate analytic/legacy fallback and retain CPU image data needed for context recovery. No ten-texture GPU cache is required.

A 1774 × 887 RGBA8 texture with a full mip chain is approximately **8.00 MiB**; 1280 × 640 is approximately **4.17 MiB**. These estimates exclude CPU decoded image storage, driver overhead, old in-flight requests, and the existing retained Harbor probe image. Compressed WebP transfer bytes do not represent GPU memory. These are asset-size estimates, not measured hardware performance.

## Delivered asset manifest

| Mission | Full pixels | Full bytes | Reduced pixels | Reduced bytes |
| --- | ---: | ---: | ---: | ---: |
| harbor | 1774 × 887 | 61,790 | 1280 × 640 | 30,390 |
| canal | 1774 × 887 | 42,018 | 1280 × 640 | 19,564 |
| islands | 1774 × 887 | 70,994 | 1280 × 640 | 36,350 |
| canyon | 1774 × 887 | 68,676 | 1280 × 640 | 33,712 |
| snow | 1774 × 887 | 44,986 | 1280 × 640 | 22,160 |
| citadel | 1774 × 887 | 62,852 | 1280 × 640 | 30,216 |
| rain | 1774 × 887 | 56,650 | 1280 × 640 | 27,566 |
| wildfire | 1774 × 887 | 31,462 | 1280 × 640 | 14,256 |
| glacier | 1774 × 887 | 105,196 | 1280 × 640 | 48,862 |
| volcano | 1774 × 887 | 55,506 | 1280 × 640 | 25,826 |

### SHA-256

| File under `src/textures/skies/` | SHA-256 |
| --- | --- |
| harbor.webp | `862dd488483780bc3391c3df60a84a01b597d69f1e0068be5acbfd91269845a2` |
| harbor-low.webp | `60e040d036388800dda83708510898500f479826ec5439fd6626afb59ac600e4` |
| canal.webp | `76dd4d8e389c2de73350f1a69d5deac66597d5f7cfb5c03ea1522b77ca5a23ee` |
| canal-low.webp | `0037bfb3835070c7b1068f40b841d75c73e883443b92cd6ab480d44d89f529d4` |
| islands.webp | `c434fd6ec5d6c1a75c8f9b69717d19b300f7491fa676b8f3d75da8ccae1207b1` |
| islands-low.webp | `72baaee8b8563846149592a6c675ab9b7d33548393ea9fb31fbb527facb8e493` |
| canyon.webp | `037d14bf971120b4e9bf08b1614ef8d44b64c6c602afc5f81dc670f85c97b968` |
| canyon-low.webp | `4894f527100b0150dc61a8b1d116b8e16c8b2659ba69fff8816335ccf9479fd5` |
| snow.webp | `d4da96373a1076e45aa93c1242943b64035d73c9c83a087732def9aa2ef03a2c` |
| snow-low.webp | `69c92eb5c0214c7a17935996cf92eaac8edb02b8565e580afe43fc06320ab5bf` |
| citadel.webp | `ac324e97e2fa60d2560d2876ed0fffae8b494ef4fd8c86481285f48f70b542d3` |
| citadel-low.webp | `e58c0690e3c21e078d0383dd409353297e98491bbda5ee0e2e19f6367fecede3` |
| rain.webp | `e6f7edace2243bd7348a5dadae0377f9e7be1238bdf555edb5ab431b99d27c54` |
| rain-low.webp | `fcb22192ca4b6ea20b3f52e6399b3bcb4db0feb8d9874ae3c2ded9b14e93957e` |
| wildfire.webp | `a6561d17ed0a4ab8084c61cae500a7cf18c03432d5b9dc413d2718172ad071ba` |
| wildfire-low.webp | `646c09172a8fb3fd53a8a51ac63a0625cae9528838936f3fc91708e18d6c47d0` |
| glacier.webp | `313ee3acdaca5f46e2ffd38b7fb13f1ebcc029687a6726322528c24450e3f759` |
| glacier-low.webp | `c647dfddb3001a18bd32776685a1aa7622dd55286d772c0c5c2484db3391a195` |
| volcano.webp | `71dcc10c2a504ab474f3f5509cf13ef770b353aa09fdbbde5f4a75d284995b2d` |
| volcano-low.webp | `be538ef0691d1eb8ceeb537f5f8d183b4a5d5122368187d58d37a49ba450146f` |

## Exact generation prompts and originals

The exact prompt for each independent built-in generation call follows. Native original paths are provenance references in this workspace, not runtime dependencies.

### harbor

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-a3974a8c-6217-479e-b13d-4f807c17b0ec.png`
Original SHA-256: `14fab1875b611422682811164503359cd3479edf9f71bef6a085f3dcd99e9807`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Coastal blue hour, broken marine stratocumulus with naturally irregular patches, cool blue and soft neutral light. Muted deep slate-blue upper sky, subtle silver-blue low horizon, a broad soft light opening near the horizontal center.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### canal

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-dd68b6d1-0463-4959-926a-2e6fe71492d3.png`
Original SHA-256: `bf6841dd729e31e43773fef39fa6889e23f7691d6df18500d87d55c26fac9023`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Deep navy twilight, thin moonlit high cirrus and scattered low cloud banks. Dark blue-violet upper sky and subdued slate-blue low horizon, delicate cool silver edges, a broad very soft moonlit opening near the horizontal center.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### islands

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-bd82a7b8-8310-4b3f-9b03-4bd5333d9d88.png`
Original SHA-256: `f1afacab54022b412d15815d5ef672dad202ff7b01a95698b7990cfec951ceab`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Maritime night, moonlit broken stratocumulus. Dark steel-blue and blue-black sky, realistic low marine cloud banks with subtle silver-blue illumination, a broad soft moonlit opening near the horizontal center. Distinct from deep twilight: a darker open upper sky with scattered midlevel cloud patches.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### canyon

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-068d745e-1035-4e9c-b26c-7e4bd5a82901.png`
Original SHA-256: `f09fc1adbb5ebde592eff1b448d7efade249a74025562a4a866d6ba308cac42e`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: High desert daylight, pale azure sky, fine feathered cirrus and small distant fair-weather cumulus. Natural warm softly directional daylight from a broad opening near the horizontal center; dusty pale blue horizon with no land.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### snow

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-08561260-ddd7-494c-a4ff-ea70ea108972.png`
Original SHA-256: `286df5213be3a3f65cdaad012f51de367865f6ac260c6a7e69f560e273cf9fbd`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Cold blue-gray winter weather with approaching snowfall: thick layered stratus with subtle cloud volume and fine wispy transitions. Quiet overcast slate-blue zenith and pale blue-gray horizon, diffuse cold light with a broad gentle opening near the horizontal center. No visible snowflakes.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### citadel

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-903b05fa-0249-446d-b383-43f3654073f0.png`
Original SHA-256: `856e67fc9c83fd0b3fb8f9043e193992b8a6b4604f1e760bf3fd45c5ca6d13f2`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Golden late afternoon, blue-gray altostratus and delicate high cirrus, soft warm peach light near the low horizon. Natural restrained warmth with a broad luminous cloud opening near the horizontal center and muted blue upper sky.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### rain

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-81b48250-d1ee-4d38-85dc-a648614f5b50.png`
Original SHA-256: `8576aa68f8b8fa1493491ac8b3a50417f075d74d06225e5424bdd28ccdfb72f6`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Rainstorm nimbostratus, broken layered heavy shelf clouds, dark blue-gray undersides and lighter blue-gray openings, realistic storm depth without apocalyptic drama. A broad diffuse cool daylight opening near the horizontal center; no falling rain streaks.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### wildfire

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-36224693-2e82-4f9f-9aa6-abae72844e73.png`
Original SHA-256: `9fae601df8dbb91ec858be9d7fcfa03ac69f688119b1cf23bfc98bcbe9ce0b59`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Brown-slate dusk with distant diffuse ash and smoke haze veiling fine layered clouds; a broad diffused muted amber light opening near the horizontal center. Natural subdued atmospheric scattering, smoky taupe horizon, slate-purple upper sky. No fire, flames, glowing sparks, eruption, or visible ground sources.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### glacier

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-9609e785-652c-4239-8eaa-8f9fcb06a0b2.png`
Original SHA-256: `9e934d36c882af27c1a48dda6db62780a3265bb050d5322a61cbccfb7e5900a1`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Cold high-altitude cyan-azure sky, broad white high clouds and delicate ice cirrus with fine translucent filaments. Crisp but restrained cool illumination from a broad opening near the horizontal center, pale blue-white horizon and deeper cyan-blue upper sky.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```

### volcano

Original PNG: `/workspace/scratch/75bff8d5cd9e/generated_images/exec-f27e60ec-8a74-46cb-ad65-02fa702c86b5.png`
Original SHA-256: `17adf3c08afdb1fba5d5882acdb85c9557e62a5d02af70833d4b71554c5ce708`

```text
Use case: photorealistic-natural.
Asset type: photographic sky panorama texture for a real-time flight game, sky only.
Primary request: Generate a brand-new standalone panoramic raster asset at the maximum practical resolution, requested 3840 x 1920 pixels (2:1 aspect).
Mapping/composition: A continuous 360-degree azimuth across the full image width. The bottom edge is the astronomical horizon (0 degrees elevation); the top edge is straight overhead at the zenith (90 degrees elevation). Every pixel is sky. This is an UPPER-HEMISPHERE sky texture, not a normal landscape photograph and not a full-sphere panorama. The horizon must lie exactly at the BOTTOM edge. Match the left and right edges softly so they wrap around without a harsh seam. Keep the top few percent smooth and visually quiet for the zenith.
Weather and palette: Dark layered slate clouds under a fine diffuse ash veil, muted copper low horizon, blue-purple slate zenith. Natural subdued diffuse late-day light with a broad dull copper opening near the horizontal center. No eruption, volcanic cone, lava, fire, sparks, lightning, or ground.
Style: believable natural camera exposure and restrained photographic color, realistic delicate fine cloud structure and atmospheric depth, fine wisps and irregular cloud erosion, no exaggerated contrast. Broad directional light opening near the horizontal center aligned to an existing game light.
Constraints: all pixels sky; no ground, mountains, islands, trees, water, buildings, aircraft, people, objects, text, borders, watermark or grid. No painted sun disc, moon disc, stars or celestial bodies because the game renders those separately. No artificial CGI blobs, no giant sculpted cloud towers, no painterly texture, no illustration, no graphic design.
```


