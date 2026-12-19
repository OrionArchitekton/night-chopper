import { dist } from './config.js';
import { activeUrgentRescue } from './mission-overhaul.js';
import { getDownedReviveInfo, getBlockedHandoffHint } from './mission-expansion.js';

/** One useful next action, with urgent warnings left to their dedicated banner. */
export function flightGuide(game, { touch = false, enabled = true, warning = false } = {}) {
  if (!enabled || game?.state !== 'playing') return null;
  const rev = getDownedReviveInfo(game);
  if (rev) {
    const alt = rev.altDir ? ` · ${rev.altDir} ${rev.altDelta} m` : '';
    const text = rev.inRange
      ? `Hold steady over ${rev.downedCallsign} beacon (${rev.pct}% / 1.8 s).`
      : rev.horiz <= 13.5 && rev.altDir
        ? `${rev.altDir} ${rev.altDelta} m to match ${rev.downedCallsign} beacon (${Math.round(rev.downed.y ?? 18)} m).`
        : `Fly ${rev.horiz} m to ${rev.downedCallsign} beacon${alt} and hover 1.8 s.`;
    return {
      kind: 'rescue',
      icon: '+',
      title: `REVIVE ${rev.downedCallsign} · ${rev.pct > 0 ? rev.pct + '%' : rev.horiz + ' M'}`,
      text,
    };
  }
  if (warning) return null;
  const blocked = getBlockedHandoffHint(game);
  if (blocked) {
    return { kind: blocked.kind === 'locked' ? 'boss' : 'repair', icon: '+', title: blocked.title.toUpperCase(), text: blocked.detail };
  }
  const p = game.player, plane = game.aircraft === 'airplane';
  const baseDistance = dist(p, game.mission.base), nearBase = baseDistance < (plane ? 16 : 11);
  if (p.hp < p.maxHp * .32) {
    if (nearBase && !game.inBaseAltitudeRange()) return { kind: 'repair', icon: '+', title: 'DESCEND TO REPAIR', text: touch ? 'Hold DOWN above the blue base.' : 'Hold F above the blue base.' };
    return { kind: 'repair', icon: '+', title: nearBase ? 'REPAIRING AT BASE' : 'HULL LOW · FIND THE BLUE H', text: nearBase ? (plane ? 'Make another supply pass if you need more hull.' : 'Hover here to repair and reload.') : (plane ? 'Fly over the blue base to repair and reload.' : 'Hover above the blue base to repair and reload.') };
  }
  if ((p.icing ?? 0) >= 0.65) {
    return { kind: 'repair', icon: '+', title: 'WING ICING · THAW OR COOLANT [V]', text: touch ? 'Drop below 17 m or tap COOLANT to purge ice.' : 'Drop below 17 m or press V to purge ice.' };
  }
  if (game.enemies?.some(e => !e.dead && e.seekerPod && dist(p, e) < 42)) {
    return { kind: 'boss', icon: '◇', title: 'SEEKER POD CLOSING · EVADE [SHIFT]', text: touch ? 'Tap BOOST or FLARE as interceptors close in!' : 'Barrel-roll EVADE [Space/Shift] or FLARE [X] to shake pursuers.' };
  }
  if (game.hotExtractionActive) {
    return { kind: 'rescue', icon: '↗', title: 'HOT EXTRACTION · ' + Math.ceil(game.hotExtractionTimer) + 's', text: plane ? 'Bank fast for the blue H at 22 m or lower!' : 'Sprint back to the blue H at 22 m or lower!' };
  }
  if (game.cabinFull && game.totalRescues > game.rescuedCount) {
    return { kind: 'repair', icon: '+', title: `CABIN FULL (${game.cargo}/${game.cabinCapacity}) · RETURN TO BASE`, text: plane ? 'Pass over the blue H to offload and repair.' : 'Hover at the blue H to offload squad (+150/extra).' };
  }
  const hotFirebreak = (game.firebreakStates || []).find(fb => !fb.resolved && fb.timer < 30 && game.time > (fb.cooledUntil || 0));
  if (hotFirebreak) {
    return { kind: 'rescue', icon: '↗', title: `FIREBREAK R${String(hotFirebreak.siteIndex + 1).padStart(2, '0')} · ${Math.ceil(hotFirebreak.timer)}s`, text: touch ? 'Fly near the lookout and tap COOLANT or winch the crew!' : 'Fly near the lookout and press [V] Coolant or winch the crew!' };
  }
  const urgent = activeUrgentRescue(game);
  if (urgent && !game.isRescueLocked?.(urgent)) {
    return { kind: 'rescue', icon: '↗', title: `GOLDEN HOUR · RESCUE ${String(urgent.index + 1).padStart(2, '0')} (${Math.ceil(urgent.urgentUntil - game.time)}s)`, text: 'Sprint for the flashing survivor before the deadline (+300 & +1 rocket).' };
  }
  if (game.contract?.type === 'critical-evacuation' && game.contract.status === 'active' && game.contract.progress === 1) {
    return { kind: 'repair', icon: '+', title: 'RETURN TO BASE', text: plane ? 'Fly through the blue H at 22 m or lower.' : 'Hover over the blue H at 22 m or lower.' };
  }
  const aws = game.altWeatherShift;
  if (aws?.mode === 'active' && aws.hazard === 'high_lightning' && p.y > 22) {
    return { kind: 'boss', icon: '◇', title: `UPPER-AIR LIGHTNING · DROP BELOW 22 M (${Math.ceil(aws.remaining)}s)`, text: 'High altitude drains shield energy and triggers lightning strikes.' };
  }
  if (aws?.mode === 'active' && aws.hazard === 'low_haze' && p.y < 18) {
    return { kind: 'boss', icon: '◇', title: `THERMAL HAZE · CLIMB ABOVE 18 M (${Math.ceil(aws.remaining)}s)`, text: 'Dense ground haze drains boost energy - climb cleanly above 18 m!' };
  }
  const ed = game.escortDefense;
  if (ed?.active) {
    const escortTarget = game.rescues?.[ed.siteIndex];
    return { kind: 'boss', icon: '◇', title: `DEFEND R${String((ed.siteIndex ?? 0) + 1).padStart(2, '0')} TRANSPORT · ${Math.ceil(ed.remaining)}s`, text: escortTarget ? `Intercept raiders near the moving ${escortTarget.platform?.type || 'transport'} (${Math.round(ed.hp)} HP).` : 'Intercept enemy raiders targeting the transport!' };
  }
  const sm = game.slingMission;
  if (sm?.active && sm.carrying && !sm.completed) {
    return { kind: 'rescue', icon: '↗', title: `SLING POD LOADED · FLY TO R${String(sm.targetSiteIndex + 1).padStart(2, '0')}`, text: 'Deliver the supply pod over the target LZ to unlock it and earn +400.' };
  }
  if (game.bonusSpotter?.status === 'waiting') {
    const remSpotter = Math.max(1, Math.ceil((game.bonusSpotter.urgentUntil ?? 0) - game.time));
    return { kind: 'rescue', icon: '↗', title: `DOWNED SPOTTER · ${remSpotter}s`, text: 'Rescue the gold-beacon spotter (+600) to pre-strip Boss Phase 1 shield pylons!' };
  }
  if (game.boss && game.enemies?.some(e => !e.dead && e.type === 'pylon' && e.bossId === game.boss.id)) {
    return { kind: 'boss', icon: '◇', title: 'SHATTER RELAY PYLONS FIRST', text: 'Linked pylons halve boss hull damage. Break both cyan crystals!' };
  }
  const coopCue = game.coopEngine?.getCoopFlightGuideCue?.(game);
  if (coopCue) return coopCue;
  if (game.finalRescueLocked && game.boss) {
    return { kind: 'boss', icon: '◇', title: 'BOSS FIRST · FINAL RESCUE LOCKED', text: touch ? 'Use ROCKET. Tap SHIELD when a volley closes in.' : 'E launches rockets. Q shields incoming volleys.' };
  }
  if (game.bossDefeated && game.totalRescues - game.rescuedCount === 1) {
    return { kind: 'rescue', icon: '✓', title: 'LAST SURVIVOR · UNLOCKED', text: plane ? 'Fly through the green ring to finish this level.' : 'Hold steady over the green ring to bring everyone home.' };
  }
  if (game.hoverTarget) return null;
  if (p.rockets === 0 && game.boss && baseDistance > 16) {
    return { kind: 'repair', icon: '+', title: 'ROCKETS EMPTY', text: 'The blue base repairs your hull and reloads rockets.' };
  }
  const target = game.target;
  if (target?.platform && dist(p, target) < 25 && !game.isRescueLocked?.(target)) {
    return { kind: 'rescue', icon: '◎', title: 'MOVING RESCUE', text: plane ? 'Line up with the ring. A centered pass earns a bonus.' : (touch ? 'Let go of the stick. Match the deck and lower the winch.' : 'Release movement. Match the deck and lower the winch.') };
  }
  if (game.time < 13) {
    return { kind: 'controls', icon: '↗', title: plane ? 'BANK · LINE UP · RESCUE' : 'FLY · HOVER · RESCUE', text: touch ? (plane ? 'Stick left/right to bank. Up/down changes speed. Hold FIRE.' : 'Left stick flies. Let go over green rings. Hold FIRE to fight.') : (plane ? 'A / D bank. W / S change speed. Space assists your fire.' : 'WASD flies. Let go over green rings. Space assists your fire.') };
  }
  return null;
}
