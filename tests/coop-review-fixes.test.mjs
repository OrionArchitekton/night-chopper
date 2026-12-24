import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { FlightInput, consumeEdgeControls } from '../src/input.js';
import { consumeOneShotControls } from '../src/engine/frame-pacing.js';
import { attachCoopToGame, computeCoopMvpAwards, mergeCoopFrameControls, sampleCoopInputs } from '../src/coop.js';

const DT = 1 / 60;

function launchDual({ autoFire = false } = {}) {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire });
  game.enemies = [];
  game.shots = [];
  game.spawnCd = 1e9;
  return game;
}

// Keeps both helicopters side by side with a full Wingman Link and nothing else going on.
function holdFormation(game, charge = game.coopLink.syncCharge) {
  Object.assign(game.player, { x: 0, y: 18, z: 0, vx: 0, vy: 0, vz: 0, hp: 100, invulnerable: 1 });
  Object.assign(game.player2, { x: 7, y: 18, z: 0, vx: 0, vy: 0, vz: 0, hp: 100, invulnerable: 1 });
  Object.assign(game.coopLink, { active: true, syncCharge: charge });
  game.enemies = [];
}

// The frame loop of main.js: sample the devices once, then run the fixed ticks and use up the one-shot actions.
function runFrame(game, input, ticks) {
  const base = input.sample(null, DT);
  const controls = mergeCoopFrameControls(base, sampleCoopInputs(input, game.coop, ticks * DT), true, 0);
  for (let i = 0; i < ticks; i++) {
    holdFormation(game);
    game.tick(DT, controls);
    consumeEdgeControls(controls);
    consumeOneShotControls(controls);
    for (const seat of [controls.p1, controls.p2]) seat.rocket = seat.shield = seat.flare = false;
  }
}

function countRockets(game) {
  const fired = { twin: 0, regular: 0 };
  const shoot = game.shoot.bind(game);
  game.shoot = (owner, angle, options) => {
    if (options.rocket) fired[options.twinSalvoToken ? 'twin' : 'regular']++;
    return shoot(owner, angle, options);
  };
  return fired;
}

for (const [seat, code] of [['P1', 'KeyE'], ['P2', 'Period']]) {
  for (const ticks of [1, 2]) {
    test(`Twin Salvo needs a new press: ${seat} holds rocket, ${ticks} tick(s) per frame`, () => {
      const game = launchDual();
      const input = new FlightInput(null);
      input.setEnabled(true);
      input.coopActive = true;
      const fired = countRockets(game);
      try {
        holdFormation(game, 1);
        input.keys.add(code);
        for (let sec = 0; sec < 10; sec++) for (let i = 0; i < 60 / ticks; i++) runFrame(game, input, ticks);
        assert.deepEqual(fired, { twin: 4, regular: 0 }, 'ten seconds on the button are one press');
        assert.equal(game.coopStats.twinSalvos, 1);
        assert.equal(game.player.rockets, game.maxRockets);
        assert.equal(game.player2.rockets, 6);

        input.keys.delete(code);
        runFrame(game, input, ticks);
        runFrame(game, input, ticks);
        holdFormation(game, 1);
        input.keys.add(code);
        runFrame(game, input, ticks);
        assert.deepEqual(fired, { twin: 8, regular: 0 }, 'a new press fires the next Twin Salvo');
      } finally {
        input.dispose();
      }
    });
  }
}

test('a held rocket button of one seat does not block a fresh Twin Salvo press of the other seat', () => {
  for (const [held, fresh] of [['KeyE', 'Period'], ['Period', 'KeyE']]) {
    const game = launchDual();
    const input = new FlightInput(null);
    input.setEnabled(true);
    input.coopActive = true;
    const fired = countRockets(game);
    try {
      holdFormation(game, 1);
      input.keys.add(held);
      for (let i = 0; i < 120; i++) runFrame(game, input, 1);
      assert.equal(fired.twin, 4);
      holdFormation(game, 1);
      input.keys.add(fresh);
      runFrame(game, input, 1);
      assert.equal(fired.twin, 8, `${fresh} pressed while ${held} is still down`);
    } finally {
      input.dispose();
    }
  }
});

