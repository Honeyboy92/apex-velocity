'use strict';
// Run from the repository root with node tests/content-test.js
const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const ctx=vm.createContext({});
for(const file of ['parts','gl','world','cars'])vm.runInContext(fs.readFileSync('js/'+file+'.js','utf8'),ctx);
const {CARS,AVParts,buildCar,buildWorld,MAPS,setMap,route,nearest,surfaceKind,railAt,NS}=
 vm.runInContext('({CARS,AVParts,buildCar,buildWorld,MAPS,setMap,route:()=>TRACK,nearest,surfaceKind,railAt,NS})',ctx);
let water=0;
const gl=new Proxy({bufferData(_,data){
  assert(data.length>0 && data.length%30===0);
  for(let j=0;j<data.length;j++){
    assert(Number.isFinite(data[j]));
    if(j%10===9 && data[j]===9)water++;
  }
}}, {get:(o,k)=>o[k]||(()=>{})});
for(const {v,f} of Object.values(AVParts)){
  assert.equal(f.length%3,0);
  assert(f.every(i=>v[i]));
}
for(const car of CARS){
 const model=buildCar(gl,car);
 for(const k of ['body','wheel','stop','reverse','windows','caliper'])assert(model[k].n>0);
}
for(const map of Object.keys(MAPS)){
 setMap(map); water=0;
 const track=route();
 assert(track.len>3000);
 let forks=0,dist=0,shortcuts=0;
 for(let i=0;i<NS;i++){
   const a=track.pts[i],b=track.pts[(i+1)%NS];
   if(!a.branch && b.branch){forks++;dist=0;}
   if(a.branch || b.branch){
     const x=a.x-a.tz*a.branch,z=a.z+a.tx*a.branch;
     assert.equal(nearest(x,z,i).i,i);
     assert.equal(surfaceKind(a.branch,i),'road');
     assert(Math.abs(a.branch)+2<railAt(i,Math.sign(a.branch)));
     dist+=track.step-Math.hypot(x-b.x+b.tz*b.branch,z-b.z-b.tx*b.branch);
     if(!b.branch && dist>1)shortcuts++;
   }
 }
 assert.equal(forks,3);assert(shortcuts>0);
 const world=buildWorld(gl);
 for(const m of [world.city,world.deco]){
   assert.equal(m.ranges.reduce((n,c)=>n+c.count,0),m.n);
   assert(m.ranges.every(c=>c.count%3===0));
 }
 assert.equal(water>0,map!=='desert');
 console.log(map,Math.round(track.len),'m',forks,'branches',shortcuts,'shortcuts',water,'water vertices');
}
console.log(CARS.length,'vehicle mesh sets verified');
