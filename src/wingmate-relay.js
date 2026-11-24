import { PILOTS, clamp, dist } from './config.js';

const FORMATION_SECONDS = 1.6;
const DEPART_SECONDS = 2.4;
const MEETING_RADIUS = 12;
const RELAY_RADIUS = 14;
const PREFERRED_VEHICLE_BY_STAGE = { 1: 'train', 6: 'boat' };

export function createWingmateRelay(mission, playerPilot, aircraft) {
  const sites = mission?.shelterGroups || mission?.sites || [];
  if (!sites.length) return null;
  const preferred = PREFERRED_VEHICLE_BY_STAGE[mission.index];
  let siteIndex = preferred ? sites.findIndex(site => site.platform?.type === preferred) : -1;
  if (siteIndex < 0) siteIndex = sites.findIndex(site => site.platform);
  if (siteIndex < 0) siteIndex = 0;
  const targetSite = sites[siteIndex];
  const vehicle = targetSite?.platform?.type || 'shelter';
  const pilot = playerPilot === 'niko' ? 'kyrie' : 'niko';
  const name = PILOTS[pilot].name;
  const callsign = PILOTS[pilot].callsign;
  const color = pilot === 'kyrie' ? 'blue' : 'amber';
  const rendezvous = { x: mission.base.x + 4, y: 20, z: mission.base.z - 26 };
  const targetLabel = vehicle === 'shelter' ? 'rescue zone' : `the ${vehicle}`;
  return {
    pilot, aircraft, vehicle, siteIndex, rendezvous,
    briefing: `Fly through the ${color} arrows ahead of base to meet ${name} in ${callsign}. Follow them to ${targetLabel}, or rendezvous mid-air to relay survivors.`,
    cue: `${callsign}: Follow me to ${targetLabel}!`,
    phase: 'rendezvous', elapsed: 0, cooldown: 0, totalRelayed: 0,
    relayRadius: RELAY_RADIUS, supportsMidAirRelay: true,
    pose: { x: rendezvous.x + 6, y: rendezvous.y, z: rendezvous.z, angle: 0, bank: 0 },
    marker: null
  };
}

function enter(relay, phase) {
  relay.phase = phase;
  relay.elapsed = 0;
}

// The visual banks into the turn as it closes on its station. The aircraft
// steers independently of the survivor and never joins the collision/pickup list.
function flyTo(pose, x, y, z, speed, dt) {
  const dx = x - pose.x, dz = z - pose.z;
  const distance = Math.hypot(dx, dz);
  const step = distance > .001 ? Math.min(1, speed * dt / distance) : 0;
  pose.x += dx * step;
  pose.z += dz * step;
  pose.y += clamp(y - pose.y, -10 * dt, 10 * dt);
  const desired = distance > .1 ? Math.atan2(dx, -dz) : pose.angle;
  const turn = Math.atan2(Math.sin(desired - pose.angle), Math.cos(desired - pose.angle));
  pose.angle += turn * (1 - Math.exp(-5 * dt));
  pose.bank += (clamp(turn * .7, -.52, .52) - pose.bank) * (1 - Math.exp(-6 * dt));
}

function holdPattern(relay, center, radius, altitude, speed, dt) {
  const angle = relay.elapsed * speed / radius;
  flyTo(relay.pose, center.x + Math.cos(angle) * radius, altitude,
    center.z - Math.sin(angle) * radius, speed + 12, dt);
}

/** Advance from the same clock as the player, after stock moving sites and pickups. */
export function updateWingmateRelay(relay, game, dt) {
  if (!relay || !relay.pose || game.state === 'paused' || game.state === 'briefing') return;
  relay.cooldown = Math.max(0, (relay.cooldown ?? 0) - dt);
  const site = game.rescues?.[relay.siteIndex];
  if (!site) return;
  const pose = relay.pose;
  relay.elapsed += dt;
  if (relay.phase === 'skipped' || (relay.phase === 'rendezvous' && site.status !== 'waiting')) {
    enter(relay, 'skipped');
    relay.pose = relay.marker = null;
    return;
  }
  if (site.status !== 'waiting' && relay.phase !== 'depart') {
    enter(relay, 'depart');
    relay.marker = null;
  }
  if (relay.phase === 'depart') {
    pose.angle += dt * .95;
    pose.x += Math.sin(pose.angle) * 31 * dt;
    pose.z -= Math.cos(pose.angle) * 31 * dt;
    pose.y += 9 * dt;
    pose.bank += (.5 - pose.bank) * (1 - Math.exp(-5 * dt));
    if (relay.elapsed >= DEPART_SECONDS) {
      enter(relay, 'done');
      relay.pose = null;
    }
    return;
  }
  if (game.isRescueLocked(site)) {
    // Give Downpour or Crosswind the approach. Resume leading after the
    // stock lock releases; a pilot who never joined can still meet at base.
    if (relay.phase !== 'rendezvous' && relay.phase !== 'hold') enter(relay, 'hold');
    relay.marker = null;
    holdPattern(relay, relay.rendezvous, 6, relay.rendezvous.y, 7, dt);
    return;
  }
  if (relay.phase === 'rendezvous') {
    holdPattern(relay, relay.rendezvous, 6, relay.rendezvous.y, 7, dt);
    if (dist(game.player, relay.rendezvous) <= MEETING_RADIUS) {
      enter(relay, 'formation');
      return relay.cue;
    }
    return;
  }
  if (relay.phase === 'formation') {
    const player = game.player;
    const angle = Math.hypot(player.vx, player.vz) > 2 ? Math.atan2(player.vx, -player.vz) : player.angle;
    const side = Math.cos(angle), ahead = Math.sin(angle);
    flyTo(pose, player.x + 7 * side + 8 * ahead, Math.max(19, player.y + 2),
      player.z + 7 * ahead - 8 * side, 52, dt);
    if (relay.elapsed >= FORMATION_SECONDS) enter(relay, 'guide');
    return;
  }
  if (relay.phase === 'hold') enter(relay, 'guide');
  relay.marker ??= {};
  relay.marker.x = site.x;
  relay.marker.y = site.y;
  relay.marker.z = site.z;
  const doctrine = game.wingmateDoctrine || 'escort';
  relay.illuminating = doctrine === 'pathfinder' && (relay.phase === 'guide' || relay.phase === 'mark');
  // Join an orbit beside the moving deck, leaving the pickup corridor clear.
  if (relay.phase === 'guide') {
    const offset = doctrine === 'escort' ? 8 : 10;
    flyTo(pose, site.x + offset, Math.max(21, site.y + 12), site.z, 43, dt);
    if (Math.hypot(pose.x - site.x - offset, pose.z - site.z) < 2) enter(relay, 'mark');
  } else {
    const guardPlayer = doctrine === 'escort' && (game.hoverTarget || (game.samLock ?? 0) > 0.25);
    const center = guardPlayer ? game.player : site;
    const radius = doctrine === 'escort' ? 8 : 10;
    const alt = guardPlayer ? Math.max(19, game.player.y + 3) : Math.max(21, site.y + 12);
    holdPattern(relay, center, radius, alt, 14, dt);
  }
}
