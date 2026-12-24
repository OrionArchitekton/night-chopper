import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FlightGame } from '../src/game.js';
import { VERSION, BUILD_ID, SAVE_SCHEMA_VERSION } from '../src/config.js';
import {
  attachCoopToGame,
  stepCoopTick,
  mergeCoopFrameControls,
  computeCoopMvpAwards,
} from '../src/coop.js';
import { flightGuide } from '../src/flight-guide.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DT = 1 / 60;

function launchHarborCoop({ pilot = 'niko', mode = 'dual', autoFire = false } = {}) {
  const g = new FlightGame({
    pilot,
    aircraft: 'helicopter',
    difficulty: 'rookie',
    stage: 0,
    missionOverhaul: true,
    urgentRescues: true,
    hotExtraction: true,
  });
  g.start();
  attachCoopToGame(g, { mode, autoFire });
  g.player.invulnerable = 0;
  g.player.shield = 0;
  if (g.player2) {
    g.player2.invulnerable = 0;
    g.player2.shield = 0;
  }
  return g;
}

test('Batch 4A: Co-op earned contributions exclude AI escort work and reflect real seat assignments', () => {
  const g = launchHarborCoop({ pilot: 'niko', mode: 'dual' });

  // Simulate P2 going into snack-break AI escort and scoring a rescue + kill while AI-controlled
  g.coop.p2IdleSec = 25;
  g.player2.aiEscort = true;
  const enemy = g.spawnEnemy(g.player2.x, g.player2.z - 12, 'drone');
  enemy.hp = 10;
  g.hitEnemy(enemy, 50, { shooter: 'p2' });
  assert.equal(g.coopStats.p2.kills, 1, 'Total p2 kills increments');
  assert.equal(g.coopStats.p2.aiKills, 1, 'AI escort kill must be tracked separately from human work');

  const r0 = g.rescues.find((r) => r.status === 'waiting' && !g.isRescueLocked(r));
  Object.assign(g.player2, { x: r0.x, z: r0.z, y: (r0.y ?? 2) + 8, vx: 0, vy: 0, vz: 0 });
  r0.progress = 0.99;
  stepCoopTick(g, 0.2, { p2: { hasLiveInput: false } }, { phase: 'post' });
  assert.ok(g.coopStats.p2.rescues >= 1, 'P2 rescue completed during AI escort');
  assert.equal(g.coopStats.p2.aiRescues, g.coopStats.p2.rescues, 'AI escort rescues must be excluded from child credit');

  const awardsAiOnly = computeCoopMvpAwards(g);
  assert.equal(awardsAiOnly[1].aiAssistedOnly, true, 'P2 award must mark AI-only run honestly');
  assert.doesNotMatch(awardsAiOnly[1].title, /ACE RESCUER|SKY GUARDIAN/i, `AI escort work must not be credited as child personal achievement, got: ${awardsAiOnly[1].title}`);

  // Now simulate real human P2 rescue + kill
  g.coop.p2IdleSec = 0;
  g.player2.aiEscort = false;
  const enemy2 = g.spawnEnemy(g.player2.x, g.player2.z - 12, 'drone');
  enemy2.hp = 10;
  g.hitEnemy(enemy2, 50, { shooter: 'p2' });
  const awardsHuman = computeCoopMvpAwards(g);
  assert.equal(awardsHuman[1].aiAssistedOnly, false);
  assert.match(awardsHuman[1].title, /SKY GUARDIAN/i);
  assert.match(awardsHuman[1].detail, /1 Threat/i);
});

