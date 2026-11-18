// Independent, read-only gameplay contract audit for the scenery-only branch.
// Usage: node dev/audit-atmosphere-invariance.mjs --baseline ../atmosphere-baseline
//        --candidate . --output ../atmosphere-evidence/gameplay-invariance.json
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';

const baseCommit = '8c6cf22edee19424a0ca7ee5ffa5d081b471611c';
const scriptFile = fileURLToPath(import.meta.url);
const defaultRoot = path.resolve(path.dirname(scriptFile), '..');
const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
  assert.ok(['--baseline', '--candidate', '--output'].includes(process.argv[i]), 'unknown argument');
  assert.ok(process.argv[i + 1], 'missing argument value');
  args.set(process.argv[i], process.argv[i + 1]);
}
const baselineRoot = path.resolve(args.get('--baseline') ?? path.join(defaultRoot, '../atmosphere-baseline'));
const candidateRoot = path.resolve(args.get('--candidate') ?? defaultRoot);
const output = path.resolve(args.get('--output') ?? path.join(defaultRoot, '../atmosphere-evidence/gameplay-invariance.json'));
const sha = value => createHash('sha256').update(value).digest('hex');
const git = (root, ...argv) => execFileSync('git', ['-C', root, ...argv], { maxBuffer: 32 * 1024 * 1024 });
const gitText = (root, ...argv) => git(root, ...argv).toString().trim();
const allowedSceneryChanges = {
  'src/view.js': 'Background texture lifecycle hooks only; existing camera/update methods are checked separately.',
  'src/mission-sky.js': 'Background-only photographic sampler, excluded from the existing PMREM probe.',
  'src/world-remaster.js': 'External horizon scenery integration, no world/collision outputs.',
  'src/environment-art.js': 'Optional shared vertex normals and linear colors; existing batch ownership remains intact.',
  'src/nc03-highlands.js': 'Frostline alpine scenery within its original seeded footprint.',
  'src/nc14-polar.js': 'Polar ridge surface subdivision/snow shading within its original x/z domain.',
  'src/ember-escarpment.js': 'Distant Ember mesa silhouette; near gameplay cliff unchanged.',
  'src/citadel-crown-pass.js': 'Distant alpine pass shading; original positions and triangle count retained.'
};
const allowedChanged = new Set(Object.keys(allowedSceneryChanges));
const allowedNewCode = new Set(['src/sky-backdrop.js', 'src/horizon-landscape.js', 'src/alpine-surface.js']);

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
  schema: 'night-chopper.atmosphere-gameplay-invariance.v1',
  generatedAt: new Date().toISOString(), status: 'running',
  baseline: { root: baselineRoot, expectedCommit: baseCommit },
  candidate: { root: candidateRoot },
  scope: {
    missions: 10, aircraft: ['helicopter', 'airplane'], pilot: 'niko', difficulty: 'rookie',
    phases: ['constructor', 'bound-to-world', 'authored-art-created', 'remaster-created', 'high', 'low', 'reduced-tier',
      'high-reduced-motion', 'low-reduced-motion', 'remaster-disposed', 'authored-art-disposed'],
    noSimulationTicks: true, noCampaignReplay: true, noBrowserOrHardwareBenchmark: true,
    comparison: 'Deep exact equality before digesting; all own initialized game state, navigation/status getters, rescue rules, collision probes, world data, and RNG continuation. The baseline Citadel artwork registers its existing NC26 colliders during assembly; the candidate must match exactly, keep that assembled state fixed during updates, and restore the original state on disposal.',
    limitation: 'This verifies gameplay data and source invariants. It does not measure render frame time, GPU memory, visual readability, or shader execution on hardware.'
  },
  source: { allowedSceneryChanges, files: [], newFiles: [], viewMethods: [] },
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
  const allowedSky = /^src\/textures\/skies\/(harbor|canal|islands|canyon|snow|citadel|rain|wildfire|glacier|volcano)(-low)?\.webp$/;
  for (const file of candidateFiles.filter(file => !tracked.includes(file))) {
    assert.ok(allowedNewCode.has(file) || allowedSky.test(file), 'out-of-scope new production source: ' + file);
    report.source.newFiles.push({ file, sha256: initialCandidateHashes.get(file) });
  }
  const [baseline, candidate] = await Promise.all([modules(baselineRoot), modules(candidateRoot)]);
  assert.equal(baseline.MISSIONS.length, 10);
  assert.deepEqual(canonical(candidate.MISSIONS), canonical(baseline.MISSIONS));
  assert.deepEqual(canonical(candidate.WORLD), canonical(baseline.WORLD));
  const missionSnapshot = { baseline: canonical(baseline.MISSIONS), candidate: canonical(candidate.MISSIONS) };

  // Camera and every existing unchanged view method must retain the exact
  // function source; only the three lifecycle/quality hooks may differ.
  const allowedViewMethods = new Set(['constructor', 'loadWorld', 'setQuality', 'dispose']);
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
        run.remaster = run.api.createWorldRemaster(run.world, run.mission);
        run.scene.add(run.remaster);
      }
      unchanged('remaster-created');
      let time = 0;
      for (const [name, settings] of variants) {
        time += 17.5;
        for (const run of runs) {
          run.world.update(1 / 60, time);
          run.environment.userData.update(settings);
          run.remaster.userData.update(time, settings);
        }
        unchanged(name);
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
    inheritedColliderLifecyclePreserved: report.missions.filter(m => m.authoredAssembly.inheritedNc26CollidersAdded).map(m => ({ kind: m.kind, addedAndRemoved: m.authoredAssembly.inheritedNc26CollidersAdded })),
    sourceFilesVerifiedAgainstCommit: report.source.files.length,
    unchangedExistingSourceFiles: report.source.files.filter(row => row.unchanged).length,
    intendedChangedSourceFiles: report.source.files.filter(row => !row.unchanged).map(row => row.file),
    permittedNewProductionFiles: report.source.newFiles.length,
    unchangedViewMethods: report.source.viewMethods.length,
    cameraConstructorUnchanged: true,
    lightingProfileFileByteIdentical: report.source.files.find(row => row.file === 'src/mission-lighting.js').unchanged,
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

