import { createCheckpointHistory,captureProgress,queueCheckpointRestore,readRewindBackup } from '../engine/checkpoint-rewind.js';

export function bindCheckpointRewind({life,replay,persist,canCapture,status}){
  const $=id=>document.getElementById(id),history=createCheckpointHistory();
  const select=$('dubboiot-checkpoint'),capture=$('dubboiot-capture'),restore=$('dubboiot-restore'),backup=$('dubboiot-backup');
  if(!select||!capture||!restore||!backup)return {update(){}};
  let lastBucket=null,hadEnabled=false;
  function refresh(){
    const old=select.value;select.replaceChildren();
    const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Choose a saved checkpoint';select.append(placeholder);
    for(const r of history.list().slice().reverse()){
      const option=document.createElement('option');option.value=r.id;
      option.textContent='Day '+r.day+' · '+String(Math.floor(r.minute/60)).padStart(2,'0')+':'+String(Math.floor(r.minute%60)).padStart(2,'0');
      select.append(option);
    }
    if(history.get(old))select.value=old;
    restore.disabled=!select.value;
  }
  function record(manual=false){
    if(!replay.enabled||replay.preview||!canCapture()){
      if(manual)status('Return to the live game clock, on foot outdoors, to capture a checkpoint.');
      return;
    }
    const bucket=(life.day-1)*48+Math.floor(life.minute/30);
    if(!manual&&bucket===lastBucket)return;
    lastBucket=bucket;
    try{
      if(!persist())throw new Error('Browser save unavailable; checkpoint not recorded.');
      history.add(life.day,life.minute,captureProgress(localStorage));refresh();
      if(manual)status('Checkpoint captured in this tab.');
    }catch(e){if(manual)status(e.message);}
  }
  capture.addEventListener('click',()=>record(true));
  select.addEventListener('change',()=>{restore.disabled=!select.value;});
  restore.addEventListener('click',()=>{
    const target=history.get(select.value);
    if(!target||!replay.enabled||replay.preview||!canCapture()){status('Leave vehicles, interiors and weather preview before rewinding.');return;}
    if(!window.confirm('Restore this earlier saved checkpoint and reload? Later saved gameplay will be rolled back. A recovery backup stays in this tab. Vehicle physics and other transient state are not restored.'))return;
    try{
      if(!persist())throw new Error('Current progress could not be backed up.');
      queueCheckpointRestore(sessionStorage,target,captureProgress(localStorage));
      location.reload();
    }catch(e){status(e.message);}
  });
  backup.addEventListener('click',()=>{
    try{
      const v=readRewindBackup(sessionStorage);if(!v)throw new Error('No pre-rewind backup in this tab.');
      const url=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='repository-town-pre-rewind.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){status(e.message);}
  });
  try{backup.hidden=!readRewindBackup(sessionStorage);}catch{backup.hidden=true;}
  refresh();
  return {update(){
    if(!replay.enabled){if(hadEnabled){history.clear();lastBucket=null;refresh();}hadEnabled=false;return;}
    hadEnabled=true;record();
  }};
}
