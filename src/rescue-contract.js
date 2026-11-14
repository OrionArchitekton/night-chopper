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

export function breakRescueStreak(contract) {
  if (contract.status !== 'active' || contract.type !== 'clean-pair' || !contract.progress) return false;
  contract.progress = 0;
  return true;
}

export function scoreContractPickup(contract, perfectMovingPickup) {
  if (contract.status !== 'active') return 0;
  if (contract.type === 'perfect-platform' && !perfectMovingPickup) return 0;
  contract.progress++;
  if (contract.progress < contract.target) return 0;
  contract.status = 'complete';
  return contract.reward;
}

export function finishContract(contract) {
  if (contract.status === 'active') contract.status = 'incomplete';
}
