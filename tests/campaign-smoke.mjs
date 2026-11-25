import fs from 'node:fs';
import { MISSIONS } from '../src/config.js';
import { runCampaignSweep } from './lib/production-autopilot.mjs';

/**
 * Night Chopper Campaign Smoke Runner (Mandate 8.1 / GAME-01).
 *
 * Primary default mode runs real production systems (`missionOverhaul: true`,
 * `urgentRescues: true`, `hotExtraction: true`, `fromInputController: true`,
 * Rank-3 Specialist Keystones) and enforces production safety/design invariants
 * WITHOUT hiding failures.
 *
 * Pass `--legacy` (or `--mode=legacy` / `--mission-overhaul=false`) to run the
 * retained pre-audit `missionOverhaul: false` baseline sweep, or `--both` to
 * compare legacy vs production side by side.
 */
let selectedAircraft = null;
let selectedDifficulty = 'all';
let startStage = 0;
let stageCount = null;
let mode = 'production';
let stormSurge = false;
let jsonOut = null;

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const raw = args[i];
  const eqIdx = raw.indexOf('=');
  const flag = eqIdx >= 0 ? raw.slice(0, eqIdx) : raw;
  const inline = eqIdx >= 0 ? raw.slice(eqIdx + 1) : undefined;

  if (['helicopter', 'airplane'].includes(flag) && inline === undefined) {
    selectedAircraft = flag;
    continue;
  }
  if (['rookie', 'pilot', 'ace', 'all'].includes(flag) && inline === undefined) {
    selectedDifficulty = flag;
    continue;
  }
  if (flag === '--legacy') {
    mode = 'legacy';
    continue;
  }
  if (flag === '--production') {
    mode = 'production';
    continue;
  }
  if (flag === '--both') {
    mode = 'both';
    continue;
  }
  if (flag === '--storm-surge' || flag === '--stormSurge') {
    stormSurge = true;
    mode = 'production';
    continue;
  }
  if (flag === '--mode') {
    const val = inline ?? args[++i];
    if (!['production', 'legacy', 'both'].includes(val)) {
      throw new Error(`Unknown mode: ${val}`);
    }
    mode = val;
    continue;
  }
  if (flag === '--mission-overhaul' || flag === '--missionOverhaul') {
    const val = inline ?? args[++i];
    if (val === 'false' || val === '0') mode = 'legacy';
    else if (val === 'true' || val === '1') mode = 'production';
    else throw new Error(`Expected boolean for ${flag}: ${val}`);
    continue;
  }
  if (flag === '--difficulty') {
    const val = inline ?? args[++i];
    if (!['rookie', 'pilot', 'ace', 'all'].includes(val)) {
      throw new Error(`Unknown difficulty: ${val}`);
    }
    selectedDifficulty = val;
    continue;
  }
  if (flag === '--json-out' || flag === '--out') {
    jsonOut = inline ?? args[++i];
    continue;
  }
  if (!['--start-stage', '--startStage', '--stage-count', '--stageCount'].includes(flag)) {
    throw new Error(`Unknown argument: ${raw}`);
  }
  const value = Number(inline ?? args[++i]);
  if (!Number.isInteger(value)) throw new Error(`Expected an integer for ${flag}`);
  if (flag === '--start-stage' || flag === '--startStage') startStage = value;
  else stageCount = value;
}

stageCount ??= MISSIONS.length - startStage;
if (startStage < 0 || stageCount < 1 || startStage + stageCount > MISSIONS.length) {
  throw new Error('Stage range must fit the campaign; start-stage is zero-based.');
}

const aircraftList = selectedAircraft ? [selectedAircraft] : ['helicopter', 'airplane'];
const difficulties = selectedDifficulty === 'all' ? ['rookie', 'pilot', 'ace'] : [selectedDifficulty];

if (mode === 'legacy') {
  const sweep = runCampaignSweep({
    mode: 'legacy',
    difficulties,
    aircraftList,
    startStage,
    stageCount,
    stormSurge: false,
  });
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(sweep, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(sweep.sorties, null, 2));
  if (!sweep.allGatesPassed) process.exitCode = 1;
} else if (mode === 'both') {
  const legacy = runCampaignSweep({
    mode: 'legacy',
    difficulties,
    aircraftList,
    startStage,
    stageCount,
    stormSurge: false,
  });
  const production = runCampaignSweep({
    mode: 'production',
    difficulties,
    aircraftList,
    startStage,
    stageCount,
    stormSurge,
  });
  const combined = { legacy, production };
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(combined, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(combined, null, 2));
  if (!legacy.allGatesPassed || !production.allGatesPassed) process.exitCode = 1;
} else {
  const sweep = runCampaignSweep({
    mode: 'production',
    difficulties,
    aircraftList,
    startStage,
    stageCount,
    stormSurge,
  });
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(sweep, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(sweep, null, 2));
  if (!sweep.allGatesPassed) process.exitCode = 1;
}
