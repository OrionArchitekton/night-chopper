import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as config from '../src/config.js';
import * as progressAPI from '../src/progress.js';
import { createSaveStore, encodeBackup, decodeBackup } from '../src/save-store.js';

const KEY='night-chopper-afterlight-3d-v1';
// Execute real startup and restore logic without creating a renderer. Only the
// confirmation UI, presentation-only collaborators and audio are replaced.
const mainSource=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  .replace(/^import[^\n]*\n/gm,'')
  .replace(/import\.meta\.env\.DEV/g,'false')
  .replace(/\ninit\(\);\s*$/,'\n');

function boot(saved){
  const values=new Map(saved===undefined?[]:[[KEY,JSON.stringify(saved)]]),nodes=new Map(),actions=[];
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))};
  const context=vm.createContext({
    ...config,...progressAPI,encodeBackup,decodeBackup,
    createSaveStore:()=>createSaveStore(()=>storage),matchMedia:()=>({matches:false}),
    document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',dataset:{},hidden:false});return nodes.get(id);}},actions,console
  });
  vm.runInContext(mainSource,context,{filename:'src/main.js'});
  vm.runInContext(`
    globalThis.snapshot=()=>JSON.stringify({progress,pilot,difficulty,aircraft,settings,selectedMission,screen});
    globalThis.prepareImport=()=>{
      screen='settings-menu';dialog=()=>{};action=(label,handler)=>actions.push({label,handler});focusDialog=()=>{};
      chooseQuality=()=>{};audio={setMuted(){},setMusicEnabled(){}};
      goMenu=()=>{screen='menu';};showSettings=()=>{screen='settings-menu';};
    };
    globalThis.restore=importProgress;
  `,context);
  return {values,nodes,actions,state:()=>JSON.parse(context.snapshot()),prepare:context.prepareImport,restore:context.restore};
}
const malformed=()=>JSON.parse('{"toString":null,"valueOf":null}');
const file=text=>({size:Buffer.byteLength(text,'utf8'),text:async()=>text});

test('startup sanitizes non-coercible saved values while retaining valid campaign records',()=>{
  for(const value of [malformed(),[malformed()],'__proto__','<svg onload="throw 1">']){
    const saved={best:value,pilot:value,difficulty:value,aircraft:value,
      settings:{muted:value,music:value,quality:value,reduceMotion:value,camera:value,coach:value},
      campaigns:{'helicopter:rookie':{unlocked:2,records:{0:{medal:3,score:8000}},loadouts:{2:{armor:value,guns:'2',rotor:1,rockets:value}}}}};
    const app=boot(saved),state=app.state(),campaign=state.progress.campaigns['helicopter:rookie'];
    assert.deepEqual([state.pilot,state.difficulty,state.aircraft],['niko','rookie','helicopter']);
    assert.equal(state.progress.best,0);assert.equal(campaign.unlocked,2);
    assert.deepEqual(campaign.records[0],{medal:3,score:8000});
    assert.deepEqual(campaign.loadouts[2],{armor:0,guns:2,rotor:1,rockets:0});
    assert.deepEqual(state.settings,{muted:false,music:true,quality:'auto',reduceMotion:false,camera:'mission',coach:true});
    assert.equal(app.values.get(KEY),JSON.stringify(saved),'reading does not overwrite the original save');
  }
});

test('confirmed restore sanitizes preferences before applying progress and keeps legacy continuation',async()=>{
  const initial={...progressAPI.readProgress(),best:9000,pilot:'kyrie',aircraft:'airplane',difficulty:'pilot',settings:{quality:'low'}};
  const app=boot(initial);app.prepare();const before=app.state(),rawBefore=app.values.get(KEY),bad=malformed();
  const records=Object.fromEntries(Array.from({length:6},(_,stage)=>[stage,{medal:2,score:(stage+1)*7000}]));
  const restored={best:bad,pilot:bad,difficulty:[bad],aircraft:bad,settings:{muted:bad,quality:bad,reduceMotion:bad},campaigns:{
    'helicopter:rookie':{unlocked:5,records,loadouts:{5:{armor:2,guns:bad,rockets:1,rotor:'1'}}},
    'airplane:ace':{unlocked:3,loadouts:{3:{guns:2}}}
  }};
  await app.restore(file(encodeBackup(restored)));
  assert.equal(app.state().screen,'restore-menu');
  assert.deepEqual(app.state().progress,before.progress,'preview must not replace the live campaign');
  assert.equal(app.state().pilot,'kyrie');assert.equal(app.values.get(KEY),rawBefore);
  const confirm=app.actions.find(action=>action.label==='RESTORE PROGRESS');assert.ok(confirm);
  assert.doesNotThrow(()=>confirm.handler());
  const state=app.state(),campaign=state.progress.campaigns['helicopter:rookie'];
  assert.deepEqual([state.screen,state.pilot,state.difficulty,state.aircraft],['menu','niko','rookie','helicopter']);
  assert.equal(state.selectedMission,6);assert.equal(campaign.resumeStage,6);assert.equal(campaign.inProgress,true);
  assert.deepEqual(campaign.records,records);
  assert.deepEqual(campaign.loadouts[5],{armor:2,guns:0,rockets:1,rotor:1});
  assert.equal(state.progress.campaigns['airplane:ace'].unlocked,3);assert.equal(state.progress.campaigns['airplane:pilot'].unlocked,0);
  const saved=JSON.parse(app.values.get(KEY));
  assert.deepEqual(saved.campaigns,state.progress.campaigns);assert.equal(saved.best,0);
  assert.equal(saved.saveSchemaVersion,7);
  assert.equal(saved.pilot,'niko');assert.equal(saved.settings.muted,false);assert.equal(saved.settings.quality,'auto');
});

