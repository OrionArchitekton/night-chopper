import test from 'node:test';
import assert from 'node:assert/strict';
import { Browser, KEY } from './lib/browser-tabs.mjs';

function assertReloadPrompt(tab, message) {
  assert.equal(tab.title, 'Saving paused', message);
  assert.match(tab.text, /another tab.*reload/i, message);
  assert.deepEqual(tab.actions(), ['RELOAD LATEST SAVE'], message);
  const before = tab.reloads;
  tab.press('RELOAD');
  assert.equal(tab.reloads, before + 1, message);
}

test('a paused flight shows the reload prompt as soon as another tab takes over, and cannot be resumed', () => {
  const browser = new Browser();
  const tabA = browser.open();
  tabA.fly();
  tabA.hide();
  assert.equal(tabA.app.game.state, 'paused');

  const tabB = browser.open();
  tabB.fly();
  tabB.win();
  const newest = browser.read(KEY);
  assert.equal(browser.saved().campaigns['helicopter:rookie'].unlocked, 1);

  tabA.show();
  assertReloadPrompt(tabA, 'the takeover must replace the pause dialog');
  tabA.app.resume();
  tabA.app.input.handlers.onPause();
  tabA.frame(40);
  assert.equal(tabA.app.game.state, 'paused');
  assertReloadPrompt(tabA);
  tabA.hide();
  assert.equal(browser.read(KEY), newest, 'the older tab must not write');
});

test('resume and launch check the ownership themselves when the browser delivered no storage event', () => {
  const browser = new Browser();
  const paused = browser.open({ events: false });
  paused.fly();
  paused.node('pause').click();
  assert.ok(paused.actions().some((label) => label.includes('BACK TO THE SKY')));
  const hangar = browser.open({ events: false });
  const briefing = browser.open({ events: false });
  briefing.node('launch').click();
  assert.equal(briefing.app.game.state, 'briefing');

  const newest = browser.open();
  newest.fly();
  const saved = browser.read(KEY);

  paused.press('BACK TO THE SKY');
  assert.equal(paused.app.game.state, 'paused');
  assertReloadPrompt(paused, 'resume');

  briefing.node('dialog-actions').children[0].click();
  assert.equal(briefing.app.game.state, 'briefing');
  assertReloadPrompt(briefing, 'takeoff');

  hangar.node('launch').click();
  assert.equal(hangar.app.game, null);
  assertReloadPrompt(hangar, 'launch');
  assert.equal(browser.read(KEY), saved);
});

test('a takeover during the debrief shows the reload prompt and stops the automatic takeoff', () => {
  const browser = new Browser();
  const tabA = browser.open();
  tabA.fly();
  tabA.win();
  assert.doesNotMatch(tabA.text, /not saved/i, 'a saved result carries no warning');
  assert.equal(browser.saved().campaigns['helicopter:rookie'].unlocked, 1);
  const finished = tabA.app.game;

  browser.open();
  assertReloadPrompt(tabA);
  tabA.frame(9000);
  assert.equal(tabA.app.game, finished, 'the next level must not start by itself');
});

test('a takeover while the next flight is prepared keeps the saved result, the reload prompt and the frame loop', () => {
  const browser = new Browser();
  const tab = browser.open({ events: false });
  tab.fly();
  const finished = tab.app.game;
  // The first save of the debrief stores the result. The second one prepares the
  // next flight, and another tab claims the save in the middle of it.
  let saves = 0;
  browser.values.set = function set(key, value) {
    Map.prototype.set.call(this, key, value);
    if (key === `${KEY}-backup` && ++saves === 2) Map.prototype.set.call(this, `${KEY}-writer`, 'another tab');
    return this;
  };
  finished.state = 'complete';
  tab.frame();
  assert.equal(saves, 2);
  assert.equal(browser.saved().campaigns['helicopter:rookie'].unlocked, 1, 'the result is stored');
  assert.equal(tab.app.transition, null);
  assertReloadPrompt(tab, 'the debrief must not replace the reload prompt');
  assert.equal(tab.running, true, 'the frame loop goes on');
  tab.frame(9000);
  assert.equal(tab.running, true);
  assert.equal(tab.app.game, finished, 'the next level must not start by itself');
  assertReloadPrompt(tab);
});

test('a result that could not be saved says so, for another active tab and for blocked storage', () => {
  const browser = new Browser();
  const tabA = browser.open({ events: false });
  tabA.fly();
  const tabB = browser.open();
  tabB.fly();
  tabB.win();
  const newest = browser.read(KEY);

  tabA.win();
  assert.match(tabA.text, /not saved/i);
  assert.equal(browser.read(KEY), newest);
  tabA.press('FLY LEVEL 2');
  assertReloadPrompt(tabA, 'the next flight must ask for the reload first');

  for (const finish of ['win', 'final', 'defeat']) {
    const full = new Browser();
    const tab = full.open();
    tab.fly();
    full.quota = 10;
    if (finish === 'final') tab.app.game.state = 'victory', tab.app.missionComplete();
    else if (finish === 'defeat') tab.app.game.state = 'defeat', tab.frame();
    else tab.win();
    assert.match(tab.text, /not saved/i, finish);
  }
});

test('a tab that finds a newer save while it starts asks for the reload before the first flight', () => {
  const browser = new Browser();
  const other = browser.open();
  other.fly();
  other.win();
  const newest = browser.read(KEY);
  // The other tab saves once more between this tab's load() and claim().
  let reads = 0;
  const read = browser.read;
  browser.read = (key) => {
    const value = read(key);
    if (key === KEY && ++reads === 1) browser.values.set(KEY, newest.replace('"best":0', '"best":500'));
    return value;
  };
  const tab = browser.open();
  assert.equal(tab.node('storage-note').hidden, false);
  assert.equal(tab.node('storage-note').dataset.state, 'stale');
  tab.node('launch').click();
  assertReloadPrompt(tab);
});
