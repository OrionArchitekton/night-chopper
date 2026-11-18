// Independent, read-only gameplay contract audit for the foreground world pass.
// Usage: node dev/audit-world-invariance.mjs --baseline ../night-chopper-atmosphere
//        --candidate . --output ../world-evidence/gameplay-invariance.json
// Optional --bloom-patch path performs git apply --check only; it never applies the patch.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';

const baseCommit = '4e67d81db5dbd122dcdf2f4b5a34ef1655453feb';
const scriptFile = fileURLToPath(import.meta.url);
const defaultRoot = path.resolve(path.dirname(scriptFile), '..');
const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
  assert.ok(['--baseline', '--candidate', '--output', '--bloom-patch'].includes(process.argv[i]), 'unknown argument');
  assert.ok(process.argv[i + 1], 'missing argument value');
  args.set(process.argv[i], process.argv[i + 1]);
}
const baselineRoot = path.resolve(args.get('--baseline') ?? path.join(defaultRoot, '../night-chopper-atmosphere'));
const candidateRoot = path.resolve(args.get('--candidate') ?? defaultRoot);
const output = path.resolve(args.get('--output') ?? path.join(defaultRoot, '../world-evidence/gameplay-invariance.json'));
const sha = value => createHash('sha256').update(value).digest('hex');
const git = (root, ...argv) => execFileSync('git', ['-C', root, ...argv], { maxBuffer: 32 * 1024 * 1024 });
const gitText = (root, ...argv) => git(root, ...argv).toString().trim();
const allowedSceneryChanges = {
  'src/view.js': 'Global height-fog shader integration only; every FlightView method and camera constructor must remain exact.',
  'src/mission-lighting.js': 'Authored light/exposure/probe/water energy and shadow bias; no gameplay fields.',
  'src/mission-sky.js': 'Render-only radiance calibration, retaining the existing photographic backdrop path.',
  'src/world.js': 'Dedicated tree geometry selection and final facade asset ownership only; world contracts and seeded instance placements checked exactly.',
  'src/world-themes.js': 'Frostline snow changes from the generic white cone to a bounded branch-snow batch; all other source bytes checked after exact normalization.',
  'src/world-remaster.js': 'Vegetation shape and terrain finish integration; non-crown matrices/RNG continuation checked.',
  'src/surface-polish.js': 'Explicit per-world mineral borrowing and borrower-before-owner disposal.',
  'src/terrain-mesh.js': 'Terrain material/masks only; ordered positions, normals and triangle indices checked exactly.',
  'src/environment-art.js': 'Bounded architectural bevel geometry; no builder/gameplay contract changes.',
  'src/building-facades.js': 'Metric physical coordinates and material factory; ordered facade position/normal/UV/index arrays checked.',
  'src/landmark-materials.js': 'Semantic architectural finishes, shader channels and texture ownership.',
  'src/citadel-crown-pass.js': 'Semantic architectural material assignment only; assembled collision lifecycle checked.',
  'src/nc26-dawn-citadel.js': 'Semantic architectural material assignment only; assembled collision lifecycle checked.',
  'src/harbor-district.js': 'Semantic architectural material assignment within existing shapes.',
  'src/stormbreak-works.js': 'Explicit painted-metal transfer hall and concrete foundation finishes on existing architecture.'
};
const allowedChanged = new Set(Object.keys(allowedSceneryChanges));
const allowedNewCode = new Set(['src/architectural-edges.js', 'src/facade-surfaces.js',
  'src/mission-height-fog.js', 'src/terrain-transitions.js', 'src/vegetation-geometry.js']);