test('v3, v4, and v6 backups migrate cleanly to v7 and preserve specializations and Storm Surge stats',async()=>{
  const app=boot();app.prepare();
  const v4Records=Object.fromEntries(Array.from({length:6},(_,stage)=>[stage,{medal:3,score:(stage+1)*6500}]));
  const armorKey=config.SPECIALIST_KEYSTONES.armor[0].id;
  const bayKey=config.SPECIALIST_KEYSTONES.rockets[1].id;
  const backupV2=JSON.stringify({
    format:'night-chopper-save',
    version:2,
    save:{
      best:88400,
      pilot:'kyrie',
      aircraft:'airplane',
      difficulty:'ace',
      specializations:{armor:armorKey,bay:bayKey,guns:'unknown'},
      stormSurge:{bestStage:7,bestScore:91200,clears:3},
      campaigns:{'airplane:ace':{unlocked:5,records:v4Records,loadouts:{5:{armor:3,guns:3,rotor:2,rockets:3}}}}
    }
  });
  await app.restore(file(backupV2));
  assert.equal(app.state().screen,'restore-menu');
  const confirm=app.actions.find(action=>action.label==='RESTORE PROGRESS');assert.ok(confirm);
  confirm.handler();
  const state=app.state(),campaign=state.progress.campaigns['airplane:ace'];
  assert.equal(state.progress.saveSchemaVersion,7);
  assert.equal(campaign.unlocked,6);
  assert.deepEqual(campaign.loadouts[5],{armor:3,guns:3,rotor:2,rockets:3});
  assert.deepEqual(state.progress.specializations,{armor:armorKey,guns:null,rotor:null,rockets:bayKey});
  assert.deepEqual(state.progress.stormSurge,{bestStage:7,bestScore:91200,clears:3});
  const persisted=JSON.parse(app.values.get(KEY));
  assert.equal(persisted.saveSchemaVersion,7);
  assert.deepEqual(persisted.specializations,state.progress.specializations);
  assert.deepEqual(persisted.stormSurge,state.progress.stormSurge);
});

