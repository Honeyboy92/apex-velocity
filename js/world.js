'use strict';
const WEATHER = {
  sunset:{label:'Clear Sunset',sunDir:[.6,.32,.5],sunCol:[1.15,.66,.38],sky:[.46,.40,.55],ground:[.20,.16,.17],fog:[.80,.52,.42],lamp:[.5,.35,.2],fogD:.0024,wet:0,dim:.8,rain:0},
  rain:{label:'Midnight Neon Rain',sunDir:[-.3,.8,.2],sunCol:[.20,.26,.42],sky:[.24,.28,.44],ground:[.10,.08,.15],fog:[.055,.065,.12],lamp:[.9,.35,.8],fogD:.0046,wet:1,dim:.55,rain:1},
  dusk:{label:'Overcast Dusk',sunDir:[.2,.9,.3],sunCol:[.36,.38,.42],sky:[.55,.59,.66],ground:[.22,.22,.24],fog:[.46,.50,.56],lamp:[.3,.3,.35],fogD:.0042,wet:.55,dim:.72,rain:.45}
};
WEATHER.cycle={...WEATHER.sunset,label:'Dynamic • dawn to night'};
const day={...WEATHER.sunset,sunDir:[.24,.92,.28],sunCol:[1,.94,.84],sky:[.39,.61,.92],fog:[.64,.76,.87],ground:[.26,.24,.22]};
const weatherKeys=[WEATHER.sunset,day,WEATHER.dusk,WEATHER.rain,WEATHER.sunset];
// Race time is deterministic across frame rates. Update colour vectors at 10 Hz.
function climate(r){
  const tick=Math.floor(r.t*10),key=Save.d.weather;
  if(r.air?.tick===tick&&r.air.key===key)return r.air;
  const t=tick/10,phase=t%240/60,i=Math.floor(phase),u=phase-i,f=u*u*(3-2*u);
  const a=key==='cycle'?weatherKeys[i]:WEATHER[key]||day,b=key==='cycle'?weatherKeys[i+1]:a;
  const env={tick,key,clock:t,relief:r.mode==='lab'?0:TRACK.relief};
  for(const k of ['sunDir','sunCol','sky','ground','fog','lamp'])env[k]=a[k].map((x,j)=>lerp(x,b[k][j],f));
  for(const k of ['rain','wet','dim','fogD'])env[k]=lerp(a[k],b[k],f);
  if(key==='cycle')env.sunDir[0]=-.88*Math.cos(phase*Math.PI/2);
  const gust=.65+.29*Math.sin(t*.51)+.18*Math.cos(t*.19),angle=t*.056+.6;
  env.wind=[gust*Math.cos(angle),gust*Math.sin(angle)];
  env.rain*=.78+.22*Math.cos(t*.083);
  env.wet*=.86+.14*Math.cos(t*.083-.38);
  env.fogD*=1+.18*env.rain;
  return r.air=env;
}
function wetRoad(r){
  if(inTunnel(r))return 0;
  const p=r.player,patch=Math.sin(p.x*.37+p.z*.14)*Math.cos(p.z*.27);
  return climate(r).wet*(.79+.21*clamp((patch-.31)*3,0,1));
}
const HALF=10, NS=1800;
const RUNOFF=6.5, BAR_LAT=HALF+RUNOFF;        // run-off strip width and the lateral position of the guard rail face
const MAPS={
  city:{label:'Neon City',ground:[.09,.095,.1],side:[.25,.26,.28],runoff:{kind:'grass',a:[.06,.14,.07],b:[.05,.115,.06]},
    cp:[[0,-260],[0,40],[0,230],[60,330],[190,350],[300,290],[330,170],[250,90],[240,-20],[330,-120],[350,-250],[270,-340],[120,-370],[40,-340]]},
  desert:{label:'Desert Canyon',ground:[.52,.34,.18],side:[.45,.31,.19],runoff:{kind:'dirt',a:[.66,.50,.30],b:[.60,.45,.26]},
    cp:[[0,-300],[0,0],[0,250],[90,400],[260,430],[420,330],[380,180],[470,40],[480,-160],[380,-300],[240,-270],[150,-390],[50,-390]]},
  snow:{label:'Snow Forest',ground:[.74,.78,.84],side:[.62,.66,.72],runoff:{kind:'snow',a:[.90,.94,.98],b:[.84,.89,.95]},
    cp:[[0,-200],[0,50],[-20,200],[60,290],[180,260],[230,150],[340,130],[420,220],[520,170],[510,0],[400,-60],[390,-180],[300,-280],[160,-240],[70,-310]]}
};
let MAP, TRACK, PADS, RAMPS;
function makeTrack(cp){
  const raw=[];
  for(let i=0;i<cp.length;i++){const p=k=>cp[(i+k+cp.length)%cp.length];
    const [a,b,c,d]=[p(-1),p(0),p(1),p(2)];
    for(let j=0;j<60;j++){const t=j/60,t2=t*t,t3=t2*t;
      raw.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(3*b[k]-a[k]-3*c[k]+d[k])*t3)));}}
  // resample to even spacing
  const acc=[0];for(let i=1;i<=raw.length;i++){const a=raw[i-1],b=raw[i%raw.length];acc.push(acc[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]));}
  const len=acc[raw.length],pts=[];let j=0;
  for(let i=0;i<NS;i++){const d=i/NS*len;while(acc[j+1]<d)j++;const t=(d-acc[j])/(acc[j+1]-acc[j]||1),a=raw[j],b=raw[(j+1)%raw.length];
    pts.push({x:lerp(a[0],b[0],t),z:lerp(a[1],b[1],t)});}
  for(let i=0;i<NS;i++){const a=pts[(i+NS-2)%NS],b=pts[(i+2)%NS],l=Math.hypot(b.x-a.x,b.z-a.z);pts[i].tx=(b.x-a.x)/l;pts[i].tz=(b.z-a.z)/l;pts[i].h=Math.atan2(pts[i].tx,pts[i].tz);}
  for(let i=0;i<NS;i++){let d=pts[(i+14)%NS].h-pts[i].h;d=Math.atan2(Math.sin(d),Math.cos(d));pts[i].curve=d;}
  return {pts,len,step:len/NS};
}
function setMap(id){
  MAP=MAPS[id]||MAPS.city;const scale=MAP===MAPS.city?1.6:1.75;
  TRACK=makeTrack(MAP.cp.map(([x,z])=>[scale*x,scale*z]));
  TRACK.tunnel=MAP===MAPS.city?690:MAP===MAPS.snow?1210:580;
  TRACK.relief=MAP===MAPS.snow?19:MAP===MAPS.desert?12:5;
  // Offset routes retain the main spline's distance coordinate for laps and networking.
  for(let i=0;i<NS;i++){
    const p=TRACK.pts[i];
    p.branch=0;
    for(const [centre,span,side] of [[.265,.065,-1],[.575,.058,1],[.855,.06,-1]]){
      const t=(i/NS-centre)/span;
      if(Math.abs(t)<1)p.branch=side*26*Math.cos(t*Math.PI/2)**2;
    }
  }
  PADS=[.07,.30,.52,.71,.90].map((f,i)=>({d:f*TRACK.len,lat:[-4,4,0,-5,3][i]}));
  RAMPS=[.135,.455,.80].map((f,i)=>({d:f*TRACK.len,lat:[0,3,-3][i]}));
}
setMap('city');
// which surface is under the car? the road itself, or the map's run-off material next to it
const terrainY=(z,amplitude=TRACK.relief)=>amplitude*(1-Math.cos(z*.006));
function railAt(i,k){return BAR_LAT+Math.max(0,k*TRACK.pts[wrapI(i)].branch-8);}
function onBranch(i,lat){
  const b=TRACK.pts[wrapI(i)].branch;
  return b!==0 && Math.abs(lat-b)<5.5;
}
const surfaceKind=(lat,i=0)=>Math.abs(lat)<=HALF||onBranch(i,lat)?'road':MAP.runoff.kind;
const wrapI=i=>((Math.round(i)%NS)+NS)%NS;
function trackAt(dist,lat=0){
  const f=((dist%TRACK.len)+TRACK.len)%TRACK.len/TRACK.step,i=Math.floor(f)%NS,a=TRACK.pts[i],b=TRACK.pts[(i+1)%NS],t=f-Math.floor(f);
  let dh=b.h-a.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));
  return {x:lerp(a.x,b.x,t)-a.tz*lat,z:lerp(a.z,b.z,t)+a.tx*lat,h:a.h+dh*t};
}
function nearest(x,z,hint,range=30){
  let best=hint,bd=1e18;
  for(let k=-range;k<=range;k++){const i=wrapI(hint+k),p=TRACK.pts[i],d=(x-p.x)**2+(z-p.z)**2;if(d<bd){bd=d;best=i;}}
  const p=TRACK.pts[best];
  return {i:best,lat:-(x-p.x)*p.tz+(z-p.z)*p.tx,along:(x-p.x)*p.tx+(z-p.z)*p.tz};
}
function makeCoins(){
  const out=[];
  for(let k=0;k<16;k++){const d=(k+.5)/16*TRACK.len,lat=[-6,-2,2,6][(k*3)%4];for(let j=0;j<3;j++)out.push({d:d+j*7,lat,y:1.1});}
  for(const r of RAMPS)for(let j=1;j<=5;j++)out.push({d:r.d+j*24,lat:r.lat,y:6});
  return out.map(c=>{const p=trackAt(c.d,c.lat);return {x:p.x,y:c.y,z:p.z,gone:false};});
}

