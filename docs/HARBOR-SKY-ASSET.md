# Harbor coastal sky asset

`src/textures/harbor-coastal-sky.webp` is a generated, photographic-style LDR sky
panorama created on 2026-11-17 with the built-in image generation tool. The source
image is 1774 × 887 pixels (2:1). The project asset is an sRGB WebP conversion at
quality 91, with no scene-content edits. It is 64,888 bytes.

This is an actual environment texture used by the game, not a concept render,
game screenshot, measured HDRI or capture of a real location. Its cloud lighting
is an artistic input. The renderer rotates its light opening to Harbor's key
bearing and blends its horizon into the mission's marine haze. A narrow runtime
edge blend joins the panorama. The visible sky and mission PMREM use the same
texture. Every other mission retains its own analytic sky and lighting profile.

The analytic sky and probe remain available while the asset loads or if it
fails. Each FlightView owns the loaded texture, exposes `skyReady` for review
readiness, guards late loads after disposal, rebuilds Harbor's probe once the
asset is ready, and reuses the retained image during graphics recovery.

## Generation prompt

Create a production texture asset for a real-time 3D flight game: a seamless
360-degree equirectangular panoramic photograph of a believable coastal blue-hour
sky. Aspect ratio exactly 2:1, preferably 2048 by 1024 pixels. This is an
environment texture, NOT a screenshot, illustration, concept art, or game mockup.
The camera projection is latitude-longitude equirectangular; the horizon is
exactly across the middle at 50% image height. Upper half: photographic, richly
structured maritime stratocumulus cloud banks with large natural asymmetric
masses and fine soft internal relief, deep cool blue and steel-grey shaded
undersides, subtle cool silver edges; dark navy clear sky showing between clouds
at the zenith. At the exact horizontal center just above the horizon, a small
restrained patch of pale warm-neutral late dusk light behind thinner clouds,
fading to cool blue-grey in the opposite direction. Sun is below the horizon; NO
visible sun, NO moon, NO stars, NO god rays, NO orange/pink/magenta wash. Cloud
relief and believable weather depth matter most. The left and right image edges
join seamlessly. Upper pole should be smooth dark blue sky without a visible
pinched cloud at the very top. Lower half: a plain softly varying slate-blue-grey
continuation below the horizon suitable to be replaced by ground-bounce shading
in the renderer; no terrestrial scene. No land, no water, no mountains, no
buildings, no trees, no aircraft, no foreground, no horizon objects, no border,
no text. Keep the LDR photographic exposure natural and readable, not black, no
blown-white patches. Real photograph-like atmospheric softness and natural
cloud structure, not fractal noise or painted streaks.
