// Shared centreline GPS for the fictional town and mapped Narromine. No provider requests.
export function buildRoadGraph(roads){
 const segments=[];for(const road of roads)for(let i=1;i<road.points.length;i++){
  const a=road.points[i-1],c=road.points[i];if(Math.hypot(c.x-a.x,c.z-a.z)<.01)continue;
  segments.push({a,b:c,name:road.name||'Unnamed road',region:road.region,oneway:road.oneway,speed:road.speed||null,ts:[0,1]});
 }
 const cross=(x,z,u,v)=>x*v-z*u,project=(p,s)=>Math.max(0,Math.min(1,((p.x-s.a.x)*(s.b.x-s.a.x)+(p.z-s.a.z)*(s.b.z-s.a.z))/((s.b.x-s.a.x)**2+(s.b.z-s.a.z)**2)));
 const at=(s,t)=>({x:s.a.x+(s.b.x-s.a.x)*t,z:s.a.z+(s.b.z-s.a.z)*t});
 for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
  const s=segments[i],t=segments[j];if(s.region==='narromine'&&t.region==='narromine')continue;
  if(Math.max(s.a.x,s.b.x)+.01<Math.min(t.a.x,t.b.x)||Math.max(t.a.x,t.b.x)+.01<Math.min(s.a.x,s.b.x)||Math.max(s.a.z,s.b.z)+.01<Math.min(t.a.z,t.b.z)||Math.max(t.a.z,t.b.z)+.01<Math.min(s.a.z,s.b.z))continue;
  const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,ex=t.b.x-t.a.x,ez=t.b.z-t.a.z,det=cross(dx,dz,ex,ez),qx=t.a.x-s.a.x,qz=t.a.z-s.a.z;
  if(Math.abs(det)>1e-8){const u=cross(qx,qz,ex,ez)/det,v=cross(qx,qz,dx,dz)/det;if(u>=0&&u<=1&&v>=0&&v<=1){s.ts.push(u);t.ts.push(v);}}
  else if(Math.abs(cross(qx,qz,dx,dz))<.01){for(const p of [t.a,t.b]){const u=project(p,s),q=at(s,u);if(Math.hypot(q.x-p.x,q.z-p.z)<.01)s.ts.push(u);}for(const p of [s.a,s.b]){const v=project(p,t),q=at(t,v);if(Math.hypot(q.x-p.x,q.z-p.z)<.01)t.ts.push(v);}}
 }
 const nodes=new Map(),edges=[];const key=p=>`${Math.round(p.x*10)},${Math.round(p.z*10)}`;
 for(const s of segments){const ts=[...new Set(s.ts)].sort((a,b)=>a-b);for(let i=1;i<ts.length;i++){const a=at(s,ts[i-1]),b=at(s,ts[i]),u=key(a),v=key(b);if(u===v)continue;
  if(!nodes.has(u))nodes.set(u,{...a,links:[]});if(!nodes.has(v))nodes.set(v,{...b,links:[]});const length=Math.hypot(a.x-b.x,a.z-b.z),e={u,v,a,b,length,name:s.name,speed:s.speed,oneway:s.oneway};edges.push(e);
  if(s.oneway!==-1)nodes.get(u).links.push({to:v,e});if(s.oneway!==1)nodes.get(v).links.push({to:u,e});
 }}
 return {nodes,edges};
}

export function snapRoad(graph,p){
 let best=null;for(const e of graph.edges){const dx=e.b.x-e.a.x,dz=e.b.z-e.a.z,t=Math.max(0,Math.min(1,((p.x-e.a.x)*dx+(p.z-e.a.z)*dz)/(e.length**2))),x=e.a.x+t*dx,z=e.a.z+t*dz,d=Math.hypot(p.x-x,p.z-z);if(!best||d<best.distance)best={e,t,x,z,distance:d};}return best;
}

export function findRoute(graph,start,destination){
 const s=snapRoad(graph,start),g=snapRoad(graph,destination);if(!s||!g||s.distance>40||g.distance>150)return null;
 const links=new Map(),add=(from,to,e,length)=>{if(!links.has(from))links.set(from,[]);links.get(from).push({to,e,length});};
 if(s.e.oneway!==-1)add('@start',s.e.v,s.e,(1-s.t)*s.e.length);if(s.e.oneway!==1)add('@start',s.e.u,s.e,s.t*s.e.length);
 if(g.e.oneway!==-1)add(g.e.u,'@goal',g.e,g.t*g.e.length);if(g.e.oneway!==1)add(g.e.v,'@goal',g.e,(1-g.t)*g.e.length);
 if(s.e===g.e&&((g.t>=s.t&&s.e.oneway!==-1)||(g.t<=s.t&&s.e.oneway!==1)))add('@start','@goal',s.e,Math.abs(g.t-s.t)*s.e.length);
 const ds=new Map([['@start',0]]),prev=new Map(),open=new Set(['@start']);
 while(open.size){let id=null;for(const x of open)if(id===null||ds.get(x)<ds.get(id))id=x;open.delete(id);if(id==='@goal')break;
  const outgoing=[...(graph.nodes.get(id)?.links||[]).map(x=>({...x,length:x.e.length})),...(links.get(id)||[])];
  for(const x of outgoing){const nd=ds.get(id)+x.length;if(nd<(ds.get(x.to)??Infinity)){ds.set(x.to,nd);prev.set(x.to,{id,e:x.e,length:x.length});open.add(x.to);}}
 }
 if(!prev.has('@goal'))return null;const legs=[];let id='@goal';const point=id=>id==='@start'?s:id==='@goal'?g:graph.nodes.get(id);
 while(id!=='@start'){const p=prev.get(id),a=point(p.id),b=point(id);if(p.length>.01)legs.unshift({a:{x:a.x,z:a.z},b:{x:b.x,z:b.z},length:p.length,name:p.e.name,speed:p.e.speed});id=p.id;}
 return {legs,distance:ds.get('@goal'),destination,roadEnd:{x:g.x,z:g.z},destinationOffset:g.distance};
}

export function routeProgress(route,p){
 if(!route.legs.length)return {remaining:0,offRoute:Math.hypot(p.x-route.roadEnd.x,p.z-route.roadEnd.z),instruction:'Arrive',distanceToTurn:0,index:0,road:''};
 let best=null,offset=0;for(let i=0;i<route.legs.length;i++){const l=route.legs[i],dx=l.b.x-l.a.x,dz=l.b.z-l.a.z,t=Math.max(0,Math.min(1,((p.x-l.a.x)*dx+(p.z-l.a.z)*dz)/(l.length**2))),d=Math.hypot(p.x-l.a.x-t*dx,p.z-l.a.z-t*dz);if(!best||d<best.offRoute)best={index:i,offRoute:d,along:offset+t*l.length,within:t*l.length};offset+=l.length;}
 const remaining=Math.max(0,route.distance-best.along);let distanceToTurn=route.legs[best.index].length-best.within,instruction='Arrive',road='',turnIndex=route.legs.length;
 for(let i=best.index;i<route.legs.length-1;i++){const a=route.legs[i],b=route.legs[i+1],ux=a.b.x-a.a.x,uz=a.b.z-a.a.z,vx=b.b.x-b.a.x,vz=b.b.z-b.a.z,angle=Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz)*180/Math.PI;
  if(Math.abs(angle)>35){instruction=Math.abs(angle)>150?'Turn around':angle>0?'Turn right':'Turn left';road=b.name;turnIndex=i+1;break;}distanceToTurn+=b.length;}
 return {...best,remaining,distanceToTurn,instruction,road,turnIndex};
}
