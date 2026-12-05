import {buildRoadGraph,findRoute,routeProgress} from '../world/vehicle-gps.js';
import {CORE_ROADS} from '../world/masterplan-model.js';
import {PLAN_ROADS,PLAN_PARCELS} from '../world/masterplan-built.js';
import {STREETS,HIGHWAY,PLACES} from '../world/narromine-layout.js';
import {VOICEBANK_ORIGIN,stopTownVoice} from './voicebank.js';

const PACK=VOICEBANK_ORIGIN+'/packs/town-gps/manifest.json';
const point=([x,z])=>({x,z});
const metres=n=>n>=1000?(n/1000).toFixed(1)+' km':Math.round(n)+' m';
export const GPS_PHRASES=Object.freeze([
 'Route calculated.','Recalculating route.','Continue straight.','Turn left.','Turn right.','Turn around.',
 'In 50 metres, turn left.','In 50 metres, turn right.','In 100 metres, turn left.','In 100 metres, turn right.',
 'In 200 metres, turn left.','In 200 metres, turn right.','In 500 metres, turn left.','In 500 metres, turn right.',
 'You have reached the road nearest your destination.','No route found.','Navigation cancelled.'
]);
let graph;
export function townGpsGraph(){
 if(!graph)graph=buildRoadGraph([
  ...[...CORE_ROADS,...PLAN_ROADS].map(r=>({name:r.name||r.id,region:'town',points:[r.a,r.b],speed:r.speed})),
  {name:HIGHWAY.name,region:'highway',points:[{x:HIGHWAY.x0,z:HIGHWAY.z},{x:HIGHWAY.x1,z:HIGHWAY.z}],speed:HIGHWAY.speed},
  ...STREETS.map(r=>({name:r.name,region:'narromine',points:r.pts.map(point)}))
 ]);
 return graph;
}
export function createVehicleGps(parent,life){
 const el=document.createElement('section');el.className='drive-gps';
 el.innerHTML='<button type="button" class="gps-toggle" aria-expanded="false">GPS · Navigation</button><div class="gps-content" hidden><label>Destination <input type="search" aria-label="Search GPS destinations" placeholder="Coles, bakery, post office…" autocomplete="off"></label><select aria-label="GPS destinations"></select><div class="gps-actions"><button type="button" class="gps-start">Navigate</button><button type="button" class="gps-stop">Cancel</button><button type="button" class="gps-voice" aria-pressed="false">Voice off</button></div><canvas width="480" height="130" aria-label="Schematic route map" role="img"></canvas><strong class="gps-next" aria-live="polite">Choose a destination</strong><small class="gps-distance"></small><small class="gps-source">Game navigation · road restrictions incomplete</small></div>';
 parent.append(el);
 const q=s=>el.querySelector(s),body=q('.gps-content'),input=q('input'),select=q('select'),canvas=q('canvas'),ctx=canvas.getContext('2d'),next=q('.gps-next'),distance=q('.gps-distance'),source=q('.gps-source'),voiceButton=q('.gps-voice');
 let car=null,route=null,target=null,remaining=null,lastTick=0,lastReroute=0,voice=false,bank=null,loading=null,revision=0,lastCue='',utterance=null;
 const destinations=[
  ...Array.from(life?.places?.values()||[]).filter(p=>p.curb).map(p=>({name:(p.name||p.label||p.id)+' · Repository Town',x:p.curb.x,z:p.curb.z,address:p.address||''})),
  ...PLAN_PARCELS.filter(p=>p.address).map(p=>({name:p.address+' · Repository Town',x:p.x,z:p.z})),
  ...PLACES.map(p=>({name:p.name+' · Narromine',address:p.address,x:p.x,z:p.z}))
 ];
 function populate(){const words=input.value.toLowerCase().trim();select.replaceChildren();destinations.forEach((d,i)=>{if(!(d.name+' '+(d.address||'')).toLowerCase().includes(words))return;const o=document.createElement('option');o.value=String(i);o.textContent=d.name;select.append(o);});q('.gps-start').disabled=!select.options.length;}
 q('.gps-toggle').onclick=()=>{body.hidden=!body.hidden;q('.gps-toggle').setAttribute('aria-expanded',String(!body.hidden));if(!body.hidden)populate();};
 input.addEventListener('input',populate);
 for(const name of ['keydown','keyup','pointerdown','touchstart'])el.addEventListener(name,e=>e.stopPropagation());
 function stopVoice(){revision++;bank?.stop?.();if(utterance){globalThis.speechSynthesis?.cancel();utterance=null;}}
 async function say(text){
  if(!voice)return;stopVoice();const id=revision;
  if(!loading)loading=import(VOICEBANK_ORIGIN+'/src/browser.js').then(m=>m.loadVoiceBank(PACK,{volume:.9})).then(v=>bank=v).catch(()=>null);
  const ready=await Promise.race([loading,new Promise(resolve=>setTimeout(()=>resolve(null),1800))]);if(id!==revision||!voice)return;
  if(ready&&ready.plan(text).kind==='recording'){
   try{stopTownVoice();const result=await ready.say(text);if(id!==revision)return;if(result?.status==='played'||result?.status==='recording'){source.textContent='ElevenLabs recording · game navigation';return;}}catch{}
  }
  source.textContent='Device speech · ElevenLabs GPS pack unavailable';
  if(globalThis.speechSynthesis&&globalThis.SpeechSynthesisUtterance){stopTownVoice();utterance=new SpeechSynthesisUtterance(text);utterance.lang='en-AU';utterance.onend=()=>{utterance=null;};speechSynthesis.speak(utterance);}
 }
 voiceButton.onclick=()=>{voice=!voice;voiceButton.setAttribute('aria-pressed',String(voice));voiceButton.textContent=voice?'Voice on':'Voice off';if(!voice)stopVoice();else if(route)say('Route calculated.');};
 function recalc(reroute=false){if(!car||!target)return;route=findRoute(townGpsGraph(),car,target);lastCue='';lastReroute=performance.now();next.textContent=route?'Route to '+target.name:'No connected route found';distance.textContent=route?metres(route.distance)+' via mapped roads':'';if(route)say(reroute?'Recalculating route.':'Route calculated.');else say('No route found.');draw();}
 q('.gps-start').onclick=()=>{if(!car||!select.options.length)return;target=destinations[Number(select.value)];recalc();};
 q('.gps-stop').onclick=()=>{target=null;route=null;lastCue='';next.textContent='Navigation cancelled';distance.textContent='';say('Navigation cancelled.');draw();};
 function draw(){if(!ctx)return;const w=canvas.width,h=canvas.height;ctx.fillStyle='#112338';ctx.fillRect(0,0,w,h);if(!route||!car)return;
  const points=[car,...route.legs.flatMap(l=>[l.a,l.b]),route.roadEnd];let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;for(const p of points){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);}
  const scale=Math.min((w-32)/Math.max(20,maxX-minX),(h-24)/Math.max(20,maxZ-minZ)),X=p=>w/2+(p.x-(minX+maxX)/2)*scale,Z=p=>h/2+(p.z-(minZ+maxZ)/2)*scale;
  ctx.strokeStyle='#344c61';ctx.lineWidth=2;ctx.beginPath();for(const e of townGpsGraph().edges){if(Math.max(e.a.x,e.b.x)<minX-100||Math.min(e.a.x,e.b.x)>maxX+100||Math.max(e.a.z,e.b.z)<minZ-100||Math.min(e.a.z,e.b.z)>maxZ+100)continue;ctx.moveTo(X(e.a),Z(e.a));ctx.lineTo(X(e.b),Z(e.b));}ctx.stroke();
  ctx.strokeStyle='#63b6ff';ctx.lineWidth=4;ctx.lineJoin='round';ctx.beginPath();for(const l of route.legs){ctx.moveTo(X(l.a),Z(l.a));ctx.lineTo(X(l.b),Z(l.b));}ctx.stroke();
  for(const [p,color] of [[car,'#fff'],[route.roadEnd,'#ff927f']]){ctx.fillStyle=color;ctx.beginPath();ctx.arc(X(p),Z(p),5,0,Math.PI*2);ctx.fill();}
 }
 function update(v){car=v;if(!v){if(utterance||route||target)stopVoice();if(route||target){route=null;target=null;next.textContent='Choose a destination';distance.textContent='';draw();}return;}
  const now=performance.now();if(now-lastTick<450||!route)return;lastTick=now;const p=routeProgress(route,v);remaining=p.remaining;
  if(p.offRoute>25&&now-lastReroute>4000){recalc(true);return;}
  if(p.remaining<12&&p.offRoute<15){next.textContent='Arrived at nearest road · '+target.name;distance.textContent='Destination pin '+metres(route.destinationOffset)+' from road';route=null;target=null;say('You have reached the road nearest your destination.');draw();return;}
  next.textContent=p.instruction==='Arrive'?'Continue towards destination':p.instruction+(p.road?' onto '+p.road:'');
  const speed=route.legs[p.index]?.speed;const seconds=route.legs.slice(p.index).reduce((sum,leg,i)=>sum+Math.max(0,leg.length-(i===0?p.within:0))/((leg.speed||40)/3.6),0);distance.textContent=metres(p.distanceToTurn)+' to next instruction · '+metres(p.remaining)+' remaining · ~'+Math.max(1,Math.ceil(seconds/60))+' min (game estimate)'+(speed?' · '+speed+' km/h game limit':'');
  if(p.instruction.startsWith('Turn')&&p.distanceToTurn<=500){const bucket=[50,100,200,500].find(n=>p.distanceToTurn<=n&&p.distanceToTurn>=n*.85),immediate=p.distanceToTurn<=15;if(immediate||bucket){const cue=immediate?p.instruction+'.':p.instruction==='Turn around'?'Turn around.':'In '+bucket+' metres, '+p.instruction.toLowerCase()+'.';const key=p.instruction+'|'+p.road+'|'+bucket+'|'+immediate;if(key!==lastCue){lastCue=key;say(cue);}}}
  draw();
 }
 return {update,destroy:()=>{stopVoice();el.remove();},state:()=>({destination:target?.name||null,remaining:route&&car?remaining:null,voice})};
}
