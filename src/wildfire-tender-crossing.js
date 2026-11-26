// The monitor on the x=67 service road can reach the southeast flank of the burn
// as it passes z=4 in either direction. A pickup from base departure can make
// the first northbound pass (~10.4s) before the first heat warning (~15s).
const PUMP_MARK_Z = 4;
const DISCHARGE_SECONDS = 3;

function secondsToPass(tender) {
  const distance = PUMP_MARK_Z - tender.z;
  if (distance * tender.vz >= 0) return Math.ceil(Math.abs(distance / tender.vz));
  const endZ = tender.platform.path[tender.vz < 0 ? 1 : 0].z;
  return Math.ceil((Math.abs(endZ - tender.z) + Math.abs(endZ - PUMP_MARK_Z)) / Math.abs(tender.vz));
}

// Called after sampling the ordinary thermal cycle, before warning, wind and
// impact processing. The pickup subsystem owns the passenger's status.
export function updateTenderCrossing(hazard, tender, time) {
  if (tender?.platform?.type !== 'convoy' || (tender.status !== 'aboard' && tender.status !== 'safe')) return;
  let state = hazard.tenderCrossing;
  let notice;
  if (!state) {
    state = hazard.tenderCrossing = {phase:'armed', cycle:null, target:{x:0, z:0}};
    notice = {phase:'armed', text:`Pump primed · east-road pass in ${secondsToPass(tender)}s`};
  }
  if (state.phase === 'armed') {
    const crossed = (tender.previousZ > PUMP_MARK_Z && tender.z <= PUMP_MARK_Z)
      || (tender.previousZ < PUMP_MARK_Z && tender.z >= PUMP_MARK_Z);
    if (!crossed) return notice;
    // An active burst must finish. Wet the ground for the next whole burst
    // without shifting the thermal clock or shortening the following warning.
    state.cycle = hazard.phase === 'warning' ? hazard.cycle : hazard.cycle + 1;
    state.sprayUntil = time + DISCHARGE_SECONDS;
    state.phase = 'spray';
    notice = {phase:'spray', text:'Tender spraying · wait for steam'};
  }
  if (state.phase === 'spent') return;
  state.target.x = hazard.x;
  state.target.z = hazard.z;
  tender.sprayTarget = time < state.sprayUntil ? state.target : null;
  if (hazard.cycle === state.cycle && hazard.phase !== 'idle') {
    if (state.phase !== 'open') {
      state.phase = 'open';
      notice = {phase:'open', text:'Steam up · cross the east burn now'};
    }
    tender.steamTarget = state.target;
    // Both wind and impacts require active; ordinary fire art also reads phase.
    hazard.phase = 'idle';
  } else if (hazard.cycle >= state.cycle) {
    state.phase = 'spent';
    tender.steamTarget = null;
    tender.sprayTarget = null;
  }
  return notice;
}

/**
 * Structured HUD & audio state query for Stage 8 Wildfire Tender Crossing (GAME-11 / SND-017).
 */
export function getTenderCrossingHudState(hazard, tender, time = 0) {
  if (!hazard || tender?.platform?.type !== 'convoy') return null;
  if (tender.status !== 'aboard' && tender.status !== 'safe') {
    return {
      active: false,
      phase: 'standby',
      badge: 'FOAM TENDER',
      label: 'Rescue East-Road Crew to Arm Monitor',
      countdownSeconds: null,
      sprayRemaining: 0,
      corridorOpen: false,
    };
  }
  const state = hazard.tenderCrossing;
  if (!state || state.phase === 'armed') {
    const countdownSeconds = secondsToPass(tender);
    return {
      active: true,
      phase: 'armed',
      badge: 'PUMP PRIMED',
      label: `East-road pass in ${countdownSeconds}s`,
      countdownSeconds,
      sprayRemaining: 0,
      corridorOpen: false,
    };
  }
  if (state.phase === 'spray') {
    const sprayRemaining = Math.max(0, (state.sprayUntil ?? time) - time);
    return {
      active: true,
      phase: 'spray',
      badge: 'FOAM MONITOR',
      label: `Spraying firebreak (${sprayRemaining.toFixed(1)}s)`,
      countdownSeconds: 0,
      sprayRemaining,
      corridorOpen: false,
      target: { ...state.target },
    };
  }
  if (state.phase === 'open') {
    return {
      active: true,
      phase: 'open',
      badge: 'STEAM CORRIDOR',
      label: 'East burn suppressed - cross now',
      countdownSeconds: 0,
      sprayRemaining: 0,
      corridorOpen: true,
      target: { ...state.target },
    };
  }
  return {
    active: false,
    phase: 'spent',
    badge: 'FOAM SPENT',
    label: 'East burn re-igniting next cycle',
    countdownSeconds: null,
    sprayRemaining: 0,
    corridorOpen: false,
  };
}
