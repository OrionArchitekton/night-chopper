# Night Chopper — recovered live 3D baseline

This branch preserves the JavaScript, CSS, HTML, icon, and manifest served by the existing Night Chopper site on 2026-11-07. The live application identifies itself as **V6.0.0**, uses **Three.js r180**, and has ten missions ending at **Stormbreak Caldera**.

## Provenance and limits

- `recovery/live-v6/` contains the retrieved production files, unchanged.
- `recovery/retrieval.json` records source URLs, retrieval time, byte sizes and SHA-256 hashes.
- This is recovery of the **published runtime**, not recovery of the original authored source repository, commit history, or original tests. The bundle exposes no source-map reference.
- It is NOT the alternate Canvas backup ending at Eclipse Citadel, and NOT the standalone GP01 graphics preview.
- Font binaries are not included. Original CSS references are preserved; local execution uses browser fallbacks when a font is absent.
- The HTML includes hosting-injected script markup. A portable development copy should remove that hosting markup without changing application code.

## Preserve these rules

Ten levels; both aircraft; three difficulties; boss defeat before the last rescue; campaign ends after level ten; all current save namespaces, migrations, input and recovery behavior. Graphics changes must not change collision or flight rules.

## Working policy

Keep this snapshot immutable. Derive editable source and graphics integration on a separate branch, verify it against this snapshot, and document any reconstruction explicitly. No production deployment, hosting change, public exposure, merge or force-push is part of this recovery commit.
