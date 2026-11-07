# Source status — November 7, 2026

## Repository

The observed main branch contains only the initial README at commit `1b031612f8db84674b36a89bac7f2c45b507071f`. The import is isolated on a new branch and is not a production deployment.

## Recovered published runtime

A successful read of the existing game page and its declared JS, CSS, icon and manifest recovered five files. The JS declares `6.0.0`; it includes the ten-map definitions, save/continue code, backup/restore interface, and graphics-loss recovery. `recovery/published-v6.0.0/RECOVERY.json` records URLs, retrieval time and byte hashes. No source map was declared in the JavaScript or response headers.

This resolves the earlier uncertainty about whether a version-six build reached the public site: a bundle declaring 6.0.0 was served at recovery time. It does NOT recover its original module names, tests, build configuration, lock file or source commit. Those still require the complete project export. Static inspection is not a fresh end-to-end playthrough.

Fonts are intentionally not fetched or copied. The archived runtime therefore is not represented as a complete exact-appearance offline export.

## Graphics work

The GP01 source payload was transferred with a full-content SHA-256 check. Its seven GLB assets were regenerated with the original Node 22.16.0 runtime and matched every original asset checksum. The offline HTML also matches. All 22 imported source/build/asset files are checked against original hashes.

Original screenshot and auxiliary rendering/browser-test evidence remains in the original GP01 ZIP. None of its historical browser checks are claimed as rerun here.

## Not integrated

The new models/effects are not inside the campaign yet. No gameplay, controls, saves, hosting, repository visibility, or published game was changed by this import. The supplied older three-district HTML is explicitly not used as the current baseline.
