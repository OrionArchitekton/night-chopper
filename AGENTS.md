# Night Chopper working boundaries

## Source authority
- `recovery/published-v6.0.0/` is a byte-preserved public runtime snapshot, NOT the original campaign source or tests. Do not edit its recorded files.
- `graphics/gp01/` is the separate graphics preview, not the full game. Preserve imported source/assets and their hashes; integration belongs in separate files/commits.
- Recover the original source, build configuration, package/lock files and tests before claiming full source integration. A reconstructed project must be labeled reconstructed.
- Read any original source-local instructions when recovered. Do not replace current work with the older three-district HTML or the alternate weather-edition export.

## Gameplay invariants
- Exactly ten campaign levels; stable ending after level ten.
- Both helicopter and airplane; preserve gradual difficulty, per-aircraft/per-difficulty progress and upgrades.
- The boss must be defeated before the final survivor can be rescued on every map.
- Preserve newer save recovery and input behavior. Visual scale/banking must not change hitboxes or physics.

## Validation and publishing
- Run `node scripts/check.mjs`. Use Node 22.16.0 to reproduce GLB hashes; Node 24's numerical results differ slightly.
- Separate current checks from historical evidence. Static bundle assertions are not gameplay tests. Compatibility rendering is not physical GPU testing.
- Do not add autodeployment, change visibility/hosting/access, force-push, or publish this preview as the campaign.
- Report source, commit, merge and deployment states separately. Live hosting and user saves are outside this import's mutation scope.
