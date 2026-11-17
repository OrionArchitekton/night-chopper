# Weathered concrete albedo

Created 2026-11-17 for the lifelike rendering pass. Generated with the built-in image generation tool, then converted from PNG to WebP without resampling or changing image content. It is a diffuse color asset, not a rendered gameplay image, height field, measured material scan, or proof of the game's rendered output.

- Runtime asset: `src/textures/weathered-concrete.webp` (1254 x 1254; 596,246 bytes).
- Intended physical repeat: 4 metres; adjust for coarse landmark materials only if their authored scale requires it.
- Color space: sRGB. Normal, roughness and metalness data must stay in linear/no-color space.
- Lighting: retain the scene's live lighting; do not interpret dark albedo mottling as baked occlusion.
- Ownership: load as an owned material texture and release on world disposal. No module-global GPU texture cache.

## Generation prompt

> Use case: photorealistic-natural material asset for a real-time 3D game.
> Create one square seamless tileable albedo/base-color texture of weathered coastal industrial concrete, representing a 4 metre by 4 metre surface, viewed perfectly orthographically straight down. Fill the entire image with a continuous concrete surface: fine pores and exposed tiny aggregate, restrained salt wear, irregular subtle damp mottling and sparse hairline cracks. Neutral light-to-medium gray with a very slight warm mineral bias, low overall contrast and realistic multi-scale fine detail. This must be a production texture intended to wrap and repeat in both directions; all four edges match seamlessly. Diffuse albedo only: completely uniform flat overcast illumination, no baked directional light, highlights, shadows, ambient occlusion, vignette, depth of field, perspective, or glossy reflection. No slab grid, no panel outlines, no brick pattern, no objects, vegetation, text, logos, borders, or labels. Photorealistic surface detail; not an illustration or a render of a concrete tile. Output a square 1024 by 1024 texture if possible.

