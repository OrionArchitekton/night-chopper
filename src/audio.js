/**
 * Original hybrid procedural + Opus acoustic audio engine for Night Chopper: Afterlight.
 *
 * No samples, network requests, timers, or sound are started by the constructor.
 * Call unlock() directly in a pointer/key gesture; update() advances a short audio
 * lookahead while the game is visible. Every one-shot owns and cleans its nodes.
 */
import { AcousticSampleBank, RADIO_VOICE_FILES } from './audio-samples.js';
import { getMissionDefinition } from './missions/registry.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const midi = (note) => 440 * 2 ** ((note - 69) / 12);
const dbToGain = (db) => Math.pow(10, db / 20);
const EPSILON = 0.0001;
const NOTE_STEP = 60 / 94 / 2;

export const UI_PAUSE_SAFE_CUES = Object.freeze(new Set([
  'ui',
  'uiHover',
  'uiSelect',
  'uiBack',
  'uiLaunch',
  'sliderPreview',
  'endlessDraft',
  'perkPicked',
  'visorToggle'
]));

export const HARMONIC_SUITES = Object.freeze({
  hangar: {
    id: 'hangar',
    rootMidi: 62, // D Dorian Nocturne
    scale: [0, 2, 3, 5, 7, 9, 10],
    tempoBpm: 76,
    beatless: true,
    chords: [[50, 57, 62, 65, 69], [45, 52, 57, 60, 64], [47, 55, 59, 62, 67], [48, 55, 60, 62, 67]]
  },
  coastal: {
    id: 'coastal',
    rootMidi: 62, // D Dorian (Harbor Lights, Neon Crossing)
    scale: [0, 2, 3, 5, 7, 9, 10],
    tempoBpm: 96,
    beatless: false,
    chords: [[50, 57, 62, 65, 69], [45, 52, 57, 60, 64], [47, 55, 59, 62, 67], [48, 55, 60, 62, 67]]
  },
  afterlight: {
    id: 'afterlight',
    rootMidi: 60, // C Minor (Afterlight Islands)
    scale: [0, 2, 3, 5, 7, 8, 10],
    tempoBpm: 104,
    beatless: false,
    chords: [[48, 55, 60, 62, 67], [44, 51, 56, 60, 63], [41, 48, 53, 55, 60], [46, 53, 58, 62, 67]]
  },
  canyon: {
    id: 'canyon',
    rootMidi: 65, // F Natural Minor (Ember Ridge, Dawn Citadel)
    scale: [0, 2, 3, 5, 7, 8, 10],
    tempoBpm: 110,
    beatless: false,
    chords: [[41, 48, 53, 55, 60], [49, 56, 61, 65, 68], [46, 53, 58, 61, 65], [48, 55, 60, 65, 67]]
  },
  cold: {
    id: 'cold',
    rootMidi: 64, // E Aeolian (Frostline, Polar Crown)
    scale: [0, 2, 3, 5, 7, 8, 10],
    tempoBpm: 80,
    beatless: false,
    chords: [[52, 59, 64, 66, 71], [48, 55, 60, 64, 67], [45, 52, 57, 59, 64], [50, 57, 62, 66, 69]]
  },
  inferno: {
    id: 'inferno',
    rootMidi: 69, // A Natural Minor (Wildfire Reach, Stormbreak Caldera)
    scale: [0, 2, 3, 5, 7, 8, 10],
    tempoBpm: 118,
    beatless: false,
    chords: [[45, 52, 57, 59, 64], [41, 48, 53, 57, 60], [50, 57, 62, 64, 69], [43, 50, 55, 59, 64]]
  }
});

/** Resolve harmonic suite, pitch-class set, and base tempo for a mission biome/stage or hangar mode. */
export function getHarmonicContext(biome = 'harbor', stage = null, mode = 'mission', musicFamilyOverride = null) {
  if (mode === 'hangar') {
    const s = HARMONIC_SUITES.hangar;
    return { ...s, pitchClasses: new Set(s.scale.map((semi) => (s.rootMidi + semi) % 12)) };
  }
  const missionDef = stage != null ? getMissionDefinition(stage) : getMissionDefinition(biome);
  const resolvedBiome = String(biome || missionDef?.mapKind || 'harbor').toLowerCase();
  const family = String(musicFamilyOverride || missionDef?.audioProfile?.musicFamily || '').toLowerCase();

  let suiteKey = 'coastal';
  if (resolvedBiome === 'islands' || missionDef?.id === 'afterlight') {
    suiteKey = 'afterlight';
  } else if (['snow', 'glacier'].includes(resolvedBiome) || family === 'cold') {
    suiteKey = 'cold';
  } else if (['wildfire', 'volcano', 'rain'].includes(resolvedBiome) || family === 'hot') {
    suiteKey = resolvedBiome === 'rain' ? 'coastal' : 'inferno';
  } else if (['canyon', 'citadel'].includes(resolvedBiome) || family === 'canyon') {
    suiteKey = 'canyon';
  }

  const baseSuite = HARMONIC_SUITES[suiteKey] || HARMONIC_SUITES.coastal;
  let tempoBpm = baseSuite.tempoBpm;
  if (resolvedBiome === 'canal') tempoBpm = 100;
  else if (resolvedBiome === 'snow') tempoBpm = 78;
  else if (resolvedBiome === 'glacier') tempoBpm = 86;
  else if (resolvedBiome === 'citadel') tempoBpm = 114;
  else if (resolvedBiome === 'rain') tempoBpm = 108;
  else if (resolvedBiome === 'volcano' || stage === 9) tempoBpm = 126;

  return {
    ...baseSuite,
    tempoBpm,
    biome: resolvedBiome,
    musicFamily: family || suiteKey,
    pitchClasses: new Set(baseSuite.scale.map((semi) => (baseSuite.rootMidi + semi) % 12))
  };
}

/** Convert a 0-based modal scale degree into an exact MIDI note inside the active harmonic context. */
export function degreeToMidi(harmony, degree = 0, octaveOffset = 0) {
  const ctx = harmony || HARMONIC_SUITES.coastal;
  const scale = ctx.scale || HARMONIC_SUITES.coastal.scale;
  const len = scale.length;
  const d = Math.trunc(Number.isFinite(degree) ? degree : 0);
  const oct = Math.floor(d / len) + octaveOffset;
  const idx = ((d % len) + len) % len;
  return ctx.rootMidi + oct * 12 + scale[idx];
}

const SUITE_VERTICAL_DYNAMICS_DB = Object.freeze({
  coastal: [-19.8, -20.6, -17.4, -15.0, -13.6],
  afterlight: [-20.2, -21.0, -17.6, -14.9, -13.4],
  canyon: [-19.4, -20.2, -17.0, -14.6, -13.2],
  cold: [-20.4, -21.2, -17.8, -15.4, -13.8],
  inferno: [-19.2, -20.2, -16.8, -14.2, -12.6]
});

/**
 * Compute modeled EBU R128 vertical Loudness Range (LRA in LU, p95 - p10 short-term window)
 * across a full Recon -> Rescue Exhale -> Patrol -> Combat -> Boss Phase 3 suite cycle (SND-023, SND-024).
 */
export function estimateSuiteVerticalLraLu(suiteKey = 'coastal') {
  const tiers = SUITE_VERTICAL_DYNAMICS_DB[suiteKey] || SUITE_VERTICAL_DYNAMICS_DB.coastal;
  const windows = [];
  for (let i = 0; i < tiers.length; i++) {
    for (let bar = 0; bar < 8; bar++) {
      const phraseSwellDb = 0.85 * Math.sin((bar / 8) * Math.PI * 2 - Math.PI * 0.5);
      windows.push(tiers[i] + phraseSwellDb);
    }
  }
  windows.sort((a, b) => a - b);
  const p10 = windows[Math.floor(windows.length * 0.10)];
  const p95 = windows[Math.floor(windows.length * 0.95)];
  return Number((p95 - p10).toFixed(2));
}

export const BOSS_AUDIO_IDENTITIES = Object.freeze([
  { stage: 0, name: 'Harbor Warden', freqA: 520, freqB: 390, type: 'sawtooth', cutoff: 1450, bedHz: 62, bedType: 'sawtooth', pulseHz: 1.8, noiseHz: 480, vulnChord: [0, 4, 7, 9] },
  { stage: 1, name: 'Crosswind', freqA: 740, freqB: 555, type: 'triangle', cutoff: 2100, bedHz: 92, bedType: 'triangle', pulseHz: 3.4, noiseHz: 1380, vulnChord: [0, 2, 4, 7] },
  { stage: 2, name: 'Blackout', freqA: 880, freqB: 440, type: 'sawtooth', cutoff: 2400, bedHz: 60, bedType: 'sawtooth', pulseHz: 4.2, noiseHz: 1850, vulnChord: [0, 4, 7, 11] },
  { stage: 3, name: 'Ridgekeeper', freqA: 410, freqB: 275, type: 'sawtooth', cutoff: 1250, bedHz: 54, bedType: 'sawtooth', pulseHz: 2.2, noiseHz: 620, vulnChord: [0, 3, 7, 10] },
  { stage: 4, name: 'Whiteout', freqA: 1180, freqB: 885, type: 'sine', cutoff: 2800, bedHz: 108, bedType: 'sine', pulseHz: 2.8, noiseHz: 2100, vulnChord: [0, 4, 6, 9] },
  { stage: 5, name: 'Daybreak', freqA: 660, freqB: 495, type: 'sawtooth', cutoff: 1850, bedHz: 78, bedType: 'sawtooth', pulseHz: 2.5, noiseHz: 940, vulnChord: [0, 4, 7, 11] },
  { stage: 6, name: 'Downpour', freqA: 960, freqB: 640, type: 'triangle', cutoff: 2500, bedHz: 84, bedType: 'triangle', pulseHz: 3.8, noiseHz: 1640, vulnChord: [0, 2, 6, 9] },
  { stage: 7, name: 'Firebrand', freqA: 480, freqB: 320, type: 'sawtooth', cutoff: 1600, bedHz: 68, bedType: 'sawtooth', pulseHz: 3.1, noiseHz: 1120, vulnChord: [0, 4, 7, 8] },
  { stage: 8, name: 'Borealis', freqA: 1320, freqB: 990, type: 'sine', cutoff: 3100, bedHz: 118, bedType: 'sine', pulseHz: 4.6, noiseHz: 2450, vulnChord: [0, 4, 7, 11] },
  { stage: 9, name: 'Tempest', freqA: 350, freqB: 1050, type: 'sawtooth', cutoff: 2200, bedHz: 48, bedType: 'sawtooth', pulseHz: 3.6, noiseHz: 820, vulnChord: [0, 4, 7, 11, 14] }
]);

export const BOSS_SIGNATURE_MOTIFS = BOSS_AUDIO_IDENTITIES;

export const RADIO_CALLOUT_CATALOG = Object.freeze({
  rad_cabin_full: { id: 'rad_cabin_full', file: 'rad_cabin_full.ogg', priority: 'critical', durationSec: 1.64, captionText: 'Cabin full. Return to base.', events: ['cabinFull'] },
  rad_all_aboard: { id: 'rad_all_aboard', file: 'rad_all_aboard.ogg', priority: 'tactical', durationSec: 1.61, captionText: 'All survivors safe.', events: ['delivery', 'offload'] },
  rad_radar_dark: { id: 'rad_radar_dark', file: 'rad_radar_dark.ogg', priority: 'tactical', durationSec: 1.80, captionText: 'Radar dark. Airspace clear.', events: ['radarDestroyed', 'earlyRadarSuppressed', 'jammerDown'] },
  rad_sam_spike: { id: 'rad_sam_spike', file: 'rad_sam_spike.ogg', priority: 'critical', durationSec: 1.72, captionText: 'Missile launch! Break!', events: ['samLaunch'] },
  rad_blackout: { id: 'rad_blackout', file: 'rad_blackout.ogg', priority: 'critical', durationSec: 2.34, captionText: 'Grid blackout! Watch altitude.', events: ['blackoutSurge'] },
  rad_boss_inbound: { id: 'rad_boss_inbound', file: 'rad_boss_inbound.ogg', priority: 'critical', durationSec: 1.34, captionText: 'Heavy contact inbound!', events: ['bossIncoming'] },
  rad_shield_down: { id: 'rad_shield_down', file: 'rad_shield_down.ogg', priority: 'critical', durationSec: 1.95, captionText: 'Target shield down! Engage!', events: ['bossVulnerability'] },
  rad_hot_exfil: { id: 'rad_hot_exfil', file: 'rad_hot_exfil.ogg', priority: 'critical', durationSec: 2.37, captionText: 'Hot extraction open. Move now!', events: ['hotExfil', 'lateMissionHotExfilUnlocked'] },
  rad_wingmate: { id: 'rad_wingmate', file: 'rad_wingmate.ogg', priority: 'tactical', durationSec: 1.17, captionText: 'Wingmate on station.', events: ['wingmateJoined', 'wingmateRelay'] },
  rad_farp_ready: { id: 'rad_farp_ready', file: 'rad_farp_ready.ogg', priority: 'tactical', durationSec: 1.36, captionText: 'Forward pad secured.', events: ['farpCaptured'] },
  rad_train_alert: { id: 'rad_train_alert', file: 'rad_train_alert.ogg', priority: 'critical', durationSec: 1.83, captionText: 'Runaway express on the viaduct!', events: ['runawayTrainWarning'] },
  rad_flood_surge: { id: 'rad_flood_surge', file: 'rad_flood_surge.ogg', priority: 'critical', durationSec: 1.59, captionText: 'Spillway surge rising!', events: ['lateMissionFloodWarning', 'lateMissionFloodCrest'] },
  rad_fireline: { id: 'rad_fireline', file: 'rad_fireline.ogg', priority: 'critical', durationSec: 2.31, captionText: 'Fireline advancing! Drop retardant.', events: ['firebreakWarn'] },
  rad_whiteout: { id: 'rad_whiteout', file: 'rad_whiteout.ogg', priority: 'critical', durationSec: 2.15, captionText: 'Whiteout squall! Instruments only.', events: ['frostlineWhiteout', 'whiteoutPulse'] },
  rad_emp_warn: { id: 'rad_emp_warn', file: 'rad_emp_warn.ogg', priority: 'critical', durationSec: 1.52, captionText: 'EMP charge detected!', events: ['lateMissionEmpTelegraph'] },
  rad_mission_win: { id: 'rad_mission_win', file: 'rad_mission_win.ogg', priority: 'tactical', durationSec: 1.59, captionText: 'Sector clear. Good flying.', events: ['win', 'campaignVictory'] },
  rad_p2_joined: { id: 'rad_p2_joined', file: 'rad_p2_joined.ogg', priority: 'tactical', durationSec: 3.29, captionText: 'Bluejay on wing! Niko and Kyrie, clear the skies!', events: ['coopJoined'] },
  rad_p2_down: { id: 'rad_p2_down', file: 'rad_p2_down.ogg', priority: 'critical', durationSec: 2.66, captionText: 'Wingman down! Hover over the beacon to revive!', events: ['playerDowned'] },
  rad_p2_revived: { id: 'rad_p2_revived', file: 'rad_p2_revived.ogg', priority: 'tactical', durationSec: 2.49, captionText: 'Awesome save! Both choppers back in action!', events: ['playerRevived'] },
  rad_wingman_highfive: { id: 'rad_wingman_highfive', file: 'rad_wingman_highfive.ogg', priority: 'tactical', durationSec: 3.15, captionText: 'Wingman high-five! Full shields and boost!', events: ['wingmanHighFive'] },
  rad_coop_save: { id: 'rad_coop_save', file: 'rad_coop_save.ogg', priority: 'tactical', durationSec: 2.52, coopOnly: true, captionText: 'Great teamwork, pilots! Crew safe on deck!', events: ['rescueCelebration'] },
  rad_boss_finish: { id: 'rad_boss_finish', file: 'rad_boss_finish.ogg', priority: 'tactical', durationSec: 3.00, coopOnly: true, captionText: 'Target down! Way to fly, Sunbird and Bluejay!', events: ['bossDown'] }
});

const EVENT_TO_RADIO_CALLOUT = Object.freeze(
  Object.values(RADIO_CALLOUT_CATALOG).reduce((acc, spec) => {
    for (const ev of spec.events) acc[ev] = spec.id;
    return acc;
  }, {})
);

/**
 * Intentional silent-by-design simulation events (Gate 2 allowlist, SND-002 / SND-029).
 * Every other emitted event in src/ MUST map to a concrete voiced entry in AUDIO_EVENT_CONTRACT.
 */
export const SILENT_BY_DESIGN_EVENTS = Object.freeze({
  start: 'Handled by Hangar launch confirmation (uiLaunch) and continuous engine triggerStartupSpool().',
  complete: 'Handled by missionComplete() / showVictory() transition dispatching key-locked win or campaignVictory.',
  hitstop: 'Visual 42ms frame-hold paired with hardpointBreak, bossPhaseShift, or bossDown which already fire impact audio.'
});

/**
 * Declarative 125-event gameplay-to-audio dispatch contract (SND-002, SND-004, SND-013, SND-017, SND-018).
 * Ready for 1-line Wave 2 consumption in src/main.js: dispatchGameAudioEvent(audio, event, { game, player }).
 */
export const AUDIO_EVENT_CONTRACT = Object.freeze({
  actShift: { cue: 'actShift', spatial: false },
  afterlightLifeboat: { cue: 'afterlightLifeboat', spatial: true },
  afterlightPhase: { cue: 'afterlightPhase', spatial: true },
  afterlightPowerRestored: { cue: 'afterlightPowerRestored', spatial: true },
  afterlightSubstationDestroyed: { cue: 'chainBlast', spatial: true },
  alertLockdown: { cue: 'alertLockdown', spatial: true },
  altWeatherShift: { cue: 'altWeatherShift', spatial: true },
  ambushKill: { cue: 'ambushKill', spatial: true },
  approachGate: { cue: 'approachGate', spatial: true },
  armorBreak: { cue: 'hardpointBreak', spatial: true },
  assistRecovery: { cue: 'rookieGuard', spatial: false },
  barricadeCleared: { cue: 'barricadeCleared', spatial: true },
  beaconHacked: { cue: 'beaconHacked', spatial: true },
  blackoutGridCleared: { cue: 'afterlightPowerRestored', spatial: true },
  blackoutRing: { cue: 'blackoutRing', spatial: true },
  blackoutSurge: { cue: 'blackoutSurge', spatial: true },
  bombWarning: { cue: 'hazardWarning', spatial: true },
  bossDown: { cue: 'bossDown', spatial: true },
  bossIncoming: { cue: 'bossIncoming', spatial: true },
  bossPhaseShift: { cue: 'bossPhaseShift', spatial: true },
  bossSignature: { cue: 'bossSignature', spatial: true },
  bossSpawn: { cue: 'bossSpawn', spatial: true },
  bossTell: { cue: 'bossTell', spatial: true },
  bulkheadGuard: { cue: 'shield', spatial: false },
  cabinFull: { cue: 'cabinFull', spatial: false },
  canyonRadarLock: { cue: 'canyonRadarLock', spatial: false },
  canyonSamFired: { cue: 'samLaunch', spatial: true },
  chainArc: { cue: 'chainArc', spatial: true },
  chainBlast: { cue: 'chainBlast', spatial: true },
  contractComplete: { cue: 'contractComplete', spatial: false },
  contractReset: { cue: 'contractReset', spatial: false },
  convoyTruckLost: { cue: 'lateMissionConvoyLost', spatial: true },
  crashImpact: { cue: 'crashImpact', spatial: true },
  crit: { cue: 'crit', spatial: true },
  delivery: { cue: 'delivery', spatial: true },
  dropshipDeployed: { cue: 'dropshipDeployed', spatial: true },
  dropshipInbound: { cue: 'dropshipInbound', spatial: true },
  dropshipIntercepted: { cue: 'dropshipIntercepted', spatial: true },
  dryFire: { cue: 'dryFire', spatial: false },
  earlyBossPhaseChanged: { cue: 'bossPhaseShift', spatial: true },
  earlyFlightPrompt: { cue: 'earlyFlightPrompt', spatial: false },
  earlyHotLaunchReady: { cue: 'earlyHotLaunchReady', spatial: false },
  earlyRadarSuppressed: { cue: 'earlyRadarSuppressed', spatial: true },
  earlyShortcutUnlocked: { cue: 'earlyShortcutUnlocked', spatial: true },
  endlessDraft: { cue: 'endlessDraft', spatial: false },
  endlessWave: { cue: 'endlessWave', spatial: false },
  enemyFire: { cue: 'enemyFire', spatial: true, volumeScale: 0.82 },
  enemyHit: { cue: 'enemyHit', spatial: true, volumeScale: 0.85 },
  escortCleared: { cue: 'escortCleared', spatial: true },
  escortStalled: { cue: 'escortStalled', spatial: true },
  escortStarted: { cue: 'escortStarted', spatial: true },
  evade: { cue: 'evade', spatial: false },
  explosion: { cue: 'explosion', spatial: true },
  farpCaptured: { cue: 'farpCaptured', spatial: true },
  fire: { cue: 'fire', spatial: false },
  firebreakBurned: { cue: 'firebreakBurned', spatial: true },
  firebreakSaved: { cue: 'firebreakSaved', spatial: true },
  firebreakWarn: { cue: 'firebreakWarn', spatial: true },
  flakCleared: { cue: 'flakCleared', spatial: true },
  flakWarning: { cue: 'flakWarning', spatial: true },
  flare: { cue: 'flare', spatial: false },
  frostlineWhiteout: { cue: 'frostlineWhiteout', spatial: false },
  generatorDestroyed: { cue: 'chainBlast', spatial: true },
  gpwsPullUp: { cue: 'gpws', spatial: false, volumeScale: 0.95 },
  hardpointBreak: { cue: 'hardpointBreak', spatial: true },
  hit: { cue: 'hit', spatial: true },
  hotExfil: { cue: 'hotExfil', spatial: false },
  hotExfilComplete: { cue: 'hotExfilComplete', spatial: false },
  icingAlert: { cue: 'icingAlert', spatial: false },
  interceptorNearMiss: { cue: 'interceptorNearMiss', spatial: true },
  jammerDown: { cue: 'jammerDown', spatial: true },
  lateMissionBreach: { cue: 'lateMissionBreach', spatial: true },
  lateMissionCalderaPhase: { cue: 'lateMissionCalderaPhase', spatial: true },
  lateMissionConvoyLost: { cue: 'lateMissionConvoyLost', spatial: true },
  lateMissionEmpCountered: { cue: 'lateMissionEmpCountered', spatial: true },
  lateMissionEmpDisrupted: { cue: 'lateMissionEmpDisrupted', spatial: false },
  lateMissionEmpPulse: { cue: 'lateMissionEmpPulse', spatial: true },
  lateMissionEmpTelegraph: { cue: 'lateMissionEmpTelegraph', spatial: true },
  lateMissionFloodCleared: { cue: 'lateMissionFloodCleared', spatial: false },
  lateMissionFloodCrest: { cue: 'lateMissionFloodCrest', spatial: true },
  lateMissionFloodReceding: { cue: 'lateMissionFloodReceding', spatial: false },
  lateMissionFloodWarning: { cue: 'lateMissionFloodWarning', spatial: true },
  lateMissionHotExfilUnlocked: { cue: 'lateMissionHotExfilUnlocked', spatial: true },
  lateMissionPylonsRestored: { cue: 'lateMissionPylonsRestored', spatial: true },
  lateMissionSmokeCleared: { cue: 'lateMissionSmokeCleared', spatial: false },
  lose: { cue: 'lose', spatial: false },
  mapActive: { cue: 'mapActive', spatial: true },
  mapImpact: { cue: 'mapImpact', spatial: false },
  mapWarning: { cue: 'hazardWarning', spatial: true },
  missileIntercept: { cue: 'missileIntercept', spatial: true },
  perkApplied: { cue: 'perkPicked', spatial: false },
  pickup: { cue: 'pickup', spatial: true },
  pickupDrop: { cue: 'pickupDrop', spatial: true },
  pylonsCleared: { cue: 'pylonsCleared', spatial: true },
  radarDestroyed: { cue: 'radarDestroyed', spatial: true },
  radarJam: { cue: 'radarJam', spatial: true },
  radioChoice: { cue: 'radioChoice', spatial: false },
  radioDrop: { cue: 'radioDrop', spatial: true },
  radioOrder: { cue: 'radioOrder', spatial: false },
  radioOrderComplete: { cue: 'radioOrderComplete', spatial: false },
  reactiveShockwave: { cue: 'chainBlast', spatial: true },
  rescue: { cue: 'rescue', spatial: true },
  rescueCelebration: { cue: 'delivery', spatial: true },
  respawn: { cue: 'respawn', spatial: false },
  rocket: { cue: 'rocket', spatial: false },
  runawayTrainWarning: { cue: 'runawayTrainWarning', spatial: true },
  salvoFire: { cue: 'salvoFire', spatial: false },
  salvoLock: { cue: 'salvoLock', spatial: true },
  samLaunch: { cue: 'samLaunch', spatial: true },
  samLock: { cue: 'samLock', spatial: true },
  scrape: { cue: 'scrape', spatial: false },
  seekerPod: { cue: 'seekerPod', spatial: true },
  shield: { cue: 'shield', spatial: false },
  shieldBlock: { cue: 'shieldBlock', spatial: true },
  shieldDeflect: { cue: 'shieldBlock', spatial: true },
  shieldHit: { cue: 'shieldHit', spatial: false },
  siblingCallout: { cue: 'radioOrder', spatial: false },
  signalAcquired: { cue: 'signalAcquired', spatial: true },
  skyhookSnatch: { cue: 'skyhookSnatch', spatial: true },
  slingDelivered: { cue: 'slingDelivered', spatial: true },
  slingLoaded: { cue: 'slingLoaded', spatial: true },
  speedChain: { cue: 'streakBonus', spatial: false },
  spotted: { cue: 'spotted', spatial: false },
  spotterSaved: { cue: 'spotterSaved', spatial: true },
  streakBonus: { cue: 'streakBonus', spatial: false },
  supplyCrate: { cue: 'supplyCrate', spatial: true },
  suppress: { cue: 'suppress', spatial: false },
  tenderBridgeSaved: { cue: 'tenderCrossing', spatial: true },
  tenderCrossing: { cue: 'tenderCrossing', spatial: true },
  thermobaricBlast: { cue: 'chainBlast', spatial: true },
  trainBarricadeImpact: { cue: 'barricadeCleared', spatial: true },
  urgentCall: { cue: 'urgentCall', spatial: true },
  weatherFront: { cue: 'weatherFront', spatial: false },
  whiteoutPulse: { cue: 'whiteoutPulse', spatial: false },
  winchTick: { cue: 'winchTick', spatial: true },
  wingmateActive: { cue: 'wingmateActive', spatial: true },
  wingmateDoctrine: { cue: 'wingmateDoctrine', spatial: false },
  wingmateJoined: { cue: 'wingmateJoined', spatial: false },
  wingmateOrder: { cue: 'wingmateOrder', spatial: true },
  wingmatePrompt: { cue: 'wingmateJoined', spatial: false },
  wingmateRelay: { cue: 'wingmateRelay', spatial: true },
  wingmanHighFive: { cue: 'wingmateRelay', spatial: true },
  coopJoined: { cue: 'wingmateJoined', spatial: false },
  playerDowned: { cue: 'hit', spatial: true },
  playerRevived: { cue: 'perfectRescue', spatial: true },
  zoneUnlocked: { cue: 'zoneUnlocked', spatial: true }
});

