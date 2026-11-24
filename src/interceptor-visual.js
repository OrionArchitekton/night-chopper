import { clamp } from './config.js';

import { createOrdinaryAirframe } from './ordinary-airframes.js';
import { attachAtlasEnemyModel } from './dynamic-models.js';

export function createInterceptor(compatibility=false, options={}) {
  const model = createOrdinaryAirframe('interceptor',compatibility);
  if (!compatibility) {
    attachAtlasEnemyModel(model, 'enemy-interceptor', { loader: options.loader, quality: options.quality ?? 'high' });
  }
  return model;
}

export function poseInterceptor(mesh, enemy, reducedMotion) {
  const pass = enemy.pass;
  const pitch = pass?.phase === 'tell' ? pass.direction * .15 : Math.atan2(enemy.vy, 27);
  mesh.rotation.set(clamp(pitch, -.32, .32), -enemy.angle, (pass?.bank || 0) * (reducedMotion ? .65 : 1), 'YXZ');
}

export function createInterceptorLabels(layer) {
  const warning = document.createElement('div');
  warning.className = 'interceptor-warning';
  warning.innerHTML = '<i aria-hidden="true"></i><span>INTERCEPTOR<b></b></span>';
  const nearMiss = document.createElement('div');
  nearMiss.className = 'interceptor-near-miss';
  nearMiss.textContent = 'NEAR MISS';
  warning.hidden = nearMiss.hidden = true;
  layer.append(warning, nearMiss);
  return {warning, detail: warning.querySelector('b'), nearMiss, alerts: document.querySelector('.flight-alerts')};
}

export function positionInterceptorLabels(view) {
  const {game, width, height} = view;
  const {warning, detail, nearMiss, alerts} = view.interceptorLabels;
  let threat, nearest = Infinity, feedback = false;
  for (const enemy of game.enemies) {
    if (enemy.dead || !enemy.pass) continue;
    const pass = enemy.pass;
    if (pass.feedbackUntil > game.time) feedback = true;
    if (pass.phase !== 'tell' && pass.phase !== 'commit') continue;
    const range = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y, enemy.z - game.player.z);
    if (range < nearest) { threat = enemy; nearest = range; }
  }
  warning.hidden = !threat;
  if (threat) {
    const pass = threat.pass;
    // Use fixed CSS pixels at both render qualities. A warning at the edge
    // still identifies the level change when the interceptor leaves the camera.
    const p = view.project(threat.x, threat.y + 2.3, threat.z);
    const x = p.visible ? p.x : width / 2;
    const y = p.visible ? p.y - 6 : height * .38;
    const marginX = 60; // Badge is 112 CSS pixels wide.
    const left = clamp(x, marginX, width - marginX);
    const panel = alerts ? alerts.getBoundingClientRect() : { left: 0, right: 0, bottom: 0 };
    const underAlerts = left + marginX > panel.left && left - marginX < panel.right;
    const safeTop = Math.max(Math.min(152, height * .32), underAlerts ? panel.bottom + 43 : 0);
    let top = clamp(y, safeTop, height * (width < height ? .61 : .69));
    // The interceptor crosses the player's screen position at closest approach.
    // Clear the pilot and rotors before the badge can pass over the cockpit.
    const pilot = game.player;
    const cockpit = view.project(pilot.x, pilot.y, pilot.z);
    const rotorTop = view.project(pilot.x, pilot.y + 4, pilot.z).y;
    if (Math.abs(left - cockpit.x) < marginX + 45 && top > rotorTop && top - 35 < cockpit.y + 25) {
      top = Math.max(safeTop, rotorTop - 7);
    }
    warning.style.transform = `translate(${left}px,${top}px) translate(-50%,-100%)`;
    const direction = pass.direction > 0 ? 'climb' : 'dive';
    if (warning.dataset.direction !== direction) warning.dataset.direction = direction;
    if (warning.dataset.phase !== pass.phase) warning.dataset.phase = pass.phase;
    const text = pass.phase === 'tell' ? (direction === 'climb' ? 'Climbing' : 'Diving') : 'On pass';
    if (detail.textContent !== text) detail.textContent = text;
  }
  nearMiss.hidden = !feedback;
  if (feedback) {
    const p = game.player;
    const point = view.project(p.x, p.y + 3.2, p.z);
    nearMiss.style.transform = 'translate(' + clamp(point.x, 45, width - 45) + 'px,' +
      clamp(point.y - 10, 100, height - 70) + 'px) translate(-50%,-100%)';
  }
}
