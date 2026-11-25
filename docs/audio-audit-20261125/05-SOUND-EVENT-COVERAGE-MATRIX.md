# Deliverable 5: Sound Event Coverage Matrix

**Source Audit Basis:** `docs/audio-audit-20261125/measurements/event_coverage_matrix.json` (`128` unique `emit()` events across `src/*.js` and `src/missions/*.js`, `81` `case` handlers in `src/audio.js`, `29` literal `audio.play()` branches + dynamic pass-through arrays in `src/main.js:1415-1520`).

## 1. Summary Breakdown

| Wiring Status | Count | Notes |
|---|---:|---|
| **Wired & Distinctly Voiced** | `41` | Triggers `audio.play(...)` with dedicated sound or sample (though some share identical cues, e.g., `samLaunch` & `salvoFire` share `missile_launch.ogg`) |
| **Wired via Generic Fallback (`ui` / `warning` / `approachGate` / `chainBlast`)** | `24` | Distinct tactical events (`radioChoice`, `urgentCall`, `firebreakWarn`, `icingAlert`, `whiteoutPulse`, `bossSignature`, etc.) collapsed into generic `ui` or `warning` beeps |
| **Broken / Gated Silent (`SILENT_BUG`)** | `2` | `endlessDraft` (`src/main.js:608`) & `perkPicked` (`src/main.js:620`) fire while `audio.paused === true` |
| **Orphaned in `audio.js` (`main.js` Never Calls)** | `7` | `waterSplash`/`splash` (`water_splash.ogg` fetched every launch!), `blackoutRing`, `cabinBoard`, `offload`, `offloadChime`, `radioSquelch`, `radioComms`, `bossHorn` |
| **Completely Unwired / Silent Emitted Events** | `37` | `WP-10`, `WP-11`, Wave 13-15, and SAR events emitted by `FlightGame` / mission slices with **zero** `audio.play()` dispatch in `src/main.js` |

## 2. Combat, Weapons & Threat Events