/**
 * Authoritative Wave 2 simulation-to-audio event adapter.
 * Routes any emitted FlightGame event through unified spatialization and payload-aware synthesis.
 */
export function dispatchGameAudioEvent(audio, event, context = {}) {
  if (!audio || !event || typeof event.type !== 'string') return false;
  if (Object.hasOwn(SILENT_BY_DESIGN_EVENTS, event.type)) return false;
  const spec = AUDIO_EVENT_CONTRACT[event.type];
  if (!spec) return false;

  const game = context.game || null;
  const player = context.player || game?.player || null;
  const sourcePose = event.type === 'hit' && Number.isFinite(event.sourceX) && Number.isFinite(event.sourceZ)
    ? { x: event.sourceX, y: player?.y ?? 18, z: event.sourceZ }
    : event;

  const baseCue = spec.spatial
    ? computeSpatialCue(player, sourcePose)
    : { distance: 0, pan: 0, angle: 0, volume: 1, doppler: 1, preAttenuated: true };

  if (spec.volumeScale != null) {
    baseCue.volume = clamp((baseCue.volume ?? 1) * spec.volumeScale, 0.05, 1);
  }

  let cueName = spec.cue;
  if (event.type === 'rescue') {
    cueName = event.perfect ? 'perfectRescue' : (game?.aircraft === 'airplane' ? 'skyhookSnatch' : 'rescue');
  } else if (event.type === 'weatherFront') {
    cueName = event.phase === 'active' && event.lightning ? 'thunder' : 'weatherFront';
  }

  const played = audio.play(cueName, {
    ...baseCue,
    intensity: event.big ? 1 : (event.intensity ?? 0.85),
    urgency: event.type === 'samLock' ? (event.urgency ?? game?.samLock ?? 0.5) : event.urgency,
    overdrive: Boolean(event.overdrive),
    rail: Boolean(event.rail),
    ordnance: event.ordnance,
    salvo: Boolean(event.salvo),
    slot: event.slot,
    progress: event.progress,
    phase: event.phase,
    kind: event.kind,
    effect: event.effect,
    broken: Boolean(event.broken),
    interrupted: Boolean(event.interrupted),
    waterImpact: event.waterImpact,
    overWater: event.overWater,
    seat: event.seat,
    closingSpeed: event.closingSpeed,
    stage: Number.isInteger(event.stage) ? event.stage : (Number.isInteger(game?.stage) ? game.stage : undefined),
    bossName: event.bossName || game?.bossName
  });

  if (event.type === 'rescue' && event.hotZone) {
    audio.play('hotZone', baseCue);
  }
  if (typeof audio.playRadioCallout === 'function' && EVENT_TO_RADIO_CALLOUT[event.type]) {
    audio.playRadioCallout(event.type, { coop: Boolean(game?.coop?.enabled || event.coop) });
  }
  return played;
}

/** Single-curve distance gain (SND-007): avoids stacking JS linear attenuation onto PannerNode inverse rolloff. */
export function computeDistanceGain(distance) {
  if (!Number.isFinite(distance) || distance <= 2) return 1;
  return clamp(1 / (1 + (distance - 2) / 38), 0.14, 1);
}

/** Compute a unified spatial cue payload (pan, angle, distance, volume, doppler, closingSpeed) from listener and source poses. */
export function computeSpatialCue(listener, source, extra = {}) {
  const hasListener = Boolean(listener && Number.isFinite(listener.x) && Number.isFinite(listener.z));
  const sx = Number.isFinite(source?.x) ? source.x : (Number.isFinite(source?.x1) ? source.x1 : NaN);
  const sz = Number.isFinite(source?.z) ? source.z : (Number.isFinite(source?.z1) ? source.z1 : NaN);
  const hasSource = Number.isFinite(sx) && Number.isFinite(sz);
  if (!hasListener || !hasSource) {
    return {
      pan: 0,
      angle: 0,
      distance: 0,
      volume: 1,
      doppler: 1,
      closingSpeed: 0,
      preAttenuated: true,
      ...extra
    };
  }
  const dx = sx - listener.x;
  const dz = sz - listener.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.5) {
    return {
      pan: 0,
      angle: 0,
      distance: 0,
      volume: 1,
      doppler: 1,
      closingSpeed: 0,
      preAttenuated: true,
      ...extra
    };
  }
  const worldBearing = Math.atan2(dx, -dz);
  const heading = Number.isFinite(listener.angle) ? listener.angle : 0;
  const relAngle = Math.atan2(Math.sin(worldBearing - heading), Math.cos(worldBearing - heading));
  const pan = clamp(Math.sin(relAngle), -1, 1);
  const rvx = (listener.vx || 0) - (source?.vx || 0);
  const rvz = (listener.vz || 0) - (source?.vz || 0);
  const closing = (rvx * dx + rvz * dz) / distance;
  const doppler = clamp(1 + closing / 92, 0.74, 1.34);
  return {
    pan,
    angle: relAngle,
    distance,
    volume: computeDistanceGain(distance),
    doppler,
    closingSpeed: closing,
    preAttenuated: true,
    ...extra
  };
}

export const VEHICLE_EMITTER_PROFILES = Object.freeze({
  train: { oscHz: 146, oscType: 'sawtooth', pulseHz: 8.6, pulseDepth: 0.014, noiseHz: 1180, noiseQ: 1.5, baseGain: 0.056 },
  cutter: { oscHz: 62, oscType: 'triangle', pulseHz: 4.8, pulseDepth: 0.011, noiseHz: 520, noiseQ: 0.9, baseGain: 0.052 },
  tender: { oscHz: 84, oscType: 'sawtooth', pulseHz: 5.8, pulseDepth: 0.010, noiseHz: 680, noiseQ: 1.2, baseGain: 0.050 },
  convoy: { oscHz: 74, oscType: 'triangle', pulseHz: 5.2, pulseDepth: 0.010, noiseHz: 420, noiseQ: 1.0, baseGain: 0.048 },
  gondola: { oscHz: 196, oscType: 'sine', pulseHz: 2.4, pulseDepth: 0.006, noiseHz: 940, noiseQ: 1.8, baseGain: 0.044 }
});

/**
 * Select at most 2 nearest ambient world vehicle emitters within range with velocity Doppler (SND-014).
 * Keeps vehicle bed strictly <= -24 LUFS (gain <= 0.058) so it never masks SAM locks or gunfire.
 */
export function selectNearestVehicleEmitters(listener, candidates = [], { maxSlots = 2, maxDistance = 52 } = {}) {
  if (!listener || !Number.isFinite(listener.x) || !Number.isFinite(listener.z) || !Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }
  const slotCap = clamp(Math.floor(Number.isFinite(maxSlots) ? maxSlots : 2), 1, 2);
  const rangeCap = Math.max(4, Number.isFinite(maxDistance) ? maxDistance : 52);
  const scored = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c || c.active === false || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
    const dx = c.x - listener.x;
    const dz = c.z - listener.z;
    const dy = Number.isFinite(c.y) && Number.isFinite(listener.y) ? (c.y - listener.y) * 0.45 : 0;
    const dist3d = Math.hypot(dx, dz, dy);
    if (dist3d > rangeCap) continue;
    const rawKind = String(c.kind || 'convoy').toLowerCase();
    const kind = Object.hasOwn(VEHICLE_EMITTER_PROFILES, rawKind)
      ? rawKind
      : (rawKind.includes('train') || rawKind.includes('rail') ? 'train'
        : rawKind.includes('boat') || rawKind.includes('lifeboat') || rawKind.includes('cutter') || rawKind.includes('vessel') ? 'cutter'
        : rawKind.includes('tender') ? 'tender'
        : rawKind.includes('gondola') || rawKind.includes('cable') ? 'gondola'
        : 'convoy');
    const profile = VEHICLE_EMITTER_PROFILES[kind];
    const cue = computeSpatialCue(listener, c);
    const atten = Math.pow(clamp(1 - dist3d / rangeCap, 0, 1), 1.15);
    const gain = clamp(profile.baseGain * (0.22 + 0.78 * atten), 0, 0.058);
    scored.push({
      id: c.id ?? `${kind}-${i}`,
      kind,
      distance: dist3d,
      pan: cue.pan,
      doppler: cue.doppler,
      closingSpeed: cue.closingSpeed,
      gain
    });
  }
  scored.sort((a, b) => a.distance - b.distance);
  return scored.slice(0, slotCap);
}
// Quiet effects-layer textures. Snow is mostly soft wind; fire adds sparse,
// filtered crackles. These fixed profiles never schedule per-frame one-shots.
const WEATHER_PROFILES = {
  rain: { wind: 0.13, cutoff: 700, detail: 0.13, detailHz: 3400, crackle: 0, gust: 0.028, rate: 0.13, gustCycleHz: 0.16 },
  snow: { wind: 0.20, cutoff: 480, detail: 0.026, detailHz: 1250, crackle: 0, gust: 0.038, rate: 0.085, gustCycleHz: 0.14 },
  embers: { wind: 0.16, cutoff: 280, detail: 0.022, detailHz: 1400, crackle: 0.17, gust: 0.026, rate: 0.11, gustCycleHz: 0.15 },
  ash: { wind: 0.18, cutoff: 340, detail: 0.050, detailHz: 1550, crackle: 0.07, gust: 0.034, rate: 0.095, gustCycleHz: 0.13 }
};

export const DISTRICT_AMBIENCE_PROFILES = Object.freeze({
  harbor: { id: 'harbor', sampleCue: 'amb_harbor_loop', busGain: 0.42, wind: 0.095, cutoff: 360, detail: 0.048, detailHz: 860, crackle: 0, rate: 0.075, accent: 'buoyBell' },
  canal: { id: 'canal', sampleCue: 'amb_canal_loop', busGain: 0.40, wind: 0.088, cutoff: 330, detail: 0.054, detailHz: 740, crackle: 0, rate: 0.085, accent: 'railHum' },
  islands: { id: 'islands', sampleCue: 'amb_islands_loop', busGain: 0.42, wind: 0.096, cutoff: 390, detail: 0.050, detailHz: 620, crackle: 0, rate: 0.070, accent: 'substationHum' },
  canyon: { id: 'canyon', sampleCue: 'amb_canyon_loop', busGain: 0.40, wind: 0.105, cutoff: 450, detail: 0.058, detailHz: 1120, crackle: 0.015, rate: 0.095, accent: 'canyonWhistle' },
  citadel: { id: 'citadel', sampleCue: 'amb_citadel_loop', busGain: 0.41, wind: 0.098, cutoff: 380, detail: 0.052, detailHz: 820, crackle: 0, rate: 0.080, accent: 'coastalSurf' },
  glacier: { id: 'glacier', sampleCue: null, busGain: 0.40, wind: 0.125, cutoff: 440, detail: 0.034, detailHz: 1180, crackle: 0, rate: 0.085, accent: 'polarIceCreak' },
  snow: { id: 'snow', sampleCue: null, busGain: 0.40, wind: 0.120, cutoff: 430, detail: 0.030, detailHz: 1150, crackle: 0, rate: 0.080, accent: 'polarIceCreak' }
});

export class AudioEngine {
  constructor() {
    this.context = null;
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this.paused = false;
    this.aircraft = 'helicopter';
    this._aircraftBlend = 0;
    this.intensity = 0;
    this._intensity = 0;
    this._biome = 'harbor';
    this._stageIndex = null;
    this._suiteMode = 'mission';
    this._harmony = getHarmonicContext('harbor', null, 'mission');
    this._silencePocketRemaining = 0;
    this._rescueExhaleRemaining = 0;
    this._bossActive = false;
    this._bossPhase = 0;
    this._bossVulnerableRemaining = 0;
    this._bossBed = null;
    this._bossNodes = [];
    this._overdrive = false;
    this._hotExfil = false;
    this._threat = { boss: false, samLock: 0, criticalHull: false, spotted: false, missileDist: Infinity };
    this._disposed = false;
    this._coopActive = false;
    this._hidden = typeof document !== 'undefined' && document.hidden;
    this._rotorState = { speed: 0, boost: false, active: true, altitude: 18, climb: 0, bankRate: 0, lowCover: false, surface: 'dust', winching: false, winchLoad: 0, hpRatio: 1 };
    this._engineSpool = 1;
    this._engineSpoolActive = false;
    this._engineCoastdown = 0;
    this._rotorNodes = [];
    this._bladeSlapTimer = 0;
    this._bviPhase = 0;
    this.analyser = null;
    this._fftBytes = new Uint8Array(32);
    this._spectrum = new Float32Array(16);
    this._transientEnergy = { subBass: 0, midAlert: 0, highTransient: 0, sonarPing: 0 };
    this._telemetry = {
      subBass: 0,
      rotorBand: 0,
      midAlert: 0,
      highTransient: 0,
      bladeSlapPulse: 0,
      bviIntensity: 0,
      samDoppler: 0,
      winchHum: 0,
      engineDamageFlutter: 0
    };
    this._impulses = [];
    this._lastImpulseTime = new Map();
    this._clock = 0;
    this._weatherState = { kind: 'none', intensity: 0, active: false };
    this._flightAmbienceActive = false;
    this._districtAccentTimer = 3.2;
    this._pendingBlackoutSirenTimer = 0;
    this._blackoutGridDark = false;
    this._frontIntensity = 0;
    this._weatherNodes = [];
    this._vehicleSlots = [];
    this._vehicleNodes = [];
    this._activeVehicleEmitters = [];
    this._fxNodes = [];
    this._weatherBuffer = null;
    this._canopyBuffer = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.musicFilter = null;
    this.punchBus = null;
    this.punchShaper = null;
    this._busVolumes = { master: 1, music: 1, sfx: 1, ambience: 1 };
    this._dynamicRangeMode = 'theater';
    this._spatialMode = 'hrtf';
    this.sfxBus = null;
    this.uiBus = null;
    this.aircraftBus = null;
    this.aircraftDuckGain = null;
    this.ambienceBus = null;
    this.musicVolumeBus = null;
    this.musicDuckGain = null;
    this.ambienceDuckGain = null;
    this.ambienceDeMaskFilter = null;
    this.nightWarmthFilter = null;
    this.limiter = null;
    this.buses = { master: null, music: null, sfx: null, ambience: null };
    this._duck = {
      active: false,
      hold: 0,
      musicTarget: 1,
      ambienceTarget: 1,
      aircraftTarget: 1,
      musicCurrent: 1,
      ambienceCurrent: 1,
      aircraftCurrent: 1,
      attackSec: 0.015,
      releaseSec: 0.25
    };
    this.samples = new AcousticSampleBank();
    this.radioSamples = new AcousticSampleBank({ baseUrl: './audio/radio', cues: RADIO_VOICE_FILES, maxOneShots: 4 });
    this._sampleUnlockPromise = null;
    this._radioUnlockPromise = null;
    this._radioVoiceMode = 'off';
    this._activeRadioLine = null;
    this._lastTacticalRadioTime = -Infinity;
    this._sortieRadioSpoken = new Set();
    this._radioCaptionListeners = new Set();
    this._sampleLoops = {};
    this._voices = new Set();
    this._lastSound = new Map();
    this._nextStepTime = 0;
    this._step = 0;
    this._resumeAttempt = null;
    this._resumeAfter = 0;
    this._noiseBuffer = null;
    this._visibilityHandler = () => {
      this._hidden = document.hidden;
      this._syncOutput();
      if (this._hidden) this._stopVoices();
      else {
        this._resetMusicClock();
        this._resumeIfAllowed();
      }
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._visibilityHandler);
  }

