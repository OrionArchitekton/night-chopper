# Architecture & Module Interface Contracts

All concurrent Wave 2-5 workers MUST respect the module boundaries and signatures below.

## 1. Geometry Invariants (`src/geometry-invariants.js` - `WP-01`)
```js
export function validateBufferGeometryInvariants(geometry, {
  label = 'geometry',
  minTriangles = 1,
  maxTriangles = Infinity,
  requireUnitNormals = true,
  requireColors = false,
  boundsCheck = null
} = {}) -> { triangleCount, vertexCount, bounds } // throws AssertionError on NaN/Inf/bad index/degenerate normal

export function validateMissionNavigability(world, mission, terrainMesh, sampler) -> {
  baseClearanceMeters, minSiteClearanceMeters, padElevationErrors
} // enforces base >= 10.4m, sites >= 12.4m, pad elevation delta <= 0.12m
```

## 2. Declarative Mission Registry (`src/missions/registry.js` - `WP-02`)
```js
export const MISSION_REGISTRY // Array<MissionDefinition> length 10
export function getMissionDefinition(stageOrKind) -> MissionDefinition
export function missionEvacueeCount(missionOrDef) -> number // sums site.evacuees ?? 1 (campaign total = 75)
export async function preloadMissionBiomeArt(mapKind) -> Promise<Function|null>
export function getRegisteredBiomeBuilder(mapKind) -> Function|null
```
Each `MissionDefinition` provides:
- `index`, `id`, `name`, `mapKind`, `seed`, `base`
- `shelterGroups`: `{ x, z, y, evacuees, shelterLabel, platform? }`
- `extractionZones`: `{ home, farp?, forwardVessel? }`
- `setPiece`: `{ id, title, trigger, phases[] }`
- `tacticalLinks`: `{ radarDisablesSam, capacitorWeakensBossPylons, barricadeBlocksRoute, flakCeilingMeters }`
- `bossProfile`: `{ name, health, phases, signatureKind, weakpoints[] }`
- `lightingProfile`, `audioProfile`, `progressionReward`

## 3. Shared SAR Gameplay State (`src/gameplay-state.js` - `WP-02`)
```js
export const CABIN_DEFAULTS = { helicopter: 4, airplane: 4, maxUpgraded: 6 };
export function createSarMissionState(mission, { aircraft, cabinCapacity, upgrades, tacticalMod }) -> SarState
export function stepShelterBoarding(sarState, site, dt, { speedBonus = 1, instant = false }) -> {
  boardedNow: number, shelterCleared: boolean, cabinFullNow: boolean, progress: number
}
export function offloadAtExtractionZone(sarState, zoneKind, { clean = true } = {}) -> {
  offloaded: number, chainMultiplier: number, bonusPoints: number
}
export function stepSkyhookRelay(sarState, relayState, dt, { maxTransfer = 2 } = {}) -> {
  relayedNow: number, bonusPoints: number
}
export function serializeSarSummary(sarState) -> {
  totalEvacuees, availableEvacuees, boardingEvacuees, onboardEvacuees,
  relayedEvacuees, extractedEvacuees, cabinCapacity, chainMultiplier
}
```
Invariant: At every tick, `available + boarding + onboard + relayed + extracted === totalEvacuees` (when summing active shelter states cleanly, or `onboard + relayed + extracted + waitingRemaining === totalEvacuees`).

## 4. Smart Flight (`src/smart-flight.js` - `WP-04`)
```js
export function computeSmartAltitudeCommand(game, input, dt) -> {
  command: number, // in [-1, 1]
  mode: 'manual' | 'smart_shelter' | 'smart_lz' | 'smart_terrain' | 'cruise',
  targetY: number
}
```
Manual input (`R`/`F`, touch `climb`/`descend`, or recent mouse-wheel pulse) overrides smart assist 100%.

## 5. Enemy Crash Spirals (`src/enemy-crash.js` - `WP-05`)
```js
export function createCrashSpiralPool(maxWrecks = 16)
export function spawnEnemyCrashSpiral(pool, enemy, hitDir)
export function stepCrashSpirals(pool, dt, terrainSampler) -> Array<{ x, y, z, waterImpact }>
```

## 6. Diorama Grounding & Lighting (`src/foundation-plinths.js`, `src/tactical-diorama-lighting.js` - `WP-06`, `WP-08`)
- `createFoundationPlinths(world, mission, sampler, options)` -> `{ group, stats, dispose() }` (single-dispose idempotent; zero `world.obstacles` mutations).
- `applyTacticalDioramaLighting(view, mission, options)` -> calibrates 3-tier albedo/rim contrast and `uGridBlackout` uniform without breaking `applyMissionLighting`.

## 7. Hybrid Audio (`src/audio-samples.js` & `src/audio.js` - `WP-07`)
- `AcousticSampleBank`: zero network activity until `unlock()` is invoked inside a browser user gesture; silent mock fallback in Node.
- `AudioEngine.setBusVolumes({ master, music, sfx, ambience })` and `AudioEngine.getBusVolumes()`.

## 8. Branching Progression (`src/progression-tree.js` - `WP-12`)
```js
export const SPECIALIST_KEYSTONES // 4 tracks x 2 Rank-3 choices
export function getTrackMaxRank(trackId) // returns 3
export function cleanSpecializations(raw) // validates 1 choice per track
export function resolveLoadoutEffects({ upgrades, specializations, tacticalMod, aircraft })
```

## 9. KTX2 & Shader Prewarm (`src/ktx2-loader.js`, `src/view.js` - `WP-13`)
- `loadAtlasTextureWithKtx2Fallback({ ktx2Url, webpUrl, renderer })` -> resolves KTX2 compressed texture on WebGL2 browsers when `/basis/` transcoder succeeds, falling back seamlessly to `.webp` or headless procedural canvas.
- `FlightView.prototype.warmMissionShaders(game)` -> async `renderer.compileAsync(scene, camera)` safe in both WebGL2 and compatibility mode.
