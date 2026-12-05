// Rewind the supported persistent town state via the existing save-transfer
// format. Never mutate a running TownLife instance or claim to restore physics.
import { SAVE_KEYS, exportProgress, validateProgress } from './save-transfer.js';

const LIFE='repository-town.life.v1', PLAYER='repository-town.save.v2';
const KEYS=SAVE_KEYS.filter(k=>k!=='repository-town.sound'&&k!=='repository-town.hud-minimised.v1');
export const REWIND_SLOT='repository-town.checkpoint-rewind.v1';
const MAX_HISTORY_BYTES=12*1024*1024, MAX_HISTORY_COUNT=8, MAX_PENDING_BYTES=4*1024*1024;
function checkpoint(value){
  const v=validateProgress(JSON.stringify(value));
  if(!v.entries[LIFE]||!v.entries[PLAYER])throw new Error('Checkpoint requires both town and player saves.');
  return v;
}
export function createCheckpointHistory({maxBytes=MAX_HISTORY_BYTES,maxCount=MAX_HISTORY_COUNT}={}){
  const records=[];let bytes=0;
  return {
    list(){return records.map(({id,day,minute})=>({id,day,minute}));},
    clear(){records.length=0;bytes=0;},
    add(day,minute,progress){
      if(!Number.isInteger(day)||day<1||!Number.isFinite(minute)||minute<0||minute>=1440)throw new Error('Invalid checkpoint clock.');
      const value=checkpoint(progress),raw=JSON.stringify(value),life=JSON.parse(value.entries[LIFE]).life;
      if(life.day!==day||life.minute!==minute)throw new Error('Checkpoint clock does not match the town save.');
      if(raw.length>maxBytes)throw new Error('Checkpoint exceeds the memory budget.');
      const id=day+':'+minute.toFixed(3),existing=records.findIndex(r=>r.id===id);
      if(existing>=0){bytes-=records[existing].raw.length;records.splice(existing,1);}
      records.push({id,day,minute,raw});bytes+=raw.length;
      while(records.length>maxCount||bytes>maxBytes){bytes-=records.shift().raw.length;}
      return id;
    },
    get(id){const r=records.find(x=>x.id===id);return r?JSON.parse(r.raw):null;}
  };
}
// Exact replacement for the existing allowlisted *progress* keys; missing
// optional keys in an older checkpoint must not retain later achievements.
export function restoreCheckpoint(storage, value){
  value=checkpoint(value);
  const before=KEYS.map(k=>[k,storage.getItem(k)]);
  try{
    for(const k of KEYS){
      if(Object.hasOwn(value.entries,k))storage.setItem(k,value.entries[k]);
      else storage.removeItem(k);
    }
    for(const k of KEYS)if(storage.getItem(k)!==(value.entries[k]??null))throw new Error('Checkpoint write did not match.');
  }catch(error){
    let rollbackFailed=false;
    for(const [k,v] of before){try{if(v===null)storage.removeItem(k);else storage.setItem(k,v);}catch{rollbackFailed=true;}}
    throw new Error(rollbackFailed?'Restore failed; use the retained pre-rewind backup.':'Restore failed; previous progress restored.');
  }
}
export function queueCheckpointRestore(session,target,backup){
  const value={version:1,state:'pending',target:checkpoint(target),backup:checkpoint(backup)};
  const raw=JSON.stringify(value);
  if(raw.length>MAX_PENDING_BYTES)throw new Error('Checkpoint and backup exceed the safe tab-storage budget.');
  session.setItem(REWIND_SLOT,raw);
  if(session.getItem(REWIND_SLOT)!==raw)throw new Error('Could not retain a safe backup; rewind cancelled.');
}
// Called before constructing any new world after reload. The departing page's
// normal pagehide autosave happens first. Retain the current-state backup,
// consume the pending flag before writing, and never silently retry.
export function applyPendingCheckpoint(storage,session,{newGame=false}={}){
  const raw=session.getItem(REWIND_SLOT);
  if(!raw)return null;
  const v=JSON.parse(raw);
  if(v?.version!==1||v.state!=='pending')return null;
  const backup=checkpoint(v.backup);
  if(newGame){session.setItem(REWIND_SLOT,JSON.stringify({version:1,state:'backup',backup}));return null;}
  const target=checkpoint(v.target);
  session.setItem(REWIND_SLOT,JSON.stringify({version:1,state:'backup',backup}));
  restoreCheckpoint(storage,target);
  return {day:JSON.parse(target.entries[LIFE]).life.day};
}
export function readRewindBackup(session){
  const raw=session.getItem(REWIND_SLOT);if(!raw)return null;
  const v=JSON.parse(raw);return v?.version===1&&v.backup?checkpoint(v.backup):null;
}
export function captureProgress(storage){return checkpoint(exportProgress(storage));}
