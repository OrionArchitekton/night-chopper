# Masked alpine mineral detail

This correction adds mineral variation to the newly smoothed Frostline, Polar Crown and Citadel terrain. It preserves their positions, topology, material/tier batching and draw counts. Architecture, railways, cliffs outside the selected alpine surfaces, ice objects and hazard clouds retain their previous material response.

## Source image and color treatment

The shader reuses `src/textures/copper-basin-rock.webp`: the existing 768 × 768, 214,692-byte mineral image already included in the game. No bitmap is added or edited. Its sampled sRGB color is decoded to linear light and reduced to Rec.709 luminance; the orange/brown chroma never enters the alpine color.

The measured mean linear luminance is 0.2603. Twelve-metre triplanar detail is normalized around that value, with a weaker 39-metre sample to break uniform surfaces at distant game-camera scales. The combined multiplier is bounded to 0.32–1.85 before blending. Bare rock uses 95% of that variation; fully snow-covered vertices use 18%. Existing authored vertex colors remain the underlying rock/snow palette.

The image is an artistic photograph-like mineral texture, not a calibrated material scan. Roughness and shallow normal relief are derived proxies. They are not independently measured PBR maps or displacement geometry.

## Explicit mask and unchanged objects

The optional triangle surface metadata contains `terrain: true` and `snow: [a, b, c]`, with coverage values in 0–1. The existing emitter stores these as `alpineTerrain` and `alpineSnow` vertex attributes. All unrelated triangles receive zero values. Only material/tier batches sharing the selected solid material receive the additional mask and UV attributes.

The shader replaces ordinary `map_fragment` behavior. It samples and applies the neutral mineral multiplier only where the terrain mask is nonzero. Roughness and normal perturbation are similarly gated. Unselected faces retain their existing diffuse, roughness and normal behavior; they do not receive ordinary orange UV mapping. If required shader chunks are unavailable, the implementation falls back to the original vertex colors instead of applying the image globally.

No direct light, fog, exposure, bloom, environment probe, shadow configuration, collider, rescue, navigation, camera or hazard rule is changed. Relief fades between 100 and 250 metres to limit subpixel noise; albedo remains subject to the original fog. Native visual captures remain necessary to assess visibility through that fog.

## Ownership, readiness and recovery

Each affected mission owns one additional SRGB texture with mirrored repeat, generated mipmaps, linear mip filtering and anisotropy 2. The texture is attached to the existing material's `map` after loading, making it visible to the current context-recovery traversal. `material.userData.textureReady` resolves true after attachment, and false on failure, unavailable image support or final cancellation.

Explicit environment-art teardown cancels callbacks, clears the map and releases the owned texture exactly once. A saved late callback cannot reattach a disposed mission's image. GPU-generation disposal during context recovery retains the CPU image and material reference; this is deliberately separate from final ownership teardown.

`material.userData.alpineSurface` exposes load status, shader-hook readiness, dimensions, source size and estimated texture bytes for the development capture receipts.

## Cost and verification

- New bitmap/build asset bytes: **0**; the existing source image is reused.
- Additional selected image on an affected mission: **214,692 compressed bytes** if it is not already cached.
- Additional texture storage: approximately **3.00 MiB RGBA8 including mipmaps**, excluding decoded CPU image and driver overhead.
- Added triangles, materials and draw calls: **0**.
- Two scalar masks and two-component UV attributes add bounded buffer storage to the already existing solid batches; measured mission totals are recorded in `atmosphere-evidence/alpine-geometry-budget.json` outside the source checkout.

Focused tests cover successful readiness, failed and cancelled loads, stale callbacks, GPU recovery versus final release, atomic shader fallback, exact terrain-mask triangle counts and unchanged default emitter behavior. The full gameplay invariance audit separately compares all ten missions and both aircraft with the baseline.