| Event | Emitter (`file:line`) | `main.js` Handler | `audio.js` Implementation | Acoustic Sample? | Cooldown / Spatial / Duck | Evaluation & Redesign |
|---|---|---|---|---|---|---|
| `fire` | `src/game.js:644` | `main.js:1432` | `case 'fire'` (`1384`) | `cannon_shot.ogg` | `55ms` / `HRTF` (bug!) / No | Drops `e.rail` (`isKyrie`); spawns unneeded `HRTF PannerNode` on player center. **Split Niko 20mm vs Kyrie rail; bypass HRTF for player self-fire.** |
| `enemyFire` | `src/game.js:1022,1048,1069,1091,1110,1389` | `main.js:1433` | `case 'enemyFire'` (`1390`) | Synth only | `75ms` / `HRTF` + `airCutoff` / No | Small sharp sawtooth+bandpass blip; adequate, add muzzle-caliber weight for gunships/flak. |
| `rocket` | `src/game.js:656`, `src/salvo-lock.js:127,174` | `main.js:1452` | `case 'rocket'` (`1394`) | `missile_launch.ogg` | `60ms` / `HRTF` + `punch` / No | Drops `e.ordnance`; good tube whoosh. Vary rate/cutoff by `Micro-Salvo` vs `Thermobaric` keystone. |
| `salvoLock` | `src/salvo-lock.js:199` | `main.js:1439` | `case 'salvoLock'` (`1399`) | Synth only | `60ms` / `HRTF` / No | Excellent rising slot pitch (`880 + (slot-1)*260`); keep. |
| `salvoFire` | `src/salvo-lock.js:253` | `main.js:1443` | `case 'salvoFire'` (`1406`) | `missile_launch.ogg` | `250ms` / `punch` / `-3/-5 dB` | Satisfying salvo punch. |
| `dryFire` | `src/game.js:659`, `src/salvo-lock.js:156,208` | `main.js:1452` | `case 'dryFire'` (`1658`) | Synth only | `280ms` / `HRTF` / No | Weak `240->140 Hz` square click; replace with crisp metallic empty breech snap. |
| `enemyHit` | `src/game.js:823` | `main.js:1435` | `case 'enemyHit'` (`1486`) | Synth only | `80ms` / `HRTF` / No | Clean crisp hit tick; add armor-deflection metallic ping when hitting shielded targets. |
| `crit` | `src/game.js:797` | `main.js:1452` | `case 'crit'` (`1489`) | Synth only | `120ms` / `HRTF` / No | Good 2-tone bright chime. |
| `chainArc` | `src/game.js:830` | **MISSING** | **MISSING** | None | None | **Silent.** Add crisp electrical Tesla arc zap (`1.8->4.2 kHz` crackle) for `Chain-Arc Cannons`. |
| `explosion` | `src/game.js:841,918,1247,1258,1357` | `main.js:1452` | `case 'explosion'` (`1418`) | `explosion_sub.ogg` | `45ms` / `punch` / if `power>=0.75` | `95.7%` energy `<80 Hz` vanishes on small speakers. Add `180-900 Hz` mid crunch & debris layer. |
| `chainBlast` | `src/game.js:873,1126,1356` | `main.js:1452` | `case 'chainBlast'` (`1424`) | `explosion_sub.ogg` | `60ms` / `punch` / `-3/-5 dB` | Good deep blast; differentiate fuel tanker vs bomber payload scatter. |
| `crashImpact` | `src/game.js:1991` | **MISSING** | **MISSING (`waterSplash` orphaned!)** | **`water_splash.ogg` unused** | None | **Silent `1.35s` crash spiral payoff!** Wire `crashImpact` to `waterSplash` over water and heavy ground crunch on land. |
| `hit` | `src/game.js:916` | `main.js:1452` | `case 'hit'` (`1437`) | Synth only | `80ms` / `sourceX/Z` / No | Lacks visceral hull armor dent + cockpit caution thud + directional alert sting. |
| `scrape` | `src/game.js:1873,1883` | `main.js:1452` | `case 'scrape'` (`1441`) | Synth only | `240ms` / `HRTF` / No | Adequate metallic grind. |
| `shield` | `src/game.js:663` | `main.js:1452` | `case 'shield'` (`1578`) | Synth only | `25ms` / No | Clean power-up sweep; add subtle low energy shield hum loop while active. |
| `shieldBlock` | `src/game.js:689,786,1335` | `main.js:1462` | `case 'shieldBlock'` (`1618`) | Synth only | `120ms` / `HRTF` / No | Good crystal/harmonic deflect; add distinct shatter burst when `e.broken === true`. |
| `shieldHit` | `src/game.js:1213` | **MISSING** | **MISSING** | None | None | **Silent.** Player's `[Q]` shield absorbs an enemy missile with zero audio feedback! |
| `flare` | `src/game.js:696` | `main.js:1452` | `case 'flare'` (`1450`) | Synth only | `250ms` / `HRTF` / No | Needs multi-pop chaff/flare dispenser burst (`3` rapid pops + sizzling magnesium tail). |
| `suppress` | `src/game.js:734` | `main.js:1452` | `case 'suppress'` (`1454`) | Synth only | `350ms` / `HRTF` / No | Coolant `[V]` purge; refine into pressurized cryo/foam spray hiss. |
| `evade` | `src/game.js:1797` | `main.js:1452` | `case 'evade'` (`1445`) | Synth only | `400ms` / `HRTF` / No | Good air-dodge whoosh + chime. |
| `samLock` | `src/game.js:970` | `main.js:1434` | `case 'samLock'` (`1458`) | `sam_lock_alert.ogg` | `360ms` / `HRTF` / `-3/-5 dB` | **Critical Haas defect (`+7.54 dB` SM)** on `sam_lock_alert.ogg`; replace with mono-safe military RWR chirp. |
| `samLaunch` | `src/game.js:979` | `main.js:1452` | `case 'samLaunch'` (`1467`) | `sam_lock_alert` + `missile_launch` | `400ms` / `punch` / `-3/-5 dB` | Distinguish incoming enemy SAM launch warble from player rocket launch. |
| `missileIntercept` | `src/game.js:1218,1911,1918`, `src/mission-expansion.js:569` | `main.js:1452` | `case 'missileIntercept'` (`1493`) | Synth only | `80ms` / `HRTF` / No | Clean airburst pop. |
| `interceptorNearMiss` | `src/interceptor-pass.js:108` | **MISSING** | **MISSING** | None | None | **Silent.** Add crisp supersonic jet Doppler whip + airframe buffet tremor. |
| `gpwsPullUp` | `src/game.js:1893` | `main.js:1448` | `case 'gpws'` (`1412`) | Synth only | `600ms` / `-3/-5 dB` | Clear 2-tone pull-up alert; add urgent third harmonic or terse `"PULL UP"` radio option. |
| `spotted` | `src/game.js:555` | `main.js:1452` | `case 'spotted'` (`1623`) | Synth only | `900ms` / `-3/-5 dB` | Good dual-tone alert; add searchlight relay snap. |
| `radarJam` | `src/game.js:1371` | `main.js:1452` | `case 'radarJam'` (`1628`) | `blackout_surge.ogg` | `900ms` / `punch` / `-3/-5 dB` | Over-reuses `blackout_surge.ogg`; add distinct rhythmic EW static sweep. |
| `radarDestroyed` | `src/game.js:1280` | `main.js:1426` | `case 'radarDestroyed'` (`1684`) | `explosion_sub.ogg` + `_squelch` | `400ms` / `punch` / `-3/-5 dB` | Good payoff; add radar power-down whine. |
| `flakCleared` | `src/game.js:853` | **MISSING** | **MISSING** | None | None | **Silent.** Crucial tactical ceiling-cleared cue; add radio squelch + crisp clear chime. |
| `barricadeCleared` | `src/game.js:1285` | **MISSING** | **MISSING** | None | None | **Silent.** Add heavy steel/rail collapse crunch + clear chime. |
| `jammerDown` | `src/game.js:848` | `main.js:1510` | `ui` fallback | Synth only | `50ms` | **Generic `ui` blip** for major tactical win; map to `radarDestroyed` or `approachGate`. |
| `pylonsCleared` | `src/game.js:862` | `main.js:1510` | `approachGate` fallback | Synth only | `250ms` | Add shattering crystalline shield collapse + exposed tone. |
| `hardpointBreak` | `src/game.js:818` | `main.js:1452` | `case 'hardpointBreak'` (`1474`) | `explosion_sub.ogg` | `200ms` / `punch` / `-3/-5 dB` | Strong impact; align sub punch cleanly with `42 ms` hitstop release. |
| `bossIncoming` | `src/game.js:1720` | `main.js:1519` | `case 'bossIncoming'` (`1514`) | `boss_horn.ogg` + `_squelch` | `800ms` / `punch` / `-3/-5 dB` | `boss_horn` mono-smear (`-2.81 dB` SM); specialize per boss. |
| `bossSpawn` | `src/game.js:1709` | **SILENT (`toast` only)** | None | None | None | Acceptable if paired with `bossIncoming`, or add arrival turbine roar. |
| `bossTell` | `src/game.js:1043,1330`, `src/boss-signatures.js:684`, `src/nc27-boss-encounters.js:154`, `src/blackout-ring.js:47` | `main.js:1519` | `warning` fallback | Synth only | `700ms` | Generic warning; needs boss weapon-charge telegraph swell. |
| `bossSignature` | `src/boss-signatures.js:559,627`, `src/nc27-boss-encounters.js:189` | `main.js:1485` | `warning` fallback | Synth only | `700ms` | Same generic `warning`; differentiate `interrupted: true` stagger payoff! |
| `bossPhaseShift` | `src/mission-overhaul.js:775` | `main.js:1514` | `case 'bossPhaseShift'` (`1520`) | `boss_horn.ogg` + `_squelch` | `700ms` / `punch` / `-3/-5 dB` | Strong phase transition. |
| `bossDown` | `src/game.js:885` | `main.js:1519` | `case 'bossDown'` (`1534`) | `explosion_sub.ogg` + `_squelch` | `800ms` / `punch` / `-3/-5 dB` | Needs multi-stage detonation tail + triumphant stinger when final rescue unlocks. |

