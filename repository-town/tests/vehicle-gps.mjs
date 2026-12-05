import assert from 'node:assert/strict';
import {buildRoadGraph,findRoute,routeProgress} from '../src/world/vehicle-gps.js';
import {CORE_ROADS,SELECTED_PLAN} from '../src/world/masterplan-model.js';
import {STREETS,HIGHWAY,PLACES} from '../src/world/narromine-layout.js';
const street=(name,a,b,oneway)=>({name,region:'town',points:[a,b],oneway});
const g=buildRoadGraph([street('East-West',{x:0,z:0},{x:100,z:0}),street('North-South',{x:50,z:-50},{x:50,z:50})]);
let route=findRoute(g,{x:10,z:0},{x:50,z:40});
assert.equal(route.distance,80);assert.equal(routeProgress(route,{x:20,z:0}).instruction,'Turn right');
assert.equal(routeProgress(findRoute(g,{x:10,z:0},{x:50,z:-40}),{x:20,z:0}).instruction,'Turn left');
assert.equal(findRoute(g,{x:10,z:0},{x:20,z:0}).distance,10);
assert.equal(findRoute(g,{x:10,z:0},{x:999,z:999}),null);
assert.equal(routeProgress(route,{x:50,z:40}).remaining,0);
assert(routeProgress(route,{x:20,z:90}).offRoute>25);
const directed=buildRoadGraph([street('one way',{x:0,z:0},{x:100,z:0},1)]);
assert.equal(findRoute(directed,{x:70,z:0},{x:20,z:0}),null);
assert(Math.abs(findRoute(directed,{x:20,z:0},{x:70,z:0}).distance-50)<1e-8);
const full=buildRoadGraph([
 ...[...CORE_ROADS,...SELECTED_PLAN.roads].map(r=>({name:r.id,region:'town',points:[r.a,r.b],speed:r.speed})),
 {name:HIGHWAY.name,region:'highway',points:[{x:HIGHWAY.x0,z:HIGHWAY.z},{x:HIGHWAY.x1,z:HIGHWAY.z}],speed:HIGHWAY.speed},
 ...STREETS.map(r=>({name:r.name,region:'narromine',points:r.pts.map(([x,z])=>({x,z}))}))
]);
for(const name of ['Coles','Narromine Post Office','Royal Hotel']){
 const place=PLACES.find(p=>p.name===name);assert(place,name);
 const outbound=findRoute(full,{x:0,z:-7},place);assert(outbound,name+' outbound');assert(outbound.legs.some(l=>l.name.includes('Mitchell Highway')),name+' highway');
 const inbound=findRoute(full,outbound.roadEnd,{x:0,z:-7});assert(inbound,name+' inbound');
 assert(outbound.distance>2500);assert(outbound.distance<10000);
}
console.log('GPS graph, turns, off-route detection, directionality and cross-world destinations PASS');
