// Visual fixtures for the real renderer. This separate Vite development entry
// is not imported by the game and is not an input to the production build.
import { FlightGame } from '../src/game.js';
import { FlightView } from '../src/view.js';

if (!import.meta.env.DEV) throw new Error('Scene review is development only.');

const settings = { quality: 'high', reduceMotion: false };
const view = new FlightView(document.querySelector('#game-canvas'), settings);
const status = document.querySelector('#review-status');
let scene = 'boat', aircraft = 'helicopter', current = null, previousFrame = 0;
const fixtures = {
  boat: { stage: 0, time: 6, position: null },
  cargo: { stage: 0, time: 8.8, position: { x: 74, z: 11 } },
  train: { stage: 1, time: 10.5, position: { x: -13, z: 2 } },
  convoy: { stage: 2, time: 6, position: null },
  storm: { stage: 2, time: 9.5, position: { x: -21, z: 25 } },
  squad: { stage: 1, time: 9, position: { x: 0, z: 22 } },
  canyon: { stage: 3, time: 9, position: null },
  snow: { stage: 4, time: 9, position: null },
  citadel: { stage: 5, time: 9, position: null },
  rain: { stage: 6, time: 10, position: null },
  wildfire: { stage: 7, time: 12, position: null, focusHazard: true },
  glacier: { stage: 8, time: 10, position: null },
  volcano: { stage: 9, time: 12, position: null, focusHazard: true },
  boss: { stage: 0, time: 9, position: null }
};

function showScene() {
  const fixture = fixtures[scene], game = new FlightGame({ aircraft, stage: fixture.stage });
  game.time = fixture.time;
  game.updateMovingRescues();
  const moving = game.rescues.find(r => r.platform);
  const focus = fixture.focusHazard ? game.mapHazards.find(h => h.kind === 'fire') : moving;
  const position = fixture.position || { x: focus.x - 8, z: focus.z + 18 };
  Object.assign(game.player, position, { vx: 0, vz: 0, invulnerable: 0, angle: 0 });
  game.enemies = [];
  game.start();
  game.updateMapHazards();
  if (scene === 'squad') {
    game.spawnEnemy(-12, -6, 'drone');
    const escort = game.spawnEnemy(-3, -7, 'shield');
    escort.shieldAngle = Math.PI; escort.shieldActive = true;
    game.spawnEnemy(14, -4, 'chaser');
    game.spawnEnemy(13, -25, 'bomber');
    game.hazards.push({ id: 'review-bomb', kind: 'bomb', x: 1, z: 9, y: 18, r: 9, age: .8, delay: 2.6, life: 3.15, hit: false });
  }
  if (scene === 'boss') {
    for (const rescue of game.rescues.slice(0,-1)) rescue.status='safe';
    game.bossSpawned=true;
    game.spawnEnemy(moving.x-15,moving.z-24,'boss');
  }
  game.pause();
  current = game;
  view.setGame(game);
  view.frozenTime = fixture.time;
  document.querySelectorAll('[data-scene]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scene === scene)));
  status.textContent = `${game.mission.name} · ${aircraft} · frozen simulation at ${fixture.time}s · ${view.compatibility ? 'compatibility renderer' : 'WebGL renderer'}`;
  document.querySelector('#review-boss').hidden=scene!=='boss';
  document.querySelector('#review-boss').disabled=false;
}
document.querySelectorAll('[data-scene]').forEach(button => button.addEventListener('click', () => { scene = button.dataset.scene; showScene(); }));
document.querySelector('#review-aircraft').addEventListener('click', event => {
  aircraft = aircraft === 'helicopter' ? 'airplane' : 'helicopter';
  event.currentTarget.textContent = `Switch to ${aircraft === 'helicopter' ? 'airplane' : 'helicopter'}`;
  showScene();
});
document.querySelector('#review-motion').addEventListener('click', event => {
  settings.reduceMotion = !settings.reduceMotion;
  event.currentTarget.textContent = `Reduce motion: ${settings.reduceMotion ? 'on' : 'off'}`;
});
document.querySelector('#review-boss').addEventListener('click', event => {
  const boss=current.boss;
  if (boss) current.hitEnemy(boss,boss.maxHp);
  event.currentTarget.disabled=true;
  status.textContent=`${current.mission.name} · boss defeated · final rescue unlocked · ${aircraft}`;
});
document.querySelector('#review-clean').addEventListener('click', () => {
  document.querySelector('#review-tools').hidden = true;
  status.hidden = true;
});
showScene();
function frame(time) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (time - previousFrame) / 1000 || 1 / 60);
  previousFrame = time;
  view.update(dt, current.time);
}
requestAnimationFrame(frame);