test('regular P2 rockets still repeat while the button is held without a Twin Salvo', () => {
  const game = launchDual();
  const input = new FlightInput(null);
  input.setEnabled(true);
  input.coopActive = true;
  const fired = countRockets(game);
  try {
    input.keys.add('Period');
    for (let i = 0; i < 120; i++) {
      holdFormation(game, 0);
      game.coopLink.active = false;
      runFrame(game, input, 1);
      game.coopLink.syncCharge = 0;
    }
    assert.equal(fired.twin, 0);
    assert.equal(fired.regular, 3, 'one rocket every 0.72 s, as before');
  } finally {
    input.dispose();
  }
});

// Real key events: `hold` and `release` reach the game the way the browser delivers them.
function withKeyboard(run) {
  const before = globalThis.window;
  const win = globalThis.window = new EventTarget();
  const input = new FlightInput(null);
  const send = (type, code, repeat = false) => win.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
  input.setEnabled(true);
  input.coopActive = true;
  try {
    return run({ input, hold: (code, repeat) => send('keydown', code, repeat), release: (code) => send('keyup', code) });
  } finally {
    input.dispose();
    if (before === undefined) delete globalThis.window;
    else globalThis.window = before;
  }
}

// Nothing to lock on to, so a released P1 hold is one single rocket.
const launchOverOpenWater = () => Object.assign(launchDual(), { destructibles: [] });

for (const [seat, code] of [['P1', 'KeyE'], ['P2', 'Period']]) {
  for (const ticks of [1, 2]) {
    test(`a rocket button held since before the link was charged never fires a Twin Salvo: ${seat}, ${ticks} tick(s) per frame`, () => {
      const holdFor3Seconds = (charged) => withKeyboard(({ input, hold, release }) => {
        const game = launchOverOpenWater();
        const fired = countRockets(game);
        const frames = (count, charge) => {
          for (let i = 0; i < count; i++) { holdFormation(game, charge); runFrame(game, input, ticks); }
        };
        hold(code);
        frames(60 / ticks, 0);
        for (let i = 0; i < 120 / ticks; i++) { hold(code, true); frames(1, charged ? 1 : 0); }
        const held = { ...fired };
        release(code);
        frames(1, charged ? 1 : 0);
        const released = { ...fired };
        frames(60 / ticks, charged ? 1 : 0);
        if (charged) {
          hold(code);
          frames(3, 1);
          assert.equal(fired.twin, 4, 'a new press while it is ready fires it');
        }
        return { held, released };
      });
      const charged = holdFor3Seconds(true);
      assert.equal(charged.released.twin, 0);
      assert.deepEqual(charged, holdFor3Seconds(false), 'the hold keeps doing what it does without a charged link');
      assert.equal(charged.released.regular, seat === 'P1' ? 1 : 5);
    });

    test(`one press gives one action on the tick that ends the P2 rocket cooldown: ${seat}, ${ticks} tick(s) per frame`, () => {
      for (const heldFrames of [0, 1, 30]) {
        withKeyboard(({ input, hold, release }) => {
          const game = launchOverOpenWater();
          const fired = countRockets(game);
          holdFormation(game, 1);
          game.player2.rocketCd = DT / 2;
          hold(code);
          for (let i = 0; i < heldFrames; i++) runFrame(game, input, ticks);
          release(code);
          for (let i = 0; i < 30; i++) runFrame(game, input, ticks);
          // P2 keys are polled, so a tap between two samples stays unseen there, as before.
          const expected = seat === 'P1' ? { twin: 0, regular: 1 } : { twin: heldFrames ? 4 : 0, regular: 0 };
          assert.deepEqual(fired, expected, `held for ${heldFrames} frame(s)`);
        });
      }
    });

    test(`letting go and pressing again between two samples is a new press: ${seat}, ${ticks} tick(s) per frame`, () => {
      withKeyboard(({ input, hold, release }) => {
        const game = launchOverOpenWater();
        const fired = countRockets(game);
        holdFormation(game, 1);
        hold(code);
        for (let i = 0; i < 90; i++) runFrame(game, input, ticks);
        assert.deepEqual(fired, { twin: 4, regular: 0 });
        holdFormation(game, 1);
        for (let i = 0; i < 90; i++) { hold(code, true); runFrame(game, input, ticks); }
        assert.equal(fired.twin, 4, 'key repeat is not a new press');
        release(code);
        hold(code);
        runFrame(game, input, ticks);
        assert.deepEqual(fired, { twin: 8, regular: 0 });
        for (let i = 0; i < 90; i++) runFrame(game, input, ticks);
        assert.deepEqual(fired, { twin: 8, regular: 0 }, 'and it is used up by that Twin Salvo');
      });
    });
  }
}