  /** Call directly inside the original gesture, not from a delayed callback. */
  async unlock() {
    if (this._disposed) return false;
    try {
      if (!this.context) {
        const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioContextClass) return false;
        this.context = new AudioContextClass({ latencyHint: 'interactive' });
        this._createGraph();
      }
      const ctx = this.context;
      // Calling resume before the first await retains Safari's gesture grant.
      const resume = ctx.state !== 'running' ? ctx.resume() : Promise.resolve();
      // A tiny silent buffer also unlocks older iOS Web Audio implementations.
      const source = ctx.createBufferSource();
      source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      source.connect(this.master);
      source.onended = () => source.disconnect();
      source.start();
      await resume;
      if (this._disposed || ctx.state === 'closed') return false;
      this.unlocked = ctx.state === 'running';
      if (this.unlocked) {
        this._sampleUnlockPromise = this.samples.unlock(ctx);
        this._sampleUnlockPromise.catch(() => false);
        if (this._radioVoiceMode !== 'off') {
          this._radioUnlockPromise = this.radioSamples.unlock(ctx);
          this._radioUnlockPromise.catch(() => false);
        }
      }
      this._resetMusicClock();
      this._syncOutput();
      return this.unlocked;
    } catch {
      // Playback remains optional on devices that refuse an audio context.
      return false;
    }
  }

  setBusVolumes(volumes = {}) {
    if (!volumes || typeof volumes !== 'object') return this.getBusVolumes();
    for (const bus of ['master', 'music', 'sfx', 'ambience']) {
      if (Object.hasOwn(volumes, bus) && volumes[bus] !== undefined && volumes[bus] !== null) {
        const numeric = Number(volumes[bus]);
        if (Number.isFinite(numeric)) {
          this._busVolumes[bus] = clamp(numeric, 0, 1);
        }
      }
    }
    this._syncBusVolumes();
    this._syncOutput();
    return this.getBusVolumes();
  }

  getBusVolumes() {
    return { ...this._busVolumes };
  }

  _syncBusVolumes() {
    if (!this.context || this._disposed || this.context.state === 'closed') return;
    if (this.sfxBus) this._target(this.sfxBus.gain, this._busVolumes.sfx, 0.035);
    if (this.ambienceBus) this._target(this.ambienceBus.gain, this._busVolumes.ambience, 0.035);
    if (this.musicVolumeBus) this._target(this.musicVolumeBus.gain, this._busVolumes.music, 0.035);
  }

  getDuckState() {
    return {
      active: this._duck.active,
      hold: this._duck.hold,
      musicGain: this._duck.musicCurrent,
      ambienceGain: this._duck.ambienceCurrent,
      musicDb: 20 * Math.log10(Math.max(1e-4, this._duck.musicCurrent)),
      ambienceDb: 20 * Math.log10(Math.max(1e-4, this._duck.ambienceCurrent))
    };
  }

  _createGraph() {
    const ctx = this.context;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 10;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.18;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1.5;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.08;

    // 4-bus architecture: sfx, ambience, and music feed master; ducking sits upstream of user volume sliders.
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this._busVolumes.sfx;
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = this._busVolumes.ambience;
    this.musicVolumeBus = ctx.createGain();
    this.musicVolumeBus.gain.value = this._busVolumes.music;
    this.buses = {
      master: this.master,
      music: this.musicVolumeBus,
      sfx: this.sfxBus,
      ambience: this.ambienceBus
    };
    this.sfxBus.connect(this.master);
    this.ambienceBus.connect(this.master);
    this.musicVolumeBus.connect(this.master);

    this.musicDuckGain = ctx.createGain();
    this.musicDuckGain.gain.value = this._duck.musicCurrent;
    this.ambienceDuckGain = ctx.createGain();
    this.ambienceDuckGain.gain.value = this._duck.ambienceCurrent;
    this.aircraftDuckGain = ctx.createGain();
    this.aircraftDuckGain.gain.value = this._duck.aircraftCurrent;
    this.aircraftBus = ctx.createGain();
    this.aircraftBus.gain.value = 0.86;
    this.musicDuckGain.connect(this.musicVolumeBus);
    this.ambienceDuckGain.connect(this.ambienceBus);
    this.aircraftDuckGain.connect(this.aircraftBus);
    this.aircraftBus.connect(this.sfxBus);

    this.effectsBus = ctx.createGain();
    this.effectsBus.gain.value = 0.68;
    this.uiBus = ctx.createGain();
    this.uiBus.gain.value = 0.68;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicEnabled ? 0.18 : 0;
    this.rotorBus = ctx.createGain();
    this.rotorBus.gain.value = 0;
    this.weatherBus = ctx.createGain();
    this.weatherBus.gain.value = 0;
    this.effectsBus.connect(this.sfxBus);
    this.uiBus.connect(this.sfxBus);
    this.rotorBus.connect(this.aircraftDuckGain);
    if (typeof ctx.createBiquadFilter === 'function') {
      this.musicFilter = ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 18000;
      this.musicFilter.Q.value = 0.5;
      this.musicBus.connect(this.musicFilter).connect(this.musicDuckGain);
      this._fxNodes.push(this.musicFilter);

      // Single gentle midrange de-masking pocket (~520 Hz, -3.2 dB) on weather ambience only.
      this.ambienceDeMaskFilter = ctx.createBiquadFilter();
      this.ambienceDeMaskFilter.type = 'peaking';
      this.ambienceDeMaskFilter.frequency.value = 520;
      this.ambienceDeMaskFilter.Q.value = 1.2;
      if (this.ambienceDeMaskFilter.gain && typeof this.ambienceDeMaskFilter.gain.value === 'number') {
        this.ambienceDeMaskFilter.gain.value = -3.2;
      }
      this.weatherBus.connect(this.ambienceDeMaskFilter);
      this.ambienceDeMaskFilter.connect(this.ambienceDuckGain);
      this._fxNodes.push(this.ambienceDeMaskFilter);
    } else {
      this.musicBus.connect(this.musicDuckGain);
      this.weatherBus.connect(this.ambienceDuckGain);
    }
    if (typeof ctx.createWaveShaper === 'function') {
      this.punchBus = ctx.createGain();
      this.punchBus.gain.value = 0.92;
      this.punchShaper = ctx.createWaveShaper();
      const shaperLen = 2049;
      const shaperMid = (shaperLen - 1) / 2;
      const shaperNorm = Math.tanh(1.45);
      const curve = new Float32Array(shaperLen);
      for (let i = 0; i < shaperLen; i++) {
        const x = (i - shaperMid) / shaperMid;
        curve[i] = Math.tanh(x * 1.45) / shaperNorm;
      }
      this.punchShaper.curve = curve;
      this.punchShaper.oversample = '4x';
      this.punchBus.connect(this.punchShaper).connect(this.effectsBus);
      this._fxNodes.push(this.punchBus, this.punchShaper);
    } else {
      this.punchBus = this.effectsBus;
    }
    if (typeof ctx.createConvolver === 'function') {
      try {
        this.reverbNode = ctx.createConvolver();
        this.reverbGain = ctx.createGain();
        this.reverbGain.gain.value = 0.16;
        this._updateReverbBiome(this._biome);
        this.effectsBus.connect(this.reverbNode);
        this.reverbNode.connect(this.reverbGain).connect(this.sfxBus);
        this._fxNodes.push(this.reverbNode, this.reverbGain);
      } catch {
        this.reverbNode = null;
        this.reverbGain = null;
      }
    }
    if (typeof ctx.createDelay === 'function') {
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.17;
      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.value = 1450;
      const fb = ctx.createGain();
      fb.gain.value = 0.16;
      const wet = ctx.createGain();
      wet.gain.value = 0.08;
      this.effectsBus.connect(delay);
      delay.connect(toneFilter);
      toneFilter.connect(fb);
      fb.connect(delay);
      toneFilter.connect(wet);
      wet.connect(this.sfxBus);
      this._fxNodes.push(delay, toneFilter, fb, wet);
    }
    let preCompressor = this.master;
    if (typeof ctx.createBiquadFilter === 'function') {
      this.nightWarmthFilter = ctx.createBiquadFilter();
      this.nightWarmthFilter.type = 'peaking';
      this.nightWarmthFilter.frequency.value = 195;
      this.nightWarmthFilter.Q.value = 0.9;
      if (this.nightWarmthFilter.gain && typeof this.nightWarmthFilter.gain.value === 'number') {
        this.nightWarmthFilter.gain.value = 0;
      }
      this.master.connect(this.nightWarmthFilter);
      preCompressor = this.nightWarmthFilter;
      this._fxNodes.push(this.nightWarmthFilter);
    }
    if (typeof ctx.createAnalyser === 'function') {
      try {
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.72;
        preCompressor.connect(this.analyser);
        this.analyser.connect(this.compressor);
        this._fxNodes.push(this.analyser);
      } catch {
        this.analyser = null;
        preCompressor.connect(this.compressor);
      }
    } else {
      preCompressor.connect(this.compressor);
    }
    this.compressor.connect(this.limiter);
    this.limiter.connect(ctx.destination);
    this._applyDynamicRangePreset();

    // One reusable, seamless pink/brown aerodynamic noise buffer. No allocations per frame.
    const length = Math.max(4096, Math.floor(ctx.sampleRate * 4));
    const fadeLen = Math.min(4096, Math.floor(length / 8));
    const totalLen = length + fadeLen;
    const raw = new Float32Array(totalLen);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0;
    for (let i = 0; i < totalLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      brown = (brown + 0.028 * white) / 1.028;
      raw[i] = pink * 0.45 + brown * 1.15;
    }
    this._noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      let s = raw[i];
      if (i < fadeLen) {
        const t = i / fadeLen;
        const wIn = Math.sin(t * Math.PI * 0.5);
        const wOut = Math.cos(t * Math.PI * 0.5);
        s = raw[i] * wIn + raw[length + i] * wOut;
      }
      channel[i] = s;
    }
    // Gentle circular 1-pole air-damping pass guarantees zero wrap click and removes harsh static sizzle.
    let lp = channel[length - 1];
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < length; i++) {
        lp += (channel[i] - lp) * 0.28;
        channel[i] = lp;
      }
    }
    const seamDelta = channel[0] - channel[length - 1];
    const seamSpan = Math.min(256, length - 1);
    for (let k = 0; k < seamSpan; k++) {
      const w = 0.5 * (1 + Math.cos((k / seamSpan) * Math.PI));
      channel[length - 1 - k] += seamDelta * w;
    }
    let sum = 0;
    for (let i = 0; i < length; i++) sum += channel[i];
    const mean = sum / length;
    let peak = 1e-6;
    for (let i = 0; i < length; i++) {
      channel[i] -= mean;
      const a = Math.abs(channel[i]);
      if (a > peak) peak = a;
    }
    const norm = 0.78 / peak;
    for (let i = 0; i < length; i++) channel[i] *= norm;
    this._createRotor();
    this._createWeather();
    this._createVehiclePool();
    this._createBossBed();
    ctx.onstatechange = () => {
      if (this._disposed) return;
      if (ctx.state === 'running') {
        this._resetMusicClock();
        this._syncOutput();
      } else {
        // An interrupted iOS context may preserve scheduled nodes. Discard them
        // so a resumed device never plays a delayed burst of old game sounds.
        this._stopVoices();
        this._resetMusicClock();
      }
    };
  }

  _createRotor() {
    const ctx = this.context;
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.value = 48;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 24;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.13;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.12;
    const blade = ctx.createOscillator();
    blade.type = 'sine';
    blade.frequency.value = 16;
    const bladeDepth = ctx.createGain();
    bladeDepth.gain.value = 0.065;
    blade.connect(bladeDepth);
    bladeDepth.connect(bodyGain.gain);
    body.connect(bodyGain).connect(this.rotorBus);
    sub.connect(subGain).connect(this.rotorBus);
    const air = ctx.createBufferSource();
    air.buffer = this._noiseBuffer;
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 460;
    airFilter.Q.value = 0.5;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.035;
    air.connect(airFilter).connect(airGain).connect(this.rotorBus);
    const turbine = ctx.createOscillator();
    turbine.type = 'sawtooth';
    turbine.frequency.value = 210;
    const turbineFilter = ctx.createBiquadFilter();
    turbineFilter.type = 'bandpass';
    turbineFilter.frequency.value = 540;
    turbineFilter.Q.value = 1.6;
    const turbineGain = ctx.createGain();
    turbineGain.gain.value = 0.012;
    turbine.connect(turbineFilter).connect(turbineGain).connect(this.rotorBus);

    // Continuous BVI (Blade-Vortex Interaction) slap modulator + tail-rotor overtone
    const bviOsc = ctx.createOscillator();
    bviOsc.type = 'sawtooth';
    bviOsc.frequency.value = 116;
    const bviFilter = ctx.createBiquadFilter();
    bviFilter.type = 'bandpass';
    bviFilter.frequency.value = 380;
    bviFilter.Q.value = 1.85;
    const bviGain = ctx.createGain();
    bviGain.gain.value = 0;
    const bviPulseDepth = ctx.createGain();
    bviPulseDepth.gain.value = 0;
    blade.connect(bviPulseDepth);
    bviPulseDepth.connect(bviGain.gain);
    bviOsc.connect(bviFilter).connect(bviGain).connect(this.rotorBus);

    const tailOsc = ctx.createOscillator();
    tailOsc.type = 'triangle';
    tailOsc.frequency.value = 192;
    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'bandpass';
    tailFilter.frequency.value = 620;
    tailFilter.Q.value = 1.4;
    const tailGain = ctx.createGain();
    tailGain.gain.value = 0.014;
    tailOsc.connect(tailFilter).connect(tailGain).connect(this.rotorBus);

    // Afterburner boost noise swell + mechanical hoist hum + incoming SAM Doppler tone
    const boostNoise = ctx.createBufferSource();
    boostNoise.buffer = this._noiseBuffer;
    boostNoise.loop = true;
    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 780;
    boostFilter.Q.value = 0.7;
    const boostGain = ctx.createGain();
    boostGain.gain.value = 0;
    boostNoise.connect(boostFilter).connect(boostGain).connect(this.rotorBus);

    const winchOsc = ctx.createOscillator();
    winchOsc.type = 'sawtooth';
    winchOsc.frequency.value = 165;
    const winchFilter = ctx.createBiquadFilter();
    winchFilter.type = 'bandpass';
    winchFilter.frequency.value = 460;
    winchFilter.Q.value = 2.0;
    const winchGain = ctx.createGain();
    winchGain.gain.value = 0;
    winchOsc.connect(winchFilter).connect(winchGain).connect(this.rotorBus);

    const samOsc = ctx.createOscillator();
    samOsc.type = 'triangle';
    samOsc.frequency.value = 880;
    const samGain = ctx.createGain();
    samGain.gain.value = 0;
    samOsc.connect(samGain).connect(this.effectsBus);

    body.start();
    sub.start();
    blade.start();
    air.start();
    turbine.start();
    bviOsc.start();
    tailOsc.start();
    boostNoise.start(0, 0.4);
    winchOsc.start();
    samOsc.start();
    this._rotor = {
      body, sub, bodyGain, subGain, blade, bladeDepth, air, airFilter, airGain,
      turbine, turbineFilter, turbineGain, bviOsc, bviFilter, bviGain, bviPulseDepth,
      tailOsc, tailFilter, tailGain, boostFilter, boostGain, winchOsc, winchFilter, winchGain, samOsc, samGain
    };
    this._rotorNodes = [
      body, sub, bodyGain, subGain, blade, bladeDepth, air, airFilter, airGain,
      turbine, turbineFilter, turbineGain, bviOsc, bviFilter, bviGain, bviPulseDepth,
      tailOsc, tailFilter, tailGain, boostNoise, boostFilter, boostGain, winchOsc, winchFilter, winchGain, samOsc, samGain
    ];
  }

  _createReverbIR(seconds = 1.2, decay = 2.8) {
    const ctx = this.context;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    const fadeIn = Math.max(1, Math.floor(ctx.sampleRate * 0.004));
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      let peak = 1e-6;
      for (let i = 0; i < len; i++) {
        const frac = i / len;
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency air absorption along the reverb tail eliminates static hiss.
        const alpha = 0.42 * (1 - 0.84 * frac);
        lp += (white - lp) * alpha;
        const env = Math.pow(1 - frac, decay) * (i < fadeIn ? Math.sin((i / fadeIn) * Math.PI * 0.5) : 1);
        const v = lp * env;
        data[i] = v;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
      const norm = 0.34 / peak;
      for (let i = 0; i < len; i++) data[i] *= norm;
    }
    return ir;
  }

  _updateReverbBiome(kind) {
    if (!this.reverbNode || !this.context || this._disposed) return;
    const profiles = {
      canyon: [1.85, 2.2, 0.21],
      citadel: [1.75, 2.3, 0.2],
      snow: [1.45, 2.7, 0.16],
      glacier: [1.55, 2.5, 0.18],
      wildfire: [1.15, 3.0, 0.15],
      volcano: [1.3, 2.9, 0.17],
    };
    const key = profiles[kind] ? kind : 'default';
    const [sec, dec, wet] = profiles[kind] || [1.1, 3.2, 0.14];
    if (this._reverbBiomeKey !== key) {
      this._reverbBiomeKey = key;
      this.reverbNode.buffer = this._createReverbIR(sec, dec);
    }
    if (this.reverbGain) this._target(this.reverbGain.gain, wet, 0.08);
  }

  _createWeather() {
    const ctx = this.context, nodes = this._weatherNodes;
    // A bounded six-second texture is created once, only after gesture unlock.
    // Its softened edges and low output level avoid sharp looping clicks.
    const length = Math.floor(ctx.sampleRate * 6);
    this._weatherBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = this._weatherBuffer.getChannelData(0);
    const decay = Math.exp(-1 / (ctx.sampleRate * 0.012));
    let envelope = 0, smooth = 0, wPeak = 1e-6;
    for (let i = 0; i < length; i++) {
      if (Math.random() < 7 / ctx.sampleRate) envelope = Math.min(1, envelope + 0.2 + Math.random() * 0.55);
      envelope *= decay;
      const white = Math.random() * 2 - 1;
      smooth = smooth * 0.88 + white * 0.12;
      const edge = Math.min(1, i / 512, (length - 1 - i) / 512);
      const s = (white * 0.24 + smooth * 0.76) * envelope * edge;
      samples[i] = s;
      const a = Math.abs(s);
      if (a > wPeak) wPeak = a;
    }
    const wNorm = Math.min(1, 0.72 / wPeak);
    for (let i = 0; i < length; i++) samples[i] *= wNorm;
    const layer = (buffer, type, frequency, pan, offset = 0) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.55;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain);
      nodes.push(source, filter, gain);
      if (pan && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        gain.connect(panner).connect(this.weatherBus);
        nodes.push(panner);
      } else gain.connect(this.weatherBus);
      source.start(0, offset);
      return { source, filter, gain };
    };
    const wind = layer(this._noiseBuffer, 'lowpass', 480, 0);
    const detail = layer(this._noiseBuffer, 'bandpass', 1200, 0.25, 0.63);
    const crackle = layer(this._weatherBuffer, 'lowpass', 2400, -0.18);
    const gust = ctx.createOscillator();
    gust.type = 'sine';
    gust.frequency.value = 0.065;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 0;
    gust.connect(gustDepth).connect(wind.gain.gain);
    gust.start();
    nodes.push(gust, gustDepth);

    // Pre-allocated canopy rain/hail patter loop routed into weatherBus (zero per-frame nodes).
    const canopyLen = Math.max(1, Math.floor(ctx.sampleRate * 4));
    this._canopyBuffer = ctx.createBuffer(1, canopyLen, ctx.sampleRate);
    const canopySamples = this._canopyBuffer.getChannelData(0);
    const dropDecay = Math.exp(-1 / (ctx.sampleRate * 0.0045));
    let dropEnv = 0, dropSmooth = 0, cPeak = 1e-6;
    for (let i = 0; i < canopyLen; i++) {
      if (Math.random() < 26 / ctx.sampleRate) dropEnv = Math.min(1, dropEnv + 0.35 + Math.random() * 0.65);
      dropEnv *= dropDecay;
      const white = Math.random() * 2 - 1;
      dropSmooth = dropSmooth * 0.62 + white * 0.38;
      const edge = Math.min(1, i / 384, (canopyLen - 1 - i) / 384);
      const s = dropSmooth * (0.04 + dropEnv * 0.96) * edge;
      canopySamples[i] = s;
      const a = Math.abs(s);
      if (a > cPeak) cPeak = a;
    }
    const cNorm = Math.min(1, 0.72 / cPeak);
    for (let i = 0; i < canopyLen; i++) canopySamples[i] *= cNorm;
    const patterSource = ctx.createBufferSource();
    patterSource.buffer = this._canopyBuffer;
    patterSource.loop = true;
    const patterHp = ctx.createBiquadFilter();
    patterHp.type = 'highpass';
    patterHp.frequency.value = 1250;
    patterHp.Q.value = 0.65;
    const patterBp = ctx.createBiquadFilter();
    patterBp.type = 'bandpass';
    patterBp.frequency.value = 3300;
    patterBp.Q.value = 0.95;
    const patterGain = ctx.createGain();
    patterGain.gain.value = 0;
    patterSource.connect(patterHp).connect(patterBp).connect(patterGain).connect(this.weatherBus);
    patterSource.start(0, 0.25);
    nodes.push(patterSource, patterHp, patterBp, patterGain);

    this._weather = {
      wind,
      detail,
      crackle,
      gust,
      gustDepth,
      canopyPatter: { source: patterSource, highpass: patterHp, bandpass: patterBp, gain: patterGain }
    };
  }

  _createVehiclePool() {
    const ctx = this.context;
    this._vehicleSlots = [];
    this._vehicleNodes = [];
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 96;
      const oscFilter = ctx.createBiquadFilter();
      oscFilter.type = 'lowpass';
      oscFilter.frequency.value = 540;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.45;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 6.0;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0;
      lfo.connect(lfoDepth);
      lfoDepth.connect(oscGain.gain);

      const noise = ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 720;
      noiseFilter.Q.value = 1.2;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.55;

      const slotGain = ctx.createGain();
      slotGain.gain.value = 0;
      osc.connect(oscFilter).connect(oscGain).connect(slotGain);
      noise.connect(noiseFilter).connect(noiseGain).connect(slotGain);

      let panner = null;
      if (typeof ctx.createStereoPanner === 'function') {
        panner = ctx.createStereoPanner();
        panner.pan.value = 0;
        slotGain.connect(panner).connect(this.effectsBus);
        this._vehicleNodes.push(panner);
      } else {
        slotGain.connect(this.effectsBus);
      }
      osc.start();
      lfo.start();
      noise.start(0, i * 0.37);
      this._vehicleNodes.push(osc, oscFilter, oscGain, lfo, lfoDepth, noise, noiseFilter, noiseGain, slotGain);
      this._vehicleSlots.push({ osc, oscFilter, oscGain, lfo, lfoDepth, noiseFilter, noiseGain, slotGain, panner, activeId: null });
    }
  }

  /** Update the 2-slot ambient vehicle proximity & Doppler pool (train, cutter, tender, convoy, gondola, SND-014). */
  updateAmbientVehicles(listener, candidates = [], opts = {}) {
    const selected = selectNearestVehicleEmitters(listener, candidates, opts);
    this._activeVehicleEmitters = selected;
    if (!this.context || this._disposed || this.context.state === 'closed' || this._vehicleSlots.length === 0) {
      return selected;
    }
    const live = this._canPlay();
    for (let i = 0; i < this._vehicleSlots.length; i++) {
      const slot = this._vehicleSlots[i];
      const emitter = live ? selected[i] : null;
      if (!emitter) {
        slot.activeId = null;
        this._target(slot.slotGain.gain, 0, 0.08);
        this._target(slot.lfoDepth.gain, 0, 0.08);
        continue;
      }
      const profile = VEHICLE_EMITTER_PROFILES[emitter.kind] || VEHICLE_EMITTER_PROFILES.convoy;
      slot.activeId = emitter.id;
      slot.osc.type = profile.oscType;
      this._target(slot.osc.frequency, profile.oscHz * emitter.doppler, 0.09);
      this._target(slot.oscFilter.frequency, clamp((420 + profile.oscHz * 2.2) * emitter.doppler, 220, 1800), 0.1);
      this._target(slot.lfo.frequency, profile.pulseHz * emitter.doppler, 0.1);
      this._target(slot.lfoDepth.gain, profile.pulseDepth, 0.1);
      slot.noiseFilter.Q.value = profile.noiseQ;
      this._target(slot.noiseFilter.frequency, clamp(profile.noiseHz * emitter.doppler, 260, 2600), 0.09);
      this._target(slot.slotGain.gain, emitter.gain, 0.1);
      if (slot.panner?.pan) {
        this._target(slot.panner.pan, emitter.pan, 0.08);
      }
    }
    return selected;
  }

  getActiveVehicleEmitterCount() {
    return this._activeVehicleEmitters.length;
  }

  getVehicleEmitters() {
    return this._activeVehicleEmitters.map((e) => ({ ...e }));
  }

  _createBossBed() {
    const ctx = this.context;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 62;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 540;
    filter.Q.value = 1.4;
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.55;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 2.4;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0;
    lfo.connect(lfoDepth);
    lfoDepth.connect(oscGain.gain);

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 820;
    noiseFilter.Q.value = 1.6;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.35;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter).connect(oscGain).connect(gain);
    noise.connect(noiseFilter).connect(noiseGain).connect(gain);
    gain.connect(this.effectsBus);

    osc.start();
    lfo.start();
    noise.start(0, 1.15);
    this._bossNodes = [osc, filter, oscGain, lfo, lfoDepth, noise, noiseFilter, noiseGain, gain];
    this._bossBed = { osc, filter, oscGain, lfo, lfoDepth, noiseFilter, noiseGain, gain };
  }

  _updateBossBed(delta) {
    if (this._bossVulnerableRemaining > 0) {
      this._bossVulnerableRemaining = Math.max(0, this._bossVulnerableRemaining - delta);
    }
    if (!this._bossBed || !this.context || this._disposed || this.context.state === 'closed') return;
    if (!this._canPlay() || !this._bossActive) {
      this._target(this._bossBed.gain.gain, 0, 0.06);
      this._target(this._bossBed.lfoDepth.gain, 0, 0.06);
      return;
    }
    const stageIdx = clamp(this._stageIndex ?? 0, 0, 9);
    const id = BOSS_AUDIO_IDENTITIES[stageIdx] || BOSS_AUDIO_IDENTITIES[0];
    const phase = Math.max(1, this._bossPhase || 1);
    const pitchMult = phase >= 3 ? 1.26 : (phase === 2 ? 1.13 : 1.0);
    const pulseMult = phase >= 3 ? 1.95 : (phase === 2 ? 1.42 : 1.0);
    const cutoffMult = (phase >= 3 ? 1.75 : (phase === 2 ? 1.35 : 1.0)) * (this._bossVulnerableRemaining > 0 ? 1.32 : 1.0);
    const samLock = this._threat?.samLock ?? 0;
    const samDuck = samLock >= 0.35 ? 0.25 : 1.0;
    const baseGain = (phase >= 3 ? 0.062 : (phase === 2 ? 0.050 : 0.040)) * samDuck;

    this._bossBed.osc.type = id.bedType;
    this._target(this._bossBed.osc.frequency, id.bedHz * pitchMult, 0.12);
    this._target(this._bossBed.filter.frequency, clamp((380 + id.bedHz * 3.2) * cutoffMult, 240, 2600), 0.12);
    this._target(this._bossBed.lfo.frequency, id.pulseHz * pulseMult, 0.12);
    this._target(this._bossBed.lfoDepth.gain, 0.18, 0.12);
    this._target(this._bossBed.noiseFilter.frequency, clamp(id.noiseHz * (0.9 + 0.15 * phase), 320, 3200), 0.12);
    this._target(this._bossBed.gain.gain, baseGain, 0.10);
  }

  /**
   * Pass mission.weather and whether a flight is active. null clears ambience.
   * Weather is an effect: music-off leaves it on, while mute/pause/hidden gates
   * silence it. Setting a profile never unlocks or creates an audio context.
   */
  setWeather(weather = null, active = true) {
    const flightActive = weather && typeof weather.active === 'boolean' ? weather.active : Boolean(active);
    const kind = Object.hasOwn(WEATHER_PROFILES, weather?.kind) ? weather.kind : 'none';
    const intensity = kind === 'none' ? 0 : clamp(weather?.intensity ?? 0.65);
    const enabled = flightActive && kind !== 'none' && intensity > 0;
    const previous = this._weatherState;
    const prevFlight = this._flightAmbienceActive;
    this._flightAmbienceActive = flightActive;
    if (previous.kind === kind && previous.intensity === intensity && previous.active === enabled && prevFlight === flightActive) return;
    this._weatherState = { kind, intensity, active: enabled };
    this._syncWeather();
  }

  setWeatherFront(intensity = 0) {
    const next = clamp(intensity, 0, 1);
    if (Math.abs(next - this._frontIntensity) < 0.015) return;
    this._frontIntensity = next;
    this._syncWeather();
  }

  _syncWeather(immediateMod = false) {
    if (!this._weather || this._disposed || this.context.state === 'closed') return;
    const state = this._weatherState;
    const front = this._frontIntensity || 0;
    const altitude = Number.isFinite(this._rotorState?.altitude) ? this._rotorState.altitude : 18;
    const climb = Number.isFinite(this._rotorState?.climb) ? this._rotorState.climb : 0;
    const altNorm = clamp((altitude - 14) / 40, 0, 1);
    const climbShear = clamp(Math.max(0, climb) / 10, 0, 1);
    const districtProfile = DISTRICT_AMBIENCE_PROFILES[this._biome] || DISTRICT_AMBIENCE_PROFILES.harbor;
    const clearDistrictActive = !state.active && this._flightAmbienceActive && this._suiteMode !== 'hangar';
    const audible = this._canPlay() && (state.active || clearDistrictActive || front > 0.02);

    const tc = immediateMod ? 0.12 : 0.45;
    if (state.active) {
      const profile = WEATHER_PROFILES[state.kind] || WEATHER_PROFILES.snow;
      const gustHz = profile.gustCycleHz || 0.14;
      const gustEnv = clamp(
        0.74 + 0.28 * Math.sin(this._clock * gustHz * Math.PI * 2) + 0.16 * Math.sin(this._clock * gustHz * 0.43 * Math.PI * 2 + 1.1),
        0.46,
        1.22
      );
      const baseGain = state.intensity * 0.62 * gustEnv * (0.94 + altNorm * 0.16);
      const frontGain = front * 0.28;
      this._target(this.weatherBus.gain, audible ? clamp(baseGain + frontGain, 0, 0.95) : 0, audible ? tc : 0.035);
      this._target(this._weather.wind.filter.frequency, profile.cutoff * (1 + front * 0.35 + altNorm * 0.68 + climbShear * 0.30) * (0.88 + 0.24 * gustEnv), tc);
      const windTarget = profile.wind * (1 + front * 0.45 + altNorm * 0.22) * (0.85 + 0.25 * gustEnv);
      this._target(this._weather.wind.gain.gain, windTarget, tc);
      this._target(this._weather.detail.filter.frequency, profile.detailHz * (1 + altNorm * 0.22 + climbShear * 0.15), tc);
      this._target(this._weather.detail.gain.gain, profile.detail * (1 + front * 0.35 + altNorm * 0.30) * gustEnv, tc);
      this._target(this._weather.crackle.gain.gain, profile.crackle * (1 + front * 0.3) * (1 - altNorm * 0.35), tc);
      this._target(this._weather.gust.frequency, profile.rate * (1 + front * 0.5 + altNorm * 0.35), tc);
      this._target(this._weather.gustDepth.gain, Math.min(profile.gust * (1 + front * 0.85), windTarget * 0.82), tc);
    } else if (clearDistrictActive) {
      // SND-019: Clear-weather district bed attenuates smoothly above high altitude while wind-shear rises.
      const altAtten = clamp(1 - Math.max(0, altitude - 20) / 52, 0.42, 1);
      const breathe = 0.86 + 0.18 * Math.sin(this._clock * 0.11 * Math.PI * 2);
      const blackoutCut = this._blackoutGridDark && this._biome === 'islands' ? 0.58 : 1.0;
      const baseGain = districtProfile.busGain * altAtten * breathe * blackoutCut;
      const frontGain = front * 0.34;
      this._target(this.weatherBus.gain, audible ? clamp(baseGain + frontGain, 0, 0.90) : 0, audible ? tc : 0.035);
      this._target(this._weather.wind.filter.frequency, districtProfile.cutoff * (1 + front * 0.35 + altNorm * 0.72 + climbShear * 0.28), tc);
      const windTarget = districtProfile.wind * (0.85 + altNorm * 0.35 + front * 0.4);
      this._target(this._weather.wind.gain.gain, windTarget, tc);
      this._target(this._weather.detail.filter.frequency, districtProfile.detailHz * (1 + altNorm * 0.18), tc);
      this._target(this._weather.detail.gain.gain, districtProfile.detail * altAtten * blackoutCut, tc);
      this._target(this._weather.crackle.gain.gain, (districtProfile.crackle || 0) * altAtten, tc);
      this._target(this._weather.gust.frequency, districtProfile.rate * (1 + altNorm * 0.3), tc);
      this._target(this._weather.gustDepth.gain, Math.min(0.018, windTarget * 0.75), tc);
    } else {
      const profile = WEATHER_PROFILES.snow;
      const frontGain = front * 0.36;
      this._target(this.weatherBus.gain, audible ? clamp(frontGain, 0, 0.95) : 0, audible ? 0.45 : 0.035);
      const windTarget = profile.wind * (1 + front * 0.45);
      this._target(this._weather.wind.gain.gain, audible ? windTarget : 0, 0.25);
      this._target(this._weather.gustDepth.gain, audible ? Math.min(profile.gust, windTarget * 0.82) : 0, 0.25);
    }

    if (this._weather.canopyPatter) {
      const rainActive = state.active && state.kind === 'rain' ? state.intensity : 0;
      const hailScale = state.active && state.kind === 'snow' ? 0.65 : 1.0;
      const patterTarget = audible && (rainActive > 0 || front > 0.05)
        ? clamp(rainActive * 0.14 + front * 0.18 * hailScale, 0, 0.26)
        : 0;
      this._target(this._weather.canopyPatter.gain.gain, patterTarget, audible ? 0.35 : 0.035);
      this._target(this._weather.canopyPatter.bandpass.frequency, 2850 + front * 1650 + rainActive * 650, 0.4);
    }
  }

  setMuted(value) {
    this.muted = Boolean(value);
    this._syncOutput();
    if (this.muted) this._stopVoices();
    else {
      this._resetMusicClock();
      this._resumeIfAllowed();
    }
  }

  setMusicEnabled(value) {
    this.musicEnabled = Boolean(value);
    if (this.context && this.musicBus) this._target(this.musicBus.gain, this.musicEnabled && !this.paused ? 0.18 : 0, 0.08);
    if (!this.musicEnabled) this._stopVoices('music');
    this._resetMusicClock();
  }

  setPaused(value) {
    const changed = this.paused !== Boolean(value);
    this.paused = Boolean(value);
    if (!changed) return;
    this._syncOutput();
    if (this.paused) this._stopVoices('world');
    else {
      this._resetMusicClock();
      this._resumeIfAllowed();
    }
  }

  setDynamicRangeMode(mode = 'theater') {
    this._dynamicRangeMode = mode === 'night' ? 'night' : 'theater';
    this._applyDynamicRangePreset();
    return this._dynamicRangeMode;
  }

  getDynamicRangeMode() {
    return this._dynamicRangeMode;
  }

  _applyDynamicRangePreset() {
    if (!this.context || this._disposed || !this.compressor) return;
    const isNight = this._dynamicRangeMode === 'night';
    if (this.compressor.threshold) this.compressor.threshold.value = isNight ? -19 : -12;
    if (this.compressor.knee) this.compressor.knee.value = isNight ? 12 : 10;
    if (this.compressor.ratio) this.compressor.ratio.value = isNight ? 6.5 : 3.5;
    if (this.nightWarmthFilter?.gain && typeof this.nightWarmthFilter.gain.value === 'number') {
      this.nightWarmthFilter.gain.value = isNight ? 3.2 : 0;
    }
  }

  setSpatialMode(mode = 'hrtf') {
    this._spatialMode = mode === 'stereo' ? 'stereo' : 'hrtf';
    return this._spatialMode;
  }

  getSpatialMode() {
    return this._spatialMode;
  }

  /** Set VHF radio dispatch voice mode: 'on' | 'brief' | 'off' (SND-027). 'off' skips fetching ./audio/radio/. */
  setRadioVoiceMode(mode = 'brief') {
    const normalized = mode === 'on' ? 'on' : (mode === 'brief' ? 'brief' : 'off');
    this._radioVoiceMode = normalized;
    if (normalized === 'off') {
      this.radioSamples?.stopAll();
      if (this._activeRadioLine) {
        this._activeRadioLine = null;
        this._emitRadioCaption(null);
      }
    } else if (this.unlocked && this.context && this.context.state === 'running') {
      this._radioUnlockPromise = this.radioSamples.unlock(this.context);
      this._radioUnlockPromise.catch(() => false);
    }
    return this._radioVoiceMode;
  }

  getRadioVoiceMode() {
    return this._radioVoiceMode;
  }

  resetSortieRadioHistory() {
    this._sortieRadioSpoken.clear();
  }

  onRadioCaption(listener) {
    if (typeof listener !== 'function') return () => {};
    this._radioCaptionListeners.add(listener);
    return () => this._radioCaptionListeners.delete(listener);
  }

  _emitRadioCaption(payload) {
    for (const fn of this._radioCaptionListeners) {
      try { fn(payload); } catch { /* Listener errors never break audio. */ }
    }
  }

  getActiveRadioCaption() {
    if (!this._activeRadioLine) return null;
    const now = this.context?.currentTime ?? 0;
    if (now >= this._activeRadioLine.endsAt) {
      this._activeRadioLine = null;
      return null;
    }
    return { ...this._activeRadioLine };
  }

  setCoopActive(active) {
    this._coopActive = Boolean(active);
  }

  /**
   * Queue-disciplined VHF radio dispatch callout paired 1:1 with HUD #radio-caption metadata (SND-027).
   * Enforces max 1 active voice line, >= 4.0s tactical cooldown, and Brief-mode repeat suppression.
   */
  playRadioCallout(idOrEvent, opts = {}) {
    if (this._radioVoiceMode === 'off' || !this._canPlay()) return null;
    const isDirectId = Boolean(RADIO_CALLOUT_CATALOG[idOrEvent]);
    const resolvedId = isDirectId ? idOrEvent : EVENT_TO_RADIO_CALLOUT[idOrEvent];
    const spec = resolvedId ? RADIO_CALLOUT_CATALOG[resolvedId] : null;
    if (!spec) return null;
    if (spec.coopOnly && !isDirectId && !opts.coop && !this._coopActive) return null;

    const now = this.context.currentTime;
    if (this._activeRadioLine && now < this._activeRadioLine.endsAt) {
      return null;
    }
    if (spec.priority !== 'critical') {
      if (now - this._lastTacticalRadioTime < 4.0) return null;
      if (this._radioVoiceMode === 'brief' && this._sortieRadioSpoken.has(spec.id)) return null;
    }

    if (!this._radioUnlockPromise && this.context.state === 'running') {
      this._radioUnlockPromise = this.radioSamples.unlock(this.context);
      this._radioUnlockPromise.catch(() => false);
    }

    const decodedBuf = this.radioSamples?.getBuffer?.(spec.id);
    const decodedDuration = Number.isFinite(decodedBuf?.duration) && decodedBuf.duration > 0 ? decodedBuf.duration : 0;
    const durationSec = Math.max(spec.durationSec, decodedDuration);

    this._triggerDuck({ hold: Math.min(3.5, durationSec), musicDb: -3.5, ambienceDb: -5.5 });
    let playedSample = null;
    if (this.radioSamples?.has(spec.id)) {
      playedSample = this.radioSamples.playOneShot(spec.id, this.effectsBus, {
        time: now,
        volume: clamp(opts.volume ?? 0.62, 0.1, 1.0),
        playbackRate: 1.0,
        pitchJitter: 0,
        priority: spec.priority === 'critical' ? 2 : 1
      });
    }
    if (!playedSample) {
      // Studio VHF formant cadence fallback when offline in Node or while async radio pack finishes decoding
      this._squelch(now, 0, 0.75);
      const syllables = spec.priority === 'critical' ? [680, 860, 740] : [560, 690];
      syllables.forEach((f, idx) => {
        this._tone({
          time: now + 0.05 + idx * 0.14,
          duration: 0.11,
          frequency: f,
          endFrequency: f * 0.92,
          type: 'sawtooth',
          gain: 0.055,
          cutoff: 1950,
          attack: 0.008,
          release: 0.08
        });
      });
    }

    if (spec.priority !== 'critical') {
      this._lastTacticalRadioTime = now;
    }
    this._sortieRadioSpoken.add(spec.id);
    const payload = {
      id: spec.id,
      priority: spec.priority,
      captionText: spec.captionText,
      startTime: now,
      durationSec,
      endsAt: now + durationSec,
      containsSyntheticMedia: true
    };
    this._activeRadioLine = payload;
    this._emitRadioCaption({ ...payload });
    return { ...payload };
  }

  setIntensity(value) {
    this.intensity = clamp(value);
  }

  setBiome(kind = 'harbor') {
    const next = String(kind || 'harbor');
    this._suiteMode = 'mission';
    this._harmony = getHarmonicContext(next, this._stageIndex, 'mission');
    if (this._biome === next) return;
    this._biome = next;
    this._updateReverbBiome(next);
  }

  /** Activate mission.audioProfile.musicFamily, harmonic key/mode, or Hangar Nocturne suite (SND-006, SND-023). */
  setMissionAudioProfile({ stage = null, biome = null, mode = 'mission', musicFamily = null } = {}) {
    if (mode === 'hangar') {
      this._suiteMode = 'hangar';
      this._harmony = getHarmonicContext(this._biome, null, 'hangar');
      return this._harmony;
    }
    this._suiteMode = 'mission';
    this.resetSortieRadioHistory();
    this._stageIndex = Number.isInteger(stage) ? stage : null;
    const def = this._stageIndex != null ? getMissionDefinition(this._stageIndex) : null;
    const nextBiome = String(biome || def?.mapKind || this._biome || 'harbor');
    this._biome = nextBiome;
    this._harmony = getHarmonicContext(nextBiome, this._stageIndex, 'mission', musicFamily || def?.audioProfile?.musicFamily);
    this._updateReverbBiome(nextBiome);
    return this._harmony;
  }

  getActiveTempoBpm() {
    return this._harmony?.tempoBpm || 94;
  }

  /** Create a bounded negative-space breath before boss arrivals or grid blackouts (hard ceiling <= 1.8s, SND-025). */
  triggerSilencePocket({ duration = 0.8, musicDb = -12.0, ambienceDb = -10.0 } = {}) {
    const safeHold = clamp(duration, 0.1, 1.8);
    this._silencePocketRemaining = Math.max(this._silencePocketRemaining, safeHold);
    this._triggerDuck({ hold: safeHold, musicDb, ambienceDb, aircraftDb: -1.2, attack: 0.012, release: 0.35 });
    return safeHold;
  }

  /** Trigger a warm 2-bar solo pad + felt-mallet exhale after survivor offload (SND-025). */
  triggerRescueExhale(seconds = 3.2) {
    const safeSec = clamp(seconds, 0.5, 6.0);
    this._rescueExhaleRemaining = Math.max(this._rescueExhaleRemaining, safeSec);
    return safeSec;
  }

  setBossActive(active = false) {
    this._bossActive = Boolean(active);
    if (!this._bossActive) {
      this._bossPhase = 0;
      this._bossVulnerableRemaining = 0;
      if (this._bossBed && this.context && !this._disposed && this.context.state !== 'closed') {
        this._target(this._bossBed.gain.gain, 0, 0.05);
      }
    }
  }

  setBossPhase(phase = 0) {
    const n = Number.isFinite(phase) ? Math.max(0, Math.min(3, Math.floor(phase))) : 0;
    this._bossPhase = n;
    if (n > 0) this._bossActive = true;
  }

  setOverdrive(active = false) {
    this._overdrive = Boolean(active);
  }

  _currentNoteStep() {
    const baseStep = 60 / this.getActiveTempoBpm() / 2;
    if (this._suiteMode === 'hangar') return baseStep;
    if (this._bossPhase >= 3) return baseStep * 0.88;
    if (this._bossPhase === 2) return baseStep * 0.92;
    if (this._overdrive) return baseStep * 0.94;
    if (this._bossPhase === 1) return baseStep * 0.97;
    return baseStep;
  }

  setHotExfil(active = false) {
    this._hotExfil = Boolean(active);
  }

  setThreat({ boss = false, samLock = 0, criticalHull = false, spotted = false, missileDist = Infinity } = {}) {
    this._threat = {
      boss: Boolean(boss),
      samLock: clamp(samLock),
      criticalHull: Boolean(criticalHull),
      spotted: Boolean(spotted),
      missileDist: Number.isFinite(missileDist) ? missileDist : Infinity
    };
  }

  /** Select the engine voice without adding sources or changing the music mix. */
  setAircraft(mode = 'helicopter') {
    this.aircraft = mode === 'airplane' ? 'airplane' : 'helicopter';
    // A selection made before the first gesture starts directly in its chosen
    // voice. Switching an audible aircraft instead morphs smoothly in update().
    if (!this.context) this._aircraftBlend = this.aircraft === 'airplane' ? 1 : 0;
  }

  // Kept for both aircraft so existing callers retain the same speed/boost API.
  setRotor({ speed = 0, boost = false, active = true, altitude = 18, climb = 0, bankRate = 0, lowCover = false, surface = 'dust', winching = false, winchLoad = 0, hpRatio = 1 } = {}) {
    this._rotorState = {
      speed: clamp(speed),
      boost: Boolean(boost),
      active: Boolean(active),
      altitude: Number.isFinite(altitude) ? altitude : 18,
      climb: Number.isFinite(climb) ? climb : 0,
      bankRate: Number.isFinite(bankRate) ? clamp(bankRate, -10, 10) : 0,
      lowCover: Boolean(lowCover),
      surface: String(surface || 'dust'),
      winching: Boolean(winching),
      winchLoad: clamp(winchLoad, 0, 1),
      hpRatio: clamp(Number.isFinite(hpRatio) ? hpRatio : 1, 0, 1)
    };
  }

  /** Trigger a 1.7s turbine/rotor startup spool-up envelope on mission deployment (SND-010). */
  triggerStartupSpool() {
    if (this._disposed) return false;
    this._engineSpool = 0.22;
    this._engineSpoolActive = true;
    this._engineCoastdown = 0;
    return true;
  }

  /** Trigger a 2.2s turbine/blade coastdown envelope on landing, completion, or defeat (SND-010). */
  triggerShutdownCoastdown() {
    if (this._disposed) return false;
    this._engineCoastdown = 1.0;
    this._engineSpoolActive = false;
    return true;
  }

  recordImpulse(name, opts = {}) {
    if (this._disposed) return false;
    const KIND_MAP = {
      enemyFire: 'threat', samLock: 'threat', samLaunch: 'threat', bossIncoming: 'threat',
      spotted: 'threat', hit: 'threat', warning: 'threat', hazardWarning: 'threat', gpws: 'threat',
      radarJam: 'threat', scrape: 'threat', dropshipInbound: 'threat', dropshipDeployed: 'threat', alertLockdown: 'threat',
      escortStarted: 'threat', escortStalled: 'threat', altWeatherShift: 'threat',
      blackoutSurge: 'threat', blackoutRing: 'threat', bossHorn: 'threat', bossTell: 'threat', bossSignature: 'threat',
      canyonRadarLock: 'threat', canyonSamFired: 'threat', runawayTrainWarning: 'threat', frostlineWhiteout: 'threat',
      flakWarning: 'threat', icingAlert: 'threat', firebreakWarn: 'threat', firebreakBurned: 'threat',
      whiteoutPulse: 'threat', seekerPod: 'threat', interceptorNearMiss: 'threat', mapImpact: 'threat',
      lateMissionBreach: 'threat', lateMissionFloodWarning: 'threat', lateMissionFloodCrest: 'threat',
      lateMissionEmpTelegraph: 'threat', lateMissionEmpPulse: 'threat', lateMissionEmpDisrupted: 'threat',
      lateMissionCalderaPhase: 'threat', lateMissionConvoyLost: 'threat',
      explosion: 'blast', chainBlast: 'blast', chainArc: 'blast', hardpointBreak: 'blast', radarDestroyed: 'blast',
      rocket: 'blast', salvoFire: 'blast', fire: 'blast', missileIntercept: 'blast', thunder: 'blast',
      dropshipIntercepted: 'blast', waterSplash: 'blast', splash: 'blast', crashImpact: 'blast',
      barricadeCleared: 'blast', mapActive: 'blast',
      rescue: 'sonar', perfectRescue: 'sonar', skyhookSnatch: 'sonar', delivery: 'sonar', winchLatch: 'sonar', salvoLock: 'sonar',
      winchTick: 'sonar', approachGate: 'sonar', pickup: 'sonar', pickupDrop: 'sonar', beaconPing: 'sonar',
      shield: 'sonar', shieldBlock: 'sonar', shieldHit: 'sonar', evade: 'sonar', wingmateOrder: 'sonar',
      wingmateRelay: 'sonar', wingmateJoined: 'sonar', flakCleared: 'sonar', jammerDown: 'sonar', pylonsCleared: 'sonar',
      farpCaptured: 'sonar', beaconHacked: 'sonar', wingmateActive: 'sonar', slingLoaded: 'sonar',
      slingDelivered: 'sonar', escortCleared: 'sonar', supplyCrate: 'sonar', streakBonus: 'sonar',
      spotterSaved: 'sonar', cabinBoard: 'sonar', cabinFull: 'sonar', offload: 'sonar', offloadChime: 'sonar',
      radioSquelch: 'sonar', signalAcquired: 'sonar', zoneUnlocked: 'sonar', contractComplete: 'sonar',
      lateMissionHotExfilUnlocked: 'sonar', lateMissionEmpCountered: 'sonar', afterlightPowerRestored: 'sonar'
    };
    const kind = opts.kind || KIND_MAP[name];
    if (!kind) return false;
    const minGap = name === 'fire' || name === 'enemyFire' ? 0.05 : 0.04;
    const last = this._lastImpulseTime.get(name) ?? -Infinity;
    if (this._clock - last < minGap && !opts.force) return false;
    this._lastImpulseTime.set(name, this._clock);

    const volume = clamp(opts.volume ?? 1, 0.05, 1.25);
    const power = clamp(opts.intensity ?? opts.urgency ?? 1, 0.1, 1.4);
    const pan = clamp(opts.pan ?? 0, -1, 1);
    const angle = Number.isFinite(opts.angle) ? opts.angle : pan * (Math.PI * 0.48);
    const distance = Number.isFinite(opts.distance) ? Math.max(0, opts.distance) : 24;
    const doppler = clamp(opts.doppler ?? 1, 0.65, 1.45);
    const energy = clamp(volume * (0.52 + 0.48 * power), 0.14, 1.25);

    if (kind === 'blast') {
      this._transientEnergy.subBass = clamp(this._transientEnergy.subBass + 0.55 * energy, 0, 1);
      this._transientEnergy.highTransient = clamp(this._transientEnergy.highTransient + 0.35 * energy, 0, 1);
    } else if (kind === 'threat') {
      this._transientEnergy.midAlert = clamp(this._transientEnergy.midAlert + 0.52 * energy, 0, 1);
      this._transientEnergy.highTransient = clamp(this._transientEnergy.highTransient + 0.42 * energy, 0, 1);
    } else {
      this._transientEnergy.sonarPing = clamp(this._transientEnergy.sonarPing + 0.48 * energy, 0, 1);
    }

    const ttl = kind === 'blast' ? 0.68 : (kind === 'threat' ? 0.56 : 0.74);
    this._impulses.push({
      name,
      kind,
      angle,
      pan: clamp(Number.isFinite(opts.pan) ? opts.pan : Math.sin(angle), -1, 1),
      energy,
      distance,
      doppler,
      age: 0,
      ttl
    });
    if (this._impulses.length > 16) {
      this._impulses.splice(0, this._impulses.length - 16);
    }
    return true;
  }

  _updateAcousticTelemetry(delta) {
    this._clock += delta;
    const decayFast = Math.exp(-delta * 6.5);
    const decayMed = Math.exp(-delta * 4.4);
    this._transientEnergy.subBass *= decayMed;
    this._transientEnergy.midAlert *= decayMed;
    this._transientEnergy.highTransient *= decayFast;
    this._transientEnergy.sonarPing *= decayMed;

    for (let i = this._impulses.length - 1; i >= 0; i--) {
      const imp = this._impulses[i];
      imp.age += delta;
      if (imp.age >= imp.ttl) {
        this._impulses.splice(i, 1);
      }
    }

    const { speed, boost, active, altitude = 18, climb = 0, bankRate = 0, surface = 'dust', winching = false, winchLoad = 0, hpRatio = 1 } = this._rotorState;
    const damageStress = active && hpRatio < 0.35 ? clamp((0.35 - hpRatio) / 0.25, 0, 1) : 0;
    const flutterWave = damageStress > 0 ? (0.5 + 0.5 * Math.sin(this._clock * 23.5 + Math.sin(this._clock * 7.2) * 1.4)) : 0;
    const engineDamageFlutter = clamp(damageStress * (0.65 + 0.35 * flutterWave), 0, 1);
    const absBank = Math.abs(bankRate);
    const bankLoad = clamp(absBank / 5.5, 0, 1);
    const wakeDescent = climb < -0.8 ? clamp((-climb - 0.8) / 8.5, 0, 1) : 0;
    const groundWarmth = clamp((13 - altitude) / 7, 0, 1);
    const solidSurface = (surface === 'roof' || surface === 'canyon' || surface === 'dust') ? 1 : 0.45;
    const isHeli = this.aircraft !== 'airplane';
    const bviIntensity = active && isHeli
      ? clamp(bankLoad * 0.58 + wakeDescent * 0.66 + groundWarmth * solidSurface * 0.28, 0, 1)
      : (active ? clamp(bankLoad * 0.28, 0, 0.5) : 0);

    const bladeHz = isHeli ? (14.5 + speed * 5.8 + (boost ? 2.4 : 0)) : (26 + speed * 11);
    this._bviPhase = (this._bviPhase + delta * bladeHz * Math.PI * 2) % (Math.PI * 2);
    const rawWave = 0.5 + 0.5 * Math.sin(this._bviPhase);
    const sharpenedWave = Math.pow(rawWave, 2.2);
    const bladeSlapPulse = active ? clamp(sharpenedWave * (0.26 + 0.74 * bviIntensity), 0, 1) : 0;

    const mDist = this._threat?.missileDist ?? Infinity;
    const prox = mDist < 65 ? clamp(1 - mDist / 65, 0, 1) : 0;
    const samLock = clamp(this._threat?.samLock ?? 0, 0, 1);
    const samDoppler = active ? clamp(Math.max(prox, samLock * 0.78), 0, 1) : 0;
    const winchHum = active && winching ? clamp(0.45 + winchLoad * 0.55, 0, 1) : 0;

    const subBass = clamp(
      (active ? 0.28 + speed * 0.24 + groundWarmth * 0.18 + bviIntensity * 0.26 : 0.04) + this._transientEnergy.subBass * 0.65,
      0,
      1
    );
    const rotorBand = clamp(
      (active ? 0.32 + speed * 0.28 + bviIntensity * 0.38 + (boost ? 0.16 : 0) : 0.03) + bladeSlapPulse * 0.22,
      0,
      1
    );
    const midAlert = clamp(
      (active ? 0.16 + speed * 0.2 + winchHum * 0.28 : 0.02) + this._transientEnergy.midAlert * 0.68 + this._transientEnergy.sonarPing * 0.45 + samDoppler * 0.42,
      0,
      1
    );
    const highTransient = clamp(
      (active ? 0.12 + speed * 0.22 + (boost ? 0.25 : 0) : 0.01) + this._transientEnergy.highTransient * 0.75 + samDoppler * 0.55,
      0,
      1
    );

    this._telemetry.subBass = subBass;
    this._telemetry.rotorBand = rotorBand;
    this._telemetry.midAlert = midAlert;
    this._telemetry.highTransient = highTransient;
    this._telemetry.bladeSlapPulse = bladeSlapPulse;
    this._telemetry.bviIntensity = bviIntensity;
    this._telemetry.samDoppler = samDoppler;
    this._telemetry.winchHum = winchHum;
    this._telemetry.engineDamageFlutter = engineDamageFlutter;

    let hasLiveFft = false;
    if (this.analyser && this._canPlay()) {
      try {
        this.analyser.getByteFrequencyData(this._fftBytes);
        let sum = 0;
        for (let i = 0; i < 16; i++) sum += this._fftBytes[i];
        hasLiveFft = sum > 0;
      } catch {
        hasLiveFft = false;
      }
    }

    for (let i = 0; i < 16; i++) {
      const norm = i / 15;
      let synth = 0;
      if (i < 4) {
        synth = subBass * (0.82 + 0.18 * Math.sin(this._bviPhase + i * 0.7));
      } else if (i < 8) {
        synth = rotorBand * (0.76 + 0.24 * Math.cos(this._bviPhase * 2 + i));
      } else if (i < 12) {
        synth = midAlert * (0.78 + 0.22 * Math.sin(this._clock * 9 + i * 1.1));
      } else {
        synth = highTransient * (0.74 + 0.26 * Math.cos(this._clock * 13 + i * 1.4));
      }
      const fftVal = hasLiveFft ? (this._fftBytes[i] / 255) : 0;
      const targetVal = clamp(hasLiveFft ? Math.max(fftVal, synth * 0.72) : synth, 0, 1);
      this._spectrum[i] += (targetVal - this._spectrum[i]) * clamp(delta * 18, 0.15, 1);
    }
  }

  getSpectrum(target = this._spectrum) {
    if (target && target !== this._spectrum && typeof target.length === 'number') {
      const len = Math.min(target.length, this._spectrum.length);
      for (let i = 0; i < len; i++) target[i] = this._spectrum[i];
      return target;
    }
    return this._spectrum;
  }

  getTelemetry() {
    return this._telemetry;
  }

  getDirectionalImpulses() {
    return this._impulses;
  }

  _target(param, value, time = 0.06) {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, time);
  }

  _syncOutput() {
    if (!this.context || this._disposed || this.context.state === 'closed') return;
    const uiLive = this._canPlayUi();
    const worldLive = this._canPlay();
    this._target(this.master.gain, uiLive ? 0.64 * this._busVolumes.master : 0, 0.035);
    if (this.uiBus) this._target(this.uiBus.gain, uiLive ? 0.68 : 0, 0.025);
    if (this.effectsBus) this._target(this.effectsBus.gain, worldLive ? 0.68 : 0, 0.025);
    if (this.musicBus) this._target(this.musicBus.gain, worldLive && this.musicEnabled ? 0.18 : 0, 0.035);
    this._syncBusVolumes();
    if (!worldLive) {
      this._target(this.rotorBus.gain, 0, 0.025);
      if (this._bossBed) this._target(this._bossBed.gain.gain, 0, 0.025);
      for (const slot of this._vehicleSlots) {
        this._target(slot.slotGain.gain, 0, 0.025);
      }
      for (const handle of Object.values(this._sampleLoops)) {
        handle?.setVolume?.(0, 0.025);
      }
    }
    this._syncWeather();
  }

  _triggerDuck({ hold = 0.28, musicDb = -3.0, ambienceDb = -5.0, aircraftDb = -1.0, attack = 0.015, release = 0.25 } = {}) {
    if (!this.context || this._disposed || this.context.state === 'closed') return;
    const mTarget = clamp(dbToGain(musicDb), 0.03, 1);
    const aTarget = clamp(dbToGain(ambienceDb), 0.03, 1);
    const acTarget = clamp(dbToGain(aircraftDb), 0.78, 1);
    const safeHold = clamp(hold, 0, 1.8);
    const d = this._duck;
    d.active = true;
    d.hold = Math.min(1.8, Math.max(d.hold, safeHold));
    d.attackSec = Math.max(0.004, attack);
    d.releaseSec = Math.max(0.05, release);
    d.musicTarget = Math.min(d.musicTarget, mTarget);
    d.ambienceTarget = Math.min(d.ambienceTarget, aTarget);
    d.aircraftTarget = Math.min(d.aircraftTarget, acTarget);
    d.musicCurrent = Math.min(d.musicCurrent, d.musicTarget);
    d.ambienceCurrent = Math.min(d.ambienceCurrent, d.ambienceTarget);
    d.aircraftCurrent = Math.min(d.aircraftCurrent, d.aircraftTarget);
    if (this.context.state === 'running') {
      if (this.musicDuckGain) this._target(this.musicDuckGain.gain, d.musicCurrent, d.attackSec);
      if (this.ambienceDuckGain) this._target(this.ambienceDuckGain.gain, d.ambienceCurrent, d.attackSec);
      if (this.aircraftDuckGain) this._target(this.aircraftDuckGain.gain, d.aircraftCurrent, d.attackSec);
    }
  }

  _updateDucking(delta) {
    const d = this._duck;
    if (!d.active) return;
    if (d.hold > 0) {
      d.hold = Math.max(0, d.hold - delta);
      const atkCoeff = 1 - Math.exp(-delta / d.attackSec);
      d.musicCurrent += (d.musicTarget - d.musicCurrent) * atkCoeff;
      d.ambienceCurrent += (d.ambienceTarget - d.ambienceCurrent) * atkCoeff;
      d.aircraftCurrent += (d.aircraftTarget - d.aircraftCurrent) * atkCoeff;
    } else {
      d.musicTarget = 1;
      d.ambienceTarget = 1;
      d.aircraftTarget = 1;
      const relCoeff = 1 - Math.exp(-delta / d.releaseSec);
      d.musicCurrent += (1 - d.musicCurrent) * relCoeff;
      d.ambienceCurrent += (1 - d.ambienceCurrent) * relCoeff;
      d.aircraftCurrent += (1 - d.aircraftCurrent) * relCoeff;
      if (Math.abs(1 - d.musicCurrent) < 0.004 && Math.abs(1 - d.ambienceCurrent) < 0.004 && Math.abs(1 - d.aircraftCurrent) < 0.004) {
        d.musicCurrent = 1;
        d.ambienceCurrent = 1;
        d.aircraftCurrent = 1;
        d.active = false;
      }
    }
    if (this.context && this.context.state === 'running') {
      if (this.musicDuckGain) this._target(this.musicDuckGain.gain, d.musicCurrent, d.hold > 0 ? d.attackSec : 0.05);
      if (this.ambienceDuckGain) this._target(this.ambienceDuckGain.gain, d.ambienceCurrent, d.hold > 0 ? d.attackSec : 0.05);
      if (this.aircraftDuckGain) this._target(this.aircraftDuckGain.gain, d.aircraftCurrent, d.hold > 0 ? d.attackSec : 0.05);
    }
  }

  _syncSampleLoops({ active, blend, speed, boost, climbFactor, bankLoad, groundWarmth, stealthDamp, winching, winchLoad, spoolGain = 1, spoolPitch = 1, flutterPitch = 1 }) {
    if (!this.samples || !this.samples.ready || !this._canPlay()) {
      this._activeMusicStem = null;
      return;
    }
    const ensureLoop = (slot, cueId, targetBus) => {
      if (!this._sampleLoops[slot] && this.samples.has(cueId)) {
        const handle = this.samples.startLoop(cueId, targetBus, { slot, volume: 0, rate: 1 });
        if (handle) this._sampleLoops[slot] = handle;
      }
      return this._sampleLoops[slot] || null;
    };

    const heliWeight = blend >= 0.9995 ? 0 : (1 - blend);
    const planeWeight = blend <= 0.0005 ? 0 : blend;
    const rotorMain = ensureLoop('rotorMain', 'rotor_main_loop', this.rotorBus);
    if (rotorMain) {
      const vol = active && heliWeight > 0 ? heliWeight * spoolGain * (0.34 + speed * 0.16 + groundWarmth * 0.08 + this._telemetry.bviIntensity * 0.12) * stealthDamp : 0;
      rotorMain.setVolume(vol, 0.14);
      rotorMain.setRate(clamp((0.86 + speed * 0.28 + (boost ? 0.1 : 0) + climbFactor * 0.7 + bankLoad * 0.08) * spoolPitch * flutterPitch, 0.55, 1.45), 0.14);
    }
    const rotorTurbine = ensureLoop('rotorTurbine', 'rotor_turbine_loop', this.rotorBus);
    if (rotorTurbine) {
      // SND-009: Eliminate 55% helicopter turbine bleed onto SF-12 fixed-wing flight.
      const vol = active && heliWeight > 0 ? heliWeight * spoolGain * (0.18 + speed * 0.14 + (boost ? 0.12 : 0)) * stealthDamp : 0;
      rotorTurbine.setVolume(vol, 0.14);
      rotorTurbine.setRate(clamp((0.88 + speed * 0.3 + (boost ? 0.14 : 0)) * spoolPitch * flutterPitch, 0.58, 1.5), 0.14);
    }
    const propEngine = ensureLoop('propEngine', 'prop_engine_loop', this.rotorBus);
    if (propEngine) {
      const vol = active && planeWeight > 0 ? planeWeight * spoolGain * (0.34 + speed * 0.18 + (boost ? 0.10 : 0) + bankLoad * 0.05) * stealthDamp : 0;
      propEngine.setVolume(vol, 0.14);
      propEngine.setRate(clamp((0.84 + speed * 0.36 + (boost ? 0.14 : 0) + climbFactor + bankLoad * 0.06) * spoolPitch * flutterPitch, 0.58, 1.55), 0.14);
    }
    const winchHoist = ensureLoop('winchHoist', 'winch_hoist', this.rotorBus);
    if (winchHoist) {
      winchHoist.setVolume(active && winching ? clamp(0.22 + winchLoad * 0.16, 0, 0.42) : 0, 0.1);
      winchHoist.setRate(clamp(0.92 + winchLoad * 0.24, 0.8, 1.3), 0.1);
    }
    const rainAmbience = ensureLoop('rainAmbience', 'rain_ambience_loop', this.weatherBus);
    if (rainAmbience) {
      const wState = this._weatherState;
      const front = this._frontIntensity || 0;
      const rainGain = wState.active && wState.kind === 'rain' ? 0.46 : (front > 0.05 ? 0.26 : 0);
      rainAmbience.setVolume(rainGain, 0.4);
    }
    const activeDistrictCue = (!this._weatherState.active && this._flightAmbienceActive && this._suiteMode !== 'hangar')
      ? (DISTRICT_AMBIENCE_PROFILES[this._biome]?.sampleCue || null)
      : null;
    for (const cueId of ['amb_harbor_loop', 'amb_canal_loop', 'amb_islands_loop', 'amb_canyon_loop', 'amb_citadel_loop']) {
      if (cueId === activeDistrictCue) {
        const handle = ensureLoop(`district:${cueId}`, cueId, this.weatherBus);
        if (handle) {
          const alt = Number.isFinite(this._rotorState?.altitude) ? this._rotorState.altitude : 18;
          const altScale = clamp(1 - Math.max(0, alt - 22) / 56, 0.42, 1);
          handle.setVolume(0.38 * altScale, 0.45);
        }
      } else if (this._sampleLoops[`district:${cueId}`]) {
        this._sampleLoops[`district:${cueId}`].setVolume(0, 0.25);
      }
    }
    let activeMusicStem = null;
    const targetMusicStem = this.musicEnabled
      ? ((this._suiteMode === 'hangar' || this._harmony?.beatless)
        ? 'score_hangar_loop'
        : ((this._bossActive || this._threat?.boss) ? 'score_boss_loop' : 'score_mission_loop'))
      : null;
    for (const stemId of ['score_hangar_loop', 'score_mission_loop', 'score_boss_loop']) {
      if (stemId === targetMusicStem) {
        const handle = ensureLoop(`music:${stemId}`, stemId, this.musicBus);
        if (handle) {
          const stemGain = stemId === 'score_hangar_loop' ? 0.68 : (stemId === 'score_boss_loop' ? 0.84 : 0.76);
          handle.setVolume(stemGain, 0.55);
          activeMusicStem = stemId;
        }
      } else if (this._sampleLoops[`music:${stemId}`]) {
        this._sampleLoops[`music:${stemId}`].setVolume(0, 0.45);
      }
    }
    if (activeMusicStem && !this._activeMusicStem) this._stopVoices('music');
    this._activeMusicStem = activeMusicStem;
  }

  _canPlay() {
    return this.unlocked && !this._disposed && !this.muted && !this.paused && !this._hidden && this.context?.state === 'running';
  }

  _canPlayUi() {
    return this.unlocked && !this._disposed && !this.muted && !this._hidden && this.context?.state === 'running';
  }

  /** Play an unpaused UI/meta sound through uiBus -> sfxBus without unpausing world loops (SND-003, SND-022). */
  playUi(name = 'uiSelect', opts = {}) {
    if (!UI_PAUSE_SAFE_CUES.has(name)) return false;
    return this.play(name, { ...opts, bypassPause: true, group: 'ui' });
  }

  /** Emit a debounced 250ms bus-accurate volume preview ping when adjusting Settings sliders (SND-022). */
  playSliderPreview(bus = 'sfx') {
    if (!this._canPlayUi()) return false;
    const time = this.context.currentTime;
    if (time - (this._lastSound.get('sliderPreview') ?? -Infinity) < 0.20) return false;
    this._lastSound.set('sliderPreview', time);
    const freqMap = { master: 660, sfx: 784, music: 523.25, ambience: 440 };
    const baseFreq = freqMap[bus] || 660;
    const targetBus = bus === 'music' ? this.musicVolumeBus
      : bus === 'ambience' ? this.ambienceBus
      : this.uiBus;
    this._tone({
      time,
      duration: 0.095,
      frequency: baseFreq,
      endFrequency: baseFreq * 1.12,
      type: bus === 'ambience' ? 'sine' : 'triangle',
      gain: 0.095,
      attack: 0.004,
      release: 0.075,
      group: 'ui',
      targetBusOverride: targetBus
    });
    return true;
  }

  _updateDistrictAccents(delta) {
    if (!this._flightAmbienceActive || this._suiteMode === 'hangar' || this._silencePocketRemaining > 0.05) return;
    this._districtAccentTimer -= delta;
    if (this._districtAccentTimer > 0) return;
    const profile = DISTRICT_AMBIENCE_PROFILES[this._biome];
    this._districtAccentTimer = 4.6 + Math.random() * 2.8;
    if (!profile || !this.weatherBus) return;
    const t = this.context.currentTime;
    const pan = (Math.random() * 2 - 1) * 0.65;
    if (profile.accent === 'buoyBell') {
      this._tone({ time: t, duration: 0.95, frequency: 622.25, type: 'sine', gain: 0.024, attack: 0.015, release: 0.82, cutoff: 1320, pan, targetBusOverride: this.weatherBus });
    } else if (profile.accent === 'railHum') {
      this._tone({ time: t, duration: 0.72, frequency: 220, endFrequency: 185, type: 'triangle', gain: 0.022, attack: 0.08, release: 0.52, cutoff: 820, pan, targetBusOverride: this.weatherBus });
    } else if (profile.accent === 'substationHum' && !this._blackoutGridDark) {
      this._tone({ time: t, duration: 0.85, frequency: 120, endFrequency: 118, type: 'triangle', gain: 0.022, attack: 0.12, release: 0.62, cutoff: 580, pan, targetBusOverride: this.weatherBus });
    } else if (profile.accent === 'canyonWhistle') {
      this._noise({ time: t, duration: 0.90, frequency: 580, endFrequency: 390, gain: 0.024, filterType: 'bandpass', q: 3.0, attack: 0.18, release: 0.62, pan, targetBusOverride: this.weatherBus });
    } else if (profile.accent === 'coastalSurf') {
      this._noise({ time: t, duration: 1.15, frequency: 280, endFrequency: 145, gain: 0.028, filterType: 'lowpass', attack: 0.22, release: 0.82, pan, targetBusOverride: this.weatherBus });
    } else if (profile.accent === 'polarIceCreak') {
      this._tone({ time: t, duration: 0.68, frequency: 158, endFrequency: 86, type: 'sawtooth', gain: 0.024, attack: 0.05, release: 0.52, cutoff: 640, pan, targetBusOverride: this.weatherBus });
      this._tone({ time: t + 0.08, duration: 0.34, frequency: 1240, endFrequency: 780, type: 'sine', gain: 0.016, attack: 0.01, release: 0.28, cutoff: 1450, pan: -pan * 0.6, targetBusOverride: this.weatherBus });
    }
  }

  _resetMusicClock() {
    if (this.context) this._nextStepTime = this.context.currentTime + 0.06;
  }

  _resumeIfAllowed() {
    const ctx = this.context;
    if (!ctx || !this.unlocked || this._disposed || this.paused || this.muted || this._hidden || ctx.state === 'closed' || ctx.state === 'running') return;
    // A gesture may be required after a phone call. Rejections are harmless;
    // unlock() can be called on every subsequent user gesture to retry.
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this._resumeAttempt || now < this._resumeAfter) return;
    this._resumeAfter = now + 2000;
    try {
      this._resumeAttempt = Promise.resolve(ctx.resume()).catch(() => {}).finally(() => { this._resumeAttempt = null; });
    } catch {
      this._resumeAttempt = null;
    }
  }

  /** Advance from the render loop. Audio never accumulates an offscreen backlog. */
  update(dt = 0.016) {
    if (this._disposed) return;
    const delta = clamp(dt, 0, 0.25);
    this._updateAcousticTelemetry(delta);
    if (!this.context) return;
    if (this.context.state !== 'running') {
      this._resumeIfAllowed();
      return;
    }
    if (!this._canPlay()) return;
    if (this._silencePocketRemaining > 0) {
      this._silencePocketRemaining = Math.max(0, this._silencePocketRemaining - delta);
    }
    if (this._rescueExhaleRemaining > 0) {
      this._rescueExhaleRemaining = Math.max(0, this._rescueExhaleRemaining - delta);
    }
    if (this._pendingBlackoutSirenTimer > 0) {
      this._pendingBlackoutSirenTimer = Math.max(0, this._pendingBlackoutSirenTimer - delta);
      if (this._pendingBlackoutSirenTimer === 0) {
        this.play('distantSiren', { pan: -0.52, distance: 64 });
      }
    }
    if (this._activeRadioLine && this.context.currentTime >= this._activeRadioLine.endsAt) {
      this._activeRadioLine = null;
      this._emitRadioCaption(null);
    }
    this._updateDucking(delta);
    this._syncWeather(true);
    this._updateDistrictAccents(delta);
    this._updateBossBed(delta);
    this._intensity += (this.intensity - this._intensity) * (1 - Math.exp(-delta * 2.5));
    const targetBlend = this.aircraft === 'airplane' ? 1 : 0;
    this._aircraftBlend += (targetBlend - this._aircraftBlend) * (1 - Math.exp(-delta * 6));
    if (Math.abs(targetBlend - this._aircraftBlend) < 0.0005) this._aircraftBlend = targetBlend;
    const blend = this._aircraftBlend;
    if (this._engineSpoolActive) {
      this._engineSpool = Math.min(1, this._engineSpool + delta * 0.52);
      if (this._engineSpool >= 0.999) {
        this._engineSpool = 1;
        this._engineSpoolActive = false;
      }
    }
    if (this._engineCoastdown > 0) {
      this._engineCoastdown = Math.max(0, this._engineCoastdown - delta * 0.45);
    }
    const spoolPitch = this._engineCoastdown > 0 ? (0.48 + 0.52 * this._engineCoastdown) : (0.52 + 0.48 * this._engineSpool);
    const spoolGain = this._engineCoastdown > 0 ? this._engineCoastdown * 0.85 : (0.35 + 0.65 * this._engineSpool);
    const damageFlutter = this._telemetry.engineDamageFlutter || 0;
    const flutterPitch = damageFlutter > 0 ? (1 - 0.045 * damageFlutter * Math.sin(this._clock * 27)) : 1;
    const flutterGain = damageFlutter > 0 ? (1 - 0.14 * damageFlutter * (0.5 + 0.5 * Math.cos(this._clock * 19))) : 1;
    const mix = (helicopter, airplane) => helicopter + (airplane - helicopter) * blend;
    const { speed, boost, active, altitude = 18, climb = 0, bankRate = 0, lowCover = false, surface = 'dust', winching = false, winchLoad = 0 } = this._rotorState;
    const effectiveActive = active || this._engineCoastdown > 0.02;
    const absBankRate = Math.abs(bankRate);
    const bankLoad = clamp(absBankRate / 6, 0, 1);
    const wakeDescent = climb < -0.8 ? clamp((-climb - 0.8) / 8.5, 0, 1) : 0;
    const climbFactor = clamp(climb / 18, -0.35, 0.45) * 0.14;
    const altWind = clamp((altitude - 14) / 28, 0, 1);
    const highAltBuffet = clamp((altitude - 38) / 14, 0, 1);
    const stealthDamp = lowCover ? 0.72 : 1;
    const rotorSpeed = (0.8 + speed * 0.3 + (boost ? 0.12 : 0) + climbFactor + bankLoad * 0.08 + winchLoad * 0.04) * spoolPitch * flutterPitch;
    const propSpeed = (0.82 + speed * 0.34 + (boost ? 0.14 : 0) + climbFactor * 1.15 + bankLoad * 0.08) * spoolPitch * flutterPitch;
    // The same fixed graph becomes a faster, smoother piston/propeller whirr.
    // Its tonal gains fall as wind brightens, keeping the louder midrange from
    // producing a level jump. AM depth always stays below the body gain.
    const groundWarmth = clamp((13 - altitude) / 7, 0, 1);
    const waterSpray = surface === 'water' ? groundWarmth : 0;
    const solidSlap = (surface === 'roof' || surface === 'canyon' || surface === 'dust') ? groundWarmth : 0;
    this._syncSampleLoops({
      active: effectiveActive,
      blend,
      speed,
      boost,
      climbFactor,
      bankLoad,
      groundWarmth,
      stealthDamp,
      winching,
      winchLoad,
      spoolGain: spoolGain * flutterGain,
      spoolPitch,
      flutterPitch
    });
    const hasSampleRotor = Boolean(this._sampleLoops.rotorMain || this._sampleLoops.propEngine);
    const synthRotorScale = hasSampleRotor ? 0.65 : 1;
    this._target(this.rotorBus.gain, effectiveActive ? mix(0.68 + speed * 0.18 + groundWarmth * 0.08, 0.64 + speed * 0.14) * spoolGain * flutterGain * (lowCover ? 0.86 : 1) : 0, 0.15);
    this._target(this._rotor.body.frequency, mix(48 * rotorSpeed, 96 * propSpeed), 0.15);
    this._target(this._rotor.sub.frequency, mix(24 * rotorSpeed, 47 * propSpeed), 0.15);
    this._target(this._rotor.blade.frequency, mix(15.5 * rotorSpeed, 49 * propSpeed), 0.14);
    this._target(this._rotor.bodyGain.gain, mix(0.13 + groundWarmth * 0.025 + solidSlap * 0.015, 0.085) * synthRotorScale, 0.15);
    this._target(this._rotor.subGain.gain, mix(0.12 + groundWarmth * 0.035 + solidSlap * 0.02, 0.07) * synthRotorScale, 0.15);
    this._target(this._rotor.bladeDepth.gain, mix(0.065 + groundWarmth * 0.015 + bankLoad * 0.018 + wakeDescent * 0.022, 0.024) * synthRotorScale, 0.15);
    this._target(this._rotor.airFilter.frequency, mix(440 + speed * 330 + (boost ? 320 : 0) + altWind * 240 + highAltBuffet * 220 + waterSpray * 240 + bankLoad * 280, 900 + speed * 900 + (boost ? 440 : 0) + altWind * 350 + highAltBuffet * 220 + waterSpray * 220 + bankLoad * 240) * stealthDamp, 0.18);
    this._target(this._rotor.airGain.gain, mix(0.035 + speed * 0.035 + (boost ? 0.02 : 0) + altWind * 0.014 + highAltBuffet * 0.015 + waterSpray * 0.018 + bankLoad * 0.016, 0.05 + speed * 0.04 + (boost ? 0.012 : 0) + altWind * 0.018 + highAltBuffet * 0.015 + waterSpray * 0.014 + bankLoad * 0.012) * synthRotorScale, 0.15);
    this._target(this._rotor.turbine.frequency, mix(210 * rotorSpeed, 145 * propSpeed), 0.16);
    this._target(this._rotor.turbineFilter.frequency, mix(520 + speed * 320 + (boost ? 280 : 0) + winchLoad * 120, 680 + speed * 480 + (boost ? 360 : 0)) * stealthDamp, 0.18);
    this._target(this._rotor.turbineGain.gain, mix(0.01 + speed * 0.012 + (boost ? 0.01 : 0) + winchLoad * 0.006, 0.016 + speed * 0.016 + (boost ? 0.012 : 0)) * (lowCover ? 0.55 : 1) * synthRotorScale, 0.15);

    // Continuous Blade-Vortex Interaction (BVI) slap & tail-rotor yaw harmonic
    if (this._rotor.bviGain) {
      const bviLevel = this._telemetry.bviIntensity;
      this._target(this._rotor.bviOsc.frequency, mix(112 * rotorSpeed + bankLoad * 28, 165 * propSpeed), 0.12);
      this._target(this._rotor.bviFilter.frequency, (340 + bviLevel * 360 + solidSlap * 110) * stealthDamp, 0.12);
      this._target(this._rotor.bviGain.gain, (active ? mix(0.008 + bviLevel * 0.052, 0.004 + bankLoad * 0.012) : 0) * synthRotorScale, 0.1);
      this._target(this._rotor.bviPulseDepth.gain, (active ? mix(0.006 + bviLevel * 0.044, 0.002) : 0) * synthRotorScale, 0.1);
    }
    if (this._rotor.tailGain) {
      this._target(this._rotor.tailOsc.frequency, mix(188 * rotorSpeed + absBankRate * 8.5, 240 * propSpeed), 0.12);
      this._target(this._rotor.tailFilter.frequency, (580 + bankLoad * 290 + speed * 160) * stealthDamp, 0.14);
      this._target(this._rotor.tailGain.gain, (active ? mix(0.012 + bankLoad * 0.022, 0.008) * (lowCover ? 0.65 : 1) : 0) * synthRotorScale, 0.12);
    }

    if (active && this.aircraft === 'helicopter' && (absBankRate > 1.6 || climb < -3.2 || Math.abs(climb) > 7)) {
      this._bladeSlapTimer = (this._bladeSlapTimer || 0) - delta;
      if (this._bladeSlapTimer <= 0) {
        const slapUrgency = Math.max(bankLoad, wakeDescent);
        this._bladeSlapTimer = clamp(0.18 - slapUrgency * 0.075, 0.085, 0.22);
        this._noise({
          time: this.context.currentTime,
          duration: 0.055,
          gain: 0.03 + slapUrgency * 0.032,
          frequency: 340 + slapUrgency * 310,
          filterType: 'bandpass',
          q: 1.65,
          attack: 0.002,
          release: 0.042
        });
      }
    } else {
      this._bladeSlapTimer = 0;
    }

    if (this._rotor.boostGain) {
      this._target(this._rotor.boostGain.gain, active && boost ? 0.075 : 0, 0.12);
      this._target(this._rotor.boostFilter.frequency, boost ? 1150 + speed * 450 : 720, 0.14);
    }
    if (this._rotor.winchGain) {
      this._target(this._rotor.winchGain.gain, active && winching ? 0.034 + winchLoad * 0.018 : 0, 0.1);
      this._target(this._rotor.winchOsc.frequency, winching ? 172 + speed * 22 + winchLoad * 38 : 155, 0.12);
    }
    if (this._rotor.samGain) {
      const mDist = this._threat?.missileDist ?? Infinity;
      const prox = mDist < 65 ? clamp(1 - mDist / 65, 0, 1) : 0;
      const samGate = active && (prox > 0.08 || (this._threat?.samLock ?? 0) > 0.45);
      const pulseWave = 0.55 + 0.45 * Math.sin((this.context.currentTime || 0) * (10 + prox * 22));
      this._target(this._rotor.samGain.gain, samGate ? (0.018 + prox * 0.032) * pulseWave : 0, 0.05);
      this._target(this._rotor.samOsc.frequency, 840 + prox * 620, 0.06);
    }
    if (this.musicFilter) {
      const duckCutoff = (lowCover || this._threat?.criticalHull) ? 1350 : 18000;
      this._target(this.musicFilter.frequency, duckCutoff, 0.25);
    }

    if (!this.musicEnabled || this._activeMusicStem) return;
    const now = this.context.currentTime;
    // Long frames resume at the next note rather than scheduling missed beats.
    if (this._nextStepTime < now - 0.2) this._nextStepTime = now + 0.03;
    let scheduled = 0;
    const stepDur = this._currentNoteStep();
    while (this._nextStepTime < now + 0.16 && scheduled++ < 3) {
      this._scoreStep(this._step++, this._nextStepTime);
      this._nextStepTime += stepDur;
    }
  }

  _playMusicSample(cueId, { time, volume = 0.22, rate = 1, offset = 0, duration = null, pan = 0, cutoff = null } = {}) {
    if (!this.samples?.ready || !this.samples.has(cueId) || !this.musicBus) return null;
    return this.samples.playOneShot(cueId, this.musicBus, {
      time,
      volume,
      playbackRate: clamp(rate, 0.45, 2.2),
      pitchJitter: 0.004,
      offset,
      duration: duration ?? undefined,
      pan,
      cutoff: cutoff ?? undefined,
      priority: 0
    });
  }

  _scoreStep(step, time) {
    const harmony = this._harmony || getHarmonicContext(this._biome, this._stageIndex, this._suiteMode);
    const stepDur = this._currentNoteStep();
    const progression = harmony.chords || HARMONIC_SUITES.coastal.chords;
    const barIndex = Math.floor(step / 16);
    const chord = progression[barIndex % progression.length];
    const beat = step % 16;
    const hasSamples = Boolean(this.samples?.ready);

    // Hangar Nocturne: warm glacial pad + sparse felt-piano bell ping, zero harsh percussion (SND-023, SND-024)
    if (harmony.beatless || this._suiteMode === 'hangar') {
      if (beat === 0) {
        const padRate = 2 ** ((chord[0] - 52) / 12);
        const playedPad = this._playMusicSample('mus_pad_glacial', { time, volume: 0.24, rate: padRate, duration: stepDur * 15.8, cutoff: 1450 });
        const oscScale = playedPad ? 0.45 : 1;
        for (let i = 1; i < 5; i++) {
          this._tone({ time, duration: stepDur * 15.8, frequency: midi(chord[i]), type: 'sine', gain: 0.032 * oscScale, attack: 0.65, release: 0.95, cutoff: 820, pan: (i - 2.5) * 0.28, group: 'music', detune: i % 2 ? -3 : 3 });
        }
      }
      if (beat === 0 || beat === 10) {
        const bellNote = chord[beat === 0 ? 4 : 2] + 12;
        const feltRate = 2 ** ((bellNote - 60) / 12);
        const playedFelt = this._playMusicSample('mus_felt_piano', { time, volume: 0.19, rate: feltRate, offset: 0.0, duration: 1.45, pan: beat === 0 ? -0.25 : 0.25, cutoff: 2100 });
        this._tone({ time, duration: 0.85, frequency: midi(bellNote), type: 'triangle', gain: 0.028 * (playedFelt ? 0.42 : 1), attack: 0.015, release: 0.72, cutoff: 1600, pan: beat === 0 ? -0.25 : 0.25, group: 'music' });
      }
      return;
    }

    const family = harmony.id === 'cold' ? 'cold'
      : harmony.id === 'inferno' ? 'hot'
      : harmony.id === 'canyon' ? 'canyon' : 'base';
    const threat = this._threat || {};
    const tension = clamp((threat.samLock || 0) * 0.6 + (threat.criticalHull ? 0.5 : 0) + (threat.spotted ? 0.35 : 0));
    const exfilBoost = this._hotExfil ? 0.28 : 0;
    const bossOrThreat = this._bossActive || threat.boss || this._hotExfil;
    const inExhale = this._rescueExhaleRemaining > 0.05 && !bossOrThreat;
    const rawIntensity = clamp(this._intensity + (bossOrThreat ? 0.24 : 0) + tension * 0.22 + exfilBoost);
    const intensity = inExhale ? Math.min(0.20, rawIntensity * 0.45) : rawIntensity;

    // Dynamic 8-bar phrase swell + 4-tier vertical dynamic range (5.5-9.0 LU LRA, SND-024)
    const phraseWave = 0.90 + 0.14 * Math.sin(((barIndex % 8) / 8) * Math.PI * 2 - Math.PI * 0.5);
    const verticalScale = inExhale ? 0.52 : (0.54 + 0.62 * Math.pow(intensity, 1.15)) * phraseWave;

    // Stem 1: Hybrid Opus Pad + Warm Oscillator Support
    if (beat === 0) {
      const padCue = (harmony.id === 'cold' || harmony.id === 'afterlight')
        ? 'mus_pad_glacial'
        : (harmony.id === 'inferno' || harmony.id === 'canyon' || this._bossPhase >= 2)
          ? 'mus_pad_inferno'
          : 'mus_pad_coastal';
      const padRoot = padCue === 'mus_pad_glacial' ? 52 : (padCue === 'mus_pad_inferno' ? 45 : 50);
      const padRate = 2 ** ((chord[0] - padRoot) / 12);
      const playedPad = this._playMusicSample(padCue, {
        time,
        volume: clamp((inExhale ? 0.26 : 0.18 + intensity * 0.14) * phraseWave, 0.12, 0.38),
        rate: padRate,
        duration: stepDur * 15.7,
        cutoff: 1100 + intensity * 1400 + tension * 450
      });
      const oscPadScale = playedPad ? 0.46 : 1;
      for (let i = 1; i < 5; i++) {
        this._tone({ time, duration: stepDur * 15.7, frequency: midi(chord[i]), type: family === 'cold' ? 'sine' : 'triangle', gain: 0.034 * oscPadScale * verticalScale, attack: 0.45, release: 0.75, cutoff: 780 + intensity * 650 + tension * 260, pan: (i - 2.5) * 0.3, group: 'music', detune: i % 2 ? -4 : 4 });
      }
    }

    // Intentional silence pocket drops rhythmic bass, arp, and drums for dramatic contrast (SND-025)
    if (this._silencePocketRemaining > 0.05) return;

    // Post-rescue exhale features gentle felt-mallet harmonic breath without heavy bass/drums
    if (inExhale) {
      if (beat % 4 === 0) {
        const exhaleNote = chord[(beat / 4 + 1) % chord.length] + 12;
        this._playMusicSample('mus_felt_piano', { time, volume: 0.22, rate: 2 ** ((exhaleNote - 60) / 12), offset: 0.0, duration: 1.35, pan: beat === 0 ? -0.22 : 0.22, cutoff: 2400 });
        this._tone({ time, duration: 0.65, frequency: midi(exhaleNote), type: 'sine', gain: 0.038, attack: 0.015, release: 0.52, group: 'music' });
      }
      return;
    }

    // Stem 2: Hybrid Analog Bass Pluck
    if (beat % 4 === 0 || (intensity > 0.48 && beat % 4 === 2) || ((bossOrThreat || tension > 0.45) && beat % 2 === 0)) {
      const bassMidi = chord[0] - 12;
      const bassDriven = bossOrThreat || intensity > 0.62;
      const playedBass = hasSamples && (beat % 4 === 0 || bassDriven)
        ? this._playMusicSample('mus_bass_analog', {
          time,
          volume: clamp((0.18 + intensity * 0.16) * verticalScale, 0.08, 0.36),
          rate: 2 ** ((bassMidi - 36) / 12),
          offset: bassDriven ? 1.8 : 0.0,
          duration: bassDriven ? 0.34 : 0.58,
          cutoff: 480 + intensity * 720
        })
        : null;
      this._tone({ time, duration: bossOrThreat || tension > 0.45 ? 0.26 : 0.46, frequency: midi(bassMidi), type: bossOrThreat || tension > 0.55 ? 'sawtooth' : 'triangle', gain: (bossOrThreat ? 0.12 : 0.14) * (playedBass ? 0.48 : 1) * verticalScale, attack: 0.012, release: 0.22, cutoff: 340 + intensity * 320 + tension * 220, group: 'music' });
    }

    // Stem 3: Hybrid Felt-Mallet / Rhodes Arp & Motif
    if (beat % 2 === 0 || intensity > 0.6 || this._hotExfil) {
      const pattern = [1, 3, 2, 4, 3, 2, 4, 2];
      const note = chord[pattern[Math.floor(beat / (intensity > 0.6 || this._hotExfil ? 1 : 2)) % pattern.length]] + 12;
      const playedFelt = hasSamples && (beat % 4 === 0 || (intensity < 0.55 && beat % 4 === 2))
        ? this._playMusicSample('mus_felt_piano', {
          time,
          volume: clamp((0.15 + intensity * 0.10) * verticalScale, 0.06, 0.28),
          rate: 2 ** ((note - 60) / 12),
          offset: intensity > 0.58 ? 2.2 : 0.0,
          duration: 0.72,
          pan: beat % 4 ? 0.32 : -0.32,
          cutoff: 1800 + intensity * 1800
        })
        : null;
      this._tone({ time, duration: 0.5, frequency: midi(note), type: family === 'cold' ? 'triangle' : 'sine', gain: (0.068 + intensity * 0.028) * (playedFelt ? 0.52 : 1) * verticalScale, attack: 0.008, release: 0.38, pan: beat % 4 ? 0.36 : -0.36, group: 'music' });
    }
    if (family === 'cold' && (beat === 6 || beat === 14)) {
      this._tone({ time, duration: 0.42, frequency: midi(chord[4] + 24), type: 'sine', gain: 0.032 * verticalScale, attack: 0.004, release: 0.36, pan: beat === 6 ? -0.45 : 0.45, group: 'music' });
    }
    if ((tension > 0.25 || bossOrThreat) && beat % 4 === 2) {
      this._tone({ time, duration: 0.16, frequency: midi(chord[2] + 12), type: 'triangle', gain: (0.032 + tension * 0.036) * verticalScale, attack: 0.004, release: 0.12, cutoff: 1450 + tension * 900, pan: beat % 8 === 2 ? -0.45 : 0.45, group: 'music' });
    }

    // Stem 4: Hybrid Taiko & Industrial Snare / Brush Percussion
    if (threat.criticalHull && step % 8 === 0) {
      this._tone({ time, duration: 0.11, frequency: 66, endFrequency: 38, gain: 0.11, attack: 0.004, release: 0.09, group: 'music' });
      this._tone({ time: time + 0.13, duration: 0.1, frequency: 60, endFrequency: 34, gain: 0.085, attack: 0.004, release: 0.08, group: 'music' });
    }
    if (intensity > 0.28 && (beat % 4 === 0 || (bossOrThreat && beat === 14) || (family === 'hot' && beat % 4 === 3))) {
      const taikoOffset = beat === 0 ? 0.0 : (beat === 14 ? 3.2 : 1.6);
      const playedTaiko = this._playMusicSample('mus_taiko_kit', {
        time,
        volume: clamp(0.24 * intensity * verticalScale, 0.08, 0.38),
        rate: family === 'hot' ? 1.04 : 0.98,
        offset: taikoOffset,
        duration: 0.48
      });
      this._tone({ time, duration: 0.14, frequency: family === 'hot' ? 104 : 94, endFrequency: 42, gain: 0.16 * intensity * (playedTaiko ? 0.45 : 1) * verticalScale, attack: 0.002, release: 0.115, group: 'music' });
    }
    if (intensity > 0.42 && (beat % 2 === 1 || bossOrThreat)) {
      const isBackbeat = beat === 4 || beat === 12;
      const playedSnare = (isBackbeat || (bossOrThreat && beat % 4 === 2))
        ? this._playMusicSample('mus_snare_brush', {
          time,
          volume: clamp((isBackbeat ? 0.20 : 0.12) * intensity * verticalScale, 0.05, 0.30),
          rate: bossOrThreat ? 1.02 : 0.96,
          offset: (bossOrThreat || intensity > 0.68) && isBackbeat ? 2.0 : 0.0,
          duration: 0.36,
          pan: beat % 2 ? 0.18 : -0.18
        })
        : null;
      this._noise({ time, duration: 0.055, gain: 0.025 * intensity * (playedSnare ? 0.45 : 1) * verticalScale, frequency: bossOrThreat ? 5400 : 6500, filterType: 'highpass', attack: 0.001, release: 0.04, pan: beat % 2 ? 0.2 : -0.2, group: 'music' });
    }

    // Stem 5: Overdrive octave shimmer lead (combo >= 6)
    if (this._overdrive && (beat % 2 === 1 || beat === 0 || beat === 6 || beat === 12)) {
      const leadNote = chord[(beat % 4) + 1] + 24;
      this._tone({ time, duration: 0.22, frequency: midi(leadNote), type: 'triangle', gain: 0.044 * verticalScale, attack: 0.005, release: 0.17, cutoff: 3200, pan: beat % 4 < 2 ? -0.32 : 0.32, group: 'music' });
    }

    // Stem 6: Boss Phase 2/3 & Citadel Dawn Hybrid Brass Swell Ostinato
    if ((this._bossPhase >= 2 || (this._biome === 'citadel' && intensity > 0.65 && beat === 0)) && (beat === 0 || beat === 3 || beat === 6 || beat === 10 || beat === 12 || beat === 14)) {
      const brassMidi = chord[0];
      const useSwell = beat === 0 && this._bossPhase >= 2;
      const playedBrass = (beat === 0 || beat === 6 || beat === 12)
        ? this._playMusicSample('mus_brass_swell', {
          time,
          volume: this._bossPhase >= 3 ? 0.28 : 0.21,
          rate: 2 ** ((brassMidi - 48) / 12),
          offset: useSwell ? 2.2 : 0.0,
          duration: useSwell ? stepDur * 7.5 : 0.42
        })
        : null;
      this._tone({ time, duration: 0.19, frequency: midi(chord[0] - 12), type: 'sawtooth', gain: (this._bossPhase >= 3 ? 0.105 : 0.082) * (playedBrass ? 0.5 : 1), attack: 0.006, release: 0.14, cutoff: this._bossPhase >= 3 ? 980 : 720, group: 'music' });
      if (this._bossPhase >= 3 && (beat === 6 || beat === 10)) {
        this._tone({ time, duration: 0.12, frequency: 112, endFrequency: 40, gain: 0.14, attack: 0.002, release: 0.095, group: 'music' });
      }
    }
  }

  /**
   * opts: volume (0..1, default 1), pan (-1..1), intensity (0..1, default 1),
   * distance (world meters, optional), doppler (0.65..1.45, optional), angle (radians, optional).
   * Unknown effect names are deliberately ignored.
   */
  play(name, opts = {}) {
    this.recordImpulse(name, opts);
    const isPauseSafeUi = UI_PAUSE_SAFE_CUES.has(name);
    if (isPauseSafeUi ? !this._canPlayUi() : !this._canPlay()) return false;
    const defaultGroup = isPauseSafeUi ? 'ui' : 'effects';
    const time = this.context.currentTime;
    const intervals = { fire: 0.055, enemyFire: 0.075, rocket: 0.06, salvoLock: 0.06, salvoFire: 0.25, gpws: 0.6, dryFire: 0.28, explosion: 0.045, chainBlast: 0.06, chainArc: 0.09, crashImpact: 0.18, hit: 0.08, shieldHit: 0.10, scrape: 0.24, evade: 0.4, flare: 0.25, suppress: 0.35, samLock: 0.36, samLaunch: 0.4, hardpointBreak: 0.2, wingmateOrder: 0.35, wingmateRelay: 0.3, wingmateJoined: 0.5, crit: 0.12, missileIntercept: 0.08, interceptorNearMiss: 0.35, ambushKill: 0.25, flyby: 0.35, winchLatch: 0.25, skyhookSnatch: 0.25, bossIncoming: 0.8, bossSpawn: 0.8, bossTell: 0.45, bossSignature: 0.35, bossVulnerability: 0.35, bossPhaseShift: 0.7, bossDown: 0.8, distantSiren: 2.2, winchTick: 0.32, approachGate: 0.25, warning: 0.7, hazardWarning: 0.8, mapActive: 0.32, mapImpact: 0.28, thunder: 1.1, shieldBlock: 0.12, perfectRescue: 0.2, boost: 0.45, ui: 0.05, uiHover: 0.04, uiSelect: 0.05, uiBack: 0.05, uiLaunch: 0.18, sliderPreview: 0.2, cabinFull: 0.45, radioChoice: 0.15, radioOrder: 0.4, radioOrderComplete: 0.4, radioDrop: 0.4, urgentCall: 0.6, levelUp: 0.45, spotted: 0.9, radarJam: 0.9, jammerDown: 0.4, flakCleared: 0.4, barricadeCleared: 0.4, pylonsCleared: 0.4, hotZone: 0.35, endlessWave: 0.8, hotExfil: 1.0, hotExfilComplete: 1.0, rookieGuard: 0.6, radioComms: 0.5, wingmateDoctrine: 0.25, endlessDraft: 0.6, perkPicked: 0.35, visorToggle: 0.18, radarDestroyed: 0.4, farpCaptured: 0.5, beaconHacked: 0.4, dropshipInbound: 0.7, dropshipDeployed: 0.5, dropshipIntercepted: 0.4, alertLockdown: 0.7, wingmateActive: 0.3, slingLoaded: 0.4, slingDelivered: 0.4, escortStarted: 0.6, escortCleared: 0.5, escortStalled: 0.5, supplyCrate: 0.4, pickupDrop: 0.25, contractComplete: 0.4, contractReset: 0.4, signalAcquired: 0.35, respawn: 0.5, tenderCrossing: 0.6, zoneUnlocked: 0.35, actShift: 0.6, flakWarning: 0.6, icingAlert: 0.65, firebreakWarn: 0.6, firebreakBurned: 0.6, firebreakSaved: 0.45, whiteoutPulse: 0.65, seekerPod: 0.5, afterlightLifeboat: 0.5, afterlightPhase: 0.5, afterlightPowerRestored: 0.5, earlyFlightPrompt: 0.5, earlyHotLaunchReady: 0.5, earlyShortcutUnlocked: 0.45, earlyRadarSuppressed: 0.45, runawayTrainWarning: 0.7, canyonRadarLock: 0.5, frostlineWhiteout: 0.7, lateMissionBreach: 0.6, lateMissionFloodWarning: 0.65, lateMissionFloodCrest: 0.65, lateMissionFloodReceding: 0.65, lateMissionFloodCleared: 0.5, lateMissionSmokeCleared: 0.5, lateMissionPylonsRestored: 0.5, lateMissionEmpTelegraph: 0.6, lateMissionEmpCountered: 0.45, lateMissionEmpPulse: 0.6, lateMissionEmpDisrupted: 0.5, lateMissionConvoyLost: 0.6, lateMissionCalderaPhase: 0.7, lateMissionHotExfilUnlocked: 0.6, altWeatherShift: 0.6, streakBonus: 0.4, spotterSaved: 0.5, waterSplash: 0.2, splash: 0.2, cabinBoard: 0.18, offload: 0.3, offloadChime: 0.3, campaignVictory: 1.0, radioSquelch: 0.25, blackoutSurge: 0.5, blackoutRing: 0.35, bossHorn: 0.7 };
    if (name === 'crashImpact') {
      const isWater = opts.waterImpact === true || opts.overWater === true || (opts.waterImpact == null && opts.overWater == null && ['harbor', 'canal', 'islands', 'rain'].includes(this._biome));
      const cooldownKey = isWater ? 'crashImpact:water' : 'crashImpact:land';
      const minGap = isWater ? 1.5 : 0.18;
      if (time - (this._lastSound.get(cooldownKey) ?? -Infinity) < minGap) return false;
      this._lastSound.set(cooldownKey, time);
    } else {
      if (time - (this._lastSound.get(name) ?? -Infinity) < (intervals[name] || 0.025)) return false;
      this._lastSound.set(name, time);
    }
    const rawDist = Number.isFinite(opts.distance) ? Math.max(0, opts.distance) : null;
    const autoDistScale = (rawDist != null && rawDist >= 2 && opts.volume === undefined && !opts.preAttenuated)
      ? computeDistanceGain(rawDist)
      : 1;
    const volume = clamp((opts.volume ?? 1) * autoDistScale);
    const power = clamp(opts.intensity ?? 1);
    const pan = clamp(opts.pan ?? 0, -1, 1);
    const doppler = clamp(opts.doppler ?? 1, 0.65, 1.45);
    const spatial = (rawDist == null || rawDist >= 2) && (Number.isFinite(opts.angle) || rawDist != null || Number.isFinite(opts.x) || Number.isFinite(opts.z))
      ? { angle: opts.angle, distance: rawDist ?? undefined, x: opts.x, y: opts.y, z: opts.z }
      : (rawDist != null ? { distance: rawDist } : null);
    const airCutoff = rawDist != null && rawDist > 10
      ? clamp(15000 * Math.exp(-rawDist / 82), 520, 16000)
      : null;
    const jitter = 0.94 + Math.random() * 0.12;
    const tone = (settings) => {
      const baseCutoff = settings.cutoff;
      const mergedCutoff = airCutoff != null
        ? (baseCutoff != null ? Math.min(baseCutoff, airCutoff) : airCutoff)
        : baseCutoff;
      this._tone({
        time,
        pan,
        spatial,
        group: defaultGroup,
        ...settings,
        frequency: (settings.frequency ?? 440) * doppler,
        endFrequency: settings.endFrequency != null ? settings.endFrequency * doppler : undefined,
        cutoff: mergedCutoff,
        gain: (settings.gain ?? 0.15) * volume
      });
    };
    const noise = (settings) => {
      const rawFreq = (settings.frequency ?? 1000) * (0.35 + 0.65 * doppler);
      const rawEnd = settings.endFrequency != null ? settings.endFrequency * (0.35 + 0.65 * doppler) : undefined;
      this._noise({
        time,
        pan,
        spatial,
        group: defaultGroup,
        ...settings,
        frequency: airCutoff != null ? Math.min(rawFreq, airCutoff) : rawFreq,
        endFrequency: rawEnd != null ? (airCutoff != null ? Math.min(rawEnd, airCutoff) : rawEnd) : undefined,
        gain: (settings.gain ?? 0.15) * volume
      });
    };
    const playSample = (cueId, { gain = 0.36, rate = doppler, pitchJitter = 0.04, group = 'effects', priority } = {}) => {
      if (!this.samples?.has(cueId)) return null;
      const targetBus = group === 'punch' && this.punchBus ? this.punchBus : this.effectsBus;
      return this.samples.playOneShot(cueId, targetBus, {
        time,
        volume: gain * volume,
        playbackRate: rate,
        pitchJitter,
        pan,
        cutoff: airCutoff,
        priority
      });
    };
    const harmony = this._harmony || getHarmonicContext(this._biome, this._stageIndex, this._suiteMode);
    const scaleNote = (deg, oct = 0) => degreeToMidi(harmony, deg, oct);
    const melody = (notes, spacing, duration, gain, type = 'sine') => notes.forEach((note, i) => this._tone({ time: time + i * spacing, pan, spatial, group: defaultGroup, frequency: midi(note), duration, gain: gain * volume, type, attack: 0.008, release: duration * 0.75 }));
    const scaleMelody = (degrees, spacing, duration, gain, type = 'sine', octaveOffset = 0) => degrees.forEach((deg, i) => this._tone({ time: time + i * spacing, pan, spatial, group: defaultGroup, frequency: midi(scaleNote(deg, octaveOffset)), duration, gain: gain * volume, type, attack: 0.008, release: duration * 0.75 }));

    switch (name) {
      case 'fire':
        if (opts.rail) {
          // SND-013: Kyrie twin rail-pulse (high-voltage electromagnetic snap + capacitor shimmer)
          playSample('cannon_shot', { gain: opts.overdrive ? 0.30 : 0.24, rate: clamp(doppler * 1.28, 0.8, 1.8), pitchJitter: 0.04, group: 'effects' });
          tone({ frequency: (opts.overdrive ? 1680 : 1480) * jitter, endFrequency: 320 * jitter, duration: 0.075, gain: 0.13, type: 'sawtooth', cutoff: 4600, attack: 0.001, release: 0.055 });
          tone({ time: time + 0.008, frequency: (opts.overdrive ? 2920 : 2640) * jitter, endFrequency: 1120, duration: 0.055, gain: 0.07, type: 'sine', attack: 0.001, release: 0.042 });
          noise({ frequency: 3400 * jitter, endFrequency: 1200, duration: 0.048, gain: 0.085, filterType: 'bandpass', q: 1.4, attack: 0.001, release: 0.038 });
        } else {
          // SND-013: Niko 20mm rotary autocannon (mechanical mid-low punch + brass clink)
          playSample('cannon_shot', { gain: opts.overdrive ? 0.42 : 0.34, pitchJitter: 0.04, group: 'effects' });
          tone({ frequency: (opts.overdrive ? 260 : 195) * jitter, endFrequency: 64 * jitter, duration: 0.085, gain: 0.15, type: opts.overdrive ? 'sawtooth' : 'triangle', cutoff: opts.overdrive ? 2400 : 1800, attack: 0.002, release: 0.065 });
          noise({ frequency: (opts.overdrive ? 2600 : 2100) * jitter, endFrequency: 680, duration: 0.06, gain: 0.11, filterType: 'bandpass', q: 0.75, attack: 0.001, release: 0.05 });
          if (opts.overdrive) tone({ frequency: 520 * jitter, endFrequency: 240, duration: 0.055, gain: 0.045, type: 'sine', attack: 0.001, release: 0.045 });
        }
        break;
      case 'enemyFire':
        tone({ frequency: 340 * jitter, endFrequency: 115 * jitter, duration: 0.065, gain: 0.085, type: 'sawtooth', cutoff: 1450, attack: 0.001, release: 0.048 });
        noise({ frequency: 1750 * jitter, endFrequency: 740, duration: 0.045, gain: 0.05, filterType: 'bandpass', q: 1.1, attack: 0.001, release: 0.036 });
        break;
      case 'rocket': {
        const ordName = String(opts.ordnance || '').toLowerCase();
        const isThermo = ordName.includes('thermo');
        const isMicro = ordName.includes('micro') || Boolean(opts.salvo);
        playSample('missile_launch', {
          gain: isThermo ? 0.40 : 0.34,
          rate: clamp(doppler * (isThermo ? 0.86 : isMicro ? 1.16 : 1.0), 0.7, 1.5),
          pitchJitter: 0.04,
          group: 'punch'
        });
        noise({ frequency: isMicro ? 1050 : 720, endFrequency: isMicro ? 3400 : 2800, duration: isThermo ? 0.46 : 0.38, gain: 0.2, filterType: 'bandpass', q: 0.65, attack: 0.012, release: 0.26, group: 'punch' });
        tone({ frequency: isThermo ? 145 : (isMicro ? 250 : 195), endFrequency: isThermo ? 38 : 52, duration: isThermo ? 0.38 : 0.30, gain: isThermo ? 0.2 : 0.16, type: 'sawtooth', cutoff: isThermo ? 620 : 820, attack: 0.005, release: 0.24, group: 'punch' });
        break;
      }
      case 'salvoLock': {
        const slot = clamp(opts.slot ?? 1, 1, 3);
        const f = 880 + (slot - 1) * 260;
        tone({ frequency: f, endFrequency: f * 1.14, duration: 0.095, gain: 0.12, type: 'triangle', attack: 0.002, release: 0.075 });
        tone({ time: time + 0.03, frequency: f * 1.5, duration: 0.065, gain: 0.075, type: 'sine', attack: 0.002, release: 0.05 });
        break;
      }
      case 'salvoFire':
        playSample('missile_launch', { gain: 0.44, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.22, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 920, endFrequency: 3600, duration: 0.48, gain: 0.24, filterType: 'bandpass', q: 0.6, attack: 0.01, release: 0.32, group: 'punch' });
        tone({ frequency: 230, endFrequency: 48, duration: 0.38, gain: 0.2, type: 'sawtooth', cutoff: 980, attack: 0.005, release: 0.28, group: 'punch' });
        break;
      case 'gpws':
        this._triggerDuck({ hold: 0.32, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.14].forEach((d) => {
          tone({ time: time + d, frequency: 640, endFrequency: 1180, duration: 0.11, gain: 0.14, type: 'sawtooth', cutoff: 2100, attack: 0.004, release: 0.08 });
        });
        break;
      case 'explosion':
        playSample('explosion_sub', { gain: 0.38 + power * 0.1, rate: clamp(doppler * (1.04 - power * 0.12), 0.72, 1.3), pitchJitter: 0.06, group: 'punch' });
        if (power >= 0.75) this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: (2100 + power * 1500) * jitter, endFrequency: 95, duration: 0.5 + power * 0.36, gain: 0.24 + power * 0.12, filterType: 'lowpass', attack: 0.002, release: 0.46 + power * 0.26, group: 'punch' });
        tone({ frequency: (120 + power * 40) * jitter, endFrequency: 28, duration: 0.4 + power * 0.22, gain: 0.29, type: 'sine', attack: 0.002, release: 0.35 + power * 0.18, group: 'punch' });
        break;
      case 'chainBlast':
        playSample('explosion_sub', { gain: 0.48, rate: clamp(doppler * 0.88, 0.72, 1.2), pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.35, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 2600, endFrequency: 80, duration: 0.75, gain: 0.28, filterType: 'lowpass', attack: 0.002, release: 0.65, group: 'punch' });
        tone({ frequency: 145, endFrequency: 26, duration: 0.62, gain: 0.32, type: 'sine', attack: 0.002, release: 0.55, group: 'punch' });
        tone({ time: time + 0.05, frequency: 320, endFrequency: 72, duration: 0.26, gain: 0.13, type: 'sawtooth', cutoff: 920, attack: 0.003, release: 0.2, group: 'punch' });
        break;
      case 'waterSplash':
      case 'splash':
        playSample('water_splash', { gain: 0.44, pitchJitter: 0.06, group: 'effects' });
        noise({ frequency: 2200, endFrequency: 380, duration: 0.48, gain: 0.18, filterType: 'bandpass', q: 0.9, attack: 0.008, release: 0.38 });
        tone({ frequency: 135, endFrequency: 42, duration: 0.18, gain: 0.12, type: 'sine', attack: 0.002, release: 0.14 });
        break;
      case 'crashImpact': {
        const hitWater = opts.waterImpact === true || opts.overWater === true || (opts.waterImpact == null && opts.overWater == null && ['harbor', 'canal', 'islands', 'rain'].includes(this._biome));
        if (hitWater) {
          playSample('water_splash', { gain: 0.46, pitchJitter: 0.06, group: 'effects' });
          noise({ frequency: 2100, endFrequency: 360, duration: 0.46, gain: 0.18, filterType: 'bandpass', q: 0.9, attack: 0.006, release: 0.36 });
          tone({ frequency: 140, endFrequency: 44, duration: 0.2, gain: 0.13, type: 'sine', attack: 0.002, release: 0.15 });
        } else {
          tone({ frequency: 155 * jitter, endFrequency: 42, duration: 0.24, gain: 0.2, type: 'triangle', attack: 0.002, release: 0.19, group: 'punch' });
          noise({ frequency: 1650 * jitter, endFrequency: 380, duration: 0.26, gain: 0.16, filterType: 'bandpass', q: 1.2, attack: 0.002, release: 0.2 });
        }
        break;
      }
      case 'hit':
        tone({ frequency: 165 * jitter, endFrequency: 58, duration: 0.18, gain: 0.21, type: 'triangle', attack: 0.001, release: 0.15, group: 'punch' });
        tone({ frequency: 295 * jitter, endFrequency: 118, duration: 0.12, gain: 0.12, type: 'sawtooth', cutoff: 960, attack: 0.001, release: 0.095 });
        noise({ frequency: 880 * jitter, duration: 0.13, gain: 0.14, filterType: 'bandpass', q: 1.5, attack: 0.002, release: 0.11 });
        break;
      case 'shieldHit':
        tone({ frequency: 2180, endFrequency: 3240, duration: 0.15, gain: 0.11, type: 'sine', attack: 0.002, release: 0.12 });
        tone({ time: time + 0.015, frequency: 2860, endFrequency: 1920, duration: 0.16, gain: 0.085, type: 'triangle', attack: 0.002, release: 0.13 });
        noise({ frequency: 4200, endFrequency: 1850, duration: 0.11, gain: 0.065, filterType: 'bandpass', q: 2.0, attack: 0.002, release: 0.085 });
        break;
      case 'scrape':
        noise({ frequency: 2900, endFrequency: 1100, duration: 0.15, gain: 0.11, filterType: 'bandpass', q: 1.9, attack: 0.003, release: 0.12 });
        tone({ frequency: 420, endFrequency: 260, duration: 0.12, gain: 0.065, type: 'sawtooth', cutoff: 1400, attack: 0.003, release: 0.09 });
        break;
      case 'evade':
        tone({ frequency: 420, endFrequency: 1260, duration: 0.24, gain: 0.13, type: 'sine', attack: 0.008, release: 0.18 });
        melody([81, 88], 0.045, 0.18, 0.09, 'triangle');
        noise({ frequency: 1600, endFrequency: 3600, duration: 0.22, gain: 0.075, filterType: 'bandpass', q: 0.9, attack: 0.01, release: 0.16 });
        break;
      case 'flare':
        tone({ frequency: 340, endFrequency: 110, duration: 0.14, gain: 0.13, type: 'triangle', attack: 0.002, release: 0.1 });
        noise({ frequency: 3800, endFrequency: 1400, duration: 0.42, gain: 0.16, filterType: 'bandpass', q: 1.1, attack: 0.004, release: 0.32 });
        break;
      case 'suppress':
        noise({ frequency: 3200, endFrequency: 650, duration: 0.58, gain: 0.21, filterType: 'bandpass', q: 0.7, attack: 0.012, release: 0.46 });
        tone({ frequency: 520, endFrequency: 210, duration: 0.36, gain: 0.11, type: 'sine', attack: 0.015, release: 0.28 });
        break;
      case 'samLock': {
        const urgency = clamp(opts.urgency ?? opts.intensity ?? 0.5);
        const freq = 1080 + urgency * 740;
        const delays = urgency > 0.72 ? [0, 0.07, 0.14] : [0, 0.1];
        delays.forEach((delay) => tone({ time: time + delay, frequency: freq, duration: 0.055, gain: 0.085 + urgency * 0.035, type: 'triangle', attack: 0.002, release: 0.04 }));
        playSample('sam_lock_alert', { gain: 0.32, rate: doppler, pitchJitter: 0.02, group: 'effects' });
        this._triggerDuck({ hold: 0.24, musicDb: -3.0, ambienceDb: -5.0 });
        break;
      }
      case 'samLaunch':
        playSample('sam_lock_alert', { gain: 0.34, rate: doppler, pitchJitter: 0.03, group: 'effects' });
        playSample('missile_launch', { gain: 0.28, rate: doppler, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.32, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 1100, endFrequency: 3400, duration: 0.44, gain: 0.18, filterType: 'bandpass', q: 0.8, attack: 0.01, release: 0.32 });
        [0, 0.09, 0.18].forEach((delay) => tone({ time: time + delay, frequency: 1480, duration: 0.055, gain: 0.1, type: 'sawtooth', cutoff: 2600, attack: 0.002, release: 0.04 }));
        break;
      case 'hardpointBreak':
        playSample('explosion_sub', { gain: 0.42, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 2800, endFrequency: 120, duration: 0.62, gain: 0.26, filterType: 'lowpass', attack: 0.002, release: 0.52, group: 'punch' });
        tone({ frequency: 185, endFrequency: 42, duration: 0.48, gain: 0.26, type: 'sine', attack: 0.002, release: 0.4, group: 'punch' });
        melody([86, 91], 0.055, 0.22, 0.11, 'triangle');
        break;
      case 'wingmateOrder':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([79, 86, 91], 0.045, 0.14, 0.09, 'triangle');
        noise({ frequency: 1200, endFrequency: 2800, duration: 0.26, gain: 0.08, filterType: 'bandpass', q: 0.85, attack: 0.015, release: 0.18 });
        break;
      case 'enemyHit':
        tone({ frequency: 640 * jitter, endFrequency: 420 * jitter, duration: 0.042, gain: 0.065, type: 'triangle', attack: 0.001, release: 0.034 });
        break;
      case 'crit':
        tone({ frequency: 880, endFrequency: 1320, duration: 0.12, gain: 0.11, type: 'triangle', attack: 0.002, release: 0.09 });
        tone({ time: time + 0.03, frequency: 1560, endFrequency: 1180, duration: 0.1, gain: 0.07, type: 'sine', attack: 0.002, release: 0.08 });
        break;
      case 'missileIntercept':
        noise({ frequency: 2800, endFrequency: 950, duration: 0.16, gain: 0.14, filterType: 'bandpass', q: 1.1, attack: 0.002, release: 0.12 });
        melody([84, 91], 0.035, 0.12, 0.085, 'triangle');
        break;
      case 'ambushKill':
        melody([78, 85], 0.045, 0.15, 0.075, 'sine');
        break;
      case 'flyby': {
        const cSpeed = Number.isFinite(opts.closingSpeed) ? opts.closingSpeed : (doppler - 1) * 92;
        const passBoost = cSpeed >= 35 ? clamp(1 + (cSpeed - 35) / 85, 1.12, 1.55) : 1.0;
        noise({ frequency: 2150 * passBoost, endFrequency: 300 / passBoost, duration: 0.32, gain: 0.13, filterType: 'bandpass', q: 1.35, attack: 0.03, release: 0.23 });
        tone({ frequency: (610 * passBoost) / doppler, endFrequency: (140 / passBoost) / doppler, duration: 0.3, gain: 0.095, type: 'sawtooth', cutoff: 1750, attack: 0.025, release: 0.21 });
        break;
      }
      case 'winchLatch':
        playSample('cabin_board', { gain: 0.30, pitchJitter: 0.03 });
        tone({ frequency: 640, endFrequency: 920, duration: 0.09, gain: 0.085, type: 'triangle', attack: 0.002, release: 0.07 });
        noise({ frequency: 1800, duration: 0.06, gain: 0.045, filterType: 'bandpass', q: 2.0, attack: 0.002, release: 0.045 });
        break;
      case 'skyhookSnatch':
        playSample('cabin_board', { gain: 0.38, rate: 1.12, pitchJitter: 0.02 });
        noise({ frequency: 1600, endFrequency: 4400, duration: 0.14, gain: 0.12, filterType: 'bandpass', q: 1.4, attack: 0.002, release: 0.1 });
        scaleMelody([0, 4, 7], 0.055, 0.28, 0.14, 'triangle', 1);
        break;
      case 'cabinBoard': {
        playSample('cabin_board', { gain: 0.42, pitchJitter: 0.03 });
        const seatShift = clamp(Math.floor(opts.seat ?? 0), 0, 3);
        noise({ frequency: 2100, endFrequency: 980, duration: 0.04, gain: 0.06, filterType: 'bandpass', q: 1.9, attack: 0.001, release: 0.03 });
        scaleMelody([seatShift, seatShift + 4], 0.06, 0.18, 0.11, 'sine', 1);
        break;
      }
      case 'bossIncoming': {
        this._squelch(time, pan, volume, spatial, airCutoff);
        const stageIdx = clamp(Number.isInteger(opts.stage) ? opts.stage : (this._stageIndex ?? 0), 0, 9);
        const motif = BOSS_SIGNATURE_MOTIFS[stageIdx] || BOSS_SIGNATURE_MOTIFS[0];
        playSample('boss_horn', { gain: 0.44, rate: clamp(0.92 + stageIdx * 0.02, 0.85, 1.18), pitchJitter: 0.01, group: 'punch', priority: 2 });
        this._silencePocketRemaining = Math.max(this._silencePocketRemaining, 0.78);
        this._triggerDuck({ hold: 0.50, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: motif.freqA, endFrequency: motif.freqB, duration: 0.24, gain: 0.12, type: motif.type, cutoff: motif.cutoff, attack: 0.008, release: 0.18 });
        tone({ time: time + 0.18, frequency: motif.freqB * 1.25, endFrequency: motif.freqA, duration: 0.22, gain: 0.11, type: motif.type, cutoff: motif.cutoff, attack: 0.008, release: 0.16 });
        break;
      }
      case 'bossSpawn':
        playSample('boss_horn', { gain: 0.30, rate: 0.88, pitchJitter: 0.02, group: 'punch', priority: 2 });
        noise({ frequency: 420, endFrequency: 180, duration: 0.55, gain: 0.14, filterType: 'bandpass', q: 0.9, attack: 0.04, release: 0.42 });
        break;
      case 'bossTell':
        this._triggerDuck({ hold: 0.26, musicDb: -2.5, ambienceDb: -4.0 });
        tone({ frequency: 480, endFrequency: 960, duration: 0.28, gain: 0.11, type: 'sawtooth', cutoff: 2100, attack: 0.02, release: 0.2 });
        noise({ frequency: 1400, endFrequency: 2800, duration: 0.22, gain: 0.06, filterType: 'bandpass', q: 1.6, attack: 0.02, release: 0.15 });
        break;
      case 'bossSignature':
        if (opts.interrupted) {
          this._bossVulnerableRemaining = 3.5;
          this._squelch(time, pan, volume, spatial, airCutoff);
          noise({ frequency: 3400, endFrequency: 720, duration: 0.22, gain: 0.15, filterType: 'bandpass', q: 1.4, attack: 0.002, release: 0.17 });
          scaleMelody([0, 4, 7], 0.045, 0.2, 0.11, 'triangle', 1);
        } else {
          this._triggerDuck({ hold: 0.3, musicDb: -3.0, ambienceDb: -4.5 });
          tone({ frequency: 720, endFrequency: 280, duration: 0.26, gain: 0.13, type: 'sawtooth', cutoff: 1950, attack: 0.005, release: 0.2 });
          noise({ frequency: 2200, endFrequency: 620, duration: 0.24, gain: 0.1, filterType: 'bandpass', q: 1.2, attack: 0.006, release: 0.18 });
        }
        break;
      case 'bossVulnerability': {
        this._bossVulnerableRemaining = 3.5;
        const stageIdx = clamp(Number.isInteger(opts.stage) ? opts.stage : (this._stageIndex ?? 0), 0, 9);
        const bossId = BOSS_AUDIO_IDENTITIES[stageIdx] || BOSS_AUDIO_IDENTITIES[0];
        this._triggerDuck({ hold: 0.28, musicDb: -2.5, ambienceDb: -4.0 });
        noise({ frequency: 3900, endFrequency: 680, duration: 0.24, gain: 0.14, filterType: 'bandpass', q: 1.5, attack: 0.002, release: 0.18 });
        tone({ frequency: 940, endFrequency: 210, duration: 0.22, gain: 0.12, type: 'sawtooth', cutoff: 2100, attack: 0.003, release: 0.17 });
        scaleMelody(bossId.vulnChord || [0, 4, 7, 11], 0.048, 0.26, 0.115, 'triangle', 1);
        break;
      }
      case 'bossPhaseShift': {
        const stageIdx = clamp(Number.isInteger(opts.stage) ? opts.stage : (this._stageIndex ?? 0), 0, 9);
        const bossId = BOSS_AUDIO_IDENTITIES[stageIdx] || BOSS_AUDIO_IDENTITIES[0];
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('boss_horn', { gain: 0.36, rate: clamp(0.95 + stageIdx * 0.018, 0.88, 1.18), pitchJitter: 0.02, group: 'punch' });
        this._triggerDuck({ hold: 0.55, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 92, endFrequency: 34, duration: 0.34, gain: 0.17, type: 'sine', attack: 0.004, release: 0.28, group: 'punch' });
        tone({ time: time + 0.02, frequency: bossId.freqA, endFrequency: bossId.freqB, duration: 0.15, gain: 0.095, type: bossId.type, cutoff: bossId.cutoff, attack: 0.004, release: 0.11 });
        tone({ time: time + 0.18, frequency: bossId.freqA * 1.18, endFrequency: bossId.freqB * 1.18, duration: 0.17, gain: 0.095, type: bossId.type, cutoff: bossId.cutoff, attack: 0.004, release: 0.12 });
        break;
      }
      case 'bossHorn':
        playSample('boss_horn', { gain: 0.48, pitchJitter: 0.02, group: 'punch' });
        this._triggerDuck({ hold: 0.55, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 65.4, endFrequency: 62, duration: 0.72, gain: 0.18, type: 'sawtooth', cutoff: 640, attack: 0.02, release: 0.42, group: 'punch' });
        tone({ frequency: 98, endFrequency: 94, duration: 0.68, gain: 0.12, type: 'triangle', cutoff: 760, attack: 0.025, release: 0.4, group: 'punch' });
        break;
      case 'bossDown':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('explosion_sub', { gain: 0.44, rate: 0.85, pitchJitter: 0.03, group: 'punch' });
        this._triggerDuck({ hold: 0.55, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 78, endFrequency: 26, duration: 0.38, gain: 0.24, type: 'sine', attack: 0.003, release: 0.32, group: 'punch' });
        melody([74, 81, 86], 0.07, 0.24, 0.1, 'triangle');
        break;
      case 'hotExfil':
        this._squelch(time, pan, volume, spatial, airCutoff);
        this._triggerDuck({ hold: 0.36, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.14].forEach((delay) => tone({ time: time + delay, frequency: 740, endFrequency: 980, duration: 0.11, gain: 0.12, type: 'sawtooth', cutoff: 1900, attack: 0.004, release: 0.08 }));
        melody([74, 81, 86], 0.08, 0.22, 0.09, 'triangle');
        break;
      case 'hotExfilComplete':
        playSample('offload_chime', { gain: 0.42, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.36, musicDb: -3.0, ambienceDb: -5.0 });
        scaleMelody([0, 4, 7, 11], 0.065, 0.38, 0.13, 'triangle', 1);
        break;
      case 'rookieGuard':
        tone({ frequency: 520, endFrequency: 1460, duration: 0.26, gain: 0.14, type: 'sine', attack: 0.005, release: 0.2 });
        scaleMelody([4, 7], 0.05, 0.22, 0.1, 'triangle', 1);
        break;
      case 'rescue':
        playSample('cabin_board', { gain: 0.36, pitchJitter: 0.03 });
        scaleMelody([0, 2, 4], 0.075, 0.32, 0.16, 'sine', 1);
        this._tone({ time, pan, spatial, group: defaultGroup, frequency: midi(scaleNote(0, 0)), duration: 0.45, gain: 0.08 * volume, attack: 0.012, release: 0.36, type: 'triangle' });
        break;
      case 'perfectRescue':
        playSample('cabin_board', { gain: 0.38, pitchJitter: 0.02 });
        playSample('offload_chime', { gain: 0.24, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -5.0 });
        scaleMelody([0, 4, 7, 9], 0.075, 0.42, 0.14, 'sine', 1);
        [0, 4].forEach((deg) => this._tone({ time: time + 0.16, pan, spatial, group: defaultGroup, frequency: midi(scaleNote(deg, 0)), duration: 0.6, gain: 0.06 * volume, type: 'triangle', attack: 0.018, release: 0.48 }));
        noise({ time: time + 0.12, frequency: 4200, duration: 0.3, gain: 0.025, filterType: 'highpass', attack: 0.02, release: 0.24 });
        break;
      case 'delivery':
      case 'offload':
      case 'offloadChime':
        this.triggerRescueExhale(3.2);
        playSample('offload_chime', { gain: 0.42, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.34, musicDb: -3.0, ambienceDb: -5.0 });
        this._tone({ time, pan, spatial, group: defaultGroup, frequency: midi(scaleNote(0, -1)), endFrequency: midi(scaleNote(0, -2)), duration: 0.16, gain: 0.13 * volume, type: 'sine', attack: 0.003, release: 0.13 });
        scaleMelody([0, 4, 7, 9, 11], 0.085, 0.48, 0.155, 'sine', 0);
        noise({ time: time + 0.03, frequency: 4200, duration: 0.28, gain: 0.034, filterType: 'highpass', attack: 0.02, release: 0.22 });
        break;
      case 'shield':
        tone({ frequency: 330, endFrequency: 1320, duration: 0.42, gain: 0.13, type: 'sine', attack: 0.02, release: 0.28 });
        tone({ frequency: 495, endFrequency: 1980, duration: 0.45, gain: 0.07, type: 'triangle', attack: 0.03, release: 0.3, cutoff: 2400 });
        noise({ frequency: 2000, endFrequency: 4000, duration: 0.22, gain: 0.045, filterType: 'bandpass', attack: 0.02, release: 0.17 });
        break;
      case 'boost':
        noise({ frequency: 400, endFrequency: 2200, duration: 0.55, gain: 0.12, filterType: 'bandpass', q: 0.6, attack: 0.08, release: 0.32 });
        tone({ frequency: 65, endFrequency: 145, duration: 0.45, gain: 0.085, type: 'triangle', attack: 0.035, release: 0.25 });
        break;
      case 'pickup':
        playSample('cabin_board', { gain: 0.28, pitchJitter: 0.04 });
        melody([81, 86], 0.06, 0.25, 0.14);
        break;
      case 'levelUp':
        melody([74, 77, 81, 86], 0.07, 0.42, 0.115, 'triangle');
        tone({ time: time + 0.2, frequency: midi(62), duration: 0.58, gain: 0.065, attack: 0.02, release: 0.45 });
        noise({ time: time + 0.04, frequency: 4400, duration: 0.18, gain: 0.018, filterType: 'highpass', attack: 0.012, release: 0.14 });
        break;
      case 'ui':
      case 'uiSelect':
        tone({ frequency: 740, endFrequency: 1020, duration: 0.068, gain: 0.095, type: 'triangle', attack: 0.002, release: 0.05 });
        tone({ time: time + 0.018, frequency: 1110, duration: 0.045, gain: 0.045, type: 'sine', attack: 0.002, release: 0.035 });
        break;
      case 'uiHover':
        tone({ frequency: 1180, endFrequency: 960, duration: 0.022, gain: 0.035, type: 'sine', attack: 0.001, release: 0.018 });
        break;
      case 'uiBack':
        tone({ frequency: 620, endFrequency: 390, duration: 0.075, gain: 0.085, type: 'triangle', attack: 0.002, release: 0.058 });
        break;
      case 'uiLaunch':
        tone({ frequency: 145, endFrequency: 72, duration: 0.11, gain: 0.12, type: 'triangle', attack: 0.002, release: 0.085 });
        melody([62, 69, 74], 0.04, 0.16, 0.095, 'triangle');
        noise({ frequency: 1850, endFrequency: 920, duration: 0.07, gain: 0.045, filterType: 'bandpass', q: 1.8, attack: 0.002, release: 0.05 });
        break;
      case 'win':
        playSample('offload_chime', { gain: 0.42, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.42, musicDb: -3.0, ambienceDb: -5.0 });
        scaleMelody([0, 2, 4, 7, 9, 11, 14], 0.13, 0.65, 0.16, 'triangle', 0);
        [0, 4, 7].forEach((deg) => this._tone({ time: time + 0.95, pan, spatial, group: defaultGroup, frequency: midi(scaleNote(deg, 0)), duration: 1.25, gain: 0.075 * volume, attack: 0.06, release: 0.95, type: 'sine' }));
        break;
      case 'campaignVictory':
        playSample('offload_chime', { gain: 0.46, pitchJitter: 0.005 });
        this._playMusicSample('mus_brass_swell', { time, volume: 0.34, rate: 2 ** ((scaleNote(0, -1) - 48) / 12), offset: 2.2, duration: 2.4 });
        this._playMusicSample('mus_taiko_kit', { time, volume: 0.30, rate: 0.96, offset: 0.0, duration: 0.85 });
        this._triggerDuck({ hold: 1.2, musicDb: -8.0, ambienceDb: -8.0 });
        scaleMelody([0, 4, 7, 9, 11, 14, 16, 14], 0.115, 0.72, 0.15, 'triangle', 0);
        [0, 2, 4, 7, 11].forEach((deg, idx) => this._tone({ time: time + 0.92, pan: (idx - 2) * 0.22, group: defaultGroup, frequency: midi(scaleNote(deg, 0)), duration: 1.8, gain: 0.068 * volume, attack: 0.08, release: 1.4, type: 'sine' }));
        break;
      case 'lose':
        this._triggerDuck({ hold: 0.55, musicDb: -6.0, ambienceDb: -5.0 });
        scaleMelody([4, 2, 0, -3], 0.17, 0.55, 0.13, 'triangle', 0);
        break;
      case 'warning':
        this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.16].forEach((delay) => tone({ time: time + delay, frequency: 660, duration: 0.095, gain: 0.11, type: 'triangle', attack: 0.006, release: 0.07 }));
        break;
      case 'hazardWarning':
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -5.0 });
        // A measured two-note beacon is distinct from gunship warnings.
        [520, 780].forEach((frequency, i) => tone({ time: time + i * 0.18, frequency, duration: 0.14, gain: 0.1, type: 'triangle', attack: 0.012, release: 0.1 }));
        break;
      case 'shieldBlock':
        if (opts.broken && this._bossActive) {
          this._bossVulnerableRemaining = 3.5;
        }
        tone({ frequency: 760, endFrequency: opts.broken ? 420 : 1580, duration: 0.13, gain: 0.09, type: 'sine', attack: 0.003, release: 0.1 });
        tone({ frequency: 1320, endFrequency: opts.broken ? 680 : 2180, duration: 0.14, gain: 0.065, type: 'triangle', attack: 0.001, release: 0.11 });
        noise({ frequency: opts.broken ? 4200 : 3100, endFrequency: opts.broken ? 780 : 1450, duration: opts.broken ? 0.18 : 0.085, gain: opts.broken ? 0.12 : 0.05, filterType: 'bandpass', q: opts.broken ? 1.2 : 2.2, attack: 0.002, release: opts.broken ? 0.14 : 0.065 });
        if (opts.broken) {
          scaleMelody([0, 4, 7], 0.045, 0.22, 0.095, 'triangle', 1);
        }
        break;
      case 'spotted':
        this._triggerDuck({ hold: 0.26, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 1140, endFrequency: 1520, duration: 0.14, gain: 0.11, type: 'triangle', attack: 0.003, release: 0.11 });
        tone({ time: time + 0.09, frequency: 1380, endFrequency: 1760, duration: 0.12, gain: 0.08, type: 'sine', attack: 0.003, release: 0.09 });
        break;
      case 'radarJam':
        playSample('blackout_surge', { gain: 0.36, pitchJitter: 0.03, group: 'punch', priority: 2 });
        this._triggerDuck({ hold: 0.40, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 440, endFrequency: 85, duration: 0.42, gain: 0.14, type: 'sawtooth', cutoff: 1400, attack: 0.008, release: 0.34 });
        noise({ frequency: 3400, endFrequency: 420, duration: 0.38, gain: 0.12, filterType: 'bandpass', q: 1.4, attack: 0.01, release: 0.3 });
        break;
      case 'blackoutSurge':
        this._blackoutGridDark = true;
        this._pendingBlackoutSirenTimer = 1.32;
        playSample('blackout_surge', { gain: 0.44, pitchJitter: 0.02, group: 'punch', priority: 2 });
        this.triggerSilencePocket({ duration: 1.2, musicDb: -14.5, ambienceDb: -15.0 });
        tone({ frequency: 124, endFrequency: 28, duration: 0.48, gain: 0.16, type: 'sawtooth', cutoff: 1400, attack: 0.008, release: 0.38, group: 'punch' });
        noise({ frequency: 3400, endFrequency: 420, duration: 0.38, gain: 0.12, filterType: 'bandpass', q: 1.4, attack: 0.01, release: 0.3 });
        break;
      case 'distantSiren':
        // SND-021: Distant Doppler-muted civil siren strictly <= 1.6 kHz LPF and <= -26 LUFS, never confused with RWR alerts.
        this._tone({ time, duration: 0.85, frequency: 385, endFrequency: 545, type: 'triangle', gain: 0.036 * volume, attack: 0.16, release: 0.52, cutoff: 1380, pan: pan || -0.52, targetBusOverride: this.weatherBus });
        this._tone({ time: time + 0.78, duration: 0.95, frequency: 545, endFrequency: 392, type: 'triangle', gain: 0.032 * volume, attack: 0.12, release: 0.72, cutoff: 1320, pan: pan || -0.52, targetBusOverride: this.weatherBus });
        break;
      case 'blackoutRing':
        if (opts.phase === 'charging') {
          tone({ frequency: 180, endFrequency: 620, duration: 0.65, gain: 0.12, type: 'sawtooth', cutoff: 1650, attack: 0.04, release: 0.42 });
          noise({ frequency: 1200, endFrequency: 3100, duration: 0.55, gain: 0.07, filterType: 'bandpass', q: 1.8, attack: 0.05, release: 0.35 });
        } else if (opts.phase === 'interrupted') {
          this._blackoutGridDark = false;
          this._squelch(time, pan, volume, spatial, airCutoff);
          noise({ frequency: 3800, endFrequency: 920, duration: 0.24, gain: 0.16, filterType: 'bandpass', q: 1.5, attack: 0.002, release: 0.18 });
          scaleMelody([0, 4, 7], 0.045, 0.22, 0.12, 'triangle', 1);
        } else {
          this._blackoutGridDark = true;
          this._pendingBlackoutSirenTimer = 1.32;
          playSample('blackout_surge', { gain: 0.42, pitchJitter: 0.03, group: 'punch', priority: 2 });
          this._triggerDuck({ hold: 0.45, musicDb: -6.0, ambienceDb: -6.0 });
          tone({ frequency: 132, endFrequency: 30, duration: 0.42, gain: 0.16, type: 'sawtooth', cutoff: 1450, attack: 0.005, release: 0.34, group: 'punch' });
          noise({ frequency: 3200, endFrequency: 380, duration: 0.36, gain: 0.13, filterType: 'bandpass', q: 1.3, attack: 0.006, release: 0.28 });
        }
        break;
      case 'hotZone':
        melody([81, 86, 93], 0.055, 0.24, 0.095, 'triangle');
        break;
      case 'endlessWave':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([69, 76, 81, 88], 0.075, 0.38, 0.11, 'triangle');
        break;
      case 'thunder':
        this._triggerDuck({ hold: 0.38, musicDb: -3.0, ambienceDb: -5.0 });
        // Low, rolling weather texture, without a sharp full-volume crack.
        noise({ frequency: 850, endFrequency: 130, duration: 1.15, gain: 0.18, filterType: 'lowpass', attack: 0.065, release: 0.95 });
        tone({ frequency: 58, endFrequency: 30, duration: 0.95, gain: 0.13, type: 'sine', attack: 0.04, release: 0.82 });
        break;
      case 'weatherFront':
        noise({ frequency: 320, endFrequency: 980, duration: 0.85, gain: 0.12, filterType: 'bandpass', q: 1.1, attack: 0.18, release: 0.58 });
        tone({ frequency: 112, endFrequency: 78, duration: 0.65, gain: 0.06, type: 'triangle', attack: 0.09, release: 0.5 });
        break;
      case 'winchTick': {
        const pitch = 520 + clamp(opts.progress ?? 0) * 440;
        tone({ frequency: pitch, endFrequency: pitch * 1.12, duration: 0.055, gain: 0.065, type: 'triangle', attack: 0.002, release: 0.042 });
        break;
      }
      case 'dryFire':
        tone({ frequency: 240, endFrequency: 140, duration: 0.05, gain: 0.08, type: 'square', cutoff: 900, attack: 0.001, release: 0.038 });
        break;
      case 'approachGate':
        melody([74, 81], 0.05, 0.18, 0.09, 'triangle');
        break;
      case 'radioSquelch':
        this._squelch(time, pan, volume, spatial, airCutoff);
        break;
      case 'radioComms':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([76, 83], 0.04, 0.12, 0.075, 'triangle');
        break;
      case 'wingmateDoctrine':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([74, 81, 86], 0.04, 0.14, 0.085, 'triangle');
        break;
      case 'endlessDraft':
        melody([69, 76, 81, 88], 0.06, 0.28, 0.1, 'triangle');
        break;
      case 'perkPicked':
        melody([74, 81, 86, 93], 0.05, 0.26, 0.11, 'sine');
        break;
      case 'visorToggle':
        tone({ frequency: opts.active ? 540 : 1240, endFrequency: opts.active ? 1480 : 480, duration: 0.14, gain: 0.09, type: 'sine', attack: 0.005, release: 0.1 });
        break;
      case 'radarDestroyed':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('explosion_sub', { gain: 0.36, pitchJitter: 0.05, group: 'punch' });
        noise({ frequency: 2400, endFrequency: 140, duration: 0.5, gain: 0.22, filterType: 'lowpass', attack: 0.003, release: 0.42, group: 'punch' });
        melody([86, 81, 74], 0.055, 0.18, 0.09, 'triangle');
        break;
      case 'farpCaptured':
      case 'slingDelivered':
      case 'escortCleared':
      case 'spotterSaved':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([74, 81, 86, 93], 0.055, 0.26, 0.11, 'triangle');
        break;
      case 'beaconHacked':
      case 'slingLoaded':
      case 'supplyCrate':
      case 'streakBonus':
        melody([78, 85, 90], 0.045, 0.2, 0.1, 'sine');
        break;
      case 'wingmateActive':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([79, 86, 91, 95], 0.04, 0.16, 0.095, 'triangle');
        break;
      case 'dropshipInbound':
      case 'alertLockdown':
      case 'escortStarted':
      case 'escortStalled':
      case 'altWeatherShift':
        this._squelch(time, pan, volume, spatial, airCutoff);
        [0, 0.14].forEach((delay) => tone({ time: time + delay, frequency: 620, endFrequency: 820, duration: 0.1, gain: 0.11, type: 'sawtooth', cutoff: 1850, attack: 0.004, release: 0.08 }));
        break;
      case 'dropshipIntercepted':
        playSample('explosion_sub', { gain: 0.40, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 2600, endFrequency: 120, duration: 0.58, gain: 0.24, filterType: 'lowpass', attack: 0.002, release: 0.48, group: 'punch' });
        scaleMelody([0, 4, 7], 0.05, 0.2, 0.1, 'triangle', 1);
        break;
      case 'chainArc':
        tone({ frequency: 1420 * jitter, endFrequency: 2880 * jitter, duration: 0.09, gain: 0.095, type: 'sawtooth', cutoff: 4200, attack: 0.001, release: 0.07 });
        noise({ frequency: 3200 * jitter, endFrequency: 1400, duration: 0.085, gain: 0.09, filterType: 'bandpass', q: 1.8, attack: 0.001, release: 0.065 });
        break;
      case 'interceptorNearMiss': {
        const cSpeed = Number.isFinite(opts.closingSpeed) ? opts.closingSpeed : (doppler - 1) * 92;
        const passBoost = cSpeed >= 35 ? clamp(1.18 + (cSpeed - 35) / 75, 1.18, 1.62) : 1.0;
        noise({ frequency: 2450 * passBoost, endFrequency: 310 / passBoost, duration: 0.30, gain: 0.15, filterType: 'bandpass', q: 1.45, attack: 0.02, release: 0.21 });
        tone({ frequency: (690 * passBoost) / doppler, endFrequency: (142 / passBoost) / doppler, duration: 0.28, gain: 0.105, type: 'sawtooth', cutoff: 1950, attack: 0.015, release: 0.20 });
        break;
      }
      case 'wingmateRelay':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('cabin_board', { gain: 0.34, rate: 1.08, pitchJitter: 0.02 });
        noise({ frequency: 1500, endFrequency: 520, duration: 0.24, gain: 0.1, filterType: 'bandpass', q: 1.1, attack: 0.015, release: 0.18 });
        scaleMelody([0, 4, 7], 0.05, 0.22, 0.12, 'triangle', 1);
        break;
      case 'wingmateJoined':
        this._squelch(time, pan, volume, spatial, airCutoff);
        scaleMelody([0, 4], 0.055, 0.2, 0.1, 'triangle', 1);
        break;
      case 'cabinFull':
        this._squelch(time, pan, volume, spatial, airCutoff);
        [0, 0.11].forEach((d) => tone({ time: time + d, frequency: 880, endFrequency: 660, duration: 0.09, gain: 0.11, type: 'triangle', attack: 0.003, release: 0.07 }));
        break;
      case 'flakCleared':
      case 'earlyRadarSuppressed':
        this._squelch(time, pan, volume, spatial, airCutoff);
        scaleMelody([0, 4, 7], 0.055, 0.24, 0.11, 'triangle', 1);
        break;
      case 'barricadeCleared':
        playSample('explosion_sub', { gain: 0.30, rate: 1.12, pitchJitter: 0.04, group: 'punch' });
        noise({ frequency: 1950, endFrequency: 320, duration: 0.32, gain: 0.16, filterType: 'bandpass', q: 1.1, attack: 0.003, release: 0.24 });
        scaleMelody([0, 4], 0.055, 0.2, 0.1, 'triangle', 1);
        break;
      case 'jammerDown':
        this._squelch(time, pan, volume, spatial, airCutoff);
        tone({ frequency: 920, endFrequency: 130, duration: 0.28, gain: 0.12, type: 'sawtooth', cutoff: 1800, attack: 0.004, release: 0.22 });
        scaleMelody([0, 4, 7], 0.05, 0.2, 0.1, 'triangle', 1);
        break;
      case 'pylonsCleared':
        noise({ frequency: 3800, endFrequency: 1100, duration: 0.24, gain: 0.14, filterType: 'bandpass', q: 1.6, attack: 0.002, release: 0.18 });
        scaleMelody([0, 4, 7, 11], 0.045, 0.24, 0.11, 'sine', 1);
        break;
      case 'mapActive':
        if (opts.kind === 'storm' && opts.effect !== 'snow') {
          noise({ frequency: 850, endFrequency: 130, duration: 0.85, gain: 0.15, filterType: 'lowpass', attack: 0.05, release: 0.7 });
          tone({ frequency: 62, endFrequency: 32, duration: 0.7, gain: 0.11, type: 'sine', attack: 0.03, release: 0.58 });
        } else if (opts.kind === 'fire') {
          noise({ frequency: 1800, endFrequency: 520, duration: 0.38, gain: 0.12, filterType: 'bandpass', q: 1.1, attack: 0.02, release: 0.3 });
          tone({ frequency: 140, endFrequency: 72, duration: 0.26, gain: 0.08, type: 'triangle', attack: 0.015, release: 0.2 });
        } else if (opts.kind === 'traffic') {
          noise({ frequency: 1950, endFrequency: 380, duration: 0.34, gain: 0.11, filterType: 'bandpass', q: 1.3, attack: 0.03, release: 0.26 });
        } else {
          // Swinging cargo / crane hydraulic groan
          tone({ frequency: 185, endFrequency: 128, duration: 0.3, gain: 0.09, type: 'sawtooth', cutoff: 760, attack: 0.025, release: 0.22 });
          noise({ frequency: 920, endFrequency: 480, duration: 0.22, gain: 0.06, filterType: 'bandpass', q: 1.6, attack: 0.02, release: 0.16 });
        }
        break;
      case 'mapImpact':
        noise({ frequency: opts.kind === 'fire' ? 2800 : 1450, endFrequency: 420, duration: 0.24, gain: 0.14, filterType: 'bandpass', q: 1.2, attack: 0.003, release: 0.18 });
        tone({ frequency: 210, endFrequency: 78, duration: 0.18, gain: 0.13, type: 'triangle', attack: 0.002, release: 0.14 });
        break;
      case 'pickupDrop':
      case 'radioDrop':
        scaleMelody([2, 4, 7], 0.04, 0.16, 0.09, 'sine', 1);
        break;
      case 'contractComplete':
      case 'firebreakSaved':
      case 'radioOrderComplete':
      case 'zoneUnlocked':
      case 'earlyShortcutUnlocked':
      case 'lateMissionFloodCleared':
      case 'lateMissionSmokeCleared':
      case 'lateMissionEmpCountered':
        this._squelch(time, pan, volume, spatial, airCutoff);
        scaleMelody([0, 4, 7], 0.05, 0.22, 0.105, 'triangle', 1);
        break;
      case 'contractReset':
        tone({ frequency: 360, endFrequency: 210, duration: 0.16, gain: 0.085, type: 'triangle', attack: 0.005, release: 0.12 });
        break;
      case 'signalAcquired':
      case 'earlyFlightPrompt':
      case 'earlyHotLaunchReady':
        scaleMelody([0, 4], 0.05, 0.18, 0.09, 'sine', 1);
        break;
      case 'respawn':
        this.triggerStartupSpool();
        this._squelch(time, pan, volume, spatial, airCutoff);
        scaleMelody([0, 2, 4], 0.055, 0.22, 0.1, 'triangle', 1);
        break;
      case 'radioChoice':
        this._squelch(time, pan, volume, spatial, airCutoff);
        [0, 0.055].forEach((d, idx) => tone({ time: time + d, frequency: 880 + idx * 220, duration: 0.065, gain: 0.095, type: 'triangle', attack: 0.002, release: 0.05 }));
        break;
      case 'radioOrder':
      case 'urgentCall':
      case 'actShift':
      case 'tenderCrossing':
      case 'dropshipDeployed':
        this._squelch(time, pan, volume, spatial, airCutoff);
        [0, 0.11].forEach((d, idx) => tone({ time: time + d, frequency: 680 + idx * 160, duration: 0.09, gain: 0.105, type: 'triangle', attack: 0.003, release: 0.07 }));
        break;
      case 'flakWarning':
      case 'canyonRadarLock':
      case 'seekerPod':
        this._triggerDuck({ hold: 0.25, musicDb: -3.0, ambienceDb: -4.5 });
        [0, 0.09].forEach((d, idx) => tone({ time: time + d, frequency: 1180 + idx * 240, duration: 0.075, gain: 0.105, type: 'triangle', attack: 0.002, release: 0.055 }));
        break;
      case 'icingAlert':
      case 'whiteoutPulse':
      case 'frostlineWhiteout':
        this._triggerDuck({ hold: 0.28, musicDb: -2.5, ambienceDb: -4.0 });
        noise({ frequency: 2400, endFrequency: 980, duration: 0.42, gain: 0.11, filterType: 'bandpass', q: 1.5, attack: 0.03, release: 0.32 });
        tone({ frequency: 1320, endFrequency: 990, duration: 0.24, gain: 0.085, type: 'sine', attack: 0.01, release: 0.18 });
        break;
      case 'firebreakWarn':
      case 'firebreakBurned':
        this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -4.5 });
        noise({ frequency: 1550, endFrequency: 460, duration: 0.34, gain: 0.12, filterType: 'bandpass', q: 1.1, attack: 0.01, release: 0.26 });
        tone({ frequency: name === 'firebreakBurned' ? 420 : 640, endFrequency: 280, duration: 0.22, gain: 0.105, type: 'sawtooth', cutoff: 1650, attack: 0.004, release: 0.17 });
        break;
      case 'afterlightPowerRestored':
        this._blackoutGridDark = false;
        this._squelch(time, pan, volume, spatial, airCutoff);
        tone({ frequency: 95, endFrequency: 220, duration: 0.36, gain: 0.11, type: 'sawtooth', cutoff: 1400, attack: 0.02, release: 0.28 });
        scaleMelody([0, 4, 7, 11], 0.055, 0.28, 0.115, 'triangle', 1);
        break;
      case 'afterlightLifeboat':
      case 'afterlightPhase':
        this._squelch(time, pan, volume, spatial, airCutoff);
        scaleMelody([0, 2, 4], 0.06, 0.22, 0.1, 'sine', 1);
        break;
      case 'runawayTrainWarning':
        this._squelch(time, pan, volume, spatial, airCutoff);
        this._triggerDuck({ hold: 0.35, musicDb: -3.0, ambienceDb: -4.5 });
        // Dual-tone diesel express horn + rail track rumble
        tone({ frequency: 311.13, duration: 0.38, gain: 0.12, type: 'sawtooth', cutoff: 1450, attack: 0.015, release: 0.28 });
        tone({ frequency: 392.00, duration: 0.38, gain: 0.10, type: 'sawtooth', cutoff: 1550, attack: 0.015, release: 0.28 });
        noise({ frequency: 420, endFrequency: 260, duration: 0.42, gain: 0.09, filterType: 'bandpass', q: 1.2, attack: 0.02, release: 0.3 });
        break;
      case 'lateMissionBreach':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('explosion_sub', { gain: 0.36, rate: 0.92, pitchJitter: 0.03, group: 'punch' });
        this._triggerDuck({ hold: 0.38, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.18].forEach((d) => tone({ time: time + d, frequency: 540, endFrequency: 420, duration: 0.14, gain: 0.115, type: 'sawtooth', cutoff: 1700, attack: 0.005, release: 0.11 }));
        break;
      case 'lateMissionFloodWarning':
        this._squelch(time, pan, volume, spatial, airCutoff);
        this._triggerDuck({ hold: 0.32, musicDb: -3.0, ambienceDb: -4.5 });
        [0, 0.16].forEach((d) => tone({ time: time + d, frequency: 580, endFrequency: 780, duration: 0.13, gain: 0.11, type: 'triangle', attack: 0.006, release: 0.1 }));
        break;
      case 'lateMissionFloodCrest':
        playSample('water_splash', { gain: 0.42, rate: 0.85, pitchJitter: 0.04, group: 'effects' });
        this._triggerDuck({ hold: 0.38, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 920, endFrequency: 280, duration: 0.65, gain: 0.17, filterType: 'bandpass', q: 0.85, attack: 0.03, release: 0.5 });
        break;
      case 'lateMissionFloodReceding':
        noise({ frequency: 680, endFrequency: 210, duration: 0.45, gain: 0.1, filterType: 'lowpass', attack: 0.03, release: 0.36 });
        scaleMelody([0, 4], 0.06, 0.2, 0.09, 'sine', 1);
        break;
      case 'lateMissionPylonsRestored':
        tone({ frequency: 240, endFrequency: 720, duration: 0.32, gain: 0.11, type: 'sawtooth', cutoff: 1900, attack: 0.015, release: 0.24 });
        break;
      case 'lateMissionEmpTelegraph':
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -4.5 });
        tone({ frequency: 260, endFrequency: 1120, duration: 0.48, gain: 0.115, type: 'sawtooth', cutoff: 2400, attack: 0.03, release: 0.34 });
        break;
      case 'lateMissionEmpPulse':
        playSample('blackout_surge', { gain: 0.44, pitchJitter: 0.02, group: 'punch', priority: 2 });
        this._triggerDuck({ hold: 0.45, musicDb: -6.0, ambienceDb: -6.0 });
        tone({ frequency: 145, endFrequency: 32, duration: 0.44, gain: 0.16, type: 'sawtooth', cutoff: 1550, attack: 0.004, release: 0.35, group: 'punch' });
        noise({ frequency: 3600, endFrequency: 420, duration: 0.36, gain: 0.13, filterType: 'bandpass', q: 1.4, attack: 0.004, release: 0.28 });
        break;
      case 'lateMissionEmpDisrupted':
      case 'lateMissionConvoyLost':
        this._squelch(time, pan, volume, spatial, airCutoff);
        tone({ frequency: 480, endFrequency: 190, duration: 0.28, gain: 0.11, type: 'sawtooth', cutoff: 1400, attack: 0.005, release: 0.22 });
        noise({ frequency: 2100, endFrequency: 540, duration: 0.22, gain: 0.085, filterType: 'bandpass', q: 1.6, attack: 0.005, release: 0.17 });
        break;
      case 'lateMissionCalderaPhase':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('explosion_sub', { gain: 0.42, rate: 0.82, pitchJitter: 0.03, group: 'punch' });
        this._triggerDuck({ hold: 0.48, musicDb: -3.5, ambienceDb: -5.0 });
        tone({ frequency: 88, endFrequency: 32, duration: 0.58, gain: 0.2, type: 'sawtooth', cutoff: 680, attack: 0.015, release: 0.46, group: 'punch' });
        noise({ frequency: 1400, endFrequency: 240, duration: 0.55, gain: 0.16, filterType: 'lowpass', attack: 0.02, release: 0.44, group: 'punch' });
        break;
      case 'lateMissionHotExfilUnlocked':
        this._squelch(time, pan, volume, spatial, airCutoff);
        this._triggerDuck({ hold: 0.34, musicDb: -3.0, ambienceDb: -4.5 });
        scaleMelody([0, 4, 7, 11], 0.055, 0.28, 0.12, 'triangle', 1);
        break;
      default:
        return false;
    }
    return true;
  }

  _squelch(time, pan = 0, volume = 1, spatial = null, airCutoff = null) {
    this._triggerDuck({ hold: 0.24, musicDb: -3.0, ambienceDb: -5.0 });
    if (this.samples?.has('radio_squelch')) {
      this.samples.playOneShot('radio_squelch', this.effectsBus, {
        time,
        volume: 0.34 * volume,
        pitchJitter: 0.04,
        pan,
        cutoff: airCutoff
      });
    }
    this._noise({ time, pan, spatial, duration: 0.045, frequency: 2100, gain: 0.05 * volume, filterType: 'bandpass', q: 2.2, attack: 0.002, release: 0.032 });
  }

  _createDirectionalPanner(pan = 0, spatial = null) {
    const ctx = this.context;
    if (!ctx) return null;
    const distVal = Number.isFinite(spatial?.distance) ? spatial.distance : null;
    // SND-007: Bypass HRTF PannerNode for player self-fire / cockpit cues (distance < 2.0m).
    if (distVal != null && distVal < 2.0) {
      if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) >= 0.01) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -1, 1);
        return panner;
      }
      return null;
    }
    const hasSpatial = Boolean(
      spatial && (
        Number.isFinite(spatial.angle) ||
        (distVal != null && distVal >= 2.0) ||
        Number.isFinite(spatial.x) ||
        Number.isFinite(spatial.z)
      )
    );
    const effectivePan = Math.abs(pan) >= 0.01
      ? pan
      : (Number.isFinite(spatial?.angle) ? clamp(Math.sin(spatial.angle), -1, 1) : 0);
    const directional = Math.abs(effectivePan) >= 0.01 || hasSpatial;
    if (directional && this._spatialMode !== 'stereo' && typeof ctx.createPanner === 'function') {
      try {
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        // Single attenuation contract: distance gain + airCutoff LPF already scale amplitude,
        // so PannerNode applies pure binaural directionality (rolloffFactor = 0).
        panner.distanceModel = 'linear';
        panner.refDistance = 1;
        panner.maxDistance = 10000;
        panner.rolloffFactor = 0;
        const az = Number.isFinite(spatial?.angle) ? spatial.angle : clamp(effectivePan, -1, 1) * (Math.PI * 0.48);
        const unitDist = 4;
        const px = Number.isFinite(spatial?.x) && distVal == null ? spatial.x : Math.sin(az) * unitDist;
        const py = Number.isFinite(spatial?.y) ? spatial.y : 0;
        const pz = Number.isFinite(spatial?.z) && distVal == null ? spatial.z : -Math.cos(az) * unitDist;
        const now = ctx.currentTime || 0;
        if (panner.positionX && typeof panner.positionX.setValueAtTime === 'function') {
          panner.positionX.setValueAtTime(px, now);
          panner.positionY.setValueAtTime(py, now);
          panner.positionZ.setValueAtTime(pz, now);
        } else if (typeof panner.setPosition === 'function') {
          panner.setPosition(px, py, pz);
        }
        return panner;
      } catch {
        // Fall back to stereo panner if 3D PannerNode is unsupported.
      }
    }
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(effectivePan) >= 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(effectivePan, -1, 1);
      return panner;
    }
    return null;
  }

  _makeVoice(time, duration, group, pan, spatial = null, targetBusOverride = null) {
    const ctx = this.context;
    for (const v of [...this._voices]) {
      if (v.end <= time) this._releaseVoice(v, false);
    }
    // Tight per-bus voice ceilings protect mobile CPU during heavy waves (SND-007).
    const capacity = group === 'music' ? 16 : (group === 'ui' ? 8 : 24);
    const sameGroup = [...this._voices].filter((voice) => voice.group === group);
    if (sameGroup.length >= capacity) this._releaseVoice(sameGroup[0]);
    const envelope = ctx.createGain();
    const nodes = [envelope];
    let tail = envelope;
    let panner = null;
    if (group === 'music' || group === 'ui') {
      if (typeof ctx.createStereoPanner === 'function' && pan !== 0) {
        panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -1, 1);
      }
    } else {
      panner = this._createDirectionalPanner(pan, spatial);
    }
    if (panner) {
      envelope.connect(panner);
      tail = panner;
      nodes.push(panner);
    }
    const targetBus = targetBusOverride
      || (group === 'music' ? this.musicBus
        : group === 'ui' ? (this.uiBus || this.sfxBus)
        : (group === 'punch' && this.punchBus ? this.punchBus : this.effectsBus));
    tail.connect(targetBus);
    const voice = { group, nodes, sources: [], envelope, end: time + duration, released: false };
    this._voices.add(voice);
    return voice;
  }

  _envelope(param, time, duration, gain, attack, release) {
    const safeAttack = clamp(attack, 0.001, duration * 0.45);
    const safeRelease = clamp(release, 0.005, duration - safeAttack);
    param.setValueAtTime(EPSILON, time);
    param.linearRampToValueAtTime(Math.max(EPSILON, gain), time + safeAttack);
    param.setValueAtTime(Math.max(EPSILON, gain), time + Math.max(safeAttack, duration - safeRelease));
    param.exponentialRampToValueAtTime(EPSILON, time + duration);
  }

  _tone({ time, duration = 0.2, frequency = 440, endFrequency, type = 'sine', gain = 0.1, attack = 0.005, release = 0.14, cutoff, pan = 0, spatial = null, group = 'effects', detune = 0, targetBusOverride = null }) {
    if (group === 'ui' ? !this._canPlayUi() : !this._canPlay()) return;
    const ctx = this.context;
    const voice = this._makeVoice(time, duration, group, pan, spatial, targetBusOverride);
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), time);
    if (endFrequency != null) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), time + duration);
    oscillator.detune.value = detune;
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.6;
      oscillator.connect(filter).connect(voice.envelope);
      voice.nodes.push(filter);
    } else oscillator.connect(voice.envelope);
    this._envelope(voice.envelope.gain, time, duration, gain, attack, release);
    voice.sources.push(oscillator);
    voice.nodes.push(oscillator);
    oscillator.onended = () => this._releaseVoice(voice, false);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.015);
  }

  _noise({ time, duration = 0.2, frequency = 1000, endFrequency, gain = 0.1, attack = 0.003, release = 0.16, filterType = 'lowpass', q = 0.7, pan = 0, spatial = null, group = 'effects', targetBusOverride = null }) {
    if (group === 'ui' ? !this._canPlayUi() : !this._canPlay()) return;
    const ctx = this.context;
    const voice = this._makeVoice(time, duration, group, pan, spatial, targetBusOverride);
    const source = ctx.createBufferSource();
    source.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(frequency, time);
    if (endFrequency != null) filter.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    source.connect(filter).connect(voice.envelope);
    this._envelope(voice.envelope.gain, time, duration, gain, attack, release);
    voice.sources.push(source);
    voice.nodes.push(source, filter);
    source.onended = () => this._releaseVoice(voice, false);
    source.start(time, Math.random() * 0.7);
    source.stop(time + duration + 0.015);
  }

  _releaseVoice(voice, stop = true) {
    if (voice.released) return;
    voice.released = true;
    if (stop) {
      for (const source of voice.sources) {
        try { source.stop(); } catch { /* Already ended. */ }
      }
    }
    for (const node of voice.nodes) {
      try { node.disconnect(); } catch { /* Disposal is idempotent. */ }
    }
    this._voices.delete(voice);
  }

  _stopVoices(group) {
    for (const voice of [...this._voices]) {
      const matches = !group
        || (group === 'world' ? voice.group !== 'ui' : voice.group === group);
      if (matches) this._releaseVoice(voice);
    }
    if ((!group || group === 'world') && this.samples) {
      this.samples.stopAll();
      this.radioSamples?.stopAll();
      this._activeRadioLine = null;
      this._sampleLoops = {};
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._visibilityHandler);
    this._stopVoices();
    this.samples?.dispose();
    this.radioSamples?.dispose();
    this._radioCaptionListeners.clear();
    this._activeRadioLine = null;
    this._sampleLoops = {};
    for (const node of [...this._rotorNodes, ...this._weatherNodes, ...this._vehicleNodes, ...this._bossNodes, ...this._fxNodes]) {
      try { if (typeof node.stop === 'function') node.stop(); } catch { /* Already stopped. */ }
      try { node.disconnect(); } catch { /* Already disconnected. */ }
    }
    this._rotorNodes = [];
    this._weatherNodes = [];
    this._vehicleNodes = [];
    this._vehicleSlots = [];
    this._activeVehicleEmitters = [];
    this._bossNodes = [];
    this._bossBed = null;
    this._fxNodes = [];
    this._weather = null;
    this.analyser = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.musicFilter = null;
    this.punchBus = null;
    this.punchShaper = null;
    this.ambienceDeMaskFilter = null;
    this.nightWarmthFilter = null;
    if (this.context) {
      this.context.onstatechange = null;
      for (const node of [
        this.effectsBus,
        this.uiBus,
        this.musicBus,
        this.rotorBus,
        this.aircraftDuckGain,
        this.aircraftBus,
        this.weatherBus,
        this.musicDuckGain,
        this.ambienceDuckGain,
        this.sfxBus,
        this.ambienceBus,
        this.musicVolumeBus,
        this.master,
        this.compressor,
        this.limiter
      ]) {
        try { node?.disconnect(); } catch { /* Already disconnected. */ }
      }
      if (this.context.state !== 'closed') this.context.close().catch(() => {});
    }
    this.sfxBus = null;
    this.uiBus = null;
    this.aircraftBus = null;
    this.aircraftDuckGain = null;
    this.ambienceBus = null;
    this.musicVolumeBus = null;
    this.musicDuckGain = null;
    this.ambienceDuckGain = null;
    this.limiter = null;
    this.buses = { master: null, music: null, sfx: null, ambience: null };
    this.unlocked = false;
    this._noiseBuffer = null;
    this._weatherBuffer = null;
    this._canopyBuffer = null;
    this._lastSound.clear();
    this._lastImpulseTime.clear();
    this._impulses = [];
  }
}
