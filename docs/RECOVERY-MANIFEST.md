# Night Chopper — Afterlight 3D recovery manifest

Recovered 2026-11-07. No deployment, sharing change, source edit, source push, overwrite, or reconstruction was performed.

## Published version and exact source

- Project: `appgprj_6aee8e63ce088191b9c70de53a51687c`
- Published application version: **6.0.0**. Saved Site version: **6**.
- Source commit: `4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb`.
- Saved version: `appgprj_6aee8e63ce088191b9c70de53a51687c~appgver_794e8aa0681881918a9f821b249bf0f2`.
- Deployment: `appgdep_6aef6ead11008191ad502cf5691237d5` — **succeeded**, updated **2026-11-07 10:32:19 America/Los_Angeles** (18:32:19 UTC).
- Site: https://night-chopper-afterlight-3d.orionapex.chatgpt.site

Sites lists six saved versions, newest first, with no next page. Latest saved v6 is associated with that successful deployment, and its source commit equals local HEAD. The source tree is clean. No source remote is configured locally; no remote fetch or push was performed.

## Source package contents

The complete source ZIP has all **57 tracked files** from this commit, unchanged, under `published-source/`: source modules, HTML/CSS, package.json, package-lock.json, public assets, fonts/licenses, 13 test files, development review fixtures, screenshots, original README instructions, Vite configuration, .gitignore and .openai/hosting.json.

`recovery-evidence/` contains this manifest in Markdown and JSON, per-file SHA-256 checksums, test/build logs, and the binary v5-to-v6 patch. The separate V6 changes ZIP is also preserved inside the complete ZIP and provided as a separate download.

## V6 and newer work

**V6 was successfully published.** Its controls/save refinements are already in the published commit: multi-touch ownership, joystick response, device-aware guidance, Continue per aircraft/difficulty, personal flight records, primary/backup browser saves, validated export/import, adaptive quality, responsive layout, flight effects and graphics recovery.

No newer saved version, tracked modification, untracked source file, alternate local branch, or unreachable/dangling commit was found. Git refs/reflog end at v6. Targeted workspace searches found only this source tree and retained deployment archives, including `night-chopper-v6.tar.gz`.

The separately preserved **Night-Chopper-V6-Changes.zip** contains all **27 changed files**, plus `v6-from-v5.patch`, based on v5 commit `6a31eb11b451b3f591f52628f85371aa1c2532be`. This is a delta archive, not a complete standalone project. Apply only to that base with `git apply --binary v6-from-v5.patch`. Its changed files have their exact v6 contents; nothing was recreated from chat descriptions.

## Feature verification from actual code

| Requirement | Finding |
|---|---|
| Ten levels | Confirmed in src/config.js, indices 0–9; 75 survivors total |
| Helicopter and airplane | Confirmed in AIRCRAFT, FlightGame, input and rendering modules |
| Boss-gated final rescues | finalRescueLocked/isRescueLocked guard hover and swept pickups; completeMission independently requires bossDefeated |
| Ending after level ten | completeMission sets victory at MISSIONS.length-1; nextMission returns null after victory |

Maps: Harbor Lights; Neon Crossing; Afterlight; Ember Ridge; Frostline; Dawn Citadel; Rainfall Basin; Wildfire Reach; Polar Crown; Stormbreak Caldera.

Direct recovery probes for both aircraft confirmed: completion blocked while boss alive; final stage becomes victory after boss defeat and all rescues; no next level. Full test coverage also exercises the final-pickup gates.

## Build/test commands and results

README recommends Node.js 20.19+ or 22.12+. Recovery used Node 24.22.1, npm 11.9.0 and installed Vite 7.3.7.

```sh
cd published-source
npm ci
npm test
npm run build
npm run dev
```

**100 tests passed, 0 failed. Production build passed.** Logs are included. An initial isolated test attempt without dependencies failed to resolve Three.js. It then passed using the existing dependency installation through a symlink in the recovery copy. A fresh network `npm ci` was not performed; node_modules is excluded from every deliverable. The original project and its dist directory were not changed by validation.

The rebuilt index, JS, CSS, fonts, licenses, icon and web manifest match all **10 application files** in the retained local v6 deployment archive byte-for-byte. Its extra hosting metadata file matches tracked .openai/hosting.json; plain npm build does not generate that deployment-only copy.

## Evidence limits and discrepancies

A direct unauthenticated live HTTP request returned **403**. Published-version identification relies on Sites version/deployment records, not a fresh browser gameplay session.

The retained local archive SHA-256 is `56c36de3f555308e69d476ca04c2023cf93ccd715c83b2f00dcf51ba3194e015`; its uncompressed TAR SHA-256 is `1c5a9613e6e3e6ada71efd897f2b288607caa2751f109fa67fa3e2face601d37`. Neither equals the server's saved archive content hash `567e4511800987399a9f2baabfcff8ea7ec024be943c75ff4259832ccc72a292`. The reason is unverified (archive packaging can differ). **Do not claim the local archive is byte-identical to the server archive.** The server archive bytes were not retrieved; the exact source commit association is confirmed by Sites, and the locally retained artifact matches the source rebuild at file-content level.

No required tracked application file is missing. No tracked AGENTS.md or standalone instruction file exists; the original README is included as project instructions. None was fabricated. GPU performance and physical-device audio were not retested for this export.

The important discrepancy with the interrupted chat is that v6 was actually saved and successfully published; it is not unpublished draft work. No discrepancy was found in the requested ten-level, aircraft, boss-gate or ending features. This recovery is the modular Three.js project; no older HTML, Canvas backup or GP01 substitute was used.

## Exclusions and integrity

Excluded: node_modules, .git/config and Git internals, generated dist, credentials, tokens, .env files, unrelated projects and temporary outside fixtures. Common private-key and token literal patterns were checked in exported tracked files with no matches. Font and Three.js license notices are retained. Source files were compared to `git show` at the published commit before ZIP creation; ZIP integrity checks passed. DOWNLOAD-SHA256SUMS.txt records the output ZIP and manifest hashes.
