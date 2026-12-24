import * as THREE from 'three';
import { positionInterceptorLabels } from './interceptor-visual.js';
import { positionRescueLabels } from './rescue-labels.js';
import { clamp, dist, PILOTS } from './config.js';
import { drawCachedRadarBackground } from './engine/gpu-lifecycle.js';
import { getDownedReviveInfo } from './mission-expansion.js';

const v = new THREE.Vector3();

export function spawnViewCallout(view, x, y, z, text, kind = 'score') {
  if (!view.labelLayer || !text || !Number.isFinite(x) || !Number.isFinite(z)) return;
  view._callouts ??= []; view._calloutPool ??= [];
  if (view._callouts.length >= 14) {
    const oldest = view._callouts.shift();
    if (oldest?.el) { oldest.el.hidden = true; view._calloutPool.push(oldest.el); }
  }
  let el = view._calloutPool.pop();
  if (!el && typeof document !== 'undefined') {
    el = document.createElement('div');
    view.labelLayer.appendChild(el);
  }
  if (!el) return;
  el.className = `combat-callout ${kind}`;
  el.textContent = text;
  el.hidden = false;
  view._callouts.push({ x, y: Number.isFinite(y) ? y : 18, z, life: .78, maxLife: .78, el });
}

export function updateViewCallouts(view, dt) {
  if (!view._callouts?.length) return;
  const rise = view.settings?.reduceMotion ? 0 : 7.5;
  for (let i = view._callouts.length - 1; i >= 0; i--) {
    const c = view._callouts[i];
    c.life -= dt;
    if (c.life <= 0) {
      c.el.hidden = true;
      view._calloutPool.push(c.el);
      view._callouts.splice(i, 1);
      continue;
    }
    c.y += rise * dt;
    const p = view.project(c.x, c.y, c.z);
    if (!p.visible || p.x < -40 || p.x > view.width + 40 || p.y < -40 || p.y > view.height + 40) {
      c.el.hidden = true;
      continue;
    }
    c.el.hidden = false;
    const alpha = clamp(c.life / (c.maxLife * .45), 0, 1);
    c.el.style.opacity = alpha.toFixed(2);
    c.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
  }
}

export function updateViewTargetLock(view, aimTarget) {
  if (typeof document === 'undefined') return null;
  const el = view._targetLockEl ?? document.getElementById('target-lock');
  if (!el) return null;
  view._targetLockEl = el;
  const g = view.game;
  if (view.menu || !g || g.state !== 'playing') { el.hidden = true; return null; }
  let enemy = aimTarget?.id != null ? g.enemies.find(e => !e.dead && e.id === aimTarget.id) : null;
  const boss = g.boss;
  const coreOpen = Boolean(boss && !boss.dead && boss.bossTelegraph?.phase === 'open');
  if (!enemy && coreOpen) enemy = boss;
  if (!enemy) { el.hidden = true; return null; }
  const p = view.project(enemy.x, enemy.y ?? 18, enemy.z);
  if (!p.visible || p.x < -40 || p.x > view.width + 40 || p.y < -40 || p.y > view.height + 40) { el.hidden = true; return null; }
  const isBoss = enemy.type === 'boss';
  const isCore = isBoss && enemy.bossTelegraph?.phase === 'open';
  el.hidden = false;
  el.classList.toggle('boss-target', isBoss);
  el.classList.toggle('core-open', isCore);
  el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
  const tag = el.firstElementChild;
  if (tag) tag.textContent = isCore ? 'CORE OPEN' : (isBoss ? 'BOSS LOCK' : 'LOCK');
  return { id: enemy.id, isBoss, isCore, x: p.x, y: p.y };
}

