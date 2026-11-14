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
  assert.equal(saved.pilot,'niko');assert.equal(saved.settings.muted,false);assert.equal(saved.settings.quality,'auto');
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
