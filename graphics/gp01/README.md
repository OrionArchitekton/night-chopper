# GP01 graphics preview

Isolated art/controls prototype, not the live campaign. Includes four environment studies, both pilot aircraft variants and three boss silhouettes.

```sh
node build.mjs
node --test tests/graphics.test.mjs
# Regenerate the seven GLB models using Node 22.16.0:
node tools/export-assets.mjs
```

Open `Night_Chopper_Graphics_Preview.html` directly, or serve this directory on localhost.

The 22 imported/generated runtime/source/asset files are byte-identical to the original export; see `IMPORTED_SHA256.json`. Optional historical screenshots, browser automation helpers and offscreen-render evidence remain in the original ChatGPT GP01 ZIP and are not included in this focused repository import. Current tests and historical checks must not be conflated.

The original source uses a native WebGL renderer plus a simplified compatibility renderer. Physical-device GPU speed, audio output and final campaign integration are not validated by this import.
