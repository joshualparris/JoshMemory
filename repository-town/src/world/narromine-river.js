import * as THREE from 'three';
import {WATER,OFFSET} from './narromine-layout.js';
import {nearestRiver,ribbonEdges,boatStep} from './river-geometry.js';
const river=WATER.find(w=>w.kind==='river'&&w.name==='Macquarie River');
const points=river?.pts||[];
export const sampleMacquarie=(x,z)=>nearestRiver(points,x,z);
export const riverCarBlocked=(x,z)=>{const p=sampleMacquarie(x,z);return !!p&&p.depth>.3;};
function rippleTexture(){
 const n=64, data=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=i/n*Math.PI*2,y=j/n*Math.PI*2,k=(j*n+i)*4;
 const a=.21*Math.cos(x*3+y*2)+.12*Math.cos(x*7-y*4),b=.2*Math.cos(y*4-x*2)+.12*Math.cos(x*5+y*7);
 const l=Math.hypot(a,b,1);data[k]=Math.round(127.5*(1+a/l));data[k+1]=Math.round(127.5*(1+b/l));data[k+2]=Math.round(127.5*(1+1/l));data[k+3]=255;}
 const t=new THREE.DataTexture(data,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
}
function ribbon(half,y,material){const edges=ribbonEdges(points,half),positions=[],uv=[],ix=[];let length=0;
 for(let i=0;i<edges.length;i++){if(i)length+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
 for(let side=0;side<2;side++){const [x,z]=edges[i][side];positions.push(x,y,z);uv.push(length/9,side*4);}
 if(i){const k=i*2;ix.push(k-2,k-1,k,k-1,k+1,k);}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,material);m.receiveShadow=true;return m;}
function makeBoat(){const group=new THREE.Group();const metal=new THREE.MeshStandardMaterial({color:0xadb8b9,roughness:.36,metalness:.5}),dark=new THREE.MeshStandardMaterial({color:0x293d38,roughness:.8});
 const shape=new THREE.Shape();shape.moveTo(-.8,1.7);shape.lineTo(.8,1.7);shape.lineTo(1,-.8);shape.lineTo(.48,-1.65);shape.lineTo(0,-2.05);shape.lineTo(-.48,-1.65);shape.lineTo(-1,-.8);shape.closePath();
 const hull=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.28,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.09,bevelThickness:.08}),metal);hull.rotation.x=Math.PI/2;hull.position.y=.28;group.add(hull);
 for(const z of [-.65,.65]){const seat=new THREE.Mesh(new THREE.BoxGeometry(1.5,.11,.35),dark);seat.position.set(0,.48,z);group.add(seat);}
 const motor=new THREE.Mesh(new THREE.BoxGeometry(.38,.62,.45),dark);motor.position.set(0,.42,1.85);group.add(motor);
 group.name='Fictional playable aluminium tinny';return group;}
export function createMacquarieRiver(parent){
 const group=new THREE.Group();group.name='Macquarie River — mapped centreline, interpretive banks';parent.add(group);
 const tex=rippleTexture(),water=new THREE.MeshStandardMaterial({color:0x6c8271,roughness:.32,metalness:.12,normalMap:tex,normalScale:new THREE.Vector2(.8,.8),side:THREE.DoubleSide});
 const bank=new THREE.MeshLambertMaterial({color:0x9b8963,side:THREE.DoubleSide});
 if(points.length>1){group.add(ribbon(22,.008,bank),ribbon(20,.035,water));}
 // Boat placed within the existing mapped river near a mapped unnamed road; not a surveyed ramp.
 const point=points[12]||[OFFSET.x-1140,OFFSET.z-1588.6],road=[OFFSET.x-1178.2,OFFSET.z-1549.8],dx=road[0]-point[0],dz=road[1]-point[1],d=Math.hypot(dx,dz)||1;
 let state={x:point[0]+dx/d*15,z:point[1]+dz/d*15,yaw:0,speed:0},onBoat=false,wet=false;
 const boat=makeBoat();boat.position.set(state.x,.06,state.z);group.add(boat);
 const near=player=>Math.hypot(player.pos.x-state.x,player.pos.z-state.z)<3.2;
 const prompt=player=>onBoat?'Tinny · '+Math.round(Math.abs(state.speed)*3.6)+' km/h · E / hand to disembark when stopped':near(player)?'E / hand — board fictional tinny':wet?'Macquarie River · wading / swimming · modelled current and depth':null;
 function use(player){if(onBoat){if(Math.abs(state.speed)>.4)return 'Stop the boat before disembarking.';onBoat=false;wet=true;player.place(state.x,state.z,player.yaw);return 'Disembarked into the water. Swim to the bank.';}if(!near(player))return null;onBoat=true;state.speed=0;player.seated=null;return 'Tinny: use movement controls to steer and throttle; E / hand to exit when stopped.';}
 function tick(dt,player,input,world,camera){
  if(onBoat){input.takeLook();const m=input.movement();state=boatStep(state,-m.z,m.x,dt,sampleMacquarie);boat.position.set(state.x,.06,state.z);boat.rotation.y=state.yaw;player.pos.set(state.x,0,state.z);player.yaw=state.yaw;player.pitch=0;camera.position.set(state.x+Math.sin(state.yaw)*6,3.1,state.z+Math.cos(state.yaw)*6);camera.lookAt(state.x-Math.sin(state.yaw)*8,.3,state.z-Math.cos(state.yaw)*8);return true;}
  const s=sampleMacquarie(player.pos.x,player.pos.z);
  if(!s||player.y>.25||player.seated){if(wet){wet=false;player.y=0;player.vy=0;player.eye=1.65;player.vel.set(0,0);}return false;}
  wet=true;const look=input.takeLook(),m=input.movement();player.yaw-=look.dx*.0032;player.pitch=THREE.MathUtils.clamp(player.pitch-look.dy*.0032,-1.35,1.35);
  const speed=s.depth>.85?1.15:Math.max(1.15,3.6-s.depth*2.3),sin=Math.sin(player.yaw),cos=Math.cos(player.yaw),length=Math.max(1,Math.hypot(m.x,m.z));
  const x=(m.x*cos+m.z*sin)*speed/length+s.dx*s.current,z=(-m.x*sin+m.z*cos)*speed/length+s.dz*s.current;
  world.move(player.pos,x*dt,z*dt,player.radius,0);player.vel.set(x,z);player.y=0;player.vy=0;input.consume('jump');
  player.eye=1.65;const eye=s.depth>.85?.42:Math.max(.42,1.65-s.depth);
  camera.position.set(player.pos.x,s.surface+eye+Math.sin(performance.now()*.003)*.025,player.pos.z);camera.rotation.set(player.pitch,player.yaw,0,'YXZ');return true;
 }
 return {group,near,use,prompt,tick,animate(t){tex.offset.x=-t*.047;tex.offset.y=t*.012;boat.position.y=.06+Math.sin(t*1.3)*.025;},get active(){return onBoat;},state:()=>({onBoat,wet,boat:{...state},model:'OSM centreline; approximate width/depth/current',sampleCount:points.length})};
}
