// Lightweight deterministic cloud reconstruction, not observed individual clouds.
// Uses the current camera's finite sky range and the existing scene/sky visibility.
import { replayWindVector } from './dubboiot-replay.js';
export function createReplayClouds(THREE, scene){
  const group=new THREE.Group();group.visible=false;scene.add(group);
  const size=64,rgba=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(x-31.5)/31.5,dy=(y-31.5)/31.5;
    const r=Math.sqrt(dx*dx+dy*dy*1.6),noise=.12*Math.sin(x*.43)*Math.sin(y*.39);
    const k=(y*size+x)*4;rgba[k]=rgba[k+1]=rgba[k+2]=255;
    rgba[k+3]=Math.round(255*Math.max(0,Math.min(1,(1-r+noise)*1.9)));
  }
  const texture=new THREE.DataTexture(rgba,size,size,THREE.RGBAFormat);
  texture.needsUpdate=true;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearFilter;
  const sprites=[];
  for(let layer=0;layer<3;layer++)for(let i=0;i<8;i++){
    const material=new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,fog:false,opacity:0});
    const sprite=new THREE.Sprite(material);sprite.scale.set(50+layer*9,18+layer*5,1);
    group.add(sprite);sprites.push({sprite,layer,i});
  }
  const mod=(v,n)=>((v%n)+n)%n;
  function update(sample,camera,daylight,visible){
    group.visible=!!sample&&visible;
    if(!group.visible)return;
    const covers=[sample.lowCloudPct,sample.midCloudPct,sample.highCloudPct];
    const wind=replayWindVector(sample),seconds=(sample.at-Date.UTC(2026,9,25,13))/1000;
    const tint=.28+.72*daylight;
    for(const {sprite,layer,i} of sprites){
      // Anchored to deterministic world-space cells; camera recentering only
      // selects nearby periodic cells. Not a meteorological cloud location.
      const x=mod(i*71+layer*31+wind.x*seconds*.08-camera.position.x+100,200)-100;
      const z=mod(i*97+layer*57+wind.z*seconds*.08-camera.position.z+100,200)-100;
      sprite.position.set(camera.position.x+x,camera.position.y+68+layer*19,camera.position.z+z);
      sprite.material.color.setRGB(tint,tint,tint);
      sprite.material.opacity=Math.min(.78,covers[layer]/100*.85);
      sprite.visible=sprite.material.opacity>.015;
    }
  }
  return {group,update};
}
