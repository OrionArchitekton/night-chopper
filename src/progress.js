import { AIRCRAFT, DIFFICULTIES, MISSIONS, PILOTS, TACTICAL_MODS, CHALLENGE_RIBBONS, SAVE_SCHEMA_VERSION, UPGRADE_TRACK_IDS, getTrackMaxRank, cleanSpecializations, clamp } from './config.js';
import { normalizeLivery } from './hangar-paint-shop.js';

export { SAVE_SCHEMA_VERSION, cleanSpecializations };

const integer = (value, min, max) => {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(number) ? clamp(Math.floor(number), min, max) : min;
};
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const validTime = value => Number.isFinite(value) && value > 0;
const validPerfect = value => Number.isInteger(value) && value >= 0;
const VALID_RIBBONS = new Set(CHALLENGE_RIBBONS.map(r => r.id));

function cleanRibbons(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const id of value) {
    if (typeof id === 'string' && VALID_RIBBONS.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

const LOADOUT_ALIASES = { armor: ['armor'], guns: ['guns', 'cannon', 'cannons'], rotor: ['rotor'], rockets: ['rockets', 'bay'] };

export function cleanLoadout(value) {
  const source = object(value);
  const maxRank = getTrackMaxRank();
  return Object.fromEntries(UPGRADE_TRACK_IDS.map(key => {
    const rawKey = LOADOUT_ALIASES[key].find(k => Object.hasOwn(source, k));
    return [key, integer(rawKey ? source[rawKey] : undefined, 0, maxRank)];
  }));
}

function cleanPresets(value) {
  const list = Array.isArray(value) ? value : [];
  return [0, 1, 2].map(i => {
    const p = list[i];
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const pilot = typeof p.pilot === 'string' && Object.hasOwn(PILOTS, p.pilot) ? p.pilot : null;
    const aircraft = typeof p.aircraft === 'string' && Object.hasOwn(AIRCRAFT, p.aircraft) ? p.aircraft : null;
    const tacticalMod = typeof p.tacticalMod === 'string' && Object.hasOwn(TACTICAL_MODS, p.tacticalMod) ? p.tacticalMod : 'standard';
    if (!pilot || !aircraft) return null;
    return {
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 20) : `Slot ${i + 1}`,
      pilot,
      aircraft,
      tacticalMod,
      livery: normalizeLivery(p.livery, true)
    };
  });
}

function cleanDaily(value) {
  const source = object(value);
  return {
    lastDate: typeof source.lastDate === 'string' ? source.lastDate.slice(0, 10) : '',
    bestScore: integer(source.bestScore, 0, 1e9),
    clears: integer(source.clears, 0, 9999)
  };
}

function cleanCampaign(value) {
  const source = object(value), records = {}, loadouts = {};
  for (let i = 0; i < MISSIONS.length; i++) {
    const record = object(source.records)[i];
    // Only an actual completed mission may extend an older campaign. Empty or
    // malformed records must not become a one-star completion during cleanup.
    if (record && !Array.isArray(record) && Number.isInteger(record.medal) && record.medal >= 1 && record.medal <= 3 && Number.isFinite(record.score) && record.score >= 0 && record.score <= 1e9) {
      records[i] = { medal: record.medal, score: Math.floor(record.score) };
      if (validTime(record.bestTime)) records[i].bestTime = record.bestTime;
      if (validPerfect(record.bestPerfect)) records[i].bestPerfect = record.bestPerfect;
    }
    const loadout = object(source.loadouts)[i];
    if (loadout && typeof loadout === 'object' && !Array.isArray(loadout)) loadouts[i] = cleanLoadout(loadout);
  }
  let unlocked = Number.isInteger(source.unlocked) && source.unlocked >= 0 && source.unlocked < MISSIONS.length ? source.unlocked : 0;
  const previousFrontier = unlocked;
  // Completing a former final map opens the next added map in this mode only
  // (v3: 2 -> 3, v4: 5 -> 6). A stray later record cannot skip the frontier.
  while (unlocked < MISSIONS.length - 1 && records[unlocked]) unlocked++;
  const started = source.started === true || unlocked > 0 || Object.keys(records).length > 0;
  const finished = MISSIONS.every((_,stage) => records[stage]);
  const expanded = unlocked > previousFrontier;
  const replay = source.inProgress === true && Number.isInteger(source.resumeStage) && source.resumeStage >= 0 && source.resumeStage <= unlocked;
  const inProgress = started && (replay || (!finished && (expanded || (typeof source.inProgress === 'boolean' ? source.inProgress : true))));
  const resumeStage = expanded && source.inProgress !== true && source.resumeStage === previousFrontier ? unlocked : resumeStageFor({unlocked,resumeStage:source.resumeStage});
  return { unlocked, records, loadouts, started, inProgress, resumeStage };
}

/** A malformed or legacy resume point falls back to the unlocked frontier. */
export function resumeStageFor(campaign) {
  const unlocked = Number.isInteger(campaign?.unlocked) && campaign.unlocked >= 0 && campaign.unlocked < MISSIONS.length ? campaign.unlocked : 0;
  const stage = campaign?.resumeStage;
  return Number.isInteger(stage) && stage >= 0 && stage <= unlocked ? stage : unlocked;
}

export function markMissionStarted(progress, aircraft, difficulty, stage) {
  if (typeof aircraft !== 'string' || typeof difficulty !== 'string' || !Object.hasOwn(AIRCRAFT,aircraft) || !Object.hasOwn(DIFFICULTIES,difficulty) || !Number.isInteger(stage) || stage < 0 || stage >= MISSIONS.length) return false;
  const campaign = progress?.campaigns?.[`${aircraft}:${difficulty}`];
  if (!campaign || !Number.isInteger(campaign.unlocked) || campaign.unlocked < 0 || campaign.unlocked >= MISSIONS.length || stage > campaign.unlocked) return false;
  campaign.started = true; campaign.inProgress = true; campaign.resumeStage = stage;
  return true;
}

function cleanEndless(value) {
  const source = object(value);
  return {
    bestWave: integer(source.bestWave, 0, 999),
    bestScore: integer(source.bestScore, 0, 1e9)
  };
}

export function cleanStormSurge(value) {
  const source = object(value);
  return {
    bestStage: integer(source.bestStage, 0, MISSIONS.length),
    bestScore: integer(source.bestScore, 0, 1e9),
    clears: integer(source.clears, 0, 1e6)
  };
}

export function cleanAssist(value) {
  const source = object(value);
  return {
    infiniteLives: source.infiniteLives === true,
    calmHazards: source.calmHazards === true,
    autoGuard: source.autoGuard === true,
    steadyCable: source.steadyCable === true,
    winchAssist: source.winchAssist === true
  };
}

function cleanStageRibbons(source) {
  const map = {};
  const raw = object(source.ribbons);
  for (const [key, list] of Object.entries(raw)) {
    const cleaned = cleanRibbons(list);
    if (cleaned.length) map[key] = cleaned;
  }
  return map;
}

export function ribbonsForStage(progress, aircraft, difficulty, stage) {
  return cleanRibbons(progress?.ribbons?.[`${aircraft}:${difficulty}:${stage}`]);
}

/** Each aircraft and difficulty has its own campaign. Keep existing helicopter progress. */
export function readProgress(saved = {}) {
  const source = object(saved), campaigns = {};
  for (const aircraft of Object.keys(AIRCRAFT)) for (const difficulty of Object.keys(DIFFICULTIES)) {
    const key = `${aircraft}:${difficulty}`;
    campaigns[key] = cleanCampaign(object(source.campaigns)[key]);
  }
  if (!source.campaigns) {
    const difficulty = typeof source.difficulty === 'string' && Object.hasOwn(DIFFICULTIES, source.difficulty) ? source.difficulty : 'rookie';
    campaigns[`helicopter:${difficulty}`] = cleanCampaign(source);
  }
  const anyVictory = Object.values(campaigns).some(c => MISSIONS.every((_, stage) => c.records[stage]));
  const campaignVictory = source.campaignVictory === true || anyVictory;
  const aceUnlocked = source.aceUnlocked === true || anyVictory;
  const livery = normalizeLivery(source.livery, aceUnlocked);
  const p2Livery = normalizeLivery(source.p2Livery, aceUnlocked);
  return {
    saveSchemaVersion: SAVE_SCHEMA_VERSION,
    best: integer(source.best, 0, 1e9),
    campaignVictory,
    aceUnlocked,
    livery,
    p2Livery,
    assist: cleanAssist(source.assist),
    endless: cleanEndless(source.endless),
    stormSurge: cleanStormSurge(source.stormSurge),
    specializations: cleanSpecializations(source.specializations),
    presets: cleanPresets(source.presets),
    daily: cleanDaily(source.daily),
    ribbons: cleanStageRibbons(source),
    campaigns
  };
}

export function campaignFor(progress, aircraft, difficulty) {
  return progress.campaigns[`${aircraft}:${difficulty}`];
}

/** New maps inherit the nearest earlier saved loadout; an explicit one wins. */
export function loadoutForStage(campaign, stage) {
  const loadouts = object(campaign?.loadouts);
  for (let i = integer(stage, 0, MISSIONS.length - 1); i >= 0; i--) {
    if (Object.hasOwn(loadouts, i)) return cleanLoadout(loadouts[i]);
  }
  return cleanLoadout();
}

export function savePreset(progress, slotIndex, preset) {
  if (!progress || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) return false;
  progress.presets = cleanPresets(progress.presets);
  const next = cleanPresets([slotIndex === 0 ? preset : progress.presets[0], slotIndex === 1 ? preset : progress.presets[1], slotIndex === 2 ? preset : progress.presets[2]]);
  if (!next[slotIndex]) return false;
  progress.presets = next;
  return true;
}

export function recordMission(progress, game) {
  if (!['complete', 'victory'].includes(game?.state) || !Number.isInteger(game.stage) || game.stage < 0 || game.stage >= MISSIONS.length) return;
  const campaign = campaignFor(progress, game.aircraft, game.difficulty), stats = game.stats, old = campaign.records[game.stage];
  const record = { medal: Math.max(stats.medal, old?.medal || 0), score: Math.max(stats.score, old?.score || 0) };
  if (validTime(old?.bestTime)) record.bestTime = old.bestTime;
  if (validTime(stats.time)) record.bestTime = Math.min(stats.time,record.bestTime??Infinity);
  if (validPerfect(old?.bestPerfect)) record.bestPerfect = old.bestPerfect;
  if (validPerfect(stats.perfectRescues)) record.bestPerfect = Math.max(stats.perfectRescues,record.bestPerfect??0);
  const ribbonKey = `${game.aircraft}:${game.difficulty}:${game.stage}`;
  progress.ribbons = object(progress.ribbons);
  const ribbons = new Set(cleanRibbons(progress.ribbons[ribbonKey]));
  if ((stats.damage ?? Infinity) <= 0.5) ribbons.add('no_damage');
  if (validTime(stats.time) && stats.time < 135) ribbons.add('speed_run');
  if (stats.rank === 'S' || (stats.perfectRescues ?? 0) > 0) ribbons.add('perfect_winches');
  if (ribbons.size) progress.ribbons[ribbonKey] = [...ribbons];
  campaign.records[game.stage] = record;
  campaign.unlocked = Math.max(campaign.unlocked, Math.min(MISSIONS.length - 1, game.stage + 1));
  campaign.started = true; campaign.resumeStage = Math.min(game.stage + 1,MISSIONS.length - 1);
  campaign.inProgress = !(game.state === 'victory' && game.stage === MISSIONS.length - 1);
  campaign.loadouts[game.stage] = cleanLoadout(game.upgrades);
  if (game.specializations && typeof game.specializations === 'object') {
    progress.specializations = cleanSpecializations({ ...progress.specializations, ...game.specializations });
  }
  if (game.state === 'victory') progress.campaignVictory = true;
  if (game.state === 'victory' || stats.rank === 'S') progress.aceUnlocked = true;
  if (game.dailyChallenge && game.dailyDateKey) {
    const daily = cleanDaily(progress.daily);
    if (daily.lastDate !== game.dailyDateKey) daily.clears++;
    daily.lastDate = game.dailyDateKey;
    daily.bestScore = Math.max(daily.bestScore, integer(game.score, 0, 1e9));
    progress.daily = daily;
  }
  if (game.stormSurge) recordStormSurge(progress, game);
  progress.best = Math.max(progress.best, game.score);
}

export function recordStormSurge(progress, game) {
  if (!progress || !game?.stormSurge) return;
  const storm = cleanStormSurge(progress.stormSurge);
  const score = integer(game.score, 0, 1e9);
  const stageNum = integer((game.stage ?? 0) + 1, 1, MISSIONS.length);
  storm.bestScore = Math.max(storm.bestScore, score);
  if (['complete', 'victory'].includes(game.state)) {
    storm.bestStage = Math.max(storm.bestStage, stageNum);
    storm.clears = integer(storm.clears + 1, 0, 1e6);
  }
  progress.stormSurge = storm;
  progress.best = Math.max(progress.best, score);
}

export function recordEndless(progress, game) {
  if (!progress || !game?.endless) return;
  const endless = cleanEndless(progress.endless);
  const wave = integer(game.wave, 1, 999);
  const score = integer(game.score, 0, 1e9);
  endless.bestWave = Math.max(endless.bestWave, wave);
  endless.bestScore = Math.max(endless.bestScore, score);
  progress.endless = endless;
  progress.best = Math.max(progress.best, score);
  if (wave >= 3) progress.aceUnlocked = true;
}
