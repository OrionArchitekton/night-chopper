import { AIRCRAFT, DIFFICULTIES } from './config.js';

const DEFAULT_KEY='night-chopper-afterlight-3d-v1',MAX_BYTES=256*1024;
const modeKeys=new Set(Object.keys(AIRCRAFT).flatMap(aircraft=>Object.keys(DIFFICULTIES).map(difficulty=>`${aircraft}:${difficulty}`)));
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const bounded=text=>typeof text==='string'&&text.length<=MAX_BYTES&&new TextEncoder().encode(text).byteLength<=MAX_BYTES;

// Validate the file/container shape here. Progress and preference values are
// sanitized by the application's existing readers after a successful load.
function gameShaped(data){
  if(!object(data))return false;
  if(Object.hasOwn(data,'campaigns')&&object(data.campaigns)){
    const keys=Object.keys(data.campaigns);
    if(keys.some(key=>modeKeys.has(key)&&object(data.campaigns[key])))return true;
    if(!keys.length&&Number.isFinite(data.best)&&data.best>=0)return true;
  }
  return Object.hasOwn(data,'unlocked')&&Number.isInteger(data.unlocked)&&data.unlocked>=0&&(object(data.records)||object(data.loadouts));
}

function parseStored(text){
  if(!bounded(text))return null;
  try{const data=JSON.parse(text);return gameShaped(data)?data:null;}catch{return null;}
}

let writerSeq=0;
const readable=s=>typeof s?.getItem==='function',writable=s=>readable(s)&&typeof s.setItem==='function';

export function createSaveStore(storageAccessor=()=>globalThis.localStorage,key=DEFAULT_KEY){
  const backupKey=`${key}-backup`,writerKey=`${key}-writer`;
  const guard=globalThis.__ncSaveGuard?.key===key?globalThis.__ncSaveGuard:null;
  const writerId=guard?.tabId||`${Date.now()}-${++writerSeq}-${Math.random()}`;
  let seen,seenWriter,claimed,stale;
  const check=s=>{
    if(stale||guard?.isStale?.())return stale=true;
    if(!readable(s))return false;
    const w=s.getItem(writerKey);
    if((claimed?w!==writerId:seen!==undefined&&w!==null&&w!==seenWriter)||(seen!==undefined&&s.getItem(key)!==seen))return stale=true;
    return false;
  };
  return {
    key,writerKey,writerId,
    load(){
      try{
        const s=storageAccessor();
        if(!readable(s))return {data:{},status:'unavailable'};
        const primary=s.getItem(key),data=parseStored(primary);
        seen=primary;seenWriter=s.getItem(writerKey);
        if(data)return {data,status:'ready'};
        const backup=s.getItem(backupKey),recovered=parseStored(backup);
        if(recovered)return {data:recovered,status:'recovered'};
        return {data:{},status:primary===null&&backup===null?'ready':'unavailable'};
      }catch{return {data:{},status:'unavailable'};}
    },
    // Ownership belongs to the revision load() returned. If another tab saved or
    // claimed since, this tab turns stale instead of adopting a save it never read.
    claim(){
      try{
        const s=storageAccessor();
        if(!writable(s)||check(s))return false;
        s.setItem(writerKey,writerId);
        claimed=s.getItem(writerKey)===writerId;
        return claimed&&!check(s);
      }catch{return false;}
    },
    isStale(){try{return check(storageAccessor());}catch{return Boolean(stale);}},
    markStale(){stale=true;},
    save(data){
      try{
        const serialized=JSON.stringify(data);
        if(!parseStored(serialized))return false;
        const s=storageAccessor();
        if(!writable(s))return false;
        const primary=s.getItem(key);
        let previous=parseStored(primary)?primary:null;
        if(!previous){const backup=s.getItem(backupKey);if(parseStored(backup))previous=backup;}
        // Write the previous good value first. If either write fails, an
        // existing good save remains available; corrupt JSON never replaces it.
        // Ownership is checked again right before each write, and once after,
        // so a tab that lost it in between stops and reports the failure.
        // The window that remains is the time between two storage calls in this one
        // synchronous step: a save that another tab writes right there can still be
        // replaced, and the tab that lost the ownership reports the failure.
        if(check(s))return false;
        s.setItem(backupKey,previous??serialized);
        if(check(s))return false;
        s.setItem(key,serialized);
        if(s.getItem(key)!==serialized)return false;
        seen=serialized;
        return !check(s);
      }catch{return false;}
    }
  };
}

export function encodeBackup(data){
  if(!gameShaped(data))throw new Error('There is no valid Night Chopper save to export.');
  const text=JSON.stringify({format:'night-chopper-save',version:1,save:data},null,2);
  decodeBackup(text);
  return text;
}

export function decodeBackup(text){
  if(!bounded(text))throw new Error('The backup must be a JSON file no larger than 256 KB.');
  let envelope;
  try{envelope=JSON.parse(text);}catch{throw new Error('The backup file is not valid JSON.');}
  if(!object(envelope)||envelope.format!=='night-chopper-save')throw new Error('This is not a Night Chopper backup.');
  if(envelope.version!==1&&envelope.version!==2)throw new Error('This Night Chopper backup version is not supported.');
  if(!gameShaped(envelope.save))throw new Error('The backup does not contain a valid Night Chopper save.');
  return envelope.save;
}