test('standalone v3 save migrates to v7 and Hangar/Victory progression UI stays gated and functional',async()=>{
  const v3Legacy={
    best:24600,
    difficulty:'pilot',
    unlocked:2,
    records:{0:{medal:3,score:6500},1:{medal:2,score:8100},2:{medal:3,score:10000}},
    loadouts:{2:{armor:2,guns:1,rotor:1,rockets:0}}
  };
  const v3App=boot(v3Legacy);
  const v3State=v3App.state();
  const pilotCampaign=v3State.progress.campaigns['helicopter:pilot'];
  assert.equal(v3State.progress.saveSchemaVersion,7);
  assert.equal(v3State.progress.best,24600);
  assert.equal(pilotCampaign.unlocked,3,'v3 clear of Stage 3 opens Stage 4');
  assert.deepEqual(pilotCampaign.records,v3Legacy.records);
  assert.deepEqual(pilotCampaign.loadouts[2],v3Legacy.loadouts[2]);
  assert.deepEqual(v3State.progress.stormSurge,{bestStage:0,bestScore:0,clears:0});

  const uiValues=new Map(),uiNodes=new Map();
  function makeMockNode(id,tagName='DIV'){
    const listeners=new Map();
    return {
      id,tagName,dataset:{},hidden:false,disabled:false,innerHTML:'',textContent:'',open:true,title:'',
      children:[],style:{setProperty(){}},
      classList:{add(){},remove(){},toggle(){}},
      setAttribute(name,val){this[`attr:${name}`]=val;},
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
      emit(type,ev){for(const fn of listeners.get(type)||[])fn(ev);},
      appendChild(child){this.children.push(child);return child;},
      replaceChildren(){this.children=[];},
      querySelector(sel){
        if(sel==='button[data-mode="storm_surge"]')return this.children.find(c=>c.dataset?.mode==='storm_surge')||null;
        if(sel==='.deck-fields')return makeMockNode('deck-fields');
        if(sel==='.medals small')return makeMockNode('medals-small');
        return null;
      },
      querySelectorAll(sel){
        if(sel==='button[data-mode]')return this.children.filter(c=>c.dataset?.mode);
        return [];
      }
    };
  }
  const deckFields=makeMockNode('deck-fields');
  const modeOptions=makeMockNode('mode-options');
  uiNodes.set('mode-options',modeOptions);
  const flightLoadout=makeMockNode('flight-loadout','DETAILS');
  flightLoadout.querySelector=sel=>sel==='.deck-fields'?deckFields:null;
  uiNodes.set('flight-loadout',flightLoadout);
  const getNode=id=>{if(!uiNodes.has(id))uiNodes.set(id,makeMockNode(id));return uiNodes.get(id);};
  const uiCtx=vm.createContext({
    ...config,...progressAPI,encodeBackup,decodeBackup,
    createSaveStore:()=>createSaveStore(()=>({getItem:k=>uiValues.get(k)??null,setItem:(k,v)=>uiValues.set(k,String(v))})),
    matchMedia:()=>({matches:false}),
    requestAnimationFrame:()=>{},
    document:{
      body:getNode('body'),
      getElementById(id){
        if(id==='specialization-row')return deckFields.children.find(c=>c.id==='specialization-row')||null;
        return getNode(id);
      },
      createElement(tag){return makeMockNode('',tag.toUpperCase());},
      querySelectorAll:()=>[]
    },
    console
  });
  vm.runInContext(mainSource,uiCtx,{filename:'src/main.js'});
  const result=vm.runInContext(`
    audio={setPaused(){},setMuted(){},setMusicEnabled(){},setAircraft(){},setWeather(){},setIntensity(){},setRotor(){},play(){},setBusVolumes(){},setBossActive(){},setHotExfil(){},setThreat(){}};
    ensureProgressionMenuControls();
    renderSpecializationMenu({armor:2,guns:2,rotor:2,rockets:2});
    const hiddenBeforeRank3 = $('specialization-row').hidden;
    renderSpecializationMenu({armor:3,guns:2,rotor:2,rockets:2});
    const visibleAtRank3 = $('specialization-row').hidden === false && $('specialization-options').innerHTML.includes('reactive_shield');
    progress.specializations.armor = '${config.SPECIALIST_KEYSTONES.armor[0].id}';
    progress.stormSurge = { bestStage: 10, bestScore: 132000, clears: 1 };
    game = {
      stage: 9, pilot: 'niko', aircraft: 'helicopter', difficulty: 'rookie', tacticalMod: 'standard',
      mission: MISSIONS[9], totalRescues: 12, score: 132000, totalKills: 40, perfectRescues: 4,
      upgrades: {armor:3,guns:3,rotor:2,rockets:2}, stormSurge: true,
      contract: { status: 'complete', title: 'Surge Sweep', reward: 1500 },
      stats: { medal: 3, score: 132000, rank: 'S', accuracy: 96, kills: 40, time: 118, perfectRescues: 4 }
    };
    showVictory('FIRST CLEAR');
    const victoryHtml = $('dialog-content').innerHTML;
    ({
      hasStormModeBtn: $('mode-options').children.some(c => c.dataset?.mode === 'storm_surge'),
      hiddenBeforeRank3,
      visibleAtRank3,
      victoryHasWings: victoryHtml.includes('Wings Earned') && victoryHtml.includes('Storm Surge') && victoryHtml.includes('75'),
      victoryHasKeystone: victoryHtml.includes('Reactive Hull')
    });
  `,uiCtx);
  assert.equal(result.hasStormModeBtn,true);
  assert.equal(result.hiddenBeforeRank3,true);
  assert.equal(result.visibleAtRank3,true);
  assert.equal(result.victoryHasWings,true);
  assert.equal(result.victoryHasKeystone,true);
});

test('rejected or canceled restore leaves live preferences and stored progress untouched',async()=>{
  const initial={...progressAPI.readProgress(),best:7500,pilot:'kyrie',aircraft:'airplane',difficulty:'ace',settings:{muted:true,quality:'low'}};
  const app=boot(initial);app.prepare();const before=app.state(),rawBefore=app.values.get(KEY);
  await app.restore(file('{"format":"other","version":1,"save":{}}'));
  assert.deepEqual(app.state(),before);assert.equal(app.values.get(KEY),rawBefore);assert.equal(app.actions.length,0);
  assert.match(app.nodes.get('backup-status').textContent,/not a Night Chopper/);
  await app.restore(file(encodeBackup({...progressAPI.readProgress(),best:123,pilot:malformed()})));
  const cancel=app.actions.find(action=>action.label==='KEEP CURRENT PROGRESS');assert.ok(cancel);cancel.handler();
  assert.deepEqual(app.state(),before);assert.equal(app.values.get(KEY),rawBefore);
});