function droneAheadOf(game, owner, hp = 1) {
  const drone = game.spawnEnemy(owner.x, owner.z - 12, 'drone');
  Object.assign(drone, { y: owner.y, hp, maxHp: hp });
  return drone;
}

test('kill credit follows whoever flew P2 when the shot was fired, not when it lands', () => {
  // The helper pilot fires, then the player takes the controls back before the hit.
  const aiFired = launchDual({ autoFire: true });
  Object.assign(aiFired.player2, { x: 60, y: 18, z: 0, fireCd: 0 });
  aiFired.coop.p2IdleSec = 25;
  const first = droneAheadOf(aiFired, aiFired.player2);
  aiFired.coopEngine.stepCoopTick(aiFired, DT, { p2: { hasLiveInput: false } }, { phase: 'pre' });
  assert.equal(aiFired.player2.aiEscort, true);
  const aiRound = aiFired.shots.find((shot) => shot.shooter === 'p2');
  assert.ok(aiRound, 'the escort must have fired');
  aiFired.coopEngine.stepCoopTick(aiFired, DT, { p2: { moveX: 1, hasLiveInput: true } }, { phase: 'pre' });
  assert.equal(aiFired.player2.aiEscort, false);
  aiFired.hitEnemy(first, 50, aiRound);
  assert.deepEqual([aiFired.coopStats.p2.kills, aiFired.coopStats.p2.aiKills], [1, 1]);
  assert.equal(computeCoopMvpAwards(aiFired)[1].aiAssistedOnly, true);
  assert.doesNotMatch(computeCoopMvpAwards(aiFired)[1].title, /SKY GUARDIAN/i);

  // The player fires, then leaves the controls and the helper takes over before the hit.
  const humanFired = launchDual();
  Object.assign(humanFired.player2, { x: 60, y: 18, z: 0, fireCd: 0 });
  const second = droneAheadOf(humanFired, humanFired.player2);
  humanFired.coopEngine.stepCoopTick(humanFired, DT, { p2: { firing: true, hasLiveInput: true } }, { phase: 'pre' });
  const humanRound = humanFired.shots.find((shot) => shot.shooter === 'p2');
  assert.ok(humanRound);
  humanFired.player2.aiEscort = true;
  humanFired.hitEnemy(second, 50, humanRound);
  assert.deepEqual([humanFired.coopStats.p2.kills, humanFired.coopStats.p2.aiKills || 0], [1, 0]);
  assert.match(computeCoopMvpAwards(humanFired)[1].title, /SKY GUARDIAN/i);
});

test('both P2 rockets of a Twin Salvo keep the pilot who flew P2 when it was fired', () => {
  for (const escort of [true, false]) {
    const game = launchDual();
    holdFormation(game, 1);
    game.player2.aiEscort = escort;
    game.coopEngine.tryConsumeTwinSalvo(game, { rocket: true, rocketHold: true });
    game.player2.aiEscort = !escort;
    const rockets = game.shots.filter((shot) => shot.twinSalvoToken && shot.shooter === 'p2');
    assert.equal(rockets.length, 2);
    for (const rocket of rockets) game.hitEnemy(droneAheadOf(game, game.player2), 50, rocket);
    assert.equal(game.coopStats.p2.kills, 2);
    assert.equal(game.coopStats.p2.aiKills || 0, escort ? 2 : 0);
  }
});

