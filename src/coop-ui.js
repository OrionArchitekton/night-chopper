import { MISSIONS, PILOTS } from './config.js';

const CAMPAIGN_RESCUES = MISSIONS.reduce((total, mission) => total + (mission.evacueeTotal ?? mission.sites.length), 0);

export function buildFlightSchoolHtml({
  plane = false,
  coopMode = 'solo',
  p1Pilot = 'niko',
  p2Pilot = 'kyrie',
  coopAutoFire = true,
  touch = false,
} = {}) {
  const p1 = PILOTS[p1Pilot] || PILOTS.niko;
  const p2 = PILOTS[p2Pilot] || PILOTS.kyrie;
  const isCoop = coopMode === 'dual' || coopMode === 'gunner';
  const isGunner = coopMode === 'gunner';
  const keyboard = plane
    ? [
        ['A / D' + (isCoop ? '' : ' · ← / →'), 'Bank left or right'],
        ['W / S' + (isCoop ? '' : ' · ↑ / ↓'), 'Speed up or slow down'],
        ['MOUSE + CLICK', 'Fire in the forward arc'],
        ['SPACE', 'Assisted fire at a drone ahead'],
      ]
    : [
        [isCoop ? 'W A S D' : 'WASD / ARROWS', 'Fly in any direction'],
        ['RELEASE MOVEMENT', 'Match the rescue and lower the winch'],
        ['MOUSE + CLICK', 'Aim and hold to fire'],
        ['SPACE', 'Assisted fire at a nearby drone'],
      ];
  keyboard.push(
    ['R / F', 'Climb / descend. Release to level out.'],
    ['E / RIGHT CLICK', 'Launch a guided rocket'],
    ['SHIFT', 'Boost (tap near shots to Evade)'],
    ['Q', 'Shield for 3 seconds'],
    ['X', 'Countermeasure flares (decoy incoming fire)'],
    ['V', 'Coolant purge (cool heat bursts & boost winch)'],
    ['G', 'Command active wingmate strike or drop'],
    ['B', 'Cycle wingmate doctrine (Escort / Breaker / Pathfinder)'],
    ['N', 'Toggle Thermal / Night-Vision visor'],
    ['C', 'Cycle camera view'],
    ['ESC / P', 'Pause the flight'],
    ['M', 'Toggle sound']
  );

  const p2Rows = isGunner
    ? [
        ['↑ ↓ ← → / PAD 2', `${p2.name} (${p2.callsign}) aims the 360 chin turret`],
        ['ENTER / / / NUM0', 'Fire turret cannon' + (coopAutoFire ? ' (Auto-Fire ON)' : '')],
        ['. / R-SHIFT / NUM1', 'Fire shared rocket'],
        ['\' / NUM3', 'Deploy shared countermeasure flares'],
      ]
    : [
        ['↑ ↓ ← → / PAD 2', `${p2.name} (${p2.callsign}) flies in any direction`],
        ['] / [ (PGUP / PGDN)', 'P2 climb / descend'],
        ['ENTER / / / NUM0', 'P2 fire cannon' + (coopAutoFire ? ' (Auto-Fire ON)' : '')],
        ['. / R-SHIFT / NUM1', 'P2 rocket (or spend full Twin Salvo)'],
        [', / NUM2', 'P2 shield (or Wingman High-Five when close)'],
        ['\' / NUM3', 'P2 countermeasure flares'],
        ['; / \\ / NUM+', 'P2 boost'],
      ];

  const touchItems = plane
    ? [
        ['LEFT / RIGHT', 'Bank with the left stick'],
        ['STICK UP / DOWN', 'Change speed with the left stick'],
      ]
    : [
        ['LEFT STICK', 'Fly in any direction'],
        ['LET GO', 'Match a rescue and lower the winch'],
      ];
  touchItems.push(
    ['▲ UP / ▼ DOWN', 'Hold to climb or descend. Release to level out.'],
    ['HOLD FIRE', plane ? 'Assisted shots in front of your plane' : 'Assisted shots toward nearby drones'],
    ['TAP ROCKET', 'Launch a guided rocket'],
    ['HOLD BOOST', 'Speed up; recharges when released'],
    ['TAP SHIELD', '3 seconds of protection'],
    ['TAP FLARE', 'Decoy incoming missiles and break spotlight lock'],
    ['TAP COOLANT', 'Purge icing/heat stress and boost winch speed'],
    ['TAP RELAY', 'Command active wingmate strike or supply drop'],
    ['Ⅱ BUTTON', 'Pause and open settings']
  );

  const rows = (items) => items.map(([key, label]) => `<div><kbd>${key}</kbd><span>${label}</span></div>`).join('');
  const coopSection = isCoop
    ? `<section class="boss-school coop-school" aria-label="Two-player controls"><span>${isGunner ? '2P PILOT + GUNNER' : '2P DUAL WINGMAN CO-OP'} · ${p1.name.toUpperCase()} (${p1.callsign}) + ${p2.name.toUpperCase()} (${p2.callsign})</span><strong>Fly close for Wingman Link &amp; Twin Salvo.</strong><div class="manual-grid">${rows(p2Rows)}</div><p>${touch ? 'On touch screens, connect a keyboard or Bluetooth controller for Player 2 before launching 2P flight.' : 'Stay within 16.5 m for 4 seconds to charge Twin Salvo, then either pilot taps Rocket (E or . / Right Shift) for a 4-rocket barrage. Hover over a downed partner beacon for 1.8 s to revive!'}</p></section>`
    : '';

  return (
    coopSection +
    '<div class="manual-grid keyboard-specific">' + rows(keyboard) + '</div>' +
    '<div class="manual-grid touch-specific">' + rows(touchItems) + '</div>' +
    '<p class="caption-note keyboard-specific">Controller: Left Stick flies · Right Stick aims · RB / D-Pad Up climb · LB / D-Pad Down descend · RT/A fire · LT/X rocket salvo · B shield · Y flare · R3 coolant · D-Pad Right wingmate relay · D-Pad Left / View doctrine (hold View visor, View+Y camera) · L3 boost · Menu pause.</p>' +
    '<p class="perfect-tip"><strong>✦ PERFECT RESCUE · +250</strong><span>' +
    (plane
      ? 'Avoid hits and fly through the center of a moving skyhook ring.'
      : 'Stay centered above a moving deck. Finish the winch without taking a hit.') +
    '</span></p>' +
    '<section class="patrol-school" aria-label="Enemy patrol guide"><h3>Know your patrols</h3><div class="patrol-guide"><article data-role="chaser"><span>KEEP MOVING</span><strong>Chaser &amp; Jammer</strong><p>Jammers scramble radar and harden nearby foes: drop them early.</p></article><article data-role="escort"><span>FLY AROUND IT</span><strong>Shield &amp; Flak AA</strong><p>Flak shells punish altitude &gt;24 m. Fly low under cover.</p></article><article data-role="bomber"><span>LEAVE THE RING</span><strong>Bomber &amp; Pylons</strong><p>Clear orange rings before blast. Break boss Relay Pylons first!</p></article></div></section>' +
    '<section class="boss-school"><span>CABIN CAPACITY &amp; BOSS PHASES</span><strong>Bring squads home. Break the boss relays.</strong><p>Your cabin holds 4-6 survivors at once: offload at the blue H to repair hull. Named bosses deploy Shield Relay Pylons at 60% and 30% HP; shatter the cyan crystals, then ' +
    (plane ? 'fly through the final ring' : 'lower the winch') +
    ' to finish.</p></section>' +
    '<div class="flight-record"><span>CHASE YOUR PERSONAL BEST</span><strong>Gold: under 3:10 and less than 45 damage.</strong><small>Silver: less than 160 damage. Every completed rescue mission earns wings. Your best time, score, and medal stay on the map card.</small></div>' +
    '<p class="manual-note"><strong>' + MISSIONS.length + ' maps. ' + CAMPAIGN_RESCUES + ' people to save.</strong> Snow, rain, fire and ash make each route different. Leave marked hazard rings before the warning ends. Boss defeated + everyone rescued = level complete.<br><br>Choose an upgrade between levels. After level ' + MISSIONS.length + ', the campaign ends until you choose to replay. ' +
    (plane ? 'Fly over the blue base to repair and reload.' : 'Hover above the blue H to repair and reload.') +
    '<br><br>Continue returns you to your current level with saved upgrades. It starts that mission fresh. Back up or restore progress in Settings.</p>'
  );
}