export function updateViewSalvoLocks(view) {
  if (typeof document === 'undefined') return 0;
  const host = view._salvoLocksEl ?? document.getElementById('salvo-locks');
  if (!host) return 0;
  view._salvoLocksEl = host;
  const pips = host.children;
  const g = view.game;
  const locks = !view.menu && g?.state === 'playing' ? (g.salvoLocks ?? []) : [];
  let shown = 0;
  for (let i = 0; i < pips.length; i++) {
    const pip = pips[i];
    const lock = locks[i];
    if (!lock) { pip.hidden = true; continue; }
    const p = view.project(lock.x, lock.y ?? 18, lock.z);
    if (!p.visible || p.x < -40 || p.x > view.width + 40 || p.y < -40 || p.y > view.height + 40) { pip.hidden = true; continue; }
    const stackShift = locks.slice(0, i).filter(o => o.id === lock.id && o.kind === lock.kind).length;
    const ox = stackShift ? (stackShift === 1 ? -16 : 16) : 0;
    const oy = stackShift ? -12 : 0;
    pip.hidden = false;
    pip.style.transform = `translate(${(p.x + ox).toFixed(1)}px,${(p.y + oy).toFixed(1)}px) translate(-50%,-50%) rotate(45deg)`;
    const lbl = pip.firstElementChild;
    if (lbl) lbl.textContent = `L${lock.slot || i + 1}`;
    shown++;
  }
  return shown;
}