test('Batch 4B: Harbor Lights paired team rescue guides Wingman Link, celebrates boss Twin Salvo hit, and never gates progress', () => {
  const g = launchHarborCoop({ pilot: 'kyrie', mode: 'dual' });

  // Beat 1: Opening roof rescue before first pickup -> shows live separation and paired job cue
  Object.assign(g.player, { x: -40, z: 10, y: 18 });
  Object.assign(g.player2, { x: -10, z: 10, y: 18 });
  stepCoopTick(g, DT, { p2: { hasLiveInput: true } }, { phase: 'post' });
  const cue1 = flightGuide(g, { enabled: true });
  assert.ok(cue1, 'Expected Harbor Lights opening team rescue cue');
  assert.match(`${cue1.title} ${cue1.text}`, /16\.5\s*m|cover|link/i, `Got: ${cue1.title} / ${cue1.text}`);

  // Beat 2: After first pickup, separated -> prompts regroup within 16.5 m; close & charging -> "Stay close for 4 seconds"; charged -> explains rocket buttons
  const firstSite = g.rescues[0];
  firstSite.status = 'aboard';
  firstSite.remainingEvacuees = 0;
  g.cargo = 1;
  g.syncSarState();
  Object.assign(g.player, { x: 0, z: 0, y: 18 });
  Object.assign(g.player2, { x: 28, z: 0, y: 18 });
  stepCoopTick(g, DT, { p2: { hasLiveInput: true } }, { phase: 'post' });
  const cueFar = flightGuide(g, { enabled: true });
  assert.match(`${cueFar?.title} ${cueFar?.text}`, /16\.5\s*m|regroup|4 seconds/i);

  Object.assign(g.player2, { x: 10, z: 0, y: 18 });
  g.coopLink.syncCharge = 0.25;
  stepCoopTick(g, DT, { p2: { hasLiveInput: true } }, { phase: 'post' });
  const cueCharging = flightGuide(g, { enabled: true });
  assert.match(`${cueCharging?.title} ${cueCharging?.text}`, /stay close.*4 seconds|wingman link/i);

  g.coopLink.syncCharge = 1;
  stepCoopTick(g, DT, { p2: { hasLiveInput: true } }, { phase: 'post' });
  const cueReady = flightGuide(g, { enabled: true });
  assert.match(`${cueReady?.title} ${cueReady?.text}`, /twin salvo/i);
  assert.match(`${cueReady?.title} ${cueReady?.text}`, /\bE\b.*\./i, 'Ready prompt must explain rocket button for both pilots');

  // Revive guidance MUST still outrank Harbor team prompt if either pilot goes down!
  g.player.downed = true;
  const cueDown = flightGuide(g, { enabled: true });
  assert.match(cueDown?.title || '', /REVIVE\s+BLUEJAY/i, 'Revive guidance must outrank Harbor team cue');
  g.player.downed = false;

  // Beat 3: Twin Salvo hitting Harbor Warden calls BOTH pilot names (Kyrie & Niko when Kyrie is P1)
  const events = [];
  const origEmit = g.emit.bind(g);
  g.emit = (type, data) => {
    events.push({ type, ...data });
    return origEmit(type, data);
  };
  const boss = g.spawnEnemy(0, -25, 'boss');
  boss.hp = 320;
  boss.maxHp = 320;
  g.coopLink.active = true;
  g.coopLink.syncCharge = 1;
  g.tick(DT, mergeCoopFrameControls({ rocket: true, rocketHold: true, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
  const twinRocket = g.shots.find((s) => s.twinSalvoToken);
  assert.ok(twinRocket, 'Expected Twin Salvo rocket');
  g.hitEnemy(boss, 72, twinRocket);
  assert.equal(g.coop.bossSalvoHit, true, 'Boss Twin Salvo hit must be recorded');
  const bossCallout = events.find((e) => e.type === 'siblingCallout' && /kyrie/i.test(e.text || '') && /niko/i.test(e.text || ''));
  assert.ok(bossCallout, `Expected named boss Twin Salvo callout with both Kyrie and Niko, got events: ${JSON.stringify(events.filter((e) => e.text).map((e) => e.text))}`);

  // Beat 4: Boss NEVER requires Twin Salvo to defeat (can be defeated purely with ordinary cannon)
  const gPlain = launchHarborCoop({ pilot: 'niko', mode: 'dual' });
  const plainBoss = gPlain.spawnEnemy(0, -25, 'boss');
  plainBoss.hp = 100;
  plainBoss.maxHp = 100;
  gPlain.hitEnemy(plainBoss, 500, { shooter: 'p1' });
  assert.equal(plainBoss.dead, true);
  assert.equal(gPlain.bossDefeated, true, 'Harbor Warden must remain defeatable without Twin Salvo');
  assert.equal(gPlain.coopStats.twinSalvos, 0);
});

test('Batch 4C: Co-op debrief holds countdown by default, shows painted Harbor celebration, and offers Swap seats & replay', async () => {
  const coopUi = await import('../src/coop-ui.js');
  assert.equal(typeof coopUi.buildCoopHarborCelebrationHtml, 'function');

  const banner = coopUi.buildCoopHarborCelebrationHtml({
    stage: 0,
    p1Pilot: 'kyrie',
    p2Pilot: 'niko',
    p1Livery: 'emerald',
    p2Livery: 'crimson',
    bossSalvoHit: true,
    reduceMotion: true,
  });
  assert.match(banner, /KYRIE/i);
  assert.match(banner, /NIKO/i);
  assert.match(banner, /Alpine/i);
  assert.match(banner, /Firehawk/i);
  assert.match(banner, /Twin Salvo/i);
  assert.match(banner, /data-reduced="true"/);

  // Check main.js wires co-op debrief hold-by-default and Swap seats & replay
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /held:\s*isCoopFinish|held:\s*Boolean\(game\.coop\?\.enabled\)/, 'Co-op debrief must hold countdown by default');
  assert.match(mainSrc, /SWAP SEATS.*REPLAY/i, 'Co-op debrief must offer Swap seats and replay button');
  assert.match(mainSrc, /NEXT FLIGHT/i, 'Co-op debrief must offer clear Next flight button');
});

test('Batch 4D: Build version & short commit identifier updated cleanly while save schema & storage key stay stable', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.equal(VERSION, '9.0.0-rc');
  assert.equal(pkg.version, '9.0.0-rc');
  assert.ok(typeof BUILD_ID === 'string' && BUILD_ID.startsWith('9.0.0-rc+'), `Expected BUILD_ID starting with 9.0.0-rc+, got ${BUILD_ID}`);
  assert.equal(SAVE_SCHEMA_VERSION, 7, 'Save schema version must remain 7 to preserve real player saves');

  const saveStoreSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'save-store.js'), 'utf8');
  assert.match(saveStoreSrc, /night-chopper-afterlight-save|night-chopper/, 'Save storage key must stay intact');
});
