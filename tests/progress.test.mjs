import test from 'node:test';
import assert from 'node:assert/strict';
import { readProgress, campaignFor, recordMission, recordStormSurge, cleanLoadout, cleanStormSurge, cleanSpecializations, loadoutForStage, resumeStageFor, markMissionStarted, SAVE_SCHEMA_VERSION } from '../src/progress.js';
import { MISSIONS, SPECIALIST_KEYSTONES } from '../src/config.js';
import { encodeBackup, decodeBackup } from '../src/save-store.js';

test('an existing helicopter campaign survives the upgrade without unlocking other modes', () => {
  const p = readProgress({difficulty:'pilot',unlocked:2,best:12300,records:{0:{medal:3,score:6200}},loadouts:{1:{armor:1}}});
  assert.equal(campaignFor(p,'helicopter','pilot').unlocked,2);
  assert.equal(campaignFor(p,'helicopter','pilot').loadouts[1].armor,1);
  assert.equal(campaignFor(p,'airplane','pilot').unlocked,0);
  assert.equal(campaignFor(p,'helicopter','rookie').unlocked,0);
  assert.equal(p.best,12300);
});

test('finishing a map unlocks the next only in the aircraft and difficulty played', () => {
  const p=readProgress();
  const game={state:'complete',aircraft:'airplane',difficulty:'rookie',stage:0,upgrades:{guns:1},score:4800,stats:{medal:2,score:4800}};
  recordMission(p,game);
  assert.equal(campaignFor(p,'airplane','rookie').unlocked,1);
  assert.equal(campaignFor(p,'helicopter','rookie').unlocked,0);
  assert.equal(campaignFor(p,'airplane','ace').unlocked,0);
  const restored=readProgress(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(restored,p);
});

test('a replay keeps the best medal and score, and an unfinished map cannot unlock levels', () => {
  const p=readProgress(),game={state:'complete',aircraft:'helicopter',difficulty:'rookie',stage:1,upgrades:{},score:9200,stats:{medal:3,score:9200}};
  recordMission(p,game);
  recordMission(p,{...game,score:7000,stats:{medal:1,score:7000}});
  assert.deepEqual(campaignFor(p,'helicopter','rookie').records[1],{medal:3,score:9200});
  recordMission(p,{...game,aircraft:'airplane',state:'playing'});
  assert.equal(campaignFor(p,'airplane','rookie').unlocked,0);
});

test('malformed browser saves cannot grant invalid upgrade values or break initialization', () => {
  assert.deepEqual(cleanLoadout({armor:Infinity,guns:-2,rotor:'1',rockets:99}),{armor:0,guns:0,rotor:1,rockets:3});
  assert.deepEqual(cleanLoadout({cannon:3,bay:2}),{armor:0,guns:3,rotor:0,rockets:2});
  assert.equal(campaignFor(readProgress({campaigns:{'airplane:ace':{unlocked:Infinity,records:[],loadouts:[]}}}),'airplane','ace').unlocked,0);
  assert.doesNotThrow(()=>readProgress(null));
});

test('non-coercible JSON values are rejected before numeric or mode conversion', () => {
  const malformed=JSON.parse('{"toString":null,"valueOf":null}');
  for(const value of [malformed,[malformed],{},[],true,null]){
    const saved={best:value,difficulty:value,unlocked:2,records:{0:{medal:3,score:8000}},loadouts:{2:{armor:value,guns:'2',rotor:1,rockets:value}}};
    const progress=readProgress(JSON.parse(JSON.stringify(saved))),campaign=campaignFor(progress,'helicopter','rookie');
    assert.equal(progress.best,0);assert.equal(campaign.unlocked,2);
    assert.deepEqual(campaign.records[0],{medal:3,score:8000});
    assert.deepEqual(loadoutForStage(campaign,2),{armor:0,guns:2,rotor:1,rockets:0});
    const before=JSON.stringify(progress);
    assert.equal(markMissionStarted(progress,value,'rookie',0),false);
    assert.equal(markMissionStarted(progress,'helicopter',value,0),false);
    assert.equal(JSON.stringify(progress),before);
  }
  assert.equal(readProgress({best:'12500'}).best,12500,'legacy numeric strings remain supported');
});

test('a completed v3 campaign opens the fourth map without resetting other modes', () => {
  const saved = {best: 32000, campaigns: {
    'helicopter:rookie': {unlocked: 2, records: {0:{medal:3,score:5500},1:{medal:2,score:11000},2:{medal:3,score:18500}}, loadouts: {2:{armor:2,guns:1,rotor:1,rockets:0}}},
    'airplane:pilot': {unlocked: 1, records: {0:{medal:2,score:4800}}, loadouts: {1:{rockets:1}}},
    'helicopter:ace': {unlocked: 2, records: {1:{medal:1,score:6200}}, loadouts: {2:{guns:1}}}
  }};
  const progress = readProgress(saved), completed = campaignFor(progress, 'helicopter', 'rookie');
  assert.equal(MISSIONS.length, 10);
  assert.equal(completed.unlocked, 3);
  assert.deepEqual(completed.records, saved.campaigns['helicopter:rookie'].records);
  assert.deepEqual(completed.loadouts[2], saved.campaigns['helicopter:rookie'].loadouts[2]);
  assert.equal(campaignFor(progress, 'airplane', 'pilot').unlocked, 1);
  assert.equal(campaignFor(progress, 'airplane', 'rookie').unlocked, 0);
  assert.equal(campaignFor(progress, 'helicopter', 'ace').unlocked, 2);
  assert.equal(progress.best, 32000);
  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))), progress, 'migration is stable after saving');
});