export function updateViewLabels(view, forwardVessel = null) {
  const g = view.game, bossHud = document.querySelector('#boss-hud'), bossClearance = bossHud && !bossHud.hidden ? bossHud.getBoundingClientRect().bottom + 12 : 0;
  const signal = g.contract.type === 'signal-sweep' && g.contract.status === 'active' && !g.contract.progress ? g.contract : null;
  positionRescueLabels(view, signal, bossClearance);
  positionInterceptorLabels(view);
  if (view.vesselLabel) {
    const showVessel = Boolean(forwardVessel && Number.isFinite(forwardVessel.x) && (g.cargo > 0 || forwardVessel.active));
    if (showVessel) {
      const vp = view.project(forwardVessel.x, (forwardVessel.y ?? 2) + 5.5, forwardVessel.z);
      const visibleOnScreen = vp.visible && vp.x >= 55 && vp.x <= view.width - 55 && vp.y >= Math.max(150, bossClearance) && vp.y <= view.height - 190;
      view.vesselLabel.hidden = !visibleOnScreen;
      if (visibleOnScreen) view.vesselLabel.style.transform = `translate(${vp.x.toFixed(1)}px,${vp.y.toFixed(1)}px) translate(-50%,-100%)`;
    } else {
      view.vesselLabel.hidden = true;
    }
  }
  view.hazardLabels.forEach(label => label.hidden = true);
  for (const h of g.mapHazards ?? []) {
    const label = view.hazardLabels.get(h.id);
    if (!label || h.phase === 'idle') continue;
    const point = view.project(h.x, (h.y ?? 18) + (h.kind === 'storm' ? 16 : 6), h.z);
    if (!point.visible || point.x < 50 || point.x > view.width - 50 || point.y < Math.max(170, bossClearance) || point.y > view.height - 185) continue;
    const text = h.phase === 'warning' ? `${h.label} · ${Math.max(0, h.warningRemaining ?? 0).toFixed(1)}s` : (h.activeLabel || (h.kind === 'storm' ? 'LIGHTNING' : h.label));
    if (label.textContent !== text) label.textContent = text;
    label.hidden = false;
    label.style.transform = `translate(${point.x}px,${point.y}px) translate(-50%,-100%)`;
  }
  const isNarrow = view.width <= 760, isPortrait = isNarrow && view.height > view.width;
  const mobileWarning = isNarrow && document.querySelector('#hud')?.classList.contains('has-flight-warning'), toastVisible = document.querySelector('#toast')?.classList.contains('visible');
  const minSafeTop = isPortrait ? (toastVisible || mobileWarning ? 252 : 198) : 110;
  const safeTop = Math.max(minSafeTop, Math.min(Math.max(bossClearance, mobileWarning ? (toastVisible ? 272 : 215) : 155), view.height - 190));
  const target = g.target;
  const targetY = signal && target.index === signal.siteIndex ? signal.height : target.status === 'waiting' && g.aircraft === 'airplane' ? g.pickupAltitude(target) : target.y;
  const pos = view.project(target.x, targetY, target.z), pointer = document.querySelector('#target-pointer');
  const minimapClearance = view.width > 760 ? 278 : (isPortrait ? 394 : 214);
  // Behind the camera the projection is mirrored through the centre: turn it back, and push it out to the edge if it lies inside.
  const cameraInverse = view.camera?.matrixWorldInverse, behind = Boolean(cameraInverse) && v.set(target.x, targetY, target.z).applyMatrix4(cameraInverse).z > 0;
  if (behind) {
    const dx = view.width / 2 - pos.x, dy = view.height / 2 - pos.y || 1, reach = Math.max(1, 1 / Math.hypot(dx / (view.width * .42), dy / (view.height * .38)));
    pos.x = view.width / 2 + dx * reach; pos.y = view.height / 2 + dy * reach;
  }
  const outside = behind || pos.x < 80 || pos.x > view.width - 100 || pos.y < safeTop + 5 || pos.y > view.height - (isNarrow ? minimapClearance : 185);
  pointer.classList.toggle('boss-target', target.type === 'boss');
  pointer.classList.toggle('rescue-locked', g.isRescueLocked(target));
  pointer.hidden = !outside;
  if (outside) {
    const x = clamp(pos.x, 55, view.width - 140), maxY = isNarrow ? view.height - minimapClearance : (x > view.width - 330 ? view.height - minimapClearance : view.height - 185), y = clamp(pos.y, safeTop, Math.max(safeTop, maxY));
    pointer.style.left = `${x}px`; pointer.style.top = `${y}px`;
    const angle = Math.atan2(pos.y - view.height / 2, pos.x - view.width / 2) + Math.PI / 2;
    pointer.firstElementChild.style.transform = `rotate(${angle}rad)`;
    pointer.lastElementChild.textContent = `${target.type === 'boss' ? (g.mission.bossName || 'BOSS').toUpperCase() : target === g.mission.base ? 'HOME' : g.finalRescueLocked ? 'RESCUE LOCKED' : signal && target.index === signal.siteIndex ? 'SIGNAL ' + signal.number : target.type === 'approach-gate' ? 'GATE ' + (g.contract.progress + 1) : g.aircraft === 'airplane' ? 'SKYHOOK' : 'RESCUE'} · ${Math.round(dist(g.player, target))} M`;
  }
  const threatPtr = document.querySelector('#threat-pointer');
  if (threatPtr) {
    let bestThreat = null, bestDist = Infinity, bestLabel = 'SAM';
    for (const s of g.shots) {
      if (!s.enemy || !s.sam || s.dead) continue;
      const d = dist(g.player, s);
      if (d < bestDist) { bestDist = d; bestThreat = s; bestLabel = 'SAM'; }
    }
    if (!bestThreat) {
      for (const e of g.enemies) {
        if (e.dead || e.type !== 'interceptor' || e.pass?.phase !== 'commit') continue;
        const d = dist(g.player, e);
        if (d < bestDist) { bestDist = d; bestThreat = e; bestLabel = 'INTERCEPTOR'; }
      }
    }
    if (bestThreat) {
      const proj = view.project(bestThreat.x, bestThreat.y ?? 18, bestThreat.z);
      const offScreen = !proj.visible || proj.x < 64 || proj.x > view.width - 64 || proj.y < safeTop || proj.y > view.height - 175;
      if (offScreen) {
        v.set(bestThreat.x, bestThreat.y ?? 18, bestThreat.z).applyMatrix4(view.camera.matrixWorldInverse);
        const dirAngle = Math.atan2(-v.y, v.x);
        const cx = view.width * .5 + Math.cos(dirAngle) * (view.width * .42);
        const cy = view.height * .5 + Math.sin(dirAngle) * (view.height * .38);
        const tx = clamp(cx, 58, view.width - 130);
        const maxTy = tx > view.width - 330 ? view.height - minimapClearance : view.height - 185;
        threatPtr.style.left = `${tx}px`;
        threatPtr.style.top = `${clamp(cy, safeTop, Math.max(safeTop, maxTy))}px`;
        threatPtr.firstElementChild.style.transform = `rotate(${dirAngle + Math.PI / 2}rad)`;
        threatPtr.lastElementChild.textContent = `${bestLabel} · ${Math.round(bestDist)} M`;
        threatPtr.hidden = false;
      } else threatPtr.hidden = true;
    } else threatPtr.hidden = true;
  }
  const p2Ptr = document.querySelector('#p2-pointer');
  if (p2Ptr) {
    const p2 = g.coop?.enabled && g.coop.mode === 'dual' ? g.player2 : null;
    if (p2) {
      const p1 = g.player;
      const p1Call = PILOTS[g.pilot]?.callsign || 'SUNBIRD';
      const p2Call = p2.callsign || PILOTS[g.coop?.p2Pilot]?.callsign || 'BLUEJAY';
      const isOff = (proj) => !proj.visible || proj.x < 64 || proj.x > view.width - 64 || proj.y < safeTop || proj.y > view.height - 175;
      const p1Proj = view.project(p1.x, p1.y ?? 18, p1.z);
      const p2Proj = view.project(p2.x, p2.y ?? 18, p2.z);
      let track = null, other = null, call = '', proj = null, who = 2;
      if (p1.downed) { track = p1; other = p2; call = p1Call; proj = p1Proj; who = 1; }
      else if (p2.downed) { track = p2; other = p1; call = p2Call; proj = p2Proj; who = 2; }
      else if (isOff(p2Proj)) { track = p2; other = p1; call = p2Call; proj = p2Proj; who = 2; }
      else if (isOff(p1Proj)) { track = p1; other = p2; call = p1Call; proj = p1Proj; who = 1; }
      if (track) {
        let px, py, ang;
        if (!proj.visible && view.camera?.matrixWorldInverse) {
          v.set(track.x, track.y ?? 18, track.z).applyMatrix4(view.camera.matrixWorldInverse);
          const dirAngle = Math.atan2(-v.y, v.x);
          px = clamp(view.width * 0.5 + Math.cos(dirAngle) * (view.width * 0.42), 58, view.width - 150);
          const maxPy = px > view.width - 330 ? view.height - minimapClearance : view.height - 185;
          py = clamp(view.height * 0.5 + Math.sin(dirAngle) * (view.height * 0.38), safeTop, Math.max(safeTop, maxPy));
          ang = dirAngle + Math.PI / 2;
        } else {
          px = clamp(proj.x, 58, view.width - 150);
          const maxPy = px > view.width - 330 ? view.height - minimapClearance : view.height - 185;
          py = clamp(proj.y, safeTop, Math.max(safeTop, maxPy));
          ang = Math.atan2(proj.y - view.height / 2, proj.x - view.width / 2) + Math.PI / 2;
        }
        p2Ptr.style.left = `${px}px`;
        p2Ptr.style.top = `${py}px`;
        p2Ptr.firstElementChild.style.transform = `rotate(${ang}rad)`;
        p2Ptr.dataset.downed = String(Boolean(track.downed));
        p2Ptr.dataset.player = String(who);
        if (p2Ptr.style) {
          const trackPilot = who === 1 ? g.pilot : (p2.pilot || g.coop?.p2Pilot || 'kyrie');
          p2Ptr.style.color = track.downed ? '#68ffba' : (PILOTS[trackPilot]?.color || '#6ee8ff');
        }
        const horiz = Math.round(dist(other, track));
        const rev = track.downed ? getDownedReviveInfo(g) : null;
        if (rev) {
          const altTag = rev.altDir ? ` · ${rev.altDir.toUpperCase()} ${rev.altDelta}M` : '';
          const pctTag = rev.pct > 0 ? ` · ${rev.pct}%` : '';
          p2Ptr.lastElementChild.textContent = `REVIVE ${rev.downedCallsign} · ${rev.horiz} M${altTag}${pctTag}`;
        } else {
          p2Ptr.lastElementChild.textContent = `${call} · ${horiz} M`;
        }
        p2Ptr.hidden = false;
      } else p2Ptr.hidden = true;
    } else p2Ptr.hidden = true;
  }
}