## 3. SAR Rescue, Wingmate & Progression Events

| Event | Emitter (`file:line`) | `main.js` Handler | `audio.js` Implementation | Acoustic Sample? | Evaluation & Redesign |
|---|---|---|---|---|---|
| `winchTick` | `src/game.js:1576,1597` | `main.js:1431` | `case 'winchTick'` (`1653`) | Synth only | Good ascending pitch (`520 + progress*440`); quantize ticks to active mission scale! |
| `winchLatch` | `src/main.js:1607` | `main.js:1607` | `case 'winchLatch'` (`1504`) | `cabin_board.ogg` | Crisp harness latch. |
| `rescue` | `src/game.js:1630` | `main.js:1418` | `case 'rescue'` (`1556`) + `perfectRescue` (`1561`) | `cabin_board` (+ `offload_chime`) | Hardcoded D-minor/major bells clash with E-minor/A-minor stages; make key-adaptive. |
| `cabinFull` | `src/game.js:1542,1634` | `main.js:1510` | `ui` fallback | Synth only | **Critical gameplay state (`CABIN FULL`) uses tiny UI blip!** Give distinct 2-tone cabin-max avionics chime + radio squelch. |
| `wingmateRelay` | `src/game.js:1684` | **MISSING** | **MISSING** | None | **Silent (`[G]` mid-air survivor transfer)!** Must have fast rotor/jet pass + transfer latch + radio confirm. |
| `wingmateJoined` | `src/game.js:1986` | **MISSING** | **MISSING** | None | **Silent.** Add crisp radio check-in squelch + escort chime. |
| `wingmateOrder` / `Doctrine` / `Active` | `src/game.js:295,766`, `src/mission-expansion.js:675,695,710` | `main.js:185,1452,1510` | Dedicated cases | `_squelch` + synth | Well differentiated; maintain distinct timbre per doctrine (`Escort`/`Breaker`/`Pathfinder`). |
| `delivery` (`offload`) | `src/game.js:1421` | `main.js:1452` | `case 'delivery'` (`1569`) | `offload_chime.ogg` | Warm touchdown; quantize chime triad to mission scale and scale celebration by `count` (`1..6`). |
| `hotExfil` / `Complete` | `src/game.js:1450,1427` | `main.js:1452,1474` | `case 'hotExfil'`/`Complete` (`1541,1547`) | `offload_chime.ogg` + `_squelch` | Good urgency trigger (`setHotExfil(true)`). |
| `pickup` / `pickupDrop` | `src/game.js:1740`, `837,1948` | `pickup` wired; `pickupDrop` **MISSING** | `case 'pickup'` (`1587`) | `cabin_board.ogg` | `pickup` shares `cabin_board.ogg` (confuses repairs/rockets with boarding); `pickupDrop` silent. |
| `contractComplete` / `Reset` | `src/game.js:1394,915` | **MISSING** | **MISSING** | None | **Both silent.** Add crisp contract-secured fanfare vs gentle reset thud. |
| `signalAcquired` | `src/game.js:1517` | **MISSING** | **MISSING** | None | **Silent.** Add radar sweep lock chime. |
| `respawn` | `src/game.js:929` | **MISSING** | **MISSING** | None | **Silent.** Add turbine spool-up + radio `"Back in the air"` squelch. |
| `endlessDraft` / `perkApplied` | `src/game.js:1486,313` | `main.js:608,620` | `endlessDraft` / `perkPicked` | Synth only | **`SILENT_BUG`!** `paused=true` blocks both sounds! Fix gating via UI-unpaused preview channel. |
| `win` / `lose` / `levelUp` / `ui` | `src/game.js:1504,919`, `main.js:814,1774+` | `main.js:747,867,814` | `win`, `lose`, `levelUp`, `ui` | `offload_chime` (`win`) | `win`/`lose` clash chromatically with non-D stages; `showVictory()` (`822`) has no separate campaign-finale fanfare! |