// rocks and mesas for the desert, pine trees for the snow map
function scenery(m,P,rnd){
  const clear=(x,z,r)=>TRACK.pts.every((p,i)=>i%4||(p.x-x)**2+(p.z-z)**2>(r+Math.abs(p.branch))**2);
  const cone=(x,z,r0,r1,y0,y1,col,n=7)=>{for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,p=(t,r,y)=>[x+Math.cos(t)*r,y,z+Math.sin(t)*r];
    m.quad(p(a,r0,y0),p(b,r0,y0),p(b,r1,y1),p(a,r1,y1),col,0);if(r1>0)m.tri([x,y1,z],p(a,r1,y1),p(b,r1,y1),col,0);}};
  const snow=MAP===MAPS.snow;
  for(let i=0;i<NS;i+=snow?4:11)for(const k of [-1,1]){
    const off=BAR_LAT+3+rnd()*(snow?30:45),[x,,z]=P(i,k*off,0);
    if(snow){if(Math.abs(z)<96&&Math.abs(x-32)<192)continue;if(!clear(x,z,BAR_LAT+2))continue;const h=6+rnd()*9;cone(x,z,.3,.17,-.75,h*.84,[.22,.15,.1],5);
      for(let t=0;t<5;t++)for(let j=0;j<7;j++){
        const a=j*.898+t*2.4,r=h*(.25-t*.034),y=h*(.22+t*.145);
        const tip=(angle,d,u)=>[x+Math.cos(angle)*d,y+u,z+Math.sin(angle)*d];
        const l=tip(a-.48,r,.06),b=tip(a,r*1.22,-.23),q=tip(a+.48,r,.06),c=tip(a,0,h*.235);
        m.tri(tip(a,0,0),b,q,[.08,.19,.13],8);
        m.tri(tip(a-.13,.08,.08),tip(a+.13,.08,.08),b,[.24,.16,.09]);
        m.quad(l,b,q,c,t>2||j%3?[.85,.92,.98]:[.08,.28,.19],8);
      }}
    else{const r=1+rnd()*(rnd()<.18?14:3.5);if(!clear(x,z,BAR_LAT+2+r))continue;const h=r*(.6+rnd()*1.3);
      cone(x,z,r,r*.7,-.9,h*.55,[.55,.29,.15]);cone(x,z,r*.7,r*(.3+rnd()*.25),h*.55,h,[.68,.40,.2]);}
  }
}
// The river and lake are cut out of the terrain grid. The road remains a
// continuous bridge deck. Water uses a horizontal plane, never the hill shader.
function landscape(ground,city,deco,P,rnd){
  const snow=MAP===MAPS.snow, desert=MAP===MAPS.desert, urban=MAP===MAPS.city;
  const rock=snow?[.52,.6,.68]:desert?[.58,.32,.16]:[.19,.22,.26];
  const wet=(x,z)=>!desert && Math.abs(z)<(snow?96:48) && (!snow || Math.abs(x-32)<192);
  for(let z=-1536;z<1536;z+=24)for(let x=-960;x<1920;x+=96){
    const lake=wet(x+48,z+12), y=lake?-1.8:-.56;
    const tile=(a,b)=>[a,y,b];
    ground.quad(tile(x,z),tile(x+96,z),tile(x+96,z+24),tile(x,z+24),
      lake?(snow?[.21,.47,.59]:[.018,.094,.14]):MAP.ground,lake?9:0);
    if(lake)for(const [dx,dz] of [[0,24],[0,-24],[96,0],[-96,0]]){
      if(wet(x+48+dx,z+12+dz))continue;
      const a=x+Math.max(0,dx),b=z+Math.max(0,dz);
      const c=a+(dx?0:96),d=b+(dz?0:24);
      ground.quad([a,-.5,b],[c,-.5,d],[c,-36,d],[a,-36,b],rock);
    }
  }
  const piers=[.24,.27,.32];
  for(let i=0;i<NS;i+=4){
    const p=TRACK.pts[i],h=p.h;
    if(wet(p.x,p.z)){
      if(i%12===0)for(const k of [-1,1])city.box(...P(i,k*8,-12),2.2,23.8,2.6,piers,0,h);
      for(const k of [-1,1]){
        const edge=j=>k*railAt(j,k);
        city.quad(P(i,edge(i),0),P(i+4,edge(i+4),0),P(i+4,edge(i+4),-1.4),P(i,edge(i),-1.4),piers);
      }
      continue;
    }
    for(const k of [-1,1]){
      const width=railAt(i,k);
      const [x,,z]=P(i,k*(width+2+rnd()*3),0);
      if(!urban && i%12===0){
        const r=15+rnd()*22, height=r*(snow?1.2+rnd()*1.6:.25+rnd()*.43);
        const [cx,,cz]=P(i,k*(r+56+rnd()*48),0);
        if(!wet(cx,cz)&&TRACK.pts.every((q,j)=>j%6||Math.hypot(cx-q.x,cz-q.z)>r+37)){
          const phase=rnd()*6.28;
          const point=(j,t)=>{
            const a=j*Math.PI/6+phase;
            const ridge=1+.13*Math.sin(3*a+2*t)+.08*Math.cos(5*a+t);
            const radius=r*(1-t*t)*ridge;
            const y=desert?Math.sin(t*1.57):t*(.86+(1-t)*(.41*Math.cos(a*2)+.3*Math.sin(a*5+t)));
            return [cx+radius*Math.cos(a)+t*r*.23,-1+height*y,cz+radius*Math.sin(a)];
          };
          for(let a=0;a<12;a++)for(let b=0;b<4;b++){
            const u=b/4,v=u+.25;
            city.quad(point(a,u),point(a+1,u),point(a+1,v),point(a,v),snow&&b>1?[.87,.92,1]:rock,10);
          }
        }
      }
      for(let j=0;j<6;j++){
        const s=.28+rnd()*.49,xx=x+rnd()*1.2,zz=z+rnd()*1.2;
        deco.tri([xx,-.57,zz],[xx+.13,-.57,zz+.08],[xx+.12,s-.48,zz+.14],
          desert?[.69,.55,.26]:snow?[.31,.44,.39]:[.22,.43,.12],8);
      }
      if(i%64===0){
        deco.box(...P(i,k*(width+.55),1.2),.1,2.4,.1,piers,5,h);
        deco.box(...P(i,k*(width+.55),2.35),1.6,1,.12,[.045,.065,.085],0,h);
        const side=p.curve<0?1:-1;
        const sign=(a,y)=>[x0-Math.cos(h)*a-Math.sin(h)*.09,y,z0+Math.sin(h)*a-Math.cos(h)*.09];
        const [x0,,z0]=P(i,k*(width+.55),0);
        for(const s of [-1,1])deco.quad(sign(side*.2,2.34),sign(side*.47,2.34),
          sign(0,2.34+s*.38),sign(-side*.27,2.34+s*.38),[1,.67,.12],2);
      }
    }
  }
  // Open-ended gallery built along the spline, with ribs and ceiling strips.
  const start=TRACK.tunnel;
  for(let i=start;i<start+64;i+=2){
    const j=i+2, edge=(q,k,y)=>P(q,k*(railAt(q,k)+1),y);
    city.quad(edge(i,-1,10),edge(i,1,10),edge(j,1,10),edge(j,-1,10),rock);
    for(const k of [-1,1]){
      city.quad(edge(i,k,-.6),edge(i,k,10),edge(j,k,10),edge(j,k,-.6),rock);
      if((i-start)%6===0)deco.box(...P(i,6*k,9.8),.24,.14,5,[1,.81,.47],2,TRACK.pts[i].h);
      if((i-start)%8===0)city.box(...P(i,k*(railAt(i,k)+.65),5),.6,10,.62,piers,5,TRACK.pts[i].h);
    }
  }
  if(urban)for(let i=0;i<8;i++)for(const k of [-1,1]){
    const q=94+i*9,h=TRACK.pts[q].h,cs=Math.cos(h),sn=Math.sin(h);
    const [x,,z]=P(q,k*20,0);
    city.part('frame',(u,v,w)=>[x+cs*u*2+sn*v,10+w*5,z-sn*u*2+cs*v],piers,5);
    deco.box(x,19,z,6,.21,.65,k<0?[.17,.93,1]:[1,.22,.47],2,h);
  }
}
function buildWorld(gl){
  const road=new Mesh(),city=new Mesh(),pads=new Mesh(),deco=new Mesh();
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const P=(i,lat,y)=>{const p=TRACK.pts[wrapI(i)];return [p.x-p.tz*lat,y,p.z+p.tx*lat];};
  const strip=(m,i,j,a,b,y,col,mat)=>m.quad(P(i,a,y),P(i,b,y),P(j,b,y),P(j,a,y),col,mat);
  for(let i=0;i<NS;i+=2){const j=i+2;
    strip(road,i,j,-HALF,HALF,0,MAP===MAPS.snow?[.31,.34,.39]:[.075,.078,.088],4);
    for(const k of [-1,1]){
      strip(deco,i,j,k*.14,k*.3,.012,[.85,.6,.08],13);
      strip(deco,i,j,k*(HALF-.55),k*(HALF-.35),.012,[.75,.76,.78],13);
      if(i%8<4) strip(deco,i,j,k*4.9,k*5.08,.012,[.62,.63,.66],0);
      // red/white kerb, then the run-off strip (mown stripes so speed is readable), then the guard rail
      strip(deco,i,j,k*HALF,k*(HALF+.9),.013,i%8<4?[.8,.1,.1]:[.88,.88,.9],0);
      strip(deco,i,j,k*(HALF+.9),k*BAR_LAT,.006,i%12<6?MAP.runoff.a:MAP.runoff.b,0);
      const rail=railAt(i,k),end=railAt(j,k),rl=k*(rail+.05),rl2=k*(end+.05);
      if(rail>BAR_LAT || end>BAR_LAT)
        deco.quad(P(i,k*BAR_LAT,.006),P(j,k*BAR_LAT,.006),P(j,k*end,.006),P(i,k*rail,.006),MAP.runoff.a);
      const u=TRACK.pts[i].branch,v=TRACK.pts[j%NS].branch;
      if(k*u>4||k*v>4){
        const lane=(a,b,y,col,mat)=>deco.quad(P(i,u+a,y),P(i,u+b,y),P(j,v+b,y),P(j,v+a,y),col,mat);
        lane(-5.5,5.5,.033,[.107,.115,.13],4);
        for(const s of [-1,1])lane(5*s,5.18*s,.047,[.18,.83,.94],2);
      }
      deco.quad(P(i,rl,.34),P(j,rl2,.34),P(j,rl2,.72),P(i,rl,.72),[.62,.64,.68],5);              // rail face
      deco.quad(P(i,rl,.72),P(j,rl2,.72),P(j,k*(end+.22),.72),P(i,k*(rail+.22),.72),[.45,.47,.5],5);
      deco.quad(P(i,rl,.74),P(j,rl2,.74),P(j,rl2,.82),P(i,rl,.82),k<0?[1,.15,.55]:[.1,.85,1],2);                         // neon strip, as on the old kerb
      if(i%6===0){const [px,,pz]=P(i,k*(rail+.2),0);deco.box(px,.4,pz,.12,.8,.12,[.22,.23,.26],0,TRACK.pts[i].h);}
      if(i%24===0)deco.box(...P(i,k*(rail-.02),.55),.05,.1,.5,[1,.55,.1],2,TRACK.pts[i].h);          // reflectors
    }
  }
  const urban=MAP===MAPS.city;
  if(urban){
  const clear=(x,z,r)=>TRACK.pts.every((p,i)=>i%4||(p.x-x)**2+(p.z-z)**2>(r+Math.abs(p.branch))**2);
  const tones=[[.22,.21,.24],[.30,.27,.25],[.16,.19,.24],[.26,.25,.27],[.12,.12,.15]];
  const placed=[];
  for(let i=0;i<NS;i+=14)for(const k of [-1,1])for(const ring of [0,1]){
    const w=12+rnd()*12,hgt=ring?30+rnd()*60:10+rnd()*30,off=HALF+16+ring*30+rnd()*8,[x,,z]=P(i,k*off,0),rad=w*.75;
    if(Math.abs(z)<48+rad||!clear(x,z,HALF+4+rad)||placed.some(b=>(b[0]-x)**2+(b[1]-z)**2<(b[2]+rad)**2*.75))continue;
    placed.push([x,z,rad]);const ry=TRACK.pts[i].h,c=tones[(rnd()*tones.length)|0];
    city.box(x,hgt/2-.4,z,w,hgt+1,w,c,7,ry);
    city.box(x,hgt+1.9,z,w*.44,3,w*.6,[.17,.2,.24],5,ry);
    for(let j=1;j<hgt/8;j++)city.box(x,j*8,z,w+.28,.28,w+.28,c,5,ry);city.box(x,hgt+.4,z,w*1.04,.8,w*1.04,c,0,ry);
    if(rnd()<.45){const nc=[[1,.2,.6],[.15,.9,1],[1,.7,.15],[.55,.4,1]][(rnd()*4)|0],[sx,,sz]=P(i,k*(off-w/2-.3),0);
      deco.box(sx,5+rnd()*5,sz,.25,1.2+rnd()*2,w*.55,nc,2,ry);}
  }
  } else scenery(city,P,rnd);
  if(urban) for(let i=6;i<NS;i+=22){const k=(i/22)%2<1?-1:1,h=TRACK.pts[i].h;
    if(railAt(i,k)>BAR_LAT)continue;
    const [x,,z]=P(i,k*(BAR_LAT+1.4),0),[ax,,az]=P(i,k*(HALF-.8),0),armL=BAR_LAT+1.4-(HALF-.8);
    deco.box(x,3.8,z,.22,7.6,.22,[.2,.21,.24],5);deco.box((x+ax)/2,7.6,(z+az)/2,armL,.14,.14,[.2,.21,.24],5,h);
    deco.box(ax,7.5,az,.8,.18,.5,[1,.86,.6],2,h);
  }
  if(urban) for(let i=17;i<NS;i+=31){const k=(i%2)?1:-1,[x,,z]=P(i,k*(BAR_LAT+2.6),0),h=5+rnd()*3;
    if(railAt(i,k)>BAR_LAT||Math.abs(z)<48)continue;
    for(let s=0;s<5;s++)deco.box(x+s*.12,h*(s+.5)/5,z,.45-s*.04,h/5,.45-s*.04,[.24,.17,.11]);
    const top=[x+.55,h,z];
    for(let a=0;a<7;a++){const t=a/7*6.283,q=(d,y,o)=>[top[0]+Math.cos(t)*d-Math.sin(t)*o,y,top[2]+Math.sin(t)*d+Math.cos(t)*o];
      deco.tri(top,q(1.8,h+.5,.55),q(3.4,h-.9,0),[.09,.25,.12],8);deco.tri(top,q(3.4,h-.9,0),q(1.8,h+.5,-.55),[.07,.2,.1],8);}
  }
  if(urban) for(const f of [.2,.62]){const i=wrapI(f*NS),h=TRACK.pts[i].h,[x,,z]=P(i,0,0);
    city.box(x,12.4,z,62,1.6,9,[.27,.28,.3],0,h);city.box(x,13.5,z,62,.6,9.4,[.2,.21,.23],0,h);
    for(const k of [-1,1]){const [px,,pz]=P(i,k*(railAt(i,k)+2.4),0);city.box(px,5.8,pz,2,11.6,3,[.24,.25,.27],0,h);}
    deco.box(x,11.45,z,22,.25,9.2,[.15,.85,1],2,h);
  }
  {const h=TRACK.pts[0].h;for(let a=0;a<20;a++)for(let b=0;b<2;b++){const lat=-HALF+a+.5,[x,,z]=P(b*1,lat,0);deco.box(x,.015,z,1,.01,1.2,(a+b)%2?[.02,.02,.02]:[.9,.9,.9],0,h);}
   for(const k of [-1,1]){const [x,,z]=P(0,k*(BAR_LAT+1.2),0);deco.box(x,4.6,z,.5,9.2,.5,[.18,.19,.22],5,h);}
   const [x,,z]=P(0,0,0);deco.box(x,9,z,(BAR_LAT+1.2)*2+.6,1.2,.4,[.06,.07,.1],0,h);deco.box(x,9,z,HALF*1.4,.25,.45,[1,.25,.6],2,h);}
  for(const p of PADS){const i=wrapI(p.d/TRACK.step);
    for(let n=0;n<6;n++){const a=i+n*3,col=n%2?[1,.62,.05]:[.05,.9,1];
      for(const k of [-1,1]) pads.quad(P(a,p.lat,.03),P(a-3,p.lat+k*2,.03),P(a-1,p.lat+k*2,.03),P(a+2,p.lat,.03),col,2);}
    for(const k of [-1,1]) for(let n=0;n<18;n+=2) strip(pads,i+n-3,i+n-1,p.lat+k*2.15,p.lat+k*2.4,.025,[.7,.72,.78],5);
  }
  for(const r of RAMPS){const i=wrapI(r.d/TRACK.step),j=i+9;
    pads.quad(P(i,r.lat-3,.02),P(i,r.lat+3,.02),P(j,r.lat+3,1.5),P(j,r.lat-3,1.5),[.14,.15,.2],5);
    for(const k of [-1,1]){pads.tri(P(i,r.lat+k*3,0),P(j,r.lat+k*3,0),P(j,r.lat+k*3,1.5),[.2,.2,.26],0);
      pads.quad(P(i,r.lat+k*3,.05),P(i,r.lat+k*2.6,.05),P(j,r.lat+k*2.6,1.56),P(j,r.lat+k*3,1.56),[1,.2,.65],2);}
    for(let n=2;n<8;n+=3){const y=n/9*1.5+.05;pads.tri(P(i+n+2,r.lat,y+.34),P(i+n,r.lat-1.8,y),P(i+n,r.lat+1.8,y),[.1,.95,1],2);}
    pads.quad(P(j,r.lat-3,0),P(j,r.lat+3,0),P(j,r.lat+3,1.5),P(j,r.lat-3,1.5),[.08,.08,.1],0);
  }
  const ground=new Mesh();
  landscape(ground,city,deco,P,rnd);
  const coin=new Mesh();
  for(let s=0;s<14;s++){const a=s/14*6.283,b=(s+1)/14*6.283,p=(t,r)=>[Math.cos(t)*r,Math.sin(t)*r,0];
    coin.quad(p(a,.45),p(a,.8),p(b,.8),p(b,.45),[1,.75,.12],2);}
  coin.box(0,0,0,.18,.5,.12,[1,.88,.35],2);
  return {road:road.build(gl),city:city.buildCells(gl),deco:deco.buildCells(gl),pads:pads.build(gl),ground:ground.build(gl),coin:coin.build(gl)};
}

