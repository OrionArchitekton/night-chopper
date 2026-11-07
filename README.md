# Night Chopper

Recovery and graphics-development baseline for the private `OrionArchitekton/night-chopper` repository.

**This is not a new game release.** The live game is unchanged, and no autodeployment is configured.

## What is here

| Directory | Authority |
| --- | --- |
| `graphics/gp01/` | Editable original graphics-preview source, offline build, seven GLB aircraft/boss assets, exporter and 33 existing graphics tests. Not the campaign. |
| `recovery/published-v6.0.0/` | Published runtime recovered from the existing site on November 7, 2026. Five fetched files are preserved with SHA-256 receipts. Original source/tests are not recovered. Font binaries are intentionally omitted. |
| `docs/` | Provenance, source status, integration checklist and fresh import-test evidence. |

The published JavaScript declares **6.0.0**. It includes ten named map definitions and save/continue implementation. This confirms what is in the published build, not that gameplay was revalidated here.

## Verify

Use Node 22.16.0 (`.nvmrc`) for reproducible generated assets. No package dependencies or credentials are needed.

```sh
node scripts/check.mjs
# Or: npm test
```

The check rebuilds the standalone preview, checks source syntax, runs the 33 graphics tests, verifies imported checksums, and checks the runtime archive's provenance.

## Open the graphics preview

Open `graphics/gp01/Night_Chopper_Graphics_Preview.html` in a browser. For module development:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory graphics/gp01
```

Then visit `http://127.0.0.1:8080`. The preview does not write campaign saves.

## Next integration gate

Recover the full current campaign source with assets, package/lock files, build configuration and tests. Keep this runtime snapshot as the observed reference. Import the aircraft and lighting into Harbor Lights first, then snow/rain/fire, with unchanged gameplay boundaries. See `docs/INTEGRATION_CHECKLIST.md`.

Do not deploy the repository root or treat the isolated preview as the ten-level game.
