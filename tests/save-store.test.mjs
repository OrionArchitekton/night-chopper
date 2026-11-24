import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveStore, encodeBackup, decodeBackup } from '../src/save-store.js';
import { readProgress, campaignFor, markMissionStarted } from '../src/progress.js';

const KEY='night-chopper-afterlight-3d-v1',BACKUP=`${KEY}-backup`;
const saveData=best=>({...readProgress(),best,pilot:'niko',aircraft:'helicopter',difficulty:'rookie',settings:{muted:false,quality:'low'}});
class MemoryStorage {
  constructor(entries=[]){this.values=new Map(entries);this.failKey=null;}
  getItem(key){return this.values.has(key)?this.values.get(key):null;}
  setItem(key,value){if(key===this.failKey)throw new Error('Quota exceeded');this.values.set(key,String(value));}
}
const seeded=(data=saveData(100))=>new MemoryStorage([[KEY,JSON.stringify(data)]]);

test('empty storage is ready and successful saves rotate the previous good value into backup',()=>{
  const storage=new MemoryStorage(),store=createSaveStore(()=>storage),first=saveData(100),second=saveData(200);
  assert.deepEqual(store.load(),{data:{},status:'ready'});
  assert.equal(store.save(first),true);assert.deepEqual(JSON.parse(storage.getItem(BACKUP)),first);
  assert.equal(store.save(second),true);
  assert.deepEqual(JSON.parse(storage.getItem(KEY)),second);assert.deepEqual(JSON.parse(storage.getItem(BACKUP)),first);
  assert.deepEqual(store.load(),{data:second,status:'ready'});
  const loaded=store.load().data;loaded.best=9999;assert.equal(store.load().data.best,200,'loaded data cannot mutate stored JSON');
  const custom=createSaveStore(()=>storage,'another-campaign');assert.equal(custom.save(first),true);
  assert.ok(storage.getItem('another-campaign'));assert.ok(storage.getItem('another-campaign-backup'));
  assert.deepEqual(JSON.parse(storage.getItem(KEY)),second);
});

test('corrupt or wrong-shaped primary data recovers the last good backup without overwriting either slot',()=>{
  const data=saveData(4500),backup=JSON.stringify(data);
  for(const primary of ['{broken','null','[]','"wrong"','true','{}','{"hello":"world"}',null]){
    const storage=new MemoryStorage([[BACKUP,backup]]);if(primary!==null)storage.values.set(KEY,primary);
    const before=new Map(storage.values),store=createSaveStore(()=>storage);
    assert.deepEqual(store.load(),{data,status:'recovered'});assert.deepEqual(storage.values,before);
    const next=saveData(6000);assert.equal(store.save(next),true);
    assert.equal(storage.getItem(BACKUP),backup,'corrupt primary JSON must never replace a valid backup');
    assert.deepEqual(store.load(),{data:next,status:'ready'});
  }
  const broken=new MemoryStorage([[KEY,'{broken'],[BACKUP,'[]']]);
  assert.deepEqual(createSaveStore(()=>broken).load(),{data:{},status:'unavailable'});
});

test('quota failure on either write preserves the previously saved campaign',()=>{
  for(const failKey of [KEY,BACKUP]){
    const previous=saveData(100),older=saveData(50),storage=seeded(previous);storage.values.set(BACKUP,JSON.stringify(older));
    storage.failKey=failKey;const store=createSaveStore(()=>storage);
    assert.equal(store.save(saveData(9000)),false);assert.deepEqual(store.load(),{data:previous,status:'ready'});
    assert.deepEqual(JSON.parse(storage.getItem(BACKUP)),failKey===KEY?previous:older);
  }
  const good=saveData(700),storage=new MemoryStorage([[KEY,'{corrupt'],[BACKUP,JSON.stringify(good)]]);storage.failKey=KEY;
  const store=createSaveStore(()=>storage);assert.equal(store.save(saveData(1200)),false);
  assert.deepEqual(store.load(),{data:good,status:'recovered'});
});

