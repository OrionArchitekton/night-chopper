import { samplePlatform } from './mission-dynamics.js';

// Awarded once per accepted sortie, alongside the stock 700 pickup and 250 perfect bonus.
export const CONTRACT_REWARD = 300;

export function createRescueContract(mission, aircraft) {
  // Both stock aircraft can earn perfects. Alternate offers so the pair remains
  // playable even in the current campaign, where every map has a moving site.
  const supportsPerfect = aircraft === 'helicopter' || aircraft === 'airplane';
  let movingSite;
  if (mission.index % 2 === 1 && supportsPerfect) {
    movingSite = mission.sites.find(site => {
      if (!site.platform) return false;
      const { vx, vz } = samplePlatform(site.platform, 0);
      return vx !== 0 || vz !== 0;
    });
  }

  const objective = movingSite ? {
    type: 'perfect-platform',
    title: 'Precision pickup',
    description: aircraft === 'airplane'
      ? `Earn a perfect pickup on the moving ${movingSite.platform.type}. Fly through the center of its ring after 1.5 seconds without a hit.`
      : `Earn a perfect pickup on the moving ${movingSite.platform.type}. Match its speed and finish the winch centered, without taking a hit.`,
    target: 1
  } : {
    type: 'clean-pair',
    title: 'Clean pair',
    description: 'Rescue two survivors in a row without taking hull damage between pickups. A hit resets the count.',
    target: 2
  };
  return { ...objective, reward: CONTRACT_REWARD, status: 'skipped', progress: 0 };
}

// The signal is suspended above a specific roof. The subsequent pickup still uses
// the standard winch/skyhook, aircraft-height restrictions and boss gate.
export function createSignalContract(mission, aircraft) {
  const siteIndex = mission.mapKind === 'canyon' ? 1 : mission.mapKind === 'snow' ? 0 : -1;
  if (siteIndex < 0) return null;
  const number = String(siteIndex + 1).padStart(2, '0');
  const finish = aircraft === 'airplane' ? 'circle down through its skyhook' : 'descend and winch its survivor';
  return {
    type: 'signal-sweep', title: 'Signal sweep', reward: CONTRACT_REWARD, status: 'skipped', progress: 0, target: 2,
    siteIndex, number, height: 44, tolerance: 4, radius: 11,
    description: `Climb to 40-48 m on the altimeter. Cross the amber signal over Rescue ${number}, then ${finish}.`
  };
}

export function createEvacuationContract(mission, aircraft) {
  if (mission.mapKind !== 'harbor') return null;
  const passenger = 'Mara Vale';
  const transfer = aircraft === 'airplane'
    ? 'make a supply pass over the blue H'
    : 'hover over the blue H until she disembarks';
  return {
    type: 'critical-evacuation', title: 'Critical evacuation', passenger,
    siteIndex: 0, site: 'South Quay roof · Rescue 01',
    reward: CONTRACT_REWARD, status: 'skipped', progress: 0, target: 2,
    description: `Harbor medic ${passenger} is on the South Quay roof at Rescue 01. Bring her back before the last pickup. At base, ${transfer} at 22 m or lower.`
  };
}

// Called only for an aboard passenger becoming safe at the service pad.
export function scoreContractDelivery(contract, siteIndex) {
  if (contract.type !== 'critical-evacuation' || contract.status !== 'active' ||
      contract.progress !== 1 || contract.siteIndex !== siteIndex) return 0;
  if (contract.replacementAtBase) {
    finishContract(contract);
    return 0;
  }
  contract.progress = contract.target;
  contract.status = 'complete';
  return contract.reward;
}

export function recordSignalPass(contract, player, site) {
  if (contract.type !== 'signal-sweep' || contract.status !== 'active' || contract.progress !== 0) return false;
  if (site.status !== 'waiting' || Math.abs(player.y - contract.height) > contract.tolerance ||
      Math.hypot(player.x - site.x, player.z - site.z) > contract.radius) return false;
  contract.progress = 1;
  return true;
}

export function breakRescueStreak(contract) {
  if (contract.status !== 'active' || contract.type !== 'clean-pair' || !contract.progress) return false;
  contract.progress = 0;
  return true;
}

export function scoreContractPickup(contract, perfectMovingPickup, siteIndex) {
  if (contract.status !== 'active') return 0;
  if (contract.type === 'critical-evacuation') {
    if (siteIndex === contract.siteIndex) contract.progress = 1;
    return 0;
  }
  if (contract.type === 'rescue-approach') {
    if (siteIndex !== contract.siteIndex) return 0;
    if (contract.progress < contract.gates.length) {
      contract.status = 'incomplete';
      return 0;
    }
  }
  if (contract.type === 'signal-sweep') {
    if (siteIndex !== contract.siteIndex) return 0;
    if (contract.progress === 0) {
      contract.status = 'incomplete';
      return 0;
    }
  }
  if (contract.type === 'perfect-platform' && !perfectMovingPickup) return 0;
  contract.progress++;
  if (contract.progress < contract.target) return 0;
  contract.status = 'complete';
  return contract.reward;
}

export function finishContract(contract) {
  if (contract.status === 'active') contract.status = 'incomplete';
}