function canonical(value) {
  if (value === undefined) return { $undefined: true };
  if (typeof value === 'number' && !Number.isFinite(value)) return { $number: String(value) };
  if (typeof value === 'number' && Object.is(value, -0)) return { $number: '-0' };
  if (typeof value === 'function') return { $functionSha256: sha(value.toString()) };
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}
const digest = value => sha(JSON.stringify(canonical(value)));
const componentHashes = object => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, digest(value)]));
const arrayHash = array => sha(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
const geometryContract = geometry => Object.fromEntries(['position', 'normal', 'uv'].map(name =>
  [name, geometry.attributes[name] ? arrayHash(geometry.attributes[name].array) : null])
  .concat([['index', geometry.index ? arrayHash(geometry.index.array) : null]]));
const instanceRows = mesh => Array.from({ length: mesh.count }, (_, i) => ({
  matrix: Array.from(mesh.instanceMatrix.array.slice(i * 16, i * 16 + 16)),
  color: mesh.instanceColor ? Array.from(mesh.instanceColor.array.slice(i * 3, i * 3 + 3)) : null
}));

function worldPlacementContract(before, after, kind) {
  const meshes = world => new Map(world.group.children.filter(child => child.isInstancedMesh).map(mesh => [mesh.name, mesh]));
  const a = meshes(before), b = meshes(after);
  const snowBatch = kind === 'snow' ? b.get('coniferSnow:white') : null;
  // Removing the first white-cone cap delays creation of its remaining ice
  // batch. Only that expected insertion-order change is permitted.
  const stableName = name => name !== 'coniferSnow:white' && !(kind === 'snow' && name === 'cone:white');
  assert.deepEqual([...b.keys()].filter(stableName), [...a.keys()].filter(stableName), kind + ': unexpected ordinary batch change');
  const result = { identicalPlacementBatches: 0, unchangedPrimitiveGeometries: 0,
    vegetationGeometryReplacements: [], snowCapReplacement: null };
  for (const [name, mesh] of a) {
    const candidate = b.get(name);
    let expected = instanceRows(mesh);
    if (kind === 'snow' && name === 'cone:white') {
      // Remove exactly the old snow caps paired to tree positions; all other
      // white cone instances must remain in their original order and location.
      const trees = instanceRows(a.get('cone:tree'));
      const caps = trees.map(tree => {
        const m = new THREE.Matrix4().makeScale(1.05, 2.7, 1.05);
        m.setPosition(tree.matrix[12], 5.2, tree.matrix[14]);
        return Array.from(new Float32Array(m.elements));
      });
      let removed = 0;
      expected = expected.filter(row => {
        const isCap = caps.some(cap => cap.every((v, i) => v === row.matrix[i]));
        if (isCap) removed++;
        return !isCap;
      });
      assert.equal(removed, trees.length, 'Frostline old cap identification is incomplete');
      assert.ok(snowBatch, 'Frostline replacement snow batch missing');
      assert.deepEqual(instanceRows(snowBatch), trees, 'snow must use exactly the existing tree transforms/colors');
      const p = snowBatch.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.abs(p.getX(i)) <= 1 && Math.abs(p.getY(i)) <= .500001 && Math.abs(p.getZ(i)) <= 1,
          'replacement snow geometry leaves the existing tree axis envelope');
      }
      result.snowCapReplacement = { count: removed, oldTrianglesPerCap: mesh.geometry.index.count / 3,
        newTrianglesPerCap: p.count / 3, triangleDelta: removed * (p.count - mesh.geometry.index.count) / 3,
        additionalDraws: 1, sameTreeEnvelope: true, collisionDataChangeAllowed: false };
    }
    assert.deepEqual(instanceRows(candidate), expected, kind + ': seeded placement/color changed in ' + name);
    result.identicalPlacementBatches++;
    if (['sphere:tree', 'cone:tree'].includes(name)) {
      result.vegetationGeometryReplacements.push({ name, count: candidate.count,
        beforeTriangles: (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3,
        afterTriangles: (candidate.geometry.index?.count ?? candidate.geometry.attributes.position.count) / 3 });
    } else {
      assert.deepEqual(geometryContract(candidate.geometry), geometryContract(mesh.geometry), kind + ': non-tree primitive changed in ' + name);
      result.unchangedPrimitiveGeometries++;
    }
  }
  const facade = world => world.group.getObjectByName('Ordinary building facades').geometry;
  assert.deepEqual(geometryContract(facade(after)), geometryContract(facade(before)), kind + ': facade shell changed');
  result.facadeOrderedGeometryIdentical = true;
  return result;
}