test('blocked storage access, reads and writes never crash gameplay',()=>{
  const blocked=()=>{throw new Error('Storage access denied');};
  for(const accessor of [blocked,()=>undefined,()=>({getItem:blocked,setItem:blocked})]){
    const store=createSaveStore(accessor);assert.deepEqual(store.load(),{data:{},status:'unavailable'});assert.equal(store.save(saveData(0)),false);
  }
  const previous=saveData(100),storage=seeded(previous);storage.setItem=blocked;
  const store=createSaveStore(()=>storage);assert.equal(store.save(saveData(200)),false);assert.deepEqual(store.load(),{data:previous,status:'ready'});
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get:blocked});
    const defaultStore=createSaveStore();assert.equal(defaultStore.load().status,'unavailable');assert.equal(defaultStore.save(previous),false);
  }finally{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;}
});

test('invalid, cyclic or oversized saves fail without touching a good existing save',()=>{
  const storage=seeded(),before=new Map(storage.values),store=createSaveStore(()=>storage);
  const cyclic=saveData(0);cyclic.loop=cyclic;
  const big={...saveData(0),note:'x'.repeat(256*1024)};
  for(const value of [null,undefined,[],{},'bad',{hello:'world'},cyclic,big,{...saveData(0),value:1n}]){
    assert.equal(store.save(value),false);assert.deepEqual(storage.values,before);
  }
});

test('portable backups round-trip resume metadata, mode isolation and settings through the marked format',()=>{
  const data=saveData(8500);markMissionStarted(data,'airplane','pilot',0);
  const text=encodeBackup(data),envelope=JSON.parse(text);
  assert.equal(envelope.format,'night-chopper-save');assert.equal(envelope.version,1);
  const imported=decodeBackup(text);assert.deepEqual(imported,data);assert.notEqual(imported,data);
  const progress=readProgress(imported);
  assert.equal(campaignFor(progress,'airplane','pilot').inProgress,true);
  assert.equal(campaignFor(progress,'helicopter','pilot').started,false);
  assert.equal(imported.settings.quality,'low');
});

test('an imported legacy campaign still migrates to the added map and keeps its loadout',()=>{
  const legacy={difficulty:'pilot',unlocked:5,best:52000,
    records:Object.fromEntries(Array.from({length:6},(_,stage)=>[stage,{medal:2,score:(stage+1)*7000}])),
    loadouts:{5:{armor:2,guns:2,rockets:1,rotor:0}}};
  const progress=readProgress(decodeBackup(encodeBackup(legacy))),campaign=campaignFor(progress,'helicopter','pilot');
  assert.equal(campaign.unlocked,6);assert.equal(campaign.resumeStage,6);assert.equal(campaign.inProgress,true);
  assert.equal(campaign.loadouts[5].armor,2);assert.equal(campaignFor(progress,'airplane','pilot').started,false);
});

test('backup import rejects foreign formats, unsupported versions, arrays, non-game data and oversized UTF-8',()=>{
  const wrap=save=>JSON.stringify({format:'night-chopper-save',version:1,save});
  for(const text of [undefined,123,'not json','null','[]','{}',JSON.stringify({format:'other',version:1,save:saveData(0)}),
    JSON.stringify({format:'night-chopper-save',version:3,save:saveData(0)}),
    JSON.stringify({format:'night-chopper-save',version:'1',save:saveData(0)}),wrap([]),wrap(null),wrap({}),wrap({note:'not a game'}),wrap({campaigns:{unrelated:{}}})]){
    assert.throws(()=>decodeBackup(text),Error);
  }
  const unicode=wrap({...saveData(0),note:'🔥'.repeat(70000)});
  assert.ok(unicode.length<256*1024,'the limit must check UTF-8 bytes, not only JavaScript string length');
  assert.throws(()=>decodeBackup(unicode),/256 KB/);
  assert.throws(()=>encodeBackup({...saveData(0),note:'x'.repeat(256*1024)}),/256 KB/);
  assert.throws(()=>encodeBackup({}),/valid Night Chopper save/);
});
