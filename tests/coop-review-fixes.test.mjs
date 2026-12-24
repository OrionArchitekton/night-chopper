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