function remasterPlacementContract(before, after, kind) {
  const rows = root => Object.fromEntries(root.children.filter(mesh => mesh.isInstancedMesh)
    .filter(mesh => !['remaster-pine-boughs', 'remaster-pine-snow'].includes(mesh.name))
    .map(mesh => [mesh.name, instanceRows(mesh)]));
  assert.deepEqual(rows(after), rows(before), kind + ': remaster placement/RNG continuation changed');
  const terrain = root => root.getObjectByName('remaster-sculpted-terrain').geometry;
  for (const name of ['position', 'normal']) assert.equal(arrayHash(terrain(after).attributes[name].array),
    arrayHash(terrain(before).attributes[name].array), kind + ': terrain ' + name + ' changed');
  assert.equal(arrayHash(terrain(after).index.array), arrayHash(terrain(before).index.array), kind + ': terrain triangles changed');
  return { identicalNonCrownPlacementBatches: Object.keys(rows(before)).length,
    orderedTerrainPositionNormalIndexIdentical: true, terrainTriangles: terrain(after).index.count / 3 };
}

const worldContract = world => canonical({
  obstacles: world.obstacles, base: world.base, rescueSites: world.rescueSites,
  roads: world.roads, radarLand: world.radarLand, runway: world.runway,
  mapKind: world.mapKind, terrain: world.terrain, metadata: world.group.userData
});

function simulationContract(game, worldBounds) {
  const getterValues = {};
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(Object.getPrototypeOf(game)))) {
    if (descriptor.get) getterValues[key] = game[key];
  }
  const points = [{ x: game.mission.base.x, z: game.mission.base.z },
    ...game.rescues.map(({ x, z }) => ({ x, z }))];
  for (let x = worldBounds.minX; x <= worldBounds.maxX; x += 20) {
    for (let z = worldBounds.minZ; z <= worldBounds.maxZ; z += 20) points.push({ x, z });
  }
  points.push({ x: worldBounds.maxX, z: worldBounds.maxZ });
  const collisionProbes = points.flatMap(({ x, z }) => [3, 18, 40].map(y => ({
    x, y, z, blocked: game.isBlocked(x, z, 2.4, y), altitude: game.altitudeLimits(x, z, y, 2.4)
  })));
  return canonical({
    state: Object.fromEntries(Object.entries(game)),
    navigationAndStatus: getterValues,
    rescueRules: game.rescues.map(site => ({
      id: site.id, pickupAltitude: game.pickupAltitude(site),
      altitudeRange: game.rescueAltitudeRange(site), locked: game.isRescueLocked(site),
      inRangeAtPlayer: game.inRescueAltitudeRange(site)
    })),
    collisionProbes
  });
}

async function listFiles(root, prefix = 'src') {
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  const groups = await Promise.all(entries.map(entry => entry.isDirectory()
    ? listFiles(root, prefix + '/' + entry.name) : [prefix + '/' + entry.name]));
  return groups.flat().sort();
}

async function modules(root) {
  const load = file => import(pathToFileURL(path.join(root, 'src', file)).href);
  const [config, world, remaster, art, game, view] = await Promise.all([
    load('config.js'), load('world.js'), load('world-remaster.js'), load('environment-art.js'), load('game.js'), load('view.js')
  ]);
  return { ...config, ...world, ...remaster, ...art, ...game, ...view };
}

const report = {
  schema: 'night-chopper.world-gameplay-invariance.v1',
  generatedAt: new Date().toISOString(), status: 'running',
  baseline: { root: baselineRoot, expectedCommit: baseCommit },
  candidate: { root: candidateRoot },
  scope: {
    missions: 10, aircraft: ['helicopter', 'airplane'], pilot: 'niko', difficulty: 'rookie',
    phases: ['constructor', 'bound-to-world', 'authored-art-created', 'remaster-created', 'high', 'low', 'reduced-tier',
      'high-reduced-motion', 'low-reduced-motion', 'remaster-disposed', 'authored-art-disposed'],
    deterministicTicksPerAircraftPair: 240, noCampaignReplay: true, noBrowserOrHardwareBenchmark: true,
    comparison: 'Deep exact equality before digesting; all own initialized game state, navigation/status getters, rescue rules, collision probes, world data, and RNG continuation. The baseline Citadel artwork registers its existing NC26 colliders during assembly; the candidate must match exactly, keep that assembled state fixed during updates, and restore the original state on disposal.',
    limitation: 'This verifies gameplay data and source invariants. It does not measure render frame time, GPU memory, visual readability, or shader execution on hardware.'
  },
  source: { allowedSceneryChanges, allowedNewProductionFiles: [...allowedNewCode], files: [], newFiles: [], viewMethods: [] },
  missions: []
};

