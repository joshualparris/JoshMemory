import * as THREE from 'three';
import {AERODROME,aircraftParking,runwayEnd,runwayVector,isRunway} from './narromine-airfield-data.js';
import {FLIGHT_TYPES,initialFlight,advanceFlight} from './flight-dynamics.js';

// Accessible light-aircraft game flying: full third-person chase and cockpit
// cameras, taxi/takeoff/stall/descent/landing, and two independently boardable
// aircraft. Numbers are plausible but not a certified flight simulator.
export function createPlayerFlight({parent,player,camera,input,touch=false}) {
  const models=new Map(),parking=aircraftParking();
  let active=null,view=0,notice='';
  const control={roll:0,pitch:0,throttle:0};
  let throttleTarget=null,stickPointer=null;
  let throttleSlider=null,stick=null,knob=null;
  let landingAssist=false,assistButton=null;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function setLandingAssist(enabled){
    landingAssist=enabled;
    if(assistButton){
      assistButton.textContent=enabled?'Cancel landing assist':'Landing assist';
      assistButton.setAttribute('aria-pressed',String(enabled));
    }
  }
  const scene=camera.parent||parent;
  // Camera-independent sky gradient: never modifies the town's astronomical
  // clock, fog, sun, moon or weather. Draw behind all world geometry.
  const skyMaterial=new THREE.ShaderMaterial({
    uniforms:{baseColour:{value:new THREE.Color(0x9ecbe4)}},
    vertexShader:`varying vec3 vDirection;
      void main(){vDirection=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
        gl_Position=clip.xyww;}`,
    fragmentShader:`uniform vec3 baseColour; varying vec3 vDirection;
      void main(){
        vec3 d=normalize(vDirection);
        float daylight=smoothstep(0.035,0.55,dot(baseColour,vec3(0.2126,0.7152,0.0722)));
        float h=smoothstep(0.0,0.85,max(d.y,0.0));
        vec3 horizon=mix(baseColour,vec3(0.65,0.78,0.88),0.17*daylight);
        vec3 zenith=mix(baseColour*0.62,vec3(0.12,0.35,0.65),0.62*daylight);
        gl_FragColor=vec4(mix(horizon,zenith,h),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side:THREE.BackSide,depthTest:false,depthWrite:false,fog:false
  });
  const flightSky=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),skyMaterial);
  flightSky.name='Flight-only gradient sky';flightSky.frustumCulled=false;
  flightSky.renderOrder=-1000;flightSky.visible=false;scene.add(flightSky);
  const flightFill=new THREE.HemisphereLight(0xd8eaff,0x9c926e,0);
  flightFill.name='Flight-only soft visibility fill';flightFill.visible=false;scene.add(flightFill);
  const cameraEye=new THREE.Vector3(),cameraAttitude=new THREE.Quaternion();
  function flightVisuals(on){
    flightSky.visible=flightFill.visible=on;
    if(!on)flightFill.intensity=0;
  }
  function resetTouch(){
    control.throttle=control.pitch=control.roll=0;
    throttleTarget=null;stickPointer=null;setLandingAssist(false);
    if(knob)knob.style.transform='translate(-50%,-50%)';
  }
  const mats={
    white:new THREE.MeshLambertMaterial({color:0xf2f2ee}),
    blue:new THREE.MeshLambertMaterial({color:0x165c98}),
    red:new THREE.MeshLambertMaterial({color:0xb32d32}),
    grey:new THREE.MeshLambertMaterial({color:0x525f66}),
    black:new THREE.MeshLambertMaterial({color:0x22272c}),
    glass:new THREE.MeshPhongMaterial({color:0x3d667e,shininess:65,transparent:true,opacity:0.83,side:THREE.DoubleSide}),
    steel:new THREE.MeshLambertMaterial({color:0xbbbfc5}),
  };
  function box(parent0,mat,w,h,d,x,y,z){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;parent0.add(m);return m;
  }
  function cylinder(parent0,mat,r0,r1,len,x,y,z,rotZ=Math.PI/2){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r0,r1,len,12),mat);
    m.rotation.z=rotZ;m.position.set(x,y,z);m.castShadow=true;parent0.add(m);return m;
  }
  function makeModel(id){
    const root=new THREE.Group();root.name='Pilotable '+FLIGHT_TYPES[id].name;
    const body=new THREE.Group();root.add(body);
    const accent=id==='sport'?mats.red:mats.blue;
    // Fuselage longitudinal axis -Z: nose forward, tail at +Z.
    const shell=new THREE.Mesh(new THREE.CylinderGeometry(0.63,0.48,6.7,12),mats.white);
    shell.rotation.x=Math.PI/2;shell.position.set(0,0,0.15);body.add(shell);shell.castShadow=true;
    const nose=new THREE.Mesh(new THREE.ConeGeometry(0.55,1.35,12),accent);
    nose.rotation.x=-Math.PI/2;nose.position.set(0,0,-3.75);body.add(nose);nose.castShadow=true;
    box(body,accent,0.12,0.10,4.8,0,-0.27,-0.05);
    const high=id==='trainer',wingY=high?0.8:0.03;
    const wing=box(body,mats.white,high?10.7:8.2,0.18,1.6,0,wingY,-0.45);
    box(body,accent,high?10.2:7.7,0.035,0.31,0,wingY+0.105,-0.92);
    // Cockpit canopy and actual visible pilot seat/console for the cockpit view.
    const canopy=box(body,mats.glass,1.15,0.78,1.55,0,0.54,-1.25);
    box(body,mats.grey,0.72,0.18,0.35,0,0.06,-1.6);
    box(body,mats.black,0.55,0.12,0.35,0,-0.06,-1.55);
    box(body,mats.grey,3.7,0.12,0.78,0,0.08,2.72);
    box(body,accent,0.19,1.18,0.75,0,0.54,3.04);
    if(high)for(const side of [-1,1]){
      const strut=box(body,mats.grey,0.095,1.75,0.09,side*2.7,-0.04,-0.25);
      strut.rotation.z=side*0.27;
    }
    const prop=new THREE.Group();prop.position.set(0,0,-4.45);body.add(prop);
    box(prop,mats.black,0.21,2.55,0.10,0,0,0);
    const hub=new THREE.Mesh(new THREE.SphereGeometry(0.24,10,8),mats.steel);prop.add(hub);
    // Fixed landing gear (game logic checks grounding, not wheel suspension).
    for(const side of [-1,1]){
      box(body,mats.grey,0.09,1.10,0.09,side*1.15,-0.63,0.32);
      const wheel=new THREE.Mesh(new THREE.TorusGeometry(0.29,0.13,8,12),mats.black);
      wheel.rotation.y=Math.PI/2;wheel.position.set(side*1.15,-1.25,0.35);body.add(wheel);
    }
    const noseWheel=new THREE.Mesh(new THREE.TorusGeometry(0.22,0.105,8,12),mats.black);
    noseWheel.rotation.y=Math.PI/2;noseWheel.position.set(0,-1.26,-2.35);body.add(noseWheel);
    // Wingtip navigation lights, not operational lighting guidance.
    for(const side of [-1,1]){
      const light=new THREE.Mesh(new THREE.SphereGeometry(0.095,8,6),
        new THREE.MeshBasicMaterial({color:side<0?0xff4e42:0x4bd878}));
      light.position.set(side*(high?5.38:4.12),wingY, -0.4);body.add(light);
    }
    return {root,body,prop,canopy};
  }
  for(const p of parking){
    const rig=makeModel(p.id),s=initialFlight(p.id,p);
    rig.root.position.set(s.x,1.57,s.z);rig.root.rotation.y=-s.heading;
    parent.add(rig.root);
    models.set(p.id,{...rig,s});
  }

  // On phones the controls are held by pointer, not toggled. Buttons are
  // hidden while walking; they never alter the walking joystick.
  const panel=document.createElement('section');
  panel.id='narromine-flight-hud';panel.hidden=true;
  if(touch)panel.classList.add('flight-touch');
  panel.setAttribute('aria-label','Aircraft flight instruments and controls');
  panel.style.cssText='position:fixed;right:8px;top:96px;z-index:48;max-width:min(330px,60vw);background:rgba(12,30,43,.90);color:#fff;border:1px solid #92acba;border-radius:12px;padding:9px;font:12px/1.45 system-ui;box-shadow:0 3px 14px #0005;pointer-events:auto';
  const instruments=document.createElement('div');instruments.id='flight-instruments';instruments.setAttribute('role','status');instruments.setAttribute('aria-live','off');
  instruments.style.cssText='font-variant-numeric:tabular-nums;white-space:pre-line;margin-bottom:7px';
  const title=document.createElement('div');title.className='flight-title';
  const metrics=document.createElement('div');metrics.className='flight-metrics';
  const values={};
  for(const [key,label] of [['speed','Speed'],['alt','AGL'],['heading','Heading'],['power','Power'],['vs','V/S'],['phase','Status']]){
    const item=document.createElement('div'),caption=document.createElement('span'),value=document.createElement('strong');
    caption.textContent=label+' ';value.dataset.metric=key;item.append(caption,value);metrics.append(item);values[key]=value;
  }
  const advisory=document.createElement('div');advisory.className='flight-advisory';
  const hint=document.createElement('div');hint.className='flight-hint';
  instruments.append(title,metrics,advisory,hint);panel.append(instruments);
  const attitude=document.createElement('div');attitude.className='flight-attitude';
  attitude.setAttribute('aria-label','Simulated aircraft heading and attitude');
  const tape=document.createElement('div');tape.className='flight-heading-tape';
  const ticks=Array.from({length:5},()=>{const e=document.createElement('span');tape.append(e);return e;});
  const horizon=document.createElement('div');horizon.className='flight-horizon';
  const disc=document.createElement('div');disc.className='flight-horizon-disc';
  const reticle=document.createElement('div');reticle.className='flight-horizon-reticle';reticle.textContent='— ● —';
  horizon.append(disc,reticle);
  const attitudeText=document.createElement('div');attitudeText.className='flight-attitude-text';
  attitude.append(tape,horizon,attitudeText);panel.append(attitude);
  const buttonRow=document.createElement('div');buttonRow.className='flight-actions';
  buttonRow.style.cssText='display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end';
  const secondary=document.createElement('div');secondary.className='flight-menu-items';secondary.hidden=touch;
  let menuButton=null;
  function closeMenu(){if(touch){secondary.hidden=true;menuButton?.setAttribute('aria-expanded','false');}}
  function button(label,fn,group=buttonRow){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.style.cssText='color:#fff;border:1px solid #728a9c;background:#25455b;border-radius:7px;padding:7px;min-height:34px;cursor:pointer';
    b.addEventListener('click',()=>{notice=fn();if(group===secondary)closeMenu();b.blur();});group.append(b);return b;
  }
  button('🎥 View',()=>cycleView());
  const lineupButton=button('↗ Line up 11',()=>lineUp());
  const exitButton=button('🚶 Exit',()=>exit());
  const switchButton=button('Switch aircraft',()=>{
    if(!models.get(active).s.onGround)return 'Land before switching aircraft.';
    const next=active==='trainer'?'sport':'trainer';
    restoreAircraft();
    launch(next);
    return '';
  },secondary);
  const returnButton=button('Return to Town',()=>exit());
  assistButton=button('Landing assist',()=>{
    if(!active||models.get(active).s.onGround)return 'Take off before using descent assistance.';
    if(landingAssist){setLandingAssist(false);return 'Landing assist cancelled.';}
    resetTouch();setLandingAssist(true);
    return 'Game descent assist: controls power and pitch; steer toward a clear landing area. Manual input cancels.';
  },secondary);
  assistButton.setAttribute('aria-pressed','false');
  if(touch){
    menuButton=button('Flight menu',()=>{
      secondary.hidden=!secondary.hidden;menuButton.setAttribute('aria-expanded',String(!secondary.hidden));return notice;
    });
    menuButton.setAttribute('aria-expanded','false');
  }
  buttonRow.append(secondary);
  switchButton.hidden=returnButton.hidden=true;
  let shortcut=null;
  function launch(id){
    board(id);
    const rig=models.get(id);
    shortcut.parked=rig.s;
    rig.s=initialFlight(id);
    lineUp();
    view=1;
    notice=touch?'Slide power up, then push the stick up at rotation speed':'W throttle · ↑ lift off · V view';
    update(0);
  }
  function restoreAircraft(){
    const rig=models.get(active),s=shortcut.parked;
    rig.s=s;
    rig.root.visible=true;
    flightVisuals(false);
    rig.root.position.set(s.x,s.altitude+1.57,s.z);
    rig.root.rotation.y=-s.heading;
    rig.body.rotation.set(s.pitch,0,-s.bank,'YXZ');
    active=null;
    resetTouch();
  }
  function flyNow(onReturn){
    if(active)return;
    shortcut={onReturn};
    switchButton.hidden=returnButton.hidden=false;
    exitButton.hidden=true;
    launch('trainer');
  }
  panel.append(buttonRow);
  const mobileControls=document.createElement('div');mobileControls.className='flight-legacy';
  mobileControls.style.cssText='display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;margin-top:7px';
  if(touch){
    const analog=document.createElement('div');analog.className='flight-analog';
    const power=document.createElement('label');power.className='flight-power';power.textContent='POWER';
    throttleSlider=document.createElement('input');throttleSlider.type='range';throttleSlider.min='0';throttleSlider.max='100';throttleSlider.step='1';throttleSlider.value='0';throttleSlider.setAttribute('aria-label','Throttle power');
    throttleSlider.addEventListener('input',()=>{if(active){setLandingAssist(false);control.throttle=0;throttleTarget=Number(throttleSlider.value)/100;}});
    power.append(throttleSlider);
    stick=document.createElement('div');stick.className='flight-stick';stick.setAttribute('role','group');stick.setAttribute('aria-label','Flight joystick: drag up to raise nose, left or right to bank');
    knob=document.createElement('span');knob.className='flight-stick-knob';stick.append(knob);
    function moveStick(e){
      if(e.pointerId!==stickPointer)return;
      const r=stick.getBoundingClientRect(),radius=Math.min(r.width,r.height)*0.38;
      let x=(e.clientX-r.left-r.width/2)/radius,y=(r.top+r.height/2-e.clientY)/radius;
      const length=Math.max(1,Math.hypot(x,y));x/=length;y/=length;
      control.roll=Math.abs(x)<0.08?0:x;control.pitch=Math.abs(y)<0.08?0:y;
      knob.style.transform='translate(calc(-50% + '+(x*radius)+'px),calc(-50% + '+(-y*radius)+'px))';
    }
    stick.addEventListener('pointerdown',e=>{if(!active||stickPointer!==null)return;e.preventDefault();setLandingAssist(false);stickPointer=e.pointerId;stick.setPointerCapture?.(e.pointerId);moveStick(e);});
    stick.addEventListener('pointermove',moveStick);
    function releaseStick(e){if(e.pointerId!==stickPointer)return;stickPointer=null;control.roll=control.pitch=0;knob.style.transform='translate(-50%,-50%)';}
    for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,releaseStick);
    analog.append(power,stick);panel.append(analog);
    const mode=button('Hold buttons',()=>{resetTouch();const legacy=mobileControls.hidden;mobileControls.hidden=!legacy;analog.hidden=legacy;mode.textContent=legacy?'Joystick':'Hold buttons';mode.setAttribute('aria-pressed',String(legacy));return '';},secondary);
    mode.setAttribute('aria-pressed','false');
    if(document.fullscreenEnabled&&document.documentElement.requestFullscreen){
      button('Fullscreen',()=>{const promise=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();promise?.catch(()=>{notice='Fullscreen unavailable in this browser.';});return '';},secondary);
    }
    mobileControls.hidden=true;
    window.addEventListener('blur',resetTouch);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)resetTouch();});
    for(const [label,axis,value] of [
      ['Throttle +','throttle',1],['Throttle −','throttle',-1],
      ['◀ Bank','roll',-1],['Bank ▶','roll',1],
      ['↑ Nose','pitch',1],['↓ Nose','pitch',-1]]) {
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.style.cssText='background:#25455b;color:white;border:1px solid #718ca0;border-radius:6px;min-height:42px;padding:7px;touch-action:none;user-select:none';
      const down=e=>{e.preventDefault();setLandingAssist(false);if(axis==='throttle')throttleTarget=null;control[axis]=value;b.setPointerCapture?.(e.pointerId);};
      const up=e=>{e.preventDefault();if(control[axis]===value)control[axis]=0;};
      b.addEventListener('pointerdown',down);
      for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,up);
      mobileControls.append(b);
    }
    panel.append(mobileControls);
  }
  document.body.append(panel);
  function nearest(p=player.pos){
    if(active)return null;
    let best=null,bestD=5.2;
    for(const parked of parking){
      const s=models.get(parked.id).s,d=Math.hypot(p.x-s.x,p.z-s.z);
      if(d<bestD){bestD=d;best=parked.id;}
    }
    return best;
  }
  function board(id=nearest()){
    if(active)return 'Already in an aircraft.';
    const rig=models.get(id);
    if(!rig)return 'Walk to a parked aircraft at Narromine Aerodrome.';
    active=id;view=0;resetTouch();closeMenu();panel.hidden=false;flightVisuals(true);
    input.reset();
    return 'Engine running · '+FLIGHT_TYPES[id].name+'. W/S throttle; A/D steer/bank; ↑/↓ pitch; V cockpit/chase; R line up runway 11. E exits only when stopped.';
  }
  function exit(){
    if(!active)return 'Not piloting an aircraft.';
    if(shortcut){
      restoreAircraft();
      closeMenu();panel.hidden=switchButton.hidden=returnButton.hidden=true;
      exitButton.hidden=false;
      input.reset();
      shortcut.onReturn();
      shortcut=null;
      notice='';
      return '';
    }
    const s=models.get(active).s;
    if(!s.onGround||s.airspeed>2.0)return 'Land and stop the aircraft before leaving the cockpit.';
    const x=s.x+Math.cos(s.heading)*4.3,z=s.z+Math.sin(s.heading)*4.3;
    models.get(active).root.visible=true;flightVisuals(false);
    active=null;resetTouch();closeMenu();panel.hidden=true;input.reset();
    player.place(x,z,-s.heading);
    return 'Exited the aircraft. The aeroplane remains parked where you stopped.';
  }
  function lineUp(){
    if(!active)return 'Board an aircraft first.';
    const s=models.get(active).s;
    if(!s.onGround)return 'Land before using assisted runway line-up.';
    const r=AERODROME.runways[0],end=runwayEnd(r,true),v=runwayVector(r);
    s.x=end.x+v.x*72;s.z=end.z+v.z*72;s.heading=r.headingDeg*Math.PI/180;
    s.throttle=0;s.airspeed=0;s.pitch=0;s.bank=0;s.verticalSpeed=0;
    resetTouch();
    // This is an explicit game assist, not physical taxiing: a player who
    // accelerated off-runway can always recover without a long ground roll.
    return 'Assisted game line-up: runway 11 (speed reset). Hold Throttle +, then hold ↑ Nose above 100 km/h.';
  }
  function cycleView(){view=(view+1)%2;if(active)poseCamera(models.get(active).s);return view===1?'Clear cockpit view.':'Chase camera.';}
  function poseCamera(s){
    const sn=Math.sin(s.heading),cs=Math.cos(s.heading),rig=models.get(active);
    // In first person the simplified external fuselage and glass are not an
    // interior model. Hide ONLY the active aircraft; its physics and parking
    // remain live. Chase view and exit restore the exterior immediately.
    rig.root.visible=view!==1;
    if(view===1){
      rig.body.updateWorldMatrix(true,false);
      camera.position.copy(rig.body.localToWorld(cameraEye.set(0,1.12,-1.35)));
      camera.quaternion.copy(rig.body.getWorldQuaternion(cameraAttitude));
    }else{
      camera.position.set(s.x-sn*19,s.altitude+11.5,s.z+cs*19);
      camera.lookAt(s.x+sn*52,s.altitude+3.2+s.pitch*25,s.z-cs*52);
    }
  }
  function update(dt){
    // Aircraft stay parked and visible when not active.
    if(!active)return false;
    const s=models.get(active).s;
    const keys=input.keys;
    if(keys.has('w')||keys.has('s'))throttleTarget=null;
    const requestedThrottle=throttleTarget===null?control.throttle:Math.max(-1,Math.min(1,(throttleTarget-s.throttle)/Math.max(0.000001,Math.min(dt,0.15)*0.48)));
    const axes={
      throttle:Math.max(-1,Math.min(1,(keys.has('w')?1:0)-(keys.has('s')?1:0)+requestedThrottle)),
      roll:Math.max(-1,Math.min(1,(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+control.roll)),
      pitch:Math.max(-1,Math.min(1,(keys.has('arrowup')?1:0)-(keys.has('arrowdown')?1:0)+control.pitch)),
    };
    if(keys.has('r')&&!lastR){notice=lineUp();}
    lastR=keys.has('r');
    const wasGround=s.onGround;
    if(landingAssist&&(Math.abs(axes.roll)>0.08||Math.abs(axes.pitch)>0.08||Math.abs(axes.throttle)>0.08)){
      setLandingAssist(false);notice='Landing assist cancelled by manual control.';
    }
    if(landingAssist){
      const cfg=FLIGHT_TYPES[s.id];
      const target=s.onGround?0:Math.min(0.85,cfg.stallSpeed*1.42/cfg.maxSpeed);
      axes.throttle=clamp((target-s.throttle)/Math.max(0.000001,Math.min(dt,0.15)*0.48),-1,1);
      axes.pitch=s.onGround?0:s.altitude<5?0.06:-0.34;
      if(s.onGround&&s.airspeed<0.1){setLandingAssist(false);notice='Descent assist complete · aircraft stopped.';}
    }
    advanceFlight(s,axes,dt,isRunway);
    if(throttleTarget!==null&&Math.abs(throttleTarget-s.throttle)<0.0001)throttleTarget=null;
    if(throttleSlider&&throttleTarget===null)throttleSlider.value=String(Math.round(s.throttle*100));
    if(wasGround&&!s.onGround)notice='Airborne! Fly towards Repository Town to the east. Reduce throttle and descend to land.';
    const rig=models.get(active);
    rig.prop.rotation.z+=dt*(s.throttle*36+15);
    rig.body.rotation.set(s.pitch,0,-s.bank,'YXZ');
    rig.root.position.set(s.x,s.altitude+1.57,s.z);
    rig.root.rotation.y=-s.heading;
    player.pos.set(s.x,0,s.z);player.yaw=-s.heading;player.pitch=0;
    input.takeLook();input.takeTaps();
    poseCamera(s);
    if(scene.background?.isColor)skyMaterial.uniforms.baseColour.value.copy(scene.background);
    const bg=skyMaterial.uniforms.baseColour.value;
    flightFill.intensity=0.28*clamp((bg.r+bg.g+bg.b)/1.5,0,1);
    // A moving taxi aircraft can still be relocated to the runway by an
    // explicit user press. Disable only in flight, never trap phone players.
    switchButton.disabled=!s.onGround;
    lineupButton.disabled=!s.onGround;
    const cfg=FLIGHT_TYPES[s.id],heading=((Math.round(s.heading*180/Math.PI)%360)+360)%360;
    assistButton.disabled=s.onGround&&!landingAssist;
    function display(node,text){if(node.textContent!==text)node.textContent=text;}
    display(title,cfg.name+' · YNRM');
    display(values.speed,Math.round(s.airspeed*1.943844)+' kt');
    display(values.alt,Math.round(s.altitude*3.28084)+' ft');
    display(values.heading,String(heading).padStart(3,'0')+'°');
    display(values.power,Math.round(s.throttle*100)+'%');
    display(values.vs,(s.verticalSpeed>0?'+':'')+Math.round(s.verticalSpeed*196.85)+' fpm');
    display(values.phase,s.onGround?'GROUND / TAXI':'AIRBORNE');
    const warning=s.onGround&&!isRunway(s.x,s.z)?'OFF RUNWAY · Line up 11':
      !s.onGround&&s.airspeed<cfg.stallSpeed*1.12?'STALL / LOW SPEED · lower nose, add power':
      !s.onGround&&s.airspeed>=cfg.maxSpeed*0.98?'MAX GAME SPEED · reduce power':
      s.onGround&&s.airspeed>=cfg.takeoffSpeed?'Rotation speed · raise nose':
      landingAssist?'DESCENT ASSIST · not runway autopilot':'';
    display(advisory,warning);advisory.hidden=!warning;
    display(hint,notice);hint.hidden=!notice;
    for(let i=0;i<ticks.length;i++){
      const h=(Math.round(heading/10)*10+(i-2)*10+360)%360;
      display(ticks[i],({0:'N',90:'E',180:'S',270:'W'})[h]||String(h).padStart(3,'0'));
    }
    disc.style.transform='rotate('+(-s.bank)+'rad) translateY('+clamp(s.pitch*55,-24,24)+'px)';
    display(attitudeText,'P '+Math.round(s.pitch*180/Math.PI)+'° · B '+Math.round(s.bank*180/Math.PI)+'°');
    return true;
  }
  let lastR=false;
  function state(){
    const s=active?models.get(active).s:null;
    return {flying:!!active,aircraft:active,view,landingAssist,aircraftExteriorVisible:active?models.get(active).root.visible:null,flightSkyVisible:flightSky.visible,controls:{...control},runways:AERODROME.runways.map(r=>({id:r.id,length:r.length,width:r.width})),
      state:s?{...s}:null,parking:parking.map(p=>({id:p.id,name:p.name,x:models.get(p.id).s.x,z:models.get(p.id).s.z}))};
  }
  return {flyNow,near:nearest,board,exit,lineUp,cycleView,update,state,
    get flying(){return !!active;},get message(){return notice;},clearMessage(){notice='';}};
}