test('a player who takes P2 back with the rocket button fires that barrage, not the escort', () => {
  withKeyboard(({ input, hold }) => {
    const game = launchDual({ autoFire: true });
    game.coop.p2IdleSec = 25;
    holdFormation(game, 1);
    game.player2.fireCd = 0;
    droneAheadOf(game, game.player2, 500);
    game.tick(DT, {});
    assert.equal(game.player2.aiEscort, true);
    const escortRounds = game.shots.filter((shot) => shot.shooter === 'p2');
    assert.ok(escortRounds.length > 0, 'the escort must have fired');

    hold('Period');
    runFrame(game, input, 1);
    const barrage = game.shots.filter((shot) => shot.twinSalvoToken && shot.shooter === 'p2');
    assert.equal(barrage.length, 2);
    assert.deepEqual(barrage.map((shot) => shot.aiFired), [false, false]);
    assert.equal(game.coopStats.twinSalvos, 1);
    assert.equal(game.coopStats.aiTwinSalvos, 0);
    assert.ok(escortRounds.every((shot) => shot.aiFired === true), 'an escort shot in the air stays an escort shot');
  });

  // P1 fires the barrage while the escort still flies P2.
  withKeyboard(({ input, hold }) => {
    const game = launchDual();
    game.coop.p2IdleSec = 25;
    holdFormation(game, 1);
    game.tick(DT, {});
    hold('KeyE');
    runFrame(game, input, 1);
    const barrage = game.shots.filter((shot) => shot.twinSalvoToken && shot.shooter === 'p2');
    assert.deepEqual(barrage.map((shot) => shot.aiFired), [true, true]);
    assert.equal(game.coopStats.aiTwinSalvos, 1);
  });
});

test('a boss hit counts even when an earlier rocket of the barrage hit something else first', () => {
  for (const firstTarget of ['drone', 'destructible', 'boss']) {
    const game = launchDual();
    const events = [];
    const emit = game.emit.bind(game);
    game.emit = (type, data) => { events.push({ type, ...data }); return emit(type, data); };
    holdFormation(game, 1);
    game.coopEngine.tryConsumeTwinSalvo(game, { rocket: true, rocketHold: true });
    const rockets = game.shots.filter((shot) => shot.twinSalvoToken);
    assert.equal(rockets.length, 4);
    const boss = game.spawnEnemy(0, -25, 'boss');
    Object.assign(boss, { hp: 5000, maxHp: 5000 });

    const scoreBefore = game.score;
    if (firstTarget === 'drone') game.hitEnemy(droneAheadOf(game, game.player, 500), 10, rockets[0]);
    if (firstTarget === 'destructible') game.detonateDestructible({ x: 0, y: 2, z: -20, kind: 'barricade', dead: false }, rockets[0]);
    const scoreAfterFirst = game.score;
    if (firstTarget !== 'boss') assert.ok(!game.coop.bossSalvoHit);

    for (const rocket of rockets.slice(1)) game.hitEnemy(boss, 10, rocket);
    assert.equal(game.coop.bossSalvoHit, true, `${firstTarget} first`);
    const callouts = events.filter((event) => event.type === 'siblingCallout' && event.bossHit);
    assert.equal(callouts.length, 1, 'one callout per barrage');
    assert.equal(events.filter((event) => event.type === 'salvoFire' && event.impact && event.bossHit).length, 1);
    if (firstTarget === 'boss') {
      assert.equal(game.score - scoreBefore, 500);
      assert.match(callouts[0].text, /\(\+500\)/);
    } else {
      assert.equal(game.score, scoreAfterFirst, 'the bonus is paid once per barrage');
      assert.doesNotMatch(callouts[0].text, /\+/, 'no second bonus is announced');
    }
  }
});
