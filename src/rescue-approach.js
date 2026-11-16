import { CONTRACT_REWARD } from './rescue-contract.js';

// Gate positions are world metres. Each approach ends at an existing passenger.
function gate(label, x, y, z) {
  return { type: 'approach-gate', label, x, y, z };
}

const approaches = {
  harbor: ['Quayside circuit', 2, gate('Dock apron', -36, 31, 38), gate('Freight tracks', 4, 21, 7)],
  canal: ['Rail intercept', 2, gate('Canal bank', -38, 24, 40), gate('Rail crossing', -15, 38, -12)],
  islands: ['Night harbor return', 5, gate('Carrier departure', -49, 35, 28), gate('Harbor lights', -20, 23, 49)],
  canyon: ['Copper ridge descent', 3, gate('Ridge shoulder', -46, 43, 26), gate('Settlement approach', -30, 28, -24)],
  snow: ['Research line', 2, gate('Research approach', -48, 36, 29), gate('Rail approach', -20, 24, 38)],
  citadel: ['Gatehouse circuit', 1, gate('Radial avenue', -45, 28, 48), gate('Gatehouse crest', -37, 43, 4)],
  rain: ['Spillway intercept', 9, gate('West bank', -69, 23, 29), gate('Pump station turn', -48, 34, -6)],
  wildfire: ['East road intercept', 10, gate('Valley shoulder', -40, 41, 28), gate('East road turn', 29, 26, 30)],
  glacier: ['Glacier rail approach', 11, gate('Lagoon rim', -45, 39, 22), gate('Crossing approach', -23, 26, -6)],
  volcano: ['Crater works descent', 2, gate('Crater rim', -37, 44, 27), gate('Intake approach', -44, 28, -8)]
};

export function createRescueApproach(mission, aircraft) {
  const [title, site, ...gates] = approaches[mission.mapKind];
  const number = String(site).padStart(2, '0');
  const finish = aircraft === 'airplane' ? 'fly through the skyhook' : 'hold steady for the winch';
  return {
    type: 'rescue-approach', title, number, siteIndex: site - 1, gates,
    radius: 11, tolerance: 4, target: 3, reward: CONTRACT_REWARD, status: 'skipped', progress: 0,
    description: `Cross two amber gates in order: ${gates[0].label} at ${gates[0].y} m, then ${gates[1].label} at ${gates[1].y} m. At Rescue ${number}, ${finish}. You can circle back to a missed gate.`
  };
}

export function nextApproachGate(contract) {
  if (contract?.type === 'rescue-approach' && contract.status === 'active') return contract.gates[contract.progress];
}

export function flyApproachGate(contract, player) {
  const next = nextApproachGate(contract);
  if (!next || Math.abs(player.y - next.y) > contract.tolerance ||
      Math.hypot(player.x - next.x, player.z - next.z) > contract.radius) return false;
  contract.progress++;
  return true;
}