test('unfinished or malformed v3 completion records cannot skip into the new maps', () => {
  const invalid = [undefined, null, [], {}, {medal:0,score:9000}, {medal:4,score:9000}, {medal:'3',score:9000}, {medal:2,score:-1}, {medal:2,score:Infinity}, {medal:2,score:'9000'}];
  for (const record of invalid) {
    const progress = readProgress({campaigns:{'airplane:ace':{unlocked:2,records:{2:record,4:{medal:3,score:20000}},loadouts:{2:{guns:2}}}}});
    const campaign = campaignFor(progress, 'airplane', 'ace');
    assert.equal(campaign.unlocked, 2);
    assert.equal(campaign.records[2], undefined);
    assert.equal(campaign.loadouts[2].guns, 2);
  }
  const stray = readProgress({campaigns:{'helicopter:rookie':{unlocked:2,records:{2:{medal:2,score:9000},4:{medal:3,score:20000}}}}});
  assert.equal(campaignFor(stray, 'helicopter', 'rookie').unlocked, 3, 'a later record cannot jump over the next unfinished map');
  assert.equal(campaignFor(readProgress({unlocked:99,records:{2:{medal:3,score:9000}}}), 'helicopter', 'rookie').unlocked, 0);
});

test('new maps inherit the latest earlier loadout while explicit stage loadouts remain independent', () => {
  const progress = readProgress({campaigns:{'airplane:rookie':{unlocked:2,records:{2:{medal:2,score:12000}},loadouts:{0:{armor:1},2:{armor:2,guns:1,rotor:1},4:{rockets:2}}}}});
  const campaign = campaignFor(progress, 'airplane', 'rookie');
  assert.deepEqual(loadoutForStage(campaign, 3), {armor:2,guns:1,rotor:1,rockets:0});
  assert.deepEqual(loadoutForStage(campaign, 4), {armor:0,guns:0,rotor:0,rockets:2});
  assert.deepEqual(loadoutForStage(campaign, 1), {armor:1,guns:0,rotor:0,rockets:0});
  assert.deepEqual(loadoutForStage(campaignFor(progress, 'helicopter', 'rookie'), 3), cleanLoadout());
  const loaded = loadoutForStage(campaign, 3); loaded.armor = 0;
  assert.equal(campaign.loadouts[2].armor, 2, 'a flight receives its own loadout copy');
});

test('the expanded campaign unlocks each remaining map in order and stops at the final map', () => {
  const progress = readProgress({campaigns:{'helicopter:pilot':{unlocked:2,records:{2:{medal:1,score:9000}}}}});
  for (let stage = 3; stage < MISSIONS.length; stage++) {
    const game = {state:stage===MISSIONS.length-1?'victory':'complete',aircraft:'helicopter',difficulty:'pilot',stage,upgrades:{armor:2},score:stage*8000,stats:{medal:2,score:stage*8000}};
    recordMission(progress, game);
    assert.equal(campaignFor(progress, 'helicopter', 'pilot').unlocked, Math.min(stage+1, MISSIONS.length-1));
  }
  assert.equal(campaignFor(progress, 'airplane', 'pilot').unlocked, 0);
  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))), progress);
});

