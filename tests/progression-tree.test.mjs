import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UPGRADE_TRACK_IDS,
  SPECIALIST_KEYSTONES,
  STORM_SURGE_CONFIG,
  getTrackMaxRank,
  normalizeTrackId,
  getSpecialistChoices,
  getSpecialistKeystone,
  cleanSpecializations,
  resolveLoadoutEffects,
  isStormSurgeUnlocked
} from '../src/progression-tree.js';

test('WP-12 exposes 4 upgrade tracks capped at Rank 3 with 2 Rank-3 keystones per track', () => {
  assert.deepEqual(UPGRADE_TRACK_IDS, ['armor', 'guns', 'rotor', 'rockets']);
  assert.equal(getTrackMaxRank(), 3);
  for (const track of UPGRADE_TRACK_IDS) {
    assert.equal(getTrackMaxRank(track), 3);
    assert.ok(Array.isArray(SPECIALIST_KEYSTONES[track]), `${track} must list keystone choices`);
    assert.equal(SPECIALIST_KEYSTONES[track].length, 2, `${track} must offer exactly 2 Rank-3 choices`);
    const [first, second] = SPECIALIST_KEYSTONES[track];
    assert.ok(first.id && second.id && first.id !== second.id);
    assert.equal(first.track, track);
    assert.equal(second.track, track);
    assert.ok(first.name && first.summary && second.name && second.summary);
  }
  assert.equal(Object.keys(SPECIALIST_KEYSTONES).length, 4);
  assert.equal(getTrackMaxRank('unknown-track'), 0);
  assert.equal(getTrackMaxRank('__proto__'), 0);
});

test('track helpers normalize legacy aliases cannon->guns and bay->rockets safely', () => {
  assert.equal(normalizeTrackId('armor'), 'armor');
  assert.equal(normalizeTrackId('guns'), 'guns');
  assert.equal(normalizeTrackId('cannon'), 'guns');
  assert.equal(normalizeTrackId('rotor'), 'rotor');
  assert.equal(normalizeTrackId('rockets'), 'rockets');
  assert.equal(normalizeTrackId('bay'), 'rockets');
  assert.equal(normalizeTrackId('__proto__'), null);
  assert.equal(normalizeTrackId('constructor'), null);

  assert.equal(getTrackMaxRank('cannon'), 3);
  assert.equal(getTrackMaxRank('bay'), 3);
  assert.deepEqual(getSpecialistChoices('cannon'), SPECIALIST_KEYSTONES.guns);
  assert.deepEqual(getSpecialistChoices('bay'), SPECIALIST_KEYSTONES.rockets);

  const cannonFirst = SPECIALIST_KEYSTONES.guns[0].id;
  const baySecond = SPECIALIST_KEYSTONES.rockets[1].id;
  assert.equal(getSpecialistKeystone('cannon', cannonFirst)?.id, cannonFirst);
  assert.equal(getSpecialistKeystone('bay', baySecond)?.id, baySecond);
  assert.equal(getSpecialistKeystone('cannon', baySecond), null);
});

test('cleanSpecializations keeps 1 valid choice per track and neutralizes malformed input', () => {
  const gunsChoice = SPECIALIST_KEYSTONES.guns[1].id;
  const rocketsChoice = SPECIALIST_KEYSTONES.rockets[0].id;
  const armorChoice = SPECIALIST_KEYSTONES.armor[0].id;

  const cleaned = cleanSpecializations({
    armor: armorChoice,
    cannon: gunsChoice,
    bay: rocketsChoice,
    rotor: 'not-a-keystone',
    unknown: 'reactive_shield'
  });
  assert.deepEqual(cleaned, {
    armor: armorChoice,
    guns: gunsChoice,
    rotor: null,
    rockets: rocketsChoice
  });

  // Cross-track mismatch must be rejected
  assert.deepEqual(
    cleanSpecializations({ armor: gunsChoice, guns: armorChoice }),
    { armor: null, guns: null, rotor: null, rockets: null }
  );

  // Prototype-polluted and non-object inputs must return safe null-valued defaults
  const polluted = JSON.parse('{"__proto__":{"armor":"reactive_shield"},"constructor":"bad","guns":123}');
  assert.deepEqual(
    cleanSpecializations(polluted),
    { armor: null, guns: null, rotor: null, rockets: null }
  );
  assert.deepEqual(
    cleanSpecializations(null),
    { armor: null, guns: null, rotor: null, rockets: null }
  );
});

