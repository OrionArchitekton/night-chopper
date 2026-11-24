// Geometry is in CSS pixels for both renderers. Protect the animated person's
// actual position, plus the deck and cable while a helicopter lift is underway.
const gap = 8;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function bounds(points, pad) {
  return {
    left: Math.min(...points.map(p => p.x)) - pad, right: Math.max(...points.map(p => p.x)) + pad,
    top: Math.min(...points.map(p => p.y)) - pad, bottom: Math.max(...points.map(p => p.y)) + pad
  };
}

export function placeRescueLabel(anchor, cue, width, height, area, obstacles, lifting = false) {
  if (width > area.right - area.left || height > area.bottom - area.top) return null;
  const x = clamp(anchor.x - width / 2, area.left, area.right - width);
  const y = clamp(anchor.y - height / 2, area.top, area.bottom - height);
  const above = [x, cue.top - height - gap], below = [x, cue.bottom + gap];
  const right = [cue.right + gap, y], left = [cue.left - width - gap, y];
  // The aircraft is immediately above its passenger during a lift.
  const candidates = lifting ? [right, left, above, below] : [above, right, left, below];
  for (const [left, top] of candidates) {
    const box = {left, top, right: left + width, bottom: top + height};
    if (left < area.left || top < area.top || box.right > area.right || box.bottom > area.bottom) continue;
    if (obstacles.some(other => intersects(box, other))) continue;
    return box;
  }
  return null;
}

function marker(view, rescue, index, scanning, hover) {
  const game = view.game, home = rescue === game.mission.base;
  const y = scanning ? game.contract.height + 2 : !home && game.aircraft === 'airplane'
    ? game.pickupAltitude(rescue) + 11 : (rescue.y || 1) + 4;
  const point = view.project(rescue.x, y, rescue.z);
  if (home) return {anchor: point, cue: bounds([point], 3)};
  const person = view.rescueModels[index].person, body = person.position;
  const height = person === view.deckCrew ? 1.95*person.scale.y : 1.65;
  const head = view.project(body.x, body.y + height, body.z);
  const lifting = game.aircraft === 'helicopter' && rescue.progress > 0;
  const anchor = lifting ? head : point;
  const points = [anchor, head, point];
  if(person === view.deckCrew) points.push(view.project(body.x,body.y,body.z));
  if (game.aircraft === 'helicopter' && !scanning) {
    points.push(view.project(rescue.x, rescue.y + 6.5, rescue.z)); // locator diamond
  }
  if (lifting) {
    // The four corners enclose the projected 6.5 m winch arc at every chase angle.
    for (const dx of [-6.5, 6.5]) for (const dz of [-6.5, 6.5]) {
      points.push(view.project(rescue.x + dx, rescue.y + .45, rescue.z + dz));
    }
    if (rescue === hover) {
      const p = game.player;
      points.push(view.project(p.x, p.y - .7, p.z));
    }
  }
  return {anchor, cue: bounds(points.filter(p => p.visible), 6), lifting};
}

function labelSize(label, viewportWidth) {
  // Font and padding change at the mobile breakpoint. Text/class changes
  // explicitly invalidate this cache before we measure the new label.
  if (label._measureWidth !== viewportWidth) {
    label.hidden = false;
    label._measure = [label.offsetWidth, label.offsetHeight];
    label._measureWidth = label._measure[0] > 0 ? viewportWidth : null;
  }
  return label._measure;
}

export function positionRescueLabels(view, signal, bossClearance) {
  const g = view.game, target = g.target, hover = g.hoverTarget;
  const area = {left: 8, right: view.width - 8, top: Math.max(126, bossClearance), bottom: view.height - 166};
  const markers = [], obstacles = [];
  for (const id of ['rescue-progress', 'flight-warning']) {
    const panel = document.getElementById(id);
    if (panel && !panel.hidden) obstacles.push(panel.getBoundingClientRect());
  }
  view.labels.forEach((label, i) => {
    const home = label.dataset?.label === 'home' || i === g.rescues.length, rescue = home ? g.mission.base : g.rescues[i];
    if (!home && (!rescue || rescue.status !== 'waiting')) { label.hidden = true; return; }
    const scanning = signal?.siteIndex === i;
    const {anchor, cue, lifting} = marker(view, rescue, i, scanning, hover);
    if (!anchor.visible || anchor.x < 0 || anchor.x > view.width || anchor.y < area.top || anchor.y > area.bottom) {
      label.hidden = true;
      // A partially visible cue stays protected when its anchor has crossed an edge.
      if (intersects(cue, area)) obstacles.push(cue);
      return;
    }
    const lock = !home ? g.getRescueLock?.(rescue) : null;
    const locked = Boolean(lock) || (!home && g.isRescueLocked(rescue));
    const lockLabel = lock?.label || 'LOCKED · DEFEAT BOSS';
    const direction = !home && view.rescueModels[i].vehicle?.userData.travelDirection;
    const mode = [g.aircraft, rescue.platform?.type, direction, locked, lockLabel, scanning].join('/');
    if (!home && label.dataset.mode !== mode) {
      label.dataset.mode = mode;
      label.classList.toggle('rescue-locked', locked);
      const plane = g.aircraft === 'airplane', number = String(i + 1).padStart(2, '0');
      label.innerHTML = scanning && !locked ? `<b>⌁</b> SIGNAL ${signal.number} · ${signal.height} M`
        : locked ? `<b>▣</b> ${lockLabel.toUpperCase()}`
        : `<b>${plane ? '◎' : '＋'}</b> ${plane ? 'SKYHOOK' : 'RESCUE'} ${number}${rescue.platform ? ' · ' + rescue.platform.type.toUpperCase() : ''}${direction ? ' ' + direction : ''}`;
      label._measureWidth = null;
    }
    const priority = rescue === hover ? 0 : rescue.progress > 0 ? 1 : rescue === target ? 2 : 3;
    markers.push({label, anchor, cue, lifting, size: labelSize(label, view.width), priority});
    obstacles.push(cue);
  });
  markers.sort((a, b) => a.priority - b.priority);
  for (const {label, anchor, cue, lifting, size} of markers) {
    const box = placeRescueLabel(anchor, cue, ...size, area, obstacles, lifting);
    label.hidden = !box;
    if (!box) continue;
    obstacles.push({...box, left: box.left - 3, right: box.right + 3, top: box.top - 3, bottom: box.bottom + 3});
    label.style.transform = `translate(${box.left}px,${box.top}px)`;
    // Aim the short tick at its own projected survivor, including labels
    // flipped beside a lift or shifted inward at the viewport edge.
    const x = clamp(anchor.x, box.left, box.right), y = clamp(anchor.y, box.top, box.bottom);
    label.style.setProperty('--tick-x', (x - box.left) + 'px');
    label.style.setProperty('--tick-y', (y - box.top) + 'px');
    label.style.setProperty('--tick-angle', Math.atan2(anchor.y - y, anchor.x - x) + 'rad');
  }
}