test('a completed six-map v4 campaign opens only level seven and carries its earned loadout', () => {
  const records = Object.fromEntries(Array.from({length:6}, (_,stage)=>[stage,{medal:stage%3+1,score:(stage+1)*7500}]));
  const loadout = {armor:2,guns:2,rotor:1,rockets:1};
  const saved = {best:62000,campaigns:{
    'airplane:pilot':{unlocked:5,records,loadouts:{5:loadout}},
    'helicopter:rookie':{unlocked:2,records:{1:{medal:2,score:12000}},loadouts:{2:{armor:1}}},
    'airplane:ace':{unlocked:5,records:{4:{medal:2,score:32000}},loadouts:{5:{guns:2}}}
  }};
  const progress = readProgress(saved), campaign = campaignFor(progress,'airplane','pilot');
  assert.equal(campaign.unlocked,6);
  assert.equal(MISSIONS[campaign.unlocked].name,'Rainfall Basin');
  assert.deepEqual(campaign.records,records);
  assert.deepEqual(loadoutForStage(campaign,6),loadout);
  assert.equal(campaignFor(progress,'helicopter','rookie').unlocked,2);
  assert.equal(campaignFor(progress,'airplane','ace').unlocked,5);
  assert.equal(campaignFor(progress,'helicopter','pilot').unlocked,0);
  assert.equal(progress.best,62000);
  assert.equal(saved.campaigns['airplane:pilot'].unlocked,5,'reading does not mutate the prior save');
  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))),progress);
});

test('unfinished and malformed v4 records cannot unlock weather maps or skip their next level', () => {
  for(const record of [undefined,null,[],{}, {medal:0,score:1000}, {medal:3,score:NaN}, {medal:3,score:-1}]) {
    const progress = readProgress({campaigns:{'helicopter:ace':{unlocked:5,records:{5:record,8:{medal:3,score:90000}},loadouts:{5:{armor:2,rockets:2}}}}});
    const campaign = campaignFor(progress,'helicopter','ace');
    assert.equal(campaign.unlocked,5);
    assert.equal(campaign.records[5],undefined);
    assert.equal(loadoutForStage(campaign,6).rockets,2);
  }
  const progress = readProgress({campaigns:{'airplane:rookie':{unlocked:5,records:{5:{medal:3,score:45000},8:{medal:3,score:90000}}}}});
  assert.equal(campaignFor(progress,'airplane','rookie').unlocked,6);
});

test('a fully completed ten-map save stays capped at level ten and retains Rank-2 legacy and Rank-3 loadouts', () => {
  const records = Object.fromEntries(MISSIONS.map((_,stage)=>[stage,{medal:3,score:(stage+1)*9000}]));
  const legacyMaxed = {armor:2,guns:2,rotor:2,rockets:2};
  const rank3Maxed = {armor:3,guns:3,rotor:3,rockets:3};
  const specs = {
    armor: SPECIALIST_KEYSTONES.armor[0].id,
    guns: SPECIALIST_KEYSTONES.guns[1].id,
    rotor: SPECIALIST_KEYSTONES.rotor[0].id,
    rockets: SPECIALIST_KEYSTONES.rockets[1].id
  };
  const progress = readProgress({
    specializations: specs,
    campaigns:{
      'helicopter:rookie':{unlocked:9,records,loadouts:{9:legacyMaxed}},
      'airplane:ace':{unlocked:9,records,loadouts:{9:rank3Maxed}}
    }
  });
  const campaign = campaignFor(progress,'helicopter','rookie');
  assert.equal(progress.saveSchemaVersion, 7);
  assert.equal(SAVE_SCHEMA_VERSION, 7);
  assert.equal(campaign.unlocked,9);
  assert.equal(Object.keys(campaign.records).length,10);
  assert.equal(campaign.records[10],undefined);
  assert.deepEqual(loadoutForStage(campaign,9),legacyMaxed);
  assert.deepEqual(loadoutForStage(campaignFor(progress,'airplane','ace'),9),rank3Maxed);
  assert.deepEqual(progress.specializations, specs);
  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))),progress);
});

test('resume points stay within unlocked levels and legacy saves resume their frontier',()=>{
  assert.equal(resumeStageFor({unlocked:4}),4);assert.equal(resumeStageFor({unlocked:4,resumeStage:2}),2);
  for(const resumeStage of [-1,5,1.5,'2',NaN,Infinity,null])assert.equal(resumeStageFor({unlocked:4,resumeStage}),4);
  assert.equal(resumeStageFor({unlocked:99,resumeStage:8}),0);assert.equal(resumeStageFor(null),0);
  const empty=campaignFor(readProgress(),'helicopter','rookie');assert.equal(empty.started,false);assert.equal(empty.inProgress,false);
  const legacy=campaignFor(readProgress({unlocked:2,records:{0:{medal:2,score:6000}}}),'helicopter','rookie');
  assert.equal(legacy.started,true);assert.equal(legacy.inProgress,true);assert.equal(resumeStageFor(legacy),2);
});