export function drawViewRadar(view, forwardVessel = null) {
  const c = view.rctx, w = view.radar.width, h = view.radar.height, g = view.game;
  const X = x => (x + 113) / 226 * w, Z = z => (z + 95) / 184 * h;
  drawCachedRadarBackground(view, c, view.world, w, h);
  const p = g.player;
  c.save();
  c.strokeStyle = '#6ec4d81c'; c.lineWidth = 1;
  for (const rad of [30, 60]) { c.beginPath(); c.arc(X(p.x), Z(p.z), rad / 226 * w, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = '#8ac4d466'; c.font = 'bold 7px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('N', w / 2, 7); c.fillText('S', w / 2, h - 7); c.fillText('W', 7, h / 2); c.fillText('E', w - 7, h / 2);
  if (g.weatherFront?.phase === 'active') {
    const wf = g.weatherFront, wa = Math.atan2(wf.windX || 0, -(wf.windZ || 0));
    c.save(); c.translate(18, 18); c.rotate(wa); c.strokeStyle = '#8adff8aa'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(0, 7); c.lineTo(0, -7); c.moveTo(-3.5, -3.5); c.lineTo(0, -7); c.lineTo(3.5, -3.5); c.stroke(); c.restore();
  }
  c.restore();
  for (const hazard of g.mapHazards ?? []) {
    if (hazard.phase === 'idle') continue;
    c.save(); c.strokeStyle = hazard.phase === 'active' ? '#ffad82' : '#ffd38a'; c.fillStyle = c.strokeStyle; c.lineWidth = 1.3;
    if (hazard.kind === 'traffic' && hazard.path?.length > 1) {
      c.globalAlpha = .4; c.beginPath(); c.moveTo(X(hazard.path[0].x), Z(hazard.path[0].z)); c.lineTo(X(hazard.path[1].x), Z(hazard.path[1].z)); c.stroke();
    }
    c.globalAlpha = .65; c.beginPath(); c.arc(X(hazard.x), Z(hazard.z), Math.max(2, hazard.r / 226 * w), 0, Math.PI * 2); c.stroke();
    c.globalAlpha = .09; c.fill(); c.restore();
  }
  const gate = g.contract.type === 'rescue-approach' && g.contract.status === 'active' && !g.finalRescueLocked ? g.contract.gates[g.contract.progress] : null;
  if (gate) { c.strokeStyle = '#ffb650'; c.lineWidth = 2; c.beginPath(); c.arc(X(gate.x), Z(gate.z), 5, 0, Math.PI * 2); c.stroke(); }
  const base = g.mission.base; c.strokeStyle = '#a5d7ff'; c.strokeRect(X(base.x) - 4, Z(base.z) - 4, 8, 8);
  if (forwardVessel && Number.isFinite(forwardVessel.x) && Number.isFinite(forwardVessel.z)) {
    const vx = X(forwardVessel.x), vz = Z(forwardVessel.z);
    c.strokeStyle = (g.cargo ?? 0) > 0 ? '#72ffcf' : '#64e6f8';
    c.lineWidth = 1.5;
    c.strokeRect(vx - 4, vz - 4, 8, 8);
    c.fillStyle = c.strokeStyle; c.font = 'bold 7px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('V', vx, vz);
  }
  if (g.farpPad) {
    const fx = X(g.farpPad.x), fz = Z(g.farpPad.z);
    c.strokeStyle = g.farpPad.captured ? '#72ffcf' : '#ffb668';
    c.lineWidth = 1.5; c.strokeRect(fx - 4, fz - 4, 8, 8);
    c.fillStyle = c.strokeStyle; c.font = 'bold 7px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('F', fx, fz);
  }
  for (const b of g.sensorBeacons ?? []) {
    const bx = X(b.x), bz = Z(b.z);
    c.fillStyle = b.hacked ? '#72ffcf' : '#79f6ff';
    c.beginPath(); c.moveTo(bx, bz - 3.2); c.lineTo(bx + 3.2, bz); c.lineTo(bx, bz + 3.2); c.lineTo(bx - 3.2, bz); c.closePath(); c.fill();
  }
  for (const sc of g.supplyCrates ?? []) {
    if (sc.collected) continue;
    c.fillStyle = '#ffd269'; c.fillRect(X(sc.x) - 2.2, Z(sc.z) - 2.2, 4.4, 4.4);
  }
  if (g.bonusSpotter?.status === 'waiting') {
    const sx = X(g.bonusSpotter.x), sz = Z(g.bonusSpotter.z);
    c.strokeStyle = '#ffd86b'; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(sx - 3.5, sz); c.lineTo(sx + 3.5, sz); c.moveTo(sx, sz - 3.5); c.lineTo(sx, sz + 3.5); c.stroke();
  }
  if (g.escortDefense?.active) {
    const edSite = g.rescues?.[g.escortDefense.siteIndex];
    if (edSite) {
      c.strokeStyle = '#ff8a4c'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(X(edSite.x), Z(edSite.z), 7.5 + (view.settings.reduceMotion ? 0 : Math.sin(view.time * 6) * 1.5), 0, Math.PI * 2); c.stroke();
    }
  }
  for (const d of g.destructibles ?? []) {
    if (d.dead) continue;
    const dx = X(d.x), dz = Z(d.z);
    if (d.kind === 'radar') {
      c.fillStyle = '#ff66d9'; c.beginPath(); c.moveTo(dx, dz - 3.5); c.lineTo(dx + 3.5, dz); c.lineTo(dx, dz + 3.5); c.lineTo(dx - 3.5, dz); c.closePath(); c.fill();
    } else {
      c.fillStyle = d.kind === 'cryo' ? '#9ffaff' : d.kind === 'capacitor' ? '#79f6ff' : '#ff9d4f';
      c.fillRect(dx - 2, dz - 2, 4, 4);
    }
  }
  for (const r of g.rescues) if (r.status === 'waiting') {
    const locked = g.isRescueLocked(r);
    c.fillStyle = locked ? '#ffc477' : '#b0f9d0';
    if (locked) {
      c.strokeStyle = '#ffc477'; c.lineWidth = 1.2; c.strokeRect(X(r.x) - 3, Z(r.z) - 4.5, 6, 4); c.fillRect(X(r.x) - 4, Z(r.z) - 1, 8, 6);
    } else {
      c.beginPath(); c.arc(X(r.x), Z(r.z), 3.1, 0, Math.PI * 2); c.fill();
    }
    if (r === g.target) {
      c.strokeStyle = locked ? '#ffc47788' : '#b0f9d055';
      c.beginPath(); c.arc(X(r.x), Z(r.z), 6 + (view.settings.reduceMotion ? 0 : Math.sin(view.time * 3)), 0, Math.PI * 2); c.stroke();
    }
  }
  for (const e of g.enemies) {
    if (e.dead) continue;
    const ex = X(e.x), ez = Z(e.z);
    if (e.type === 'sam') {
      c.fillStyle = '#ff5a5f'; c.beginPath(); c.moveTo(ex, ez - 3.4); c.lineTo(ex + 3.4, ez); c.lineTo(ex, ez + 3.4); c.lineTo(ex - 3.4, ez); c.closePath(); c.fill();
      if ((e.lockProgress ?? 0) > .25) { c.strokeStyle = '#ff5a5f99'; c.lineWidth = 1.2; c.beginPath(); c.arc(ex, ez, 6.5, 0, Math.PI * 2); c.stroke(); }
      continue;
    }
    if (e.type === 'dropship') {
      c.fillStyle = '#ff5f6d'; c.beginPath(); c.moveTo(ex, ez - 4.2); c.lineTo(ex + 4.2, ez); c.lineTo(ex, ez + 4.2); c.lineTo(ex - 4.2, ez); c.closePath(); c.fill();
      c.strokeStyle = '#ffd6a0'; c.lineWidth = 1; c.stroke(); continue;
    }
    if (e.type === 'jammer') {
      c.strokeStyle = '#c78dff55'; c.lineWidth = 1; c.beginPath(); c.arc(ex, ez, (e.jamRadius || 34) / 226 * w, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#c994ff'; c.beginPath(); c.moveTo(ex, ez - 3.6); c.lineTo(ex + 3.6, ez); c.lineTo(ex, ez + 3.6); c.lineTo(ex - 3.6, ez); c.closePath(); c.fill();
      if (e === g.target) { c.strokeStyle = '#c994ff'; c.beginPath(); c.arc(ex, ez, 7, 0, Math.PI * 2); c.stroke(); }
      continue;
    }
    if (e.type === 'flak') {
      c.fillStyle = '#ff7c4d'; c.fillRect(ex - 2.8, ez - 2.8, 5.6, 5.6); c.strokeStyle = '#ffd4a0'; c.lineWidth = 1; c.strokeRect(ex - 3.2, ez - 3.2, 6.4, 6.4);
      if (e === g.target) { c.strokeStyle = '#ff7c4d'; c.beginPath(); c.arc(ex, ez, 7, 0, Math.PI * 2); c.stroke(); }
      continue;
    }
    if (e.type === 'pylon') {
      const bRef = g.boss;
      if (bRef && !bRef.dead) { c.strokeStyle = '#76f8ff88'; c.lineWidth = 1; c.beginPath(); c.moveTo(ex, ez); c.lineTo(X(bRef.x), Z(bRef.z)); c.stroke(); }
      c.fillStyle = '#76f8ff'; c.beginPath(); c.moveTo(ex, ez - 3.6); c.lineTo(ex + 3.4, ez + 2.8); c.lineTo(ex - 3.4, ez + 2.8); c.closePath(); c.fill();
      continue;
    }
    if (e.seekerPod) {
      const pulse = view.settings.reduceMotion ? 0 : Math.sin(view.time * 8) * 1.2;
      c.strokeStyle = '#ff5a8aaa'; c.lineWidth = 1.1; c.beginPath(); c.arc(ex, ez, 5 + pulse, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#ff5a8a'; c.beginPath(); c.arc(ex, ez, 2.6, 0, Math.PI * 2); c.fill();
      continue;
    }
    c.fillStyle = e.type === 'boss' ? '#ffb782' : e.type === 'shield' ? '#96c9ff' : e.type === 'bomber' ? '#f0c579' : '#f68f72';
    c.beginPath(); c.arc(ex, ez, e.type === 'boss' ? 4 : 1.8, 0, Math.PI * 2); c.fill();
    if (e === g.target) { c.strokeStyle = '#ffb782'; c.beginPath(); c.arc(ex, ez, 7, 0, Math.PI * 2); c.stroke(); }
  }
  for (const l of g.searchlights ?? []) {
    const lx = X(l.x), lz = Z(l.z), rPx = l.range / 226 * w;
    c.save(); c.fillStyle = l.alert ? 'rgba(255,76,76,0.28)' : 'rgba(255,229,168,0.18)';
    c.beginPath(); c.moveTo(lx, lz); c.arc(lx, lz, rPx, l.angle - Math.PI / 2 - .34, l.angle - Math.PI / 2 + .34); c.closePath(); c.fill(); c.restore();
  }
  for (const s of g.shots) {
    if (!s.enemy || !s.sam || s.dead) continue;
    const sx = X(s.x), sz = Z(s.z);
    c.save(); c.translate(sx, sz); c.rotate(s.angle); c.fillStyle = '#ff5244';
    c.beginPath(); c.moveTo(0, -3.5); c.lineTo(2.2, 2.8); c.lineTo(-2.2, 2.8); c.closePath(); c.fill(); c.restore();
  }
  if (g.blackoutRadarDim) {
    c.fillStyle = 'rgba(8, 12, 22, 0.72)';
    c.fillRect(0, 0, w, h);
  }
  c.save(); c.translate(X(p.x), Z(p.z));
  if (p.downed) {
    c.strokeStyle = '#68ffba'; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(-4, 0); c.lineTo(4, 0); c.moveTo(0, -4); c.lineTo(0, 4); c.stroke();
    c.beginPath(); c.arc(0, 0, 6.5 + (view.settings.reduceMotion ? 0 : Math.sin(view.time * 7) * 1.4), 0, Math.PI * 2); c.stroke();
  } else {
    c.rotate(p.angle); c.fillStyle = (p.spotted ?? 0) > 0 ? '#ff7878' : '#ffffff';
    c.beginPath(); c.moveTo(0, -5); c.lineTo(-3.5, 4); c.lineTo(0, 2); c.lineTo(3.5, 4); c.closePath(); c.fill();
  }
  c.restore();
  if (g.coop?.enabled && g.coop.mode === 'dual' && g.player2) {
    const p2 = g.player2;
    const p2x = X(p2.x), p2z = Z(p2.z);
    c.save(); c.translate(p2x, p2z);
    if (p2.downed) {
      c.strokeStyle = '#68ffba'; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(-4, 0); c.lineTo(4, 0); c.moveTo(0, -4); c.lineTo(0, 4); c.stroke();
      c.beginPath(); c.arc(0, 0, 6.5 + (view.settings.reduceMotion ? 0 : Math.sin(view.time * 7) * 1.4), 0, Math.PI * 2); c.stroke();
    } else {
      c.rotate(p2.angle || 0); c.fillStyle = '#6ee8ff';
      c.beginPath(); c.moveTo(0, -5); c.lineTo(-3.5, 4); c.lineTo(0, 2); c.lineTo(3.5, 4); c.closePath(); c.fill();
    }
    c.restore();
  }
  if ((g.radarJammed ?? 0) > 0) {
    c.save();
    for (let band = 0; band < 5; band++) {
      const yPos = ((view.time * 95 + band * 23) % h);
      c.fillStyle = 'rgba(176,136,255,0.24)';
      c.fillRect(0, yPos, w, 3);
    }
    c.fillStyle = 'rgba(205,176,255,0.85)'; c.font = 'bold 9px monospace'; c.textAlign = 'center';
    c.fillText('JAMMED', w / 2, h / 2);
    c.restore();
  }
}