function buildShowroom(gl){
  const floor=new Mesh(),room=new Mesh(),beams=new Mesh();
  const ring=(m,r0,r1,y,col,mat,n=64)=>{for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,p=(t,r)=>[Math.cos(t)*r,y,Math.sin(t)*r];
    m.quad(p(a,r0),p(a,r1),p(b,r1),p(b,r0),col,mat);}};
  ring(floor,0,30,0,[.10,.105,.12],4);
  ring(room,3.7,3.82,.012,[.1,.9,1],2);ring(room,4.05,4.1,.012,[1,.2,.65],2);
  for(let i=0;i<24;i++){const a=i/24*6.283,x=Math.cos(a)*17,z=Math.sin(a)*17;
    room.box(x,4,z,.4,8,4.6,[.06,.065,.085],0,-a);
    if(i%2)room.box(x*.975,3.4,z*.975,.08,6,.16,i%4===1?[.1,.85,1]:[1,.2,.6],2,-a);
    else room.box(x*.975,1.1,z*.975,.08,.09,2.8,[.75,.8,.9],2,-a);}
  ring(room,9,9.3,7.4,[.8,.85,1],2);ring(room,13,13.2,7.6,[.45,.3,1],2);
  for(let i=0;i<5;i++){const a=i/5*6.283+.4,x=Math.cos(a)*6,z=Math.sin(a)*6;
    for(let s=0;s<16;s++){const t=s/16*6.283,u=(s+1)/16*6.283;
      beams.tri([x,8,z],[x*.25+Math.cos(t)*1.8,0,z*.25+Math.sin(t)*1.8],[x*.25+Math.cos(u)*1.8,0,z*.25+Math.sin(u)*1.8],[.022,.03,.05],6);}
    room.box(x,8,z,.5,.3,.5,[.9,.95,1],2);}
  return {floor:floor.build(gl),room:room.build(gl),beams:beams.build(gl)};
}
function buildCockpit(gl){
  const d=new Mesh(),inner=new Mesh(),dark=[.028,.03,.036],trim=[.1,.45,.95];
  // car space: +z forward, driver sits at x=+0.4 (left side of the screen is +x)
  d.box(0,.74,.82,1.9,.2,.5,dark);d.box(0,.85,.6,1.9,.025,.04,trim,2);d.box(0,.55,.6,1.9,.3,.2,dark);
  d.box(.4,.885,.72,.46,.07,.2,dark);d.box(-.12,.83,.6,.3,.17,.05,[.05,.3,.5],2);
  const dashCount=d.d.length;
  for(const k of [-1,1]){
    const a=[k*.95,.82,.95],b=[k*.66,1.42,.12];
    d.quad(a,[a[0]-k*.08,a[1],a[2]],[b[0]-k*.07,b[1],b[2]],b,dark,0);
    d.box(k*.99,.62,.15,.12,.5,1.7,dark);d.box(k*.92,.875,.2,.02,.02,1.3,trim,2);
  }
  d.box(0,1.47,.02,1.4,.09,.3,dark);d.box(0,1.375,.16,.3,.08,.05,dark);
  const trimCount=d.d.length;
  for(const side of [-1,1]){
    const x=side*.38;
    for(let j=0;j<10;j++){
      const y=.43+j*.068;
      d.box(x,y,-.48-j*.011,.43-j*.009,.078,.103,dark);
      for(const k of [-1,1])d.box(x+k*(.208-.004*j),y,-.42-j*.01,.064,.076,.15,[.065,.07,.09]);
    }
    d.box(x,1.13,-.59,.26,.17,.12,dark);
    d.box(x,.4,-.15,.48,.1,.56,dark);
    for(let j=0;j<6;j++)d.box(side*.72,.74+j*.014,.556,.17,.006,.024,[.18,.19,.2],5);
    for(let j=0;j<4;j++)d.box(side*.054,.665+j*.04,.435,.08,.021,.018,trim,j===2?2:0);
  }
  d.box(0,.48,.07,.206,.24,.81,dark);
  d.box(0,.63,.05,.057,.115,.065,[.42,.42,.45],5);
  const w=new Mesh();
  for(let i=0;i<28;i++){const a=i/28*6.283,b=(i+1)/28*6.283,p=(t,r,z)=>[Math.cos(t)*r,Math.sin(t)*r,z];
    w.quad(p(a,.17,0),p(a,.205,0),p(b,.205,0),p(b,.17,0),[.22,.23,.27],0);
    w.quad(p(a,.205,0),p(a,.205,.035),p(b,.205,.035),p(b,.205,0),[.36,.38,.45],5);}
  for(const [x,y,sx,sy] of [[-.1,0,.16,.04],[.1,0,.16,.04],[0,-.1,.045,.16]]) w.box(x,y,.01,sx,sy,.02,[.4,.42,.46],5);
  w.box(0,0,0,.11,.08,.04,[.08,.08,.1]);w.box(0,.19,-.006,.025,.035,.006,[1,.2,.2],2);
  for(const k of [-1,1]){
    w.box(k*.095,0,-.022,.052,.04,.013,dark);
    for(let j=-1;j<=1;j++)w.box(k*.095+j*.013,0,-.03,.008,.012,.005,trim,2);
  }
  // Perforated speaker grilles and a digital tachometer surround.
  for(const k of [-1,1])for(let j=0;j<11;j++)d.box(k*.909,.66+j*.011,.32,.024,.004,.22,[.16,.17,.19],5);
  for(let n=0;n<18;n++)d.box(-.274+.018*n,.84,.57,.012,.022+.012*Math.sin(n),.008,n>14?[1,.31,.08]:[.14,.82,1],2);
  // Keep whole triangles. The external greenhouse already has pillars and a roof.
  inner.d=d.d.slice(0,dashCount).concat(d.d.slice(trimCount));
  for(let i=0;i<inner.d.length;i+=10){
    inner.d[i]=clamp(inner.d[i],-.688,.688);
    inner.d[i+2]=Math.min(inner.d[i+2],.72);
  }
  inner.box(0,.77,-.68,1.34,.094,.26,dark);
  inner.box(0,.36,-.05,1.38,.062,1.4,dark);
  return {dash:d.build(gl),inner:inner.build(gl),wheel:w.build(gl)};
}