test('resolveLoadoutEffects scales ranks 0..3 and only activates keystones at Rank 3', () => {
  const [armorA, armorB] = SPECIALIST_KEYSTONES.armor.map(k => k.id);
  const [gunsA, gunsB] = SPECIALIST_KEYSTONES.guns.map(k => k.id);
  const [rotorA, rotorB] = SPECIALIST_KEYSTONES.rotor.map(k => k.id);
  const [rocketsA, rocketsB] = SPECIALIST_KEYSTONES.rockets.map(k => k.id);

  const base = resolveLoadoutEffects({}, {});
  assert.equal(base.totalRanks, 0);
  assert.equal(base.maxHp, 100);
  assert.equal(base.twinBarrels, false);
  assert.equal(base.maxRockets, 6);
  assert.equal(base.cabinCapacity, 4);
  assert.deepEqual(base.activeKeystones, { armor: null, guns: null, rotor: null, rockets: null });

  // Rank 2 must NOT activate specialist keystones even if selected
  const rank2WithSpec = resolveLoadoutEffects(
    { armor: 2, guns: 2, rotor: 2, rockets: 2 },
    { armor: armorA, guns: gunsA, rotor: rotorA, rockets: rocketsA }
  );
  assert.equal(rank2WithSpec.totalRanks, 8);
  assert.equal(rank2WithSpec.maxHp, 180);
  assert.equal(rank2WithSpec.maxRockets, 14);
  assert.equal(rank2WithSpec.activeKeystones.armor, null);
  assert.equal(rank2WithSpec.activeKeystones.guns, null);
  assert.equal(rank2WithSpec.cannonFireRateMult, 1);

  // Rank 3 base without specialization vs swappable choice A / choice B via both signatures
  const rank3Plain = resolveLoadoutEffects({ armor: 3, cannon: 3, rotor: 3, bay: 3 });
  assert.equal(rank3Plain.totalRanks, 12);
  assert.equal(rank3Plain.maxHp, 220);
  assert.equal(rank3Plain.maxRockets, 18);
  assert.deepEqual(rank3Plain.unlockedKeystoneTracks, ['armor', 'guns', 'rotor', 'rockets']);
  assert.deepEqual(rank3Plain.activeKeystones, { armor: null, guns: null, rotor: null, rockets: null });

  const specA = resolveLoadoutEffects(
    { armor: 3, guns: 3, rotor: 3, rockets: 3 },
    { armor: armorA, cannon: gunsA, rotor: rotorA, bay: rocketsA }
  );
  assert.equal(specA.activeKeystones.armor, armorA);
  assert.equal(specA.activeKeystones.guns, gunsA);
  assert.equal(specA.activeKeystones.rotor, rotorA);
  assert.equal(specA.activeKeystones.rockets, rocketsA);
  assert.ok(specA.maxHp > rank3Plain.maxHp);
  assert.ok(specA.cannonFireRateMult > 1);
  assert.ok(specA.speedMult > rank3Plain.speedMult);
  assert.ok(specA.maxRockets > rank3Plain.maxRockets);

  const specB = resolveLoadoutEffects({
    upgrades: { armor: 3, guns: 3, rotor: 3, rockets: 3 },
    specializations: { armor: armorB, guns: gunsB, rotor: rotorB, rockets: rocketsB },
    tacticalMod: 'heavy_winch',
    aircraft: 'airplane'
  });
  assert.equal(specB.activeKeystones.armor, armorB);
  assert.equal(specB.activeKeystones.guns, gunsB);
  assert.equal(specB.activeKeystones.rotor, rotorB);
  assert.equal(specB.activeKeystones.rockets, rocketsB);
  assert.equal(specB.cabinCapacity, 6);
  assert.ok(specB.shieldBreakerMult > 1);
  assert.ok(specB.winchSpeedMult > specA.winchSpeedMult);
  assert.ok(specB.rocketSplashMult > 1);
  assert.equal(specB.aircraft, 'airplane');
});

test('STORM_SURGE_CONFIG and unlock helper define Storm Surge post-campaign replay mode', () => {
  assert.equal(STORM_SURGE_CONFIG.id, 'storm_surge');
  assert.ok(STORM_SURGE_CONFIG.name);
  assert.ok(STORM_SURGE_CONFIG.scoreMult > 1);
  assert.ok(STORM_SURGE_CONFIG.enemyHealthMult >= 1);
  assert.equal(isStormSurgeUnlocked({}), false);
  assert.equal(isStormSurgeUnlocked({ aceUnlocked: true }), true);
  assert.equal(isStormSurgeUnlocked({ stormSurge: { clears: 1 } }), true);
  assert.equal(
    isStormSurgeUnlocked({ campaigns: { 'helicopter:rookie': { records: { 9: { medal: 1, score: 12000 } } } } }),
    true
  );
});
