import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BIOME_BLOOM_PROFILES, applyBiomeBloom, getBiomeBloomProfile } from '../src/bloom-tuning.js';
import { ORDNANCE_PROFILES, getOrdnanceProfile } from '../src/salvo-lock.js';
import { FlightGame } from '../src/game.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

test('Wave 15/16 Selective HDR Bloom covers all 10 biomes, protects glacier/snow, and lifts on Overdrive/Core Open', () => {
  const expectedBiomes = ['harbor', 'canal', 'rain', 'islands', 'canyon', 'citadel', 'snow', 'glacier', 'wildfire', 'volcano'];
  for (const b of expectedBiomes) {
    const p = getBiomeBloomProfile(b);
    assert.ok(p.threshold >= 0.9 && p.threshold <= 1.25, `${b} threshold in sane HDR range`);
    assert.ok(p.strength > 0.15 && p.strength < 0.5, `${b} strength in sane range`);
    assert.ok(p.radius >= 0.3 && p.radius <= 0.6, `${b} radius in sane range`);
  }
  assert.ok(BIOME_BLOOM_PROFILES.glacier.threshold > BIOME_BLOOM_PROFILES.canal.threshold, 'glacier has higher bloom threshold than neon canal');
  assert.ok(BIOME_BLOOM_PROFILES.glacier.strength < BIOME_BLOOM_PROFILES.volcano.strength, 'glacier has gentler bloom than volcano');

  const pass = { threshold: 1, strength: 0.3, radius: 0.4 };
  const baseHarbor = applyBiomeBloom(pass, 'harbor', {});
  const boostedHarbor = applyBiomeBloom(pass, 'harbor', { overdrive: true, coreOpen: true, boosting: true });
  assert.ok(boostedHarbor.strength > baseHarbor.strength, 'Overdrive + Core Open + Boost increases bloom strength');
  assert.ok(boostedHarbor.threshold < baseHarbor.threshold, 'Overdrive + Core Open tightens threshold');

  const reduced = applyBiomeBloom(pass, 'harbor', { overdrive: true, coreOpen: true, boosting: true, reduceMotion: true });
  assert.ok(reduced.strength < boostedHarbor.strength, 'reduceMotion dampens dynamic bloom lift');
});

test('Wave 15/16 Ordnance Differentiation: Helicopter Hydra vs Airplane Sidewinder & high-speed strafe bonus', () => {
  const heliOrd = getOrdnanceProfile(false);
  const jetOrd = getOrdnanceProfile(true);
  assert.equal(heliOrd.name, 'HYDRA');
  assert.equal(jetOrd.name, 'SIDEWINDER');
  assert.ok(jetOrd.speed > heliOrd.speed, 'Sidewinder is faster than Hydra');
  assert.ok(jetOrd.maxRange > heliOrd.maxRange, 'Sidewinder locks farther than Hydra');
  assert.ok(jetOrd.curveScale < heliOrd.curveScale, 'Sidewinder flies a flatter intercept arc than Hydra');
  assert.ok(heliOrd.turnRate > jetOrd.turnRate, 'Hydra turns tighter for close-quarters hover support');
  assert.equal(ORDNANCE_PROFILES.helicopter, heliOrd);

  // Verify live rocket launch carries distinct ordnance stats on helicopter vs airplane
  const gHeli = new FlightGame({ stage: 0, pilot: 'niko', aircraft: 'helicopter', difficulty: 'standard' });
  gHeli.start();
  gHeli.player.rockets = 4;
  gHeli.player.rocketCd = 0;
  gHeli.tick(0.016, { rocket: true });
  const heliRocket = gHeli.shots.find((s) => s.rocket);
  assert.equal(heliRocket.ordnance, 'HYDRA');
  assert.equal(heliRocket.speed, heliOrd.speed);

  const gJet = new FlightGame({ stage: 0, pilot: 'niko', aircraft: 'airplane', difficulty: 'standard' });
  gJet.start();
  gJet.player.rockets = 4;
  gJet.player.rocketCd = 0;
  gJet.tick(0.016, { rocket: true });
  const jetRocket = gJet.shots.find((s) => s.rocket);
  assert.equal(jetRocket.ordnance, 'SIDEWINDER');
  assert.equal(jetRocket.speed, jetOrd.speed);
  assert.ok(jetRocket.speed > heliRocket.speed);

  // Verify Airplane high-speed strafing cannon bonus (+15%) vs Helicopter baseline
  const gJetFast = new FlightGame({ stage: 0, pilot: 'niko', aircraft: 'airplane', difficulty: 'standard' });
  gJetFast.start();
  gJetFast.player.fireCd = 0;
  gJetFast.player.boosting = true;
  gJetFast.tick(0.016, { firing: true, boost: true });
  const jetCannon = gJetFast.shots.find((s) => !s.rocket);

  const gHeliGun = new FlightGame({ stage: 0, pilot: 'niko', aircraft: 'helicopter', difficulty: 'standard' });
  gHeliGun.start();
  gHeliGun.player.fireCd = 0;
  gHeliGun.tick(0.016, { firing: true });
  const heliCannon = gHeliGun.shots.find((s) => !s.rocket);

  assert.ok(jetCannon.damage > heliCannon.damage * 1.12, 'high-speed airplane strafing grants +15% cannon damage');
});

test('Wave 15/16 Dead FilmGradeShader removed from src/view.js while applyBiomeBloom and Overdrive FOV are wired', () => {
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/view.js'), 'utf8');
  assert.equal(viewSrc.includes('const FilmGradeShader ='), false, 'dead FilmGradeShader should be removed');
  assert.match(viewSrc, /applyBiomeBloom\(/);
  assert.match(viewSrc, /overdriveFov/);
});