try {
  assert.equal(gitText(baselineRoot, 'rev-parse', 'HEAD'), baseCommit);
  report.baseline.actualCommit = gitText(baselineRoot, 'rev-parse', 'HEAD');
  report.candidate.baseCommit = gitText(candidateRoot, 'rev-parse', 'HEAD');
  report.candidate.branch = gitText(candidateRoot, 'branch', '--show-current');
  const tracked = gitText(baselineRoot, 'ls-tree', '-r', '--name-only', baseCommit, 'src').split('\n').filter(Boolean);
  const candidateFiles = await listFiles(candidateRoot);
  const initialCandidateHashes = new Map();
  for (const file of candidateFiles) initialCandidateHashes.set(file, sha(await readFile(path.join(candidateRoot, file))));
  for (const file of tracked) {
    const committed = sha(git(baselineRoot, 'show', baseCommit + ':' + file));
    const baselineHash = sha(await readFile(path.join(baselineRoot, file)));
    const candidateHash = initialCandidateHashes.get(file);
    assert.equal(baselineHash, committed, 'baseline differs from exact commit: ' + file);
    assert.ok(candidateHash, 'candidate deleted an existing source file: ' + file);
    const unchanged = baselineHash === candidateHash;
    if (!allowedChanged.has(file)) assert.ok(unchanged, 'out-of-scope source modification: ' + file);
    report.source.files.push({ file, baselineSha256: baselineHash, candidateSha256: candidateHash,
      exactBaselineCommitVerified: true, unchanged, allowedSceneryIntegration: allowedChanged.has(file) });
  }
  for (const file of candidateFiles.filter(file => !tracked.includes(file))) {
    assert.ok(allowedNewCode.has(file), 'out-of-scope new production source: ' + file);
    report.source.newFiles.push({ file, sha256: initialCandidateHashes.get(file) });
  }
  const [baseline, candidate] = await Promise.all([modules(baselineRoot), modules(candidateRoot)]);
  assert.equal(baseline.MISSIONS.length, 10);
  assert.deepEqual(canonical(candidate.MISSIONS), canonical(baseline.MISSIONS));
  assert.deepEqual(canonical(candidate.WORLD), canonical(baseline.WORLD));
  report.source.gameplayFields = {};
  for (const name of ['MISSIONS', 'WORLD', 'PILOTS', 'DIFFICULTIES', 'UPGRADES']) {
    assert.deepEqual(canonical(candidate[name]), canonical(baseline[name]), 'gameplay configuration changed: ' + name);
    report.source.gameplayFields[name] = { unchanged: true, sha256: digest(baseline[name]) };
  }
  assert.equal(candidate.FlightGame.toString(), baseline.FlightGame.toString(), 'simulation class source changed');
  report.source.simulationClassSource = { unchanged: true, sha256: sha(baseline.FlightGame.toString()) };
  const missionSnapshot = { baseline: canonical(baseline.MISSIONS), candidate: canonical(candidate.MISSIONS) };

  const baselineThemes = await readFile(path.join(baselineRoot, 'src/world-themes.js'), 'utf8');
  const candidateThemes = await readFile(path.join(candidateRoot, 'src/world-themes.js'), 'utf8');
  const oldSnow = "      cylinder('trunk',x,2.1,z,.22,2.1);part('cone','tree',x,4.1,z,1.7,4.6,1.7);part('cone','white',x,5.2,z,1.05,2.7,1.05);";
  const newSnow = "      cylinder('trunk',x,2.1,z,.22,2.1);part('cone','tree',x,4.1,z,1.7,4.6,1.7);\n" +
    "      // Snow rests on the same branch whorls, inside the existing tree's\n" +
    "      // envelope. Other white cones remain their authored rock/ice geometry.\n" +
    "      part('coniferSnow','white',x,4.1,z,1.7,4.6,1.7);";
  assert.ok(candidateThemes.includes(newSnow), 'expected bounded Frostline snow replacement missing');
  assert.equal(candidateThemes.replace(newSnow, oldSnow), baselineThemes, 'world theme changed outside the approved snow-cap call');
  report.source.worldThemeSnowCallOnly = true;

  // Every view method remains byte-exact. This pass only changes the global
  // fog chunk above the class; the sibling bloom change is not imported here.
  const allowedViewMethods = new Set(['constructor']);
  for (const name of Object.getOwnPropertyNames(baseline.FlightView.prototype)) {
    if (allowedViewMethods.has(name)) continue;
    const before = baseline.FlightView.prototype[name], after = candidate.FlightView.prototype[name];
    assert.equal(typeof before, 'function'); assert.equal(typeof after, 'function');
    const baselineHash = sha(before.toString()), candidateHash = sha(after.toString());
    assert.equal(candidateHash, baselineHash, 'out-of-scope FlightView method change: ' + name);
    report.source.viewMethods.push({ name, baselineSha256: baselineHash, candidateSha256: candidateHash, unchanged: true });
  }
  const constructorSource = root => readFile(path.join(root, 'src/view.js'), 'utf8').then(source => {
    const start = source.indexOf('  constructor('), end = source.indexOf('\n  initEnvironment()', start);
    assert.ok(start >= 0 && end > start, 'constructor boundary not recognized; audit manually');
    return source.slice(start, end);
  });
  const constructors = await Promise.all([constructorSource(baselineRoot), constructorSource(candidateRoot)]);
  assert.equal(constructors[0], constructors[1], 'camera/renderer initialization changed');
  report.source.viewConstructor = { unchanged: true, sha256: sha(constructors[0]) };
  report.candidate.gitDirty = Boolean(gitText(candidateRoot, 'status', '--porcelain'));
  if (args.has('--bloom-patch')) {
    const patchPath = path.resolve(args.get('--bloom-patch'));
    const patch = await readFile(patchPath);
    assert.deepEqual([...patch.toString().matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)].map(match => match[2]), ['src/view.js']);
    git(candidateRoot, 'apply', '--check', patchPath);
    assert.equal(candidate.FlightView.prototype.initPostProcessing.toString(), baseline.FlightView.prototype.initPostProcessing.toString());
    report.source.siblingBloomPatch = { file: patchPath, sha256: sha(patch), applyCheck: 'passed', applied: false,
      initPostProcessingRemainsBaseline: true,
      qualification: 'Textual integration check only; sibling patch shader/runtime validation belongs to its own PR.' };
  }

  const variants = [
    ['high', { quality: 'high', reduceMotion: false }],
    ['low', { quality: 'low', reduceMotion: false }],
    ['reduced-tier', { quality: 'reduced', reduceMotion: false }],
    ['high-reduced-motion', { quality: 'high', reduceMotion: true }],
    ['low-reduced-motion', { quality: 'low', reduceMotion: true }]
  ];
  for (let stage = 0; stage < 10; stage++) {
    const runs = [];
    const missionResult = { stage: stage + 1, kind: baseline.MISSIONS[stage].mapKind, aircraft: [] };
    try {
      for (const [label, api] of [['baseline', baseline], ['candidate', candidate]]) {
        const mission = api.MISSIONS[stage], scene = new THREE.Scene();
        const world = api.createWorld(scene, mission);
        const games = ['helicopter', 'airplane'].map(aircraft => {
          const options = { stage, aircraft, pilot: 'niko', difficulty: 'rookie' };
          const game = new api.FlightGame(options);
          const constructor = simulationContract(game, api.WORLD);
          game.setObstacles(world.obstacles);
          const control = new api.FlightGame(options);
          control.setObstacles(world.obstacles);
          const bound = simulationContract(game, api.WORLD);
          return { aircraft, game, control, constructor, bound, initialBound: bound };
        });
        const contract = worldContract(world);
        runs.push({ label, api, mission, scene, world, games, contract, initialContract: contract, environment: null, remaster: null });
      }
      const [before, after] = runs;
      assert.deepEqual(after.contract, before.contract, missionResult.kind + ': world contract differs from baseline');
      missionResult.world = {
        identical: true, baselineSha256: digest(before.contract), candidateSha256: digest(after.contract),
        components: componentHashes(before.contract), obstacles: before.world.obstacles.length,
        rescueSites: before.world.rescueSites.length, roadSegments: before.world.roads.segments.length,
        radarLandRectangles: before.world.radarLand.length
      };
      missionResult.worldPlacements = worldPlacementContract(before.world, after.world, missionResult.kind);
      for (let index = 0; index < 2; index++) {
        const a = before.games[index], b = after.games[index];
        assert.deepEqual(b.constructor, a.constructor, missionResult.kind + '/' + a.aircraft + ': constructor state');
        assert.deepEqual(b.bound, a.bound, missionResult.kind + '/' + a.aircraft + ': initialized world-bound state');
        missionResult.aircraft.push({
          aircraft: a.aircraft, constructorIdentical: true, boundStateIdentical: true,
          constructorSha256: digest(a.constructor), baselineBoundSha256: digest(a.bound), candidateBoundSha256: digest(b.bound),
          components: componentHashes(a.bound), collisionProbeCount: a.bound.collisionProbes.length,
          rescueCount: a.game.rescues.length, mapHazardCount: a.game.mapHazards.length,
          navigationTarget: canonical(a.game.target), sceneryPhasesPassed: []
        });
      }
      const unchanged = phase => {
        for (const run of runs) {
          assert.deepEqual(worldContract(run.world), run.contract, run.label + '/' + missionResult.kind + '/' + phase + ': world mutated');
          for (let index = 0; index < run.games.length; index++) {
            const item = run.games[index];
            assert.deepEqual(simulationContract(item.game, run.api.WORLD), item.bound,
              run.label + '/' + missionResult.kind + '/' + item.aircraft + '/' + phase + ': simulation mutated');
          }
        }
        for (const item of missionResult.aircraft) item.sceneryPhasesPassed.push(phase);
      };
      for (const run of runs) {
        run.environment = run.api.createEnvironmentArt(run.world, run.mission);
        assert.ok(run.environment, run.label + '/' + missionResult.kind + ': authored scenery missing');
        run.scene.add(run.environment);
      }
      // NC26's accepted baseline intentionally registers collision-backed gate
      // and terrace art. Compare that lifecycle exactly rather than wrongly
      // treating its existing colliders as a change introduced by this branch.
      const assembled = runs.map(run => worldContract(run.world));
      assert.deepEqual(assembled[1], assembled[0], missionResult.kind + ': assembled artwork contract differs from baseline');
      const added = assembled[0].obstacles.length - before.initialContract.obstacles.length;
      if (added) {
        assert.equal(missionResult.kind, 'citadel', 'unexpected legacy art collider registration');
        assert.ok(added > 0);
        assert.deepEqual(assembled[0].obstacles.slice(0, -added), before.initialContract.obstacles);
        assert.ok(assembled[0].obstacles.slice(-added).every(obstacle => typeof obstacle.nc26 === 'string'));
      }
      for (let rootIndex=0; rootIndex<runs.length; rootIndex++) {
        const run = runs[rootIndex];
        for (const key of Object.keys(run.initialContract)) if (key !== 'obstacles') {
          assert.deepEqual(assembled[rootIndex][key], run.initialContract[key], missionResult.kind + ': artwork changed non-collision world data');
        }
        run.contract = assembled[rootIndex];
        for (const item of run.games) {
          item.bound = simulationContract(item.game, run.api.WORLD);
          for (const key of Object.keys(item.initialBound.state)) if (key !== 'obstacles') {
            assert.deepEqual(item.bound.state[key], item.initialBound.state[key], missionResult.kind + ': artwork changed simulation state');
          }
          assert.deepEqual(item.bound.navigationAndStatus, item.initialBound.navigationAndStatus);
          assert.deepEqual(item.bound.rescueRules, item.initialBound.rescueRules);
        }
      }
      missionResult.authoredAssembly = {
        identical: true, baselineSha256: digest(assembled[0]), candidateSha256: digest(assembled[1]),
        inheritedNc26CollidersAdded: added,
        note: added ? 'Existing baseline Citadel collider lifecycle; no candidate-specific addition.' : 'No gameplay data changes during art assembly.'
      };
      for (let index=0; index<2; index++) {
        assert.deepEqual(after.games[index].bound, before.games[index].bound, missionResult.kind + ': assembled simulation differs from baseline');
        missionResult.aircraft[index].assembledBaselineSha256 = digest(before.games[index].bound);
        missionResult.aircraft[index].assembledCandidateSha256 = digest(after.games[index].bound);
      }
      unchanged('authored-art-created');
      for (const run of runs) {
        const mineralSource = run.environment.children.map(mesh => mesh.material).find(material => material?.userData.alpineSurface);
        run.remaster = run.api.createWorldRemaster(run.world, run.mission, { mineralSource });
        run.scene.add(run.remaster);
      }
      missionResult.remasterPlacements = remasterPlacementContract(before.remaster, after.remaster, missionResult.kind);
      unchanged('remaster-created');
      let time = 0;
      for (const [name, settings] of variants) {
        time += 17.5;
        for (const run of runs) {
          run.world.update(1 / 60, time);
          run.environment.userData.update(settings);
          run.remaster.userData.update(time, settings);
        }
        worldPlacementContract(before.world, after.world, missionResult.kind);
        remasterPlacementContract(before.remaster, after.remaster, missionResult.kind);
        unchanged(name);
      }
      // A separate pair exercises real simulation updates while both complete
      // visual assemblies are alive. Inputs are identical scripted controls;
      // these traces are not a rescue completion, campaign or render benchmark.
      for (const aircraft of ['helicopter', 'airplane']) {
        const active = runs.map(run => {
          const game = new run.api.FlightGame({ stage, aircraft, pilot: 'niko', difficulty: 'rookie' });
          game.setObstacles(run.world.obstacles);
          game.chooseApproachContract(); game.acceptContract();
          if (missionResult.kind === 'snow') game.enableCableRescue();
          game.start(); return game;
        });
        const trace = createHash('sha256');
        for (let tick = 0; tick < 240; tick++) {
          const phase = Math.floor(tick / 60);
          const input = { moveX: [.3, -.4, .15, 0][phase], moveZ: aircraft === 'airplane' ? .8 : [-.6, -.2, .4, 0][phase],
            vertical: phase === 0 ? .5 : phase === 2 ? -.25 : 0,
            firing: tick >= 30 && tick < 180, rocket: tick === 100, shield: tick === 20, autoAim: true };
          for (let side = 0; side < 2; side++) {
            active[side].tick(1 / 60, input);
            runs[side].world.update(1 / 60, (tick + 1) / 60);
            runs[side].environment.userData.update(variants[phase][1]);
            runs[side].remaster.userData.update((tick + 1) / 60, variants[phase][1]);
          }
          const states = active.map(game => canonical(Object.fromEntries(Object.entries(game))));
          assert.deepEqual(states[1], states[0], `${missionResult.kind}/${aircraft}/tick-${tick + 1}: simulation diverged`);
          trace.update(JSON.stringify(states[0]));
          if ((tick + 1) % 60 === 0) assert.deepEqual(simulationContract(active[1], candidate.WORLD),
            simulationContract(active[0], baseline.WORLD), `${missionResult.kind}/${aircraft}: active collision/navigation rules diverged`);
        }
        const streams = active.map(game => Array.from({ length: 16 }, () => game.random()));
        assert.deepEqual(streams[1], streams[0], missionResult.kind + '/' + aircraft + ': active RNG continuation');
        missionResult.aircraft.find(item => item.aircraft === aircraft).activeTrace = {
          tickComparisons: 240, fullContractCheckpoints: 4, traceSha256: trace.digest('hex'),
          rngContinuationSha256: digest(streams[0]), elapsedSimulationSeconds: active[0].time,
          finalState: active[0].state, finalPlayer: canonical(active[0].player),
          qualification: 'Scripted real input ticks for equivalence; no completed flight or rescue claim.'
        };
      }
      for (const run of runs) run.remaster.userData.dispose();
      unchanged('remaster-disposed');
      for (const run of runs) run.environment.userData.dispose();
      for (const run of runs) {
        run.contract = run.initialContract;
        for (const item of run.games) item.bound = item.initialBound;
      }
      unchanged('authored-art-disposed');
      for (let index = 0; index < 2; index++) {
        const streams = runs.map(run => {
          const item = run.games[index];
          const actual = Array.from({ length: 16 }, () => item.game.random());
          const untouched = Array.from({ length: 16 }, () => item.control.random());
          assert.deepEqual(actual, untouched, run.label + '/' + missionResult.kind + ': scenery consumed simulation RNG');
          return actual;
        });
        assert.deepEqual(streams[1], streams[0], missionResult.kind + ': baseline/candidate RNG continuation');
        missionResult.aircraft[index].rngContinuationUnchanged = true;
        missionResult.aircraft[index].rngContinuationSha256 = digest(streams[0]);
      }
      report.missions.push(missionResult);
      process.stdout.write('PASS ' + (stage + 1) + '/10 ' + missionResult.kind + ': world, both aircraft, nine scenery phases, RNG\n');
    } finally {
      for (const run of runs) {
        run.remaster?.userData.dispose();
        run.environment?.userData.dispose();
        run.world.dispose();
      }
    }
  }
  assert.deepEqual(canonical(baseline.MISSIONS), missionSnapshot.baseline, 'baseline mission definitions mutated');
  assert.deepEqual(canonical(candidate.MISSIONS), missionSnapshot.candidate, 'candidate mission definitions mutated');
  for (const [file, hash] of initialCandidateHashes) {
    assert.equal(sha(await readFile(path.join(candidateRoot, file))), hash, 'source changed while audit ran: ' + file);
  }
  assert.deepEqual(await listFiles(candidateRoot), candidateFiles, 'production files changed during audit');
  report.summary = {
    missionPairs: 10, aircraftPairs: 20, worldContractsIdentical: 10,
    constructorAndWorldBoundSimulationPairsIdentical: 20, sceneryPhasesPerPair: 9,
    sceneryMutationComparisons: 360, worldMutationComparisons: 180, rngContinuationPairs: 20,
    activeTickComparisons: 4800, activeFullContractCheckpoints: 80, activeRngContinuationPairs: 20,
    worldPlacementContractsIdentical: 10, terrainOrderedGeometryContractsIdentical: 10,
    frostlineSnowCapCost: report.missions.find(m => m.kind === 'snow').worldPlacements.snowCapReplacement,
    inheritedColliderLifecyclePreserved: report.missions.filter(m => m.authoredAssembly.inheritedNc26CollidersAdded).map(m => ({ kind: m.kind, addedAndRemoved: m.authoredAssembly.inheritedNc26CollidersAdded })),
    sourceFilesVerifiedAgainstCommit: report.source.files.length,
    unchangedExistingSourceFiles: report.source.files.filter(row => row.unchanged).length,
    intendedChangedSourceFiles: report.source.files.filter(row => !row.unchanged).map(row => row.file),
    permittedNewProductionFiles: report.source.newFiles.length,
    unchangedViewMethods: report.source.viewMethods.length,
    cameraConstructorUnchanged: true,
    renderLightingProfileIntentionallyChanged: !report.source.files.find(row => row.file === 'src/mission-lighting.js').unchanged,
    sourceStableDuringAudit: true
  };
  report.status = 'passed';
} catch (error) {
  report.status = 'failed';
  report.failure = { name: error.name, message: error.message, stack: error.stack };
  process.exitCode = 1;
} finally {
  report.scriptSha256 = sha(await readFile(scriptFile));
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ status: report.status, output, summary: report.summary, failure: report.failure?.message }, null, 2) + '\n');
}

