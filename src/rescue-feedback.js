import { dist } from './config.js';
import { activeUrgentRescue } from './mission-overhaul.js';

// A completion cue follows the simulation clock, so a pause cannot consume it.
export function pickupNotice(game, event) {
  const contract = game.contract;
  const passenger = contract?.type === 'critical-evacuation' && contract.status === 'active' &&
    event.siteIndex === contract.siteIndex ? contract.passenger : null;
  return { until: game.time + 1.75, perfect: event.perfect, urgent: Boolean(event.urgent), count: game.rescuedCount, passenger };
}

export function rescueCue(game, pickup, touch, waypoint = game.target) {
  if (game.state !== 'playing') return null;
  const { player, rescueRadius, mission } = game;
  const plane = game.aircraft === 'airplane';
  const waiting = game.rescues.filter(r => r.status === 'waiting');
  const nearby = waiting.find(r => dist(player, r) < rescueRadius + 5);
  if (nearby && game.isRescueLocked(nearby)) {
    const lock = game.getRescueLock?.(nearby);
    return { kind: 'locked', title: 'Ring locked', detail: lock?.label || ('Defeat ' + game.bossName) };
  }
  if (nearby && game.cabinFull) {
    return { kind: 'locked', title: `Cabin full (${game.cargo}/${game.cabinCapacity})`, detail: 'Return to the blue H to offload squad' };
  }
  if (pickup && game.time < pickup.until) {
    if (pickup.passenger) {
      return {kind: 'aboard', title: pickup.passenger + ' aboard', detail: 'Return to the blue H', readout: pickup.count + '/' + game.totalRescues};
    }
    const title = plane ? 'Skyhook caught!' : 'Crew aboard!';
    const detail = pickup.perfect ? 'Perfect moving pickup · +250 bonus' : pickup.urgent ? 'Priority pickup · +300 bonus' : (plane ? 'Survivor aboard' : 'Winch complete');
    return { kind: 'aboard', title, detail, readout: pickup.count + '/' + game.totalRescues };
  }

  const returning = (game.hotExtractionActive || game.cabinFull || (game.contract?.type === 'critical-evacuation' && game.contract.status === 'active')) && waypoint === mission.base;
  const next = returning ? waypoint : nearby || waypoint;
  if (next?.status === 'waiting' && !game.isRescueLocked(next) && dist(player, next) < 36) {
    const { min, max } = game.rescueAltitudeRange(next);
    if (player.y < min || player.y > max) {
      const climb = player.y < min;
      const control = touch ? (climb ? 'UP' : 'DOWN') : (climb ? 'R' : 'F');
      return {
        kind: 'approach',
        title: (climb ? 'Climb' : 'Descend') + ' for the ' + (plane ? 'skyhook' : 'winch'),
        detail: 'Hold ' + control + ' to reach ' + Math.ceil(min) + '–' + Math.floor(max) + ' m'
      };
    }
  }
  const hover = game.hoverTarget;
  if (hover) {
    const relativeSpeed = Math.hypot(player.vx - hover.vx, player.vz - hover.vz);
    if (relativeSpeed < 8 && hover.progress > 0) {
      return { kind: 'lifting', title: 'Hold steady', detail: hover.platform ? 'Winch lifting from the ' + hover.platform.type : 'Winch lifting the survivor', value: hover.progress };
    }
    const detail = hover.platform ? 'Match the ' + hover.platform.type : touch ? 'Release the stick over the ring' : 'Release movement over the ring';
    return hover.progress > 0
      ? { kind: 'interrupted', title: 'Winch slipping', detail, value: hover.progress }
      : { kind: 'approach', title: 'Slow to a hover', detail };
  }
  const slipping = waiting.find(r => r.progress > 0);
  if (slipping) {
    return { kind: 'interrupted', title: 'Winch slipping', detail: 'Fly back over the ring', value: slipping.progress };
  }
  if (nearby) {
    const activeUrgent = activeUrgentRescue(game);
    const urgent = nearby.urgentUntil > 0 && game.time <= nearby.urgentUntil;
    const rem = urgent ? Math.max(1, Math.ceil(nearby.urgentUntil - game.time)) : (activeUrgent === nearby ? Math.max(1, Math.ceil(nearby.urgentUntil - game.time)) : 0);
    return plane
      ? { kind: 'approach', title: urgent ? `Priority skyhook (${rem}s)` : 'Line up the skyhook', detail: urgent ? '+300 bonus + rocket refill' : 'Fly through the green ring' }
      : { kind: 'approach', title: urgent ? `Priority winch (${rem}s)` : 'Line up the winch', detail: urgent ? '+300 bonus + rocket refill' : 'Hover inside the green ring' };
  }
  if (dist(player, mission.base) < (plane ? 12 : 9)) {
    if (!game.inBaseAltitudeRange()) return { kind: 'base', title: 'Above supply height', detail: touch ? 'Hold DOWN to reach the blue base' : 'Hold F to reach the blue base' };
    if (game.hotExtractionActive) return { kind: 'base', title: 'Extraction landing', detail: plane ? 'Pass through the blue H' : 'Touch down over the blue H', value: game.baseProgress || 0.25 };
    if (game.cargo && !plane) return { kind: 'base', title: 'Crew disembarking', detail: game.cabinFull ? `Offloading ${game.cargo} survivors + hull repair` : returning ? 'Hold steady for ' + game.contract.passenger : 'Optional base stop', value: game.baseProgress };
    if (game.cargo && plane) return { kind: 'base', title: 'Crew offloaded', detail: `Delivered ${game.cargo} crew · hull repaired`, value: 1 };
    if (game.time > 5) return { kind: 'base', title: 'Repairing and rearming', detail: plane ? 'Supply pass' : 'Home base', value: player.hp / player.maxHp };
  }
  if (game.hotExtractionActive) {
    return { kind: 'base', title: 'Hot extraction', detail: 'Fly fast to the blue H', readout: Math.ceil(game.hotExtractionTimer) + 's' };
  }
  return null;
}