test('starting a mission rejects locked or invalid choices without mutating another campaign',()=>{
  const progress=readProgress({campaigns:{'airplane:pilot':{unlocked:3,loadouts:{3:{armor:1}}}}}),before=JSON.stringify(progress);
  for(const stage of [-1,4,10,1.5,'2',NaN,Infinity])assert.equal(markMissionStarted(progress,'airplane','pilot',stage),false);
  assert.equal(markMissionStarted(progress,'helicopter','pilot',1),false);
  assert.equal(markMissionStarted(progress,'constructor','pilot',0),false);
  assert.equal(markMissionStarted(progress,'airplane','missing',0),false);
  assert.equal(JSON.stringify(progress),before);
  assert.equal(markMissionStarted(progress,'airplane','pilot',2),true);
  const campaign=campaignFor(progress,'airplane','pilot');assert.equal(campaign.started,true);assert.equal(campaign.inProgress,true);assert.equal(campaign.resumeStage,2);
  assert.equal(campaignFor(progress,'helicopter','pilot').started,false);assert.equal(campaign.loadouts[3].armor,1);
  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))),progress);
  assert.equal(markMissionStarted(progress,'helicopter','rookie',0),true);
  assert.equal(campaignFor(readProgress(progress),'helicopter','rookie').inProgress,true,'an unfinished first mission is resumable');
});

test('a completed campaign stays finished unless a valid replay was explicitly started',()=>{
  const records=Object.fromEntries(MISSIONS.map((_,stage)=>[stage,{medal:3,score:10000+stage}]));
  let progress=readProgress({campaigns:{'helicopter:rookie':{unlocked:9,records}}});
  let campaign=campaignFor(progress,'helicopter','rookie');assert.equal(campaign.started,true);assert.equal(campaign.inProgress,false);
  assert.equal(markMissionStarted(progress,'helicopter','rookie',2),true);
  progress=readProgress(JSON.parse(JSON.stringify(progress)));campaign=campaignFor(progress,'helicopter','rookie');
  assert.equal(campaign.inProgress,true);assert.equal(resumeStageFor(campaign),2);
  const game={aircraft:'helicopter',difficulty:'rookie',stage:2,state:'complete',score:20000,upgrades:{},stats:{medal:2,score:20000}};
  recordMission(progress,game);assert.equal(campaign.resumeStage,3);assert.equal(campaign.inProgress,true);
  assert.equal(campaignFor(readProgress(progress),'helicopter','rookie').inProgress,true);
  recordMission(progress,{...game,stage:9,state:'victory'});assert.equal(campaign.resumeStage,9);assert.equal(campaign.inProgress,false);
  assert.equal(campaignFor(readProgress(progress),'helicopter','rookie').inProgress,false);
});

test('finished older campaigns continue into added maps instead of retaining a stale final-map resume point',()=>{
  for(const oldFinal of [2,5]){
    const records=Object.fromEntries(Array.from({length:oldFinal+1},(_,stage)=>[stage,{medal:2,score:10000+stage}]));
    const progress=readProgress({campaigns:{'airplane:rookie':{unlocked:oldFinal,resumeStage:oldFinal,started:true,inProgress:false,records}}});
    const campaign=campaignFor(progress,'airplane','rookie');
    assert.equal(campaign.unlocked,oldFinal+1);assert.equal(campaign.resumeStage,oldFinal+1);assert.equal(campaign.inProgress,true);
    assert.equal(campaignFor(progress,'helicopter','rookie').started,false);
    assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))),progress);
  }
});

test('replays keep independent best score, medal, time and perfect pickups; malformed optional stats are dropped',()=>{
  const progress=readProgress(),base={aircraft:'airplane',difficulty:'ace',stage:0,state:'complete',upgrades:{},score:1000};
  recordMission(progress,{...base,stats:{medal:2,score:1000,time:42.5,perfectRescues:0}});
  recordMission(progress,{...base,stats:{medal:1,score:800,time:50,perfectRescues:2}});
  recordMission(progress,{...base,stats:{medal:3,score:1200,time:40.25,perfectRescues:1}});
  recordMission(progress,{...base,stats:{medal:1,score:500,time:NaN,perfectRescues:-1}});
  const record=campaignFor(progress,'airplane','ace').records[0];
  assert.deepEqual(record,{medal:3,score:1200,bestTime:40.25,bestPerfect:2});
  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(progress))),progress);
  for(const [bestTime,bestPerfect] of [[0,-1],[Infinity,NaN],['30','1'],[-1,1.2]]){
    const cleaned=campaignFor(readProgress({records:{0:{medal:2,score:10,bestTime,bestPerfect}}}),'helicopter','rookie').records[0];
    assert.deepEqual(cleaned,{medal:2,score:10});
  }
});

