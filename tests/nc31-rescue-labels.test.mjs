import test from 'node:test';
import assert from 'node:assert/strict';
import { placeRescueLabel } from '../src/rescue-labels.js';

const area = {left: 8, right: 382, top: 126, bottom: 678};
const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('a lifting crew label clears the full person, winch, and HUD even at a portrait edge', () => {
  for (const x of [7, 194, 383]) {
    for (const y of [135, 420, 668]) {
      const cue = {left: x - 22, right: x + 22, top: y - 21, bottom: y + 21};
      const hud = {left: 80, right: 310, top: 480, bottom: 565};
      const label = placeRescueLabel({x, y}, cue, 89, 24, area, [cue, hud]);
      assert.ok(label);
      assert.equal(hit(label, cue) || hit(label, hud), false);
      assert.ok(label.left >= area.left && label.right <= area.right && label.top >= area.top && label.bottom <= area.bottom);
    }
  }
});

test('nearby labels reserve both survivor cues and the higher priority label', () => {
  const cues = [
    {left: 178, right: 220, top: 341, bottom: 367},
    {left: 194, right: 244, top: 319, bottom: 345}
  ];
  const first = placeRescueLabel({x: 197, y: 355}, cues[0], 89, 24, area, cues);
  const next = placeRescueLabel({x: 220, y: 329}, cues[1], 124, 24, area, [...cues, first]);
  assert.ok(first && next);
  assert.ok([first, next].every(box => cues.every(cue => !hit(box, cue))));
  assert.equal(hit(first, next), false);
});

test('when every nearby label position is occupied, the world cue keeps its space', () => {
  const cue = {left: 185, right: 210, top: 299, bottom: 332};
  assert.equal(placeRescueLabel({x: 195, y: 310}, cue, 89, 24, area, [area]), null);
});

test('the lift label goes beside the cable, then flips inward on the right edge', () => {
  const at = x => {
    const cue = {left: x - 22, right: x + 22, top: 300, bottom: 380};
    return placeRescueLabel({x, y: 325}, cue, 89, 24, area, [cue], true);
  };
  assert.ok(at(180).left > 202);
  assert.ok(at(366).right < 344);
});
