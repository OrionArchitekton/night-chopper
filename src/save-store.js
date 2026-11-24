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

export function createSaveStore(storageAccessor=()=>globalThis.localStorage,key=DEFAULT_KEY){
  const backupKey=`${key}-backup`;
  return {
    load(){
      try{
        const storage=storageAccessor();
        if(typeof storage?.getItem!=='function')return {data:{},status:'unavailable'};
        const primary=storage.getItem(key),data=parseStored(primary);
        if(data)return {data,status:'ready'};
        const backup=storage.getItem(backupKey),recovered=parseStored(backup);
        if(recovered)return {data:recovered,status:'recovered'};
        return {data:{},status:primary===null&&backup===null?'ready':'unavailable'};
      }catch{return {data:{},status:'unavailable'};}
    },
    save(data){
      try{
        const serialized=JSON.stringify(data);
        if(!parseStored(serialized))return false;
        const storage=storageAccessor();
        if(typeof storage?.getItem!=='function'||typeof storage?.setItem!=='function')return false;
        const primary=storage.getItem(key);
        let previous=parseStored(primary)?primary:null;
        if(!previous){const backup=storage.getItem(backupKey);if(parseStored(backup))previous=backup;}
        // Write the previous good value first. If either write fails, an
        // existing good save remains available; corrupt JSON never replaces it.
        storage.setItem(backupKey,previous??serialized);
        storage.setItem(key,serialized);
        return true;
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
