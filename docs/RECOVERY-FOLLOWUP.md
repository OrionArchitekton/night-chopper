# Graphics recovery follow-up — November 7, 2026

This candidate follows the hardware evidence in [draft PR #2](https://github.com/OrionArchitekton/night-chopper/pull/2), verification commit `213ee507eec134f9263fbb7ff15b265897562f8a`. Production source there is unchanged from GP01 `5908f3d64ff9845830af61f3ca8f4adf2386d603`. This fix branches from that production candidate; it does not rewrite PR #2 or duplicate its evidence.

## Updated acceptance status

| Check | Evidence / status |
| --- | --- |
| Hardware WebGL, seven models, shield | Confirmed for `5908f3d` by PR #2 on RTX 5060 Ti / ANGLE D3D11. Prior Canvas-only limitation no longer describes all available evidence. |
| Controls and audio | PR #2 confirms browser/emulated controls and generated audio signal/mute. Physical controls and human listening remain open. |
| Recovery | PR #2 reports 171 invalid resource deletions, 85 invalid VAO deletions and subsequent error suppression, despite visible recovery. Patch implemented here; hardware retest still required. |
| Frame pacing | Unresolved. GPU p95 3.79–4.81 ms in the measured GP01 runs; headless frame p95 about 31.5–31.7 ms. Native foreground attempt was hidden/unfocused. These do not identify a GPU bottleneck or establish smooth device play. |
| Bomb Bay / demolition | Absent from recovered v6, not an integration regression. Not implemented by this recovery patch. A separate gameplay change must address building collision/rescue support, controls, upgrade schema and save migration. Enemy bombers are not this feature. |
| Current tests | 105/105 pass; production build passes; scripted ten-map campaigns pass in both aircraft, 75 rescues / ten bosses each. |
| Deploy | No merge or deployment; main/live unchanged. |

## Root cause and change

The retained stack traces in PR #2 `production.json` run through `restoreGraphics -> loadWorld -> clearMissionModels -> dispose`. Inspection of installed Three.js shows context restoration creates new renderer caches, while geometry disposal listeners retain closures referencing old attribute/VAO caches. Deleting the retained old-generation handles after restoration matches the hardware errors. This is a code-supported diagnosis, not a new hardware reproduction in this environment.

Production `webglcontextlost` now calls `prepareGraphicsRecovery` while the context is still lost. It releases instanced, geometry, material, texture and shadow GPU registrations once, retaining CPU geometry and the scene graph. Once Three's renderer listener restores the context, `restoreGraphics` resets renderer state and quality. The next frame uploads the existing scene. It no longer rebuilds/disposes the mission after restoration.

Live simulation, paused state, camera, GP01 cache, selected craft/pilot, collision geometry, moving rescues and save data are retained. No new graphics API dependency or save schema. Repeated loss notifications are idempotent; a later independent loss cycle is handled separately. This avoids hiding warnings or swallowing GL errors.

## Regression evidence

`npm test`: 105 passed, 0 failed. Existing recovery test now asserts scene/game retention and explicitly rejects post-restoration rebuilding; previous paused state, HP, rescued-count and quality-preference assertions remain. Added a regression with real Three scene/geometry/material/texture/instance objects and synthetic context generations. It rejects cross-generation deletion, verifies one cleanup per shared allocation, preserves CPU data and tests repeated notifications and a second loss cycle. These are unit checks, not driver validation.

`npm run build`: passed. `node tests/campaign-smoke.mjs`: 20 mission runs completed, with terminal victory at level ten in each aircraft. Logs are in `docs/recovery-followup`. The separate targeted view-state rerun also passed all four checks.

No new hardware/browser screenshots or performance results are claimed for this patch. Existing screenshots and GPU receipts remain evidence of `5908f3d`, not this new build.

## Required hardware retest

Use a disposable browser profile and local build. Repeat PR #2's forced context loss/restoration on an active flight, menu and paused flight, at high and low quality. Repeat loss/restoration at least three times, then change maps and aircraft. Require zero new INVALID_OPERATION / stale-resource / VAO warnings, no console suppression, stable post-warmup resource counts and preserved paused mission state. Resume only by the usual controls. Also test a loss while a GLB is still loading.

For pacing, use equal-duration, identical scene/craft/quality/viewports, one active render loop, with a genuinely visible and focused page. Log visibility/focus alongside rAF intervals, CPU/GPU timing, long tasks and scene counters; reject hidden runs. Compare warmed baseline and candidate in alternating order. Do not infer a fix from low GPU timing or change gameplay timing to mask scheduling.

Physical input and speaker/headphone listening remain checklist work. Main/live stay unchanged until release acceptance and explicit deployment authority.

## Run and rollback

`npm ci`, `npm test`, `node tests/campaign-smoke.mjs`, `npm run build`.
Serve `dist` with `python3 -m http.server 8080 --directory dist`; open http://localhost:8080/.
Rollback only this follow-up by reverting its commit or using GP01 `5908f3d` in a separate checkout. Original v6 rollback remains imported baseline `d45e4e1830c8f9cb27b3289ce5456389f895b7e3`, with original Sites provenance `4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb`. Do not reset main.