## 4. Mission Set-Pieces, Weather & Hazard Events (`WP-10` / `WP-11` / `WP-09`)

| Event | Emitter (`file:line`) | `main.js` Handler | Current Audio | Evaluation & Redesign |
|---|---|---|---|---|
| `blackoutSurge` / `blackout_surge` | `src/missions/afterlight-slice.js:80` | `main.js:1490` | `blackout_surge.ogg` | Strong sub sweep; follow with eerie high-voltage silence. |
| `blackoutRing` | `src/blackout-ring.js:14` | **MISSING** | `case 'blackoutRing'` (`1630`) **orphaned** | Wire `charging` hum rising pitch -> `interrupted` breaker pop or `released` EMP snap! |
| `afterlightPowerRestored` / `Lifeboat` / `SubstationDestroyed` / `Phase` | `src/missions/afterlight-slice.js:159,281,179,219` | `main.js:1494-1498` | `approachGate` / `warning` / `chainBlast` | Generic fallbacks; `afterlightPowerRestored` deserves grid transformer hum spin-up + bright chord! |
| `earlyFlightPrompt`, `earlyHotLaunchReady`, `earlyBossPhaseChanged`, `earlyShortcutUnlocked`, `earlyRadarSuppressed` | `src/missions/missions-early.js:140,155,183,467,487` | **MISSING (`5/5` silent)** | None | All 5 Stage 1-5 set-piece events are completely silent! |
| `runawayTrainWarning` (Stage 2), `canyonRadarLock` (Stage 4), `frostlineWhiteout` (Stage 5) | `src/missions/missions-early.js:232,286,316` | **MISSING (`3/3` silent)** | None | Add train horn + rail rumble, canyon radar chirp, and gale whiteout swell! |
| `lateMissionBreach` (S6), `lateMissionFloodWarning/Crest/Receding/Cleared` (S7), `lateMissionSmokeCleared` (S8), `lateMissionPylonsRestored`, `lateMissionEmpTelegraph/Countered/Pulse/Disrupted` (S9), `lateMissionConvoyLost`, `lateMissionCalderaPhase`, `lateMissionHotExfilUnlocked` (S10) | `src/missions/missions-late.js:189-935` | **MISSING (`14/14` silent)** | None | **100% of `WP-11` Stage 6-10 signature set-piece events emit zero audio!** |
| `mapWarning` / `bombWarning` / `flakWarning` / `icingAlert` / `firebreakWarn` / `firebreakBurned` / `whiteoutPulse` / `seekerPod` / `actShift` | `src/game.js:346,1000,1097`, `src/mission-overhaul.js:437-689` | `main.js:1460,1514` | `hazardWarning` or `warning` | 9 distinct hazards collapsed into 2 generic beeps; differentiate thermal/icing/flak/storm/bomb. |
| `mapActive` (`cargo`, `traffic`, `fire`, `storm`) & `mapImpact` | `src/game.js:349,456` | `main.js:1463` (`storm` only) | `thunder` (`storm` only) | `cargo`, `traffic`, `fire` activations and **all `mapImpact` hits** are silent! |
| `weatherFront` (`warning` / `active`) | `src/game.js:388,400` | `main.js:1464` | `weatherFront` / `thunder` | Working nicely; enhance lightning crack + distance delay. |
| `radioChoice`, `radioOrder`, `radioOrderComplete`, `urgentCall`, `zoneUnlocked`, `tenderCrossing`, `radioDrop` | `src/mission-overhaul.js`, `src/game.js:337`, `src/mission-expansion.js:766,784` | `main.js:1510` (partial) | `ui` / `approachGate` / **MISSING** | `radioChoice` (`[1]`/`[2]`) needs crisp tactical radio double-chirp; `tenderCrossing` & `radioDrop` are silent. |
