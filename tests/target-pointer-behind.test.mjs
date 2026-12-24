import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { PILOTS } from '../src/config.js';
import { updateViewLabels } from '../src/view-hud-radar.js';

const WIDTH = 1280, HEIGHT = 720;

// The camera of a helicopter at the origin that flies towards -z: behind it, above it, looking slightly down.
function pointerFor(target) {
  const mkEl = () => ({
    hidden: true, dataset: {}, style: {},
    classList: { toggle() {}, contains() { return false; } },
    firstElementChild: { style: {} }, lastElementChild: { textContent: '' },
    getBoundingClientRect() { return { bottom: 0 }; },
  });
  const elements = Object.fromEntries(['#target-pointer', '#threat-pointer', '#p2-pointer', '#boss-hud', '#hud', '#toast'].map((id) => [id, mkEl()]));
  const before = globalThis.document;
  globalThis.document = { querySelector: (sel) => elements[sel] || null, getElementById: () => null };
  try {
    const game = new FlightGame({ pilot: Object.keys(PILOTS)[0], aircraft: 'helicopter', difficulty: 'rookie', stage: 0 });
    game.start();
    Object.assign(game.player, { x: 0, y: 18, z: 0 });
    Object.defineProperty(game, 'target', { value: { type: 'rescue', status: 'waiting', y: 18, ...target } });
    const camera = new THREE.PerspectiveCamera(46.5, WIDTH / HEIGHT, 0.2, 700);
    camera.position.set(0, 30, 26);
    camera.lookAt(0, 18, 0);
    camera.updateMatrixWorld();
    updateViewLabels({
      game, camera, width: WIDTH, height: HEIGHT,
      hazardLabels: new Map(), rescueLabels: new Map(), labels: [], enemyModels: new Map(),
      interceptorLabels: { warning: mkEl(), detail: mkEl(), nearMiss: mkEl(), alerts: null },
      project(x, y, z) {
        const p = new THREE.Vector3(x, y, z).project(camera);
        return { x: (p.x * 0.5 + 0.5) * WIDTH, y: (-0.5 * p.y + 0.5) * HEIGHT, visible: p.z < 1 && p.z > 0 };
      },
    }, null);
  } finally {
    globalThis.document = before;
  }
  const el = elements['#target-pointer'];
  const angle = Number(/rotate\((-?[\d.e-]+)rad\)/.exec(el.firstElementChild.style.transform || '')?.[1]);
  // The arrow sign points up at 0, so sin is its way to the right and -cos its way down.
  return { hidden: el.hidden, x: parseFloat(el.style.left), y: parseFloat(el.style.top), right: Math.sin(angle), down: -Math.cos(angle) };
}

test('a target behind the player gets an arrow to its own side, not to the opposite one', () => {
  for (const side of [1, -1]) {
    const p = pointerFor({ x: side * 90, z: 140 });
    assert.equal(p.hidden, false);
    assert.ok(Math.sign(p.right) === side, `arrow turns to side ${side}, got ${p.right.toFixed(2)}`);
    assert.ok(p.down > 0, `arrow points back, got ${p.down.toFixed(2)}`);
    assert.ok(Math.sign(p.x - WIDTH / 2) === side, `arrow stands on side ${side}, got x ${p.x}`);
    assert.ok(p.y > HEIGHT / 2, `arrow stands in the lower half, got y ${p.y}`);
  }
});

test('a target straight behind the player still has an arrow, and it points back', () => {
  const p = pointerFor({ x: 0, z: 140 });
  assert.equal(p.hidden, false);
  assert.ok(p.down > 0.99, `got ${p.down}`);
});

test('the arrow does not jump when the player flies past a target', () => {
  // The camera looks along (0, -12, -26) from (0, 30, 26): a point 28 m lower leaves its view plane at this z.
  const z = 26 + (12 * 28) / 26;
  for (const x of [90, 12, 3, -3, -12, -90]) {
    const before = pointerFor({ x, y: 2, z: z - 0.01 }), after = pointerFor({ x, y: 2, z: z + 0.01 });
    assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 2, `x ${x}: from (${before.x}, ${before.y}) to (${after.x}, ${after.y})`);
    assert.ok(Math.hypot(after.right - before.right, after.down - before.down) < 0.01);
  }
});

test('a target ahead is unchanged: no arrow while it is in view, an arrow to its side when it is not', () => {
  assert.equal(pointerFor({ x: 0, z: -30 }).hidden, true);
  for (const side of [1, -1]) {
    const p = pointerFor({ x: side * 120, z: -20 });
    assert.equal(p.hidden, false);
    assert.ok(Math.sign(p.right) === side);
    assert.ok(Math.sign(p.x - WIDTH / 2) === side);
  }
});
