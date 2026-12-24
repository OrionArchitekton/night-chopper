import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightInput } from '../src/input.js';
import { pollCoopSeatGamepads, resolveCoopDeviceSummary } from '../src/coop-ui.js';

const pad = (index, pressed = false) => ({
  index, id: `pad-${index}`, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed, value: pressed ? 1 : 0 })),
});

function withPads(pads, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  const input = new FlightInput(null);
  try {
    return run(input);
  } finally {
    input.dispose();
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else delete globalThis.navigator;
  }
}

const seat = (slots) => [slots.p1Pad?.index ?? null, slots.p2Pad?.index ?? null];

test('the hangar seat panel shows every controller at the seat that will fly with it', () => {
  const cases = [
    { name: 'no controller', pads: [], keys: ['WASD + Mouse', 'Arrows + Keys'], touch: ['Touch', 'Needs keyboard or controller'] },
    { name: 'one controller', pads: [pad(0)], keys: ['WASD + Mouse', 'Gamepad 1'], touch: ['Touch', 'Gamepad 1'] },
    { name: 'one controller on a later port', pads: [null, null, pad(2)], keys: ['WASD + Mouse', 'Gamepad 3'], touch: ['Touch', 'Gamepad 3'] },
    { name: 'two controllers', pads: [pad(0), pad(1)], keys: ['Gamepad 1', 'Gamepad 2'], touch: ['Gamepad 1', 'Gamepad 2'] },
    { name: 'player 1 already uses the only controller', pads: [pad(0)], used: 0, keys: ['Gamepad 1', 'Arrows + Keys'], touch: ['Gamepad 1', 'Needs keyboard or controller'] },
  ];
  for (const { name, pads, used, keys, touch } of cases) {
    withPads(pads, (input) => {
      if (used != null) { input.mode = 'gamepad'; input._activeGamepadIndex = used; }
      for (const [isTouch, expected] of [[false, keys], [true, touch]]) {
        const shown = resolveCoopDeviceSummary(input, isTouch);
        assert.deepEqual([shown.p1, shown.p2], expected, `${name}, touch ${isTouch}`);
        assert.equal(shown.connectedCount, pads.filter(Boolean).length);
      }
      assert.equal(input.coopActive, false, 'looking at the hangar must not switch the controls to co-op');

      const shown = resolveCoopDeviceSummary(input, false);
      input.coopActive = true;
      const flown = seat(input.resolveCoopGamepadSlots());
      assert.deepEqual([shown.p1HasPad, shown.p2HasPad], flown.map((index) => index != null), `${name}: panel and flight agree`);
    });
  }
});

test('the live highlight lights up the seat of the only controller', () => {
  withPads([pad(0, true)], (input) => {
    const cards = { 1: { dataset: {}, querySelector: () => null }, 2: { dataset: {}, querySelector: () => null } };
    const host = { querySelector: (selector) => cards[selector.match(/data-seat="(\d)"/)[1]] };
    pollCoopSeatGamepads(host, input);
    assert.deepEqual([cards[1].dataset.active, cards[2].dataset.active], ['false', 'true']);
    assert.equal(input.coopActive, false);
  });
});
