import archive from './dubboiot-weather-data.js';
import { townDate } from './town-calendar.js';

export const REPLAY_DATASET = archive.datasetId;
export const REPLAY_LAST_DAY = archive.lastCompleteDay;
export const REPLAY_SOURCE_URL = 'https://joshhub-gold.vercel.app/api/monitoring/dubbo-iot/replay/v1/narromine-hourly-20261205-v1';
const START = Date.parse(archive.startUtc), HOUR = 3600000;
const lerp = (a,b,f)=>a+(b-a)*f;
const wrap = (n,m)=>((n%m)+m)%m;
export function sampleReplay(day, minute) {
  // Every day in this pinned dataset is AEDT; reject unsupported dates rather
  // than apply a guessed UTC offset outside its 40-day coverage.
  if(!Number.isInteger(day)||day<1||day>REPLAY_LAST_DAY||!Number.isFinite(minute)||minute<0||minute>=1440)return null;
  const date=townDate(day).iso;
  const at=Date.parse(date+'T00:00:00+11:00')+minute*60000;
  const h=(at-START)/HOUR, i=Math.floor(h), f=h-i, a=archive.rows[i], b=archive.rows[i+1];
  if(!a||!b)return null;
  const [temperatureC,humidityPct,cloudPct,lowCloudPct,midCloudPct,highCloudPct]=a.slice(0,6).map((v,j)=>lerp(v,b[j],f));
  // Open-Meteo reports precipitation over the preceding hour. Hold the
  // following endpoint's amount across this interval; never interpolate totals.
  const precipitationMm=b[6], windMs=lerp(a[7],b[7],f);
  const windFromDeg=wrap(a[8]+wrap(b[8]-a[8]+180,360)*f-180*f,360);
  const source=i<850?'ERA5 reanalysis':i===850?'ERA5 / archived IFS transition':'Archived ECMWF IFS forecast';
  const weather=precipitationMm>0?'rainy':cloudPct>=45?'cloudy':windMs>=8?'windy':'sunny';
  return {at,day,minute,temperatureC,humidityPct,cloudPct,lowCloudPct,midCloudPct,highCloudPct,precipitationMm,windMs,windFromDeg,weather,source};
}
export function replayRainY(i,at) {
  // Absolute simulation time, deterministic across pause, seek and reload.
  return wrap(i*7.919-(at-START)/1000*0.08,22);
}
export function replayWindVector(sample){
  const theta=sample.windFromDeg*Math.PI/180;
  return {x:-sample.windMs*Math.sin(theta),z:sample.windMs*Math.cos(theta)};
}
export function createReplayController(storage){
  let enabled=false, preview=null;
  try{enabled=storage?.getItem('repository-town.dubboiot-mode.v1')===REPLAY_DATASET;}catch{}
  return {
    get enabled(){return enabled;},get preview(){return preview;},
    setEnabled(value){enabled=!!value;preview=null;try{storage?.setItem('repository-town.dubboiot-mode.v1',enabled?REPLAY_DATASET:'off');}catch{}},
    seek(day,minute){if(!enabled||!sampleReplay(day,minute))return false;preview={day,minute};return true;},
    resume(){preview=null;},
    sample(day,minute){return enabled?sampleReplay(preview?.day??day,preview?.minute??minute):null;},
  };
}
