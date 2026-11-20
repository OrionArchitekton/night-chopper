import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlightGame } from '../src/game.js';

function advance(game, seconds, input = {}) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps && game.state === 'playing'; i++) {
    game.tick(1 / 60, input);
  }
}

test('Phase 3: Effective Translational Lift (ETL) boosts helicopter climb authority in forward flight', () => {
  const hoverClimb = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  hoverClimb.start();
  hoverClimb.enemies = [];
  advance(hoverClimb, 0.8, { vertical: 1 });
  assert.equal(hoverClimb.player.etl, 0);

  const forwardClimb = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  forwardClimb.start();
  forwardClimb.enemies = [];
  advance(forwardClimb, 0.8, { moveZ: -0.65, vertical: 1 });

  assert.ok(forwardClimb.player.etl > 0.45, `expected forward flight ETL > 0.45, got ${forwardClimb.player.etl}`);
  assert.ok(forwardClimb.player.y > hoverClimb.player.y + 0.6, `expected forward ETL climb (${forwardClimb.player.y}) to exceed stationary climb (${hoverClimb.player.y})`);
});

test('Phase 3: Vortex Ring State (VRS) builds during steep vertical descent and clears with horizontal cyclic airspeed', () => {
  const g = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  g.start();
  g.enemies = [];
  g.player.y = 48;

  // Sustained steep vertical descent at zero horizontal airspeed builds VRS
  advance(g, 1.8, { vertical: -1 });
  assert.ok(g.player.vrs > 0.5, `expected VRS > 0.5 after steep vertical descent, got ${g.player.vrs}`);

  // Forward cyclic escape sheds the vortex ring rapidly
  advance(g, 0.6, { moveZ: -1, vertical: 0 });
  assert.ok(g.player.vrs < 0.1, `expected forward cyclic movement to shed VRS, got ${g.player.vrs}`);
});

test('Phase 3: 2D Spring-Damper Pendulum Winch Cable oscillates on acceleration and awards STEADY HOIST bonus when damped', () => {
  const g = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  g.start();
  g.enemies = [];

  // Accelerate hard laterally then brake to excite the pendulum cable
  advance(g, 0.45, { moveX: 1 });
  assert.ok(g.player.cableSway > 0.06, `expected horizontal acceleration to excite pendulum cable sway > 0.06, got ${g.player.cableSway}`);

  // Move onto Rescue 0 while cable still carries approach sway, then hold steady hover to damp it during hoist
  const site = g.rescues[0];
  g.player.x = site.x;
  g.player.z = site.z;
  g.player.y = site.y + 6;
  g.player.vx = 0;
  g.player.vz = 0;
  g.player.cableAngleX = 0.14;
  g.player.cableVelX = 0;
  g.player.cableSway = 0.14;

  const beforeScore = g.score;
  advance(g, 2.2, {});
  assert.equal(site.status, 'aboard');
  assert.ok(g.player.cableSway < 0.05, `expected spring-damper pendulum to settle below 0.05 rad, got ${g.player.cableSway}`);
  assert.equal(g.score - beforeScore, 800, 'expected base 700 rescue score + 100 STEADY HOIST stabilization bonus');
});

test('Phase 3: Urban Canyon Venturi wind shear amplifies gusts between flanking tall buildings', () => {
  const g = new FlightGame({ stage: 1, aircraft: 'helicopter' });
  g.start();
  g.enemies = [];
  g.time = 34;
  g.updateWeatherFront();
  assert.equal(g.weatherFront.phase, 'active');

  // Place player in open air away from obstacles
  g.setObstacles([
    { x: 30, z: 30, w: 14, d: 14, h: 28 },
    { x: 46, z: 30, w: 14, d: 14, h: 28 }
  ]);
  const openWind = g.windAt({ x: -50, y: 12, z: -50 });
  const openMag = Math.hypot(openWind.x, openWind.z);

  // Place player in the low urban canyon corridor between the two 28m towers
  g.player.x = 38;
  g.player.y = 12;
  g.player.z = 30;
  const canyonWind = g.windAt(g.player);
  const canyonMag = Math.hypot(canyonWind.x, canyonWind.z);

  assert.equal(g.player.venturiShear, true);
  assert.ok(canyonMag > openMag * 1.2, `expected Venturi canyon wind (${canyonMag}) > 1.2x open wind (${openMag})`);
});

test('Phase 3: Tactical Subsystem stresses trigger on heavy directional hits and clear via Coolant Purge [V]', () => {
  const g = new FlightGame({ stage: 0, aircraft: 'helicopter', difficulty: 'pilot' });
  g.start();
  g.enemies = [];
  g.player.invulnerable = 0;
  g.player.angle = 0;

  // Frontal hit triggers temporary avionicsGlitch
  g.damage(18, { x: g.player.x, z: g.player.z - 20 });
  assert.ok(g.player.avionicsGlitch > 2, `expected frontal hit to trigger avionicsGlitch, got ${g.player.avionicsGlitch}`);

  // Coolant Purge [V] clears all subsystem stresses immediately
  g.player.suppressCd = 0;
  g.tick(1 / 60, { suppress: true });
  assert.equal(g.player.avionicsGlitch, 0);
  assert.equal(g.player.rotorStress, 0);
  assert.equal(g.player.winchStrain, 0);
});

test('Phase 3: View and HUD include multi-segment catenary winch cable and aerodynamic status badges', () => {
  const viewSrc = fs.readFileSync(new URL('../src/view.js', import.meta.url), 'utf8');
  const htmlSrc = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(viewSrc, /this\.winchSegments/, 'expected view.js to render multi-segment catenary winch cable');
  assert.match(htmlSrc, /id="aero-status"/, 'expected index.html to expose #aero-status badge');
  assert.match(htmlSrc, /id="subsystem-status"/, 'expected index.html to expose #subsystem-status badge');
});
