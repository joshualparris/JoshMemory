import { REPLAY_DATASET, REPLAY_LAST_DAY, REPLAY_SOURCE_URL } from '../world/dubboiot-replay.js';
export function bindDubboIotSettings({controller,life}){
  const $=id=>document.getElementById(id);
  const toggle=$('dubboiot-toggle'),panel=$('dubboiot-options'),day=$('dubboiot-day'),minute=$('dubboiot-minute'),status=$('dubboiot-status');
  if(!toggle||!panel||!day||!minute||!status)return {update(){}};
  toggle.checked=controller.enabled;panel.hidden=!controller.enabled;
  day.max=String(REPLAY_LAST_DAY);
  function seek(){
    if(controller.seek(Number(day.value),Number(minute.value)))update();
  }
  function update(){
    panel.hidden=!controller.enabled;
    if(!controller.enabled){status.textContent='Off — original simulated weather';return;}
    const s=controller.sample(life.day,life.minute);
    if(!controller.preview){day.value=String(Math.min(REPLAY_LAST_DAY,life.day));minute.value=String(Math.floor(life.minute));}
    const label=s?('Day '+s.day+' · '+String(Math.floor(s.minute/60)).padStart(2,'0')+':'+String(Math.floor(s.minute%60)).padStart(2,'0')+' · '+s.temperatureC.toFixed(1)+' °C · cloud '+Math.round(s.cloudPct)+'% · rain '+s.precipitationMm.toFixed(1)+' mm/h · wind '+s.windMs.toFixed(1)+' m/s · '+s.source):'No archived weather for this game date — original simulated weather';
    const next=(controller.preview?'Weather preview (town clock held; not full town rewind) · ':'Historical model replay · ')+label;
    if(status.textContent!==next)status.textContent=next;
  }
  toggle.addEventListener('change',()=>{controller.setEnabled(toggle.checked);update();});
  $('dubboiot-preview').addEventListener('click',seek);
  day.addEventListener('input',()=>{if(controller.preview)seek();});
  minute.addEventListener('input',()=>{if(controller.preview)seek();});
  $('dubboiot-resume').addEventListener('click',()=>{controller.resume();update();});
  $('dubboiot-rewind').addEventListener('click',()=>{
    const p=controller.preview??{day:life.day,minute:life.minute};
    const n=Math.max(0,Math.min(REPLAY_LAST_DAY*1440-1,(p.day-1)*1440+p.minute-60));
    day.value=String(Math.floor(n/1440)+1);minute.value=String(Math.floor(n%1440));seek();
  });
  $('dubboiot-dataset').textContent=REPLAY_DATASET+' · Weather data by Open-Meteo (CC BY 4.0)';
  $('dubboiot-source').href=REPLAY_SOURCE_URL;
  update();return {update};
}