test('lossless v3, v4, and v6 saves migrate to v7 with Rank-3 specializations and Storm Surge state', () => {
  const v6Fixture = {
    best: 94500,
    aceUnlocked: true,
    livery: 'ace',
    endless: { bestWave: 6, bestScore: 61000 },
    presets: [{ pilot: 'kyrie', aircraft: 'airplane', tacticalMod: 'heavy_winch', livery: 'ace' }],
    daily: { lastDate: '2026-11-23', bestScore: 44000, clears: 2 },
    ribbons: { 'airplane:pilot:4': ['no_damage', 'speed_run'] },
    campaigns: {
      'airplane:pilot': {
        unlocked: 8,
        records: { 0: { medal: 3, score: 12000, bestTime: 91.5 }, 4: { medal: 2, score: 25000 } },
        loadouts: { 8: { armor: 2, guns: 2, rotor: 2, rockets: 2 } }
      }
    }
  };
  const migrated = readProgress(v6Fixture);
  assert.equal(migrated.saveSchemaVersion, 7);
  assert.equal(migrated.best, 94500);
  assert.equal(migrated.aceUnlocked, true);
  assert.equal(migrated.livery, 'ace');
  assert.deepEqual(migrated.endless, { bestWave: 6, bestScore: 61000 });
  assert.deepEqual(migrated.daily, { lastDate: '2026-11-23', bestScore: 44000, clears: 2 });
  assert.deepEqual(migrated.ribbons, { 'airplane:pilot:4': ['no_damage', 'speed_run'] });
  assert.deepEqual(migrated.stormSurge, { bestStage: 0, bestScore: 0, clears: 0 });
  assert.deepEqual(migrated.specializations, { armor: null, guns: null, rotor: null, rockets: null });
  assert.deepEqual(loadoutForStage(campaignFor(migrated, 'airplane', 'pilot'), 8), { armor: 2, guns: 2, rotor: 2, rockets: 2 });

  const stormGame = {
    state: 'victory',
    stage: 9,
    aircraft: 'airplane',
    difficulty: 'pilot',
    stormSurge: true,
    upgrades: { armor: 3, guns: 3, rotor: 3, rockets: 3 },
    specializations: { armor: SPECIALIST_KEYSTONES.armor[1].id, cannon: SPECIALIST_KEYSTONES.guns[0].id },
    score: 128400,
    stats: { medal: 3, score: 128400, rank: 'S', time: 112 }
  };
  recordMission(migrated, stormGame);
  recordStormSurge(migrated, { state: 'defeat', stage: 5, stormSurge: true, score: 50000 });
  assert.deepEqual(migrated.stormSurge, { bestStage: 10, bestScore: 128400, clears: 1 });
  assert.equal(migrated.specializations.armor, SPECIALIST_KEYSTONES.armor[1].id);
  assert.equal(migrated.specializations.guns, SPECIALIST_KEYSTONES.guns[0].id);

  // cleanStormSurge guards malformed inputs
  assert.deepEqual(cleanStormSurge({ bestStage: 99, bestScore: -5, clears: Infinity }), { bestStage: MISSIONS.length, bestScore: 0, clears: 0 });
  assert.deepEqual(cleanSpecializations({ __proto__: 'bad', armor: 'bad' }), { armor: null, guns: null, rotor: null, rockets: null });

  // Backup envelopes accept version 1 and 2 while encodeBackup emits version 1 with v7 save payload
  const encoded = encodeBackup(migrated);
  const parsedEnvelope = JSON.parse(encoded);
  assert.equal(parsedEnvelope.version, 1);
  assert.equal(parsedEnvelope.save.saveSchemaVersion, 7);
  const v2Envelope = JSON.stringify({ ...parsedEnvelope, version: 2 });
  assert.deepEqual(readProgress(decodeBackup(v2Envelope)), migrated);
  assert.throws(() => decodeBackup(JSON.stringify({ ...parsedEnvelope, version: 3 })), /version is not supported/);
});
