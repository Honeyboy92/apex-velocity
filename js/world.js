'use strict';
const WEATHER = {
  sunset:{label:'Clear Sunset',sunDir:[.6,.32,.5],sunCol:[1.15,.66,.38],sky:[.46,.40,.55],ground:[.20,.16,.17],fog:[.80,.52,.42],lamp:[.5,.35,.2],fogD:.0024,wet:0,dim:.8,rain:0},
  rain:{label:'Midnight Neon Rain',sunDir:[-.3,.8,.2],sunCol:[.20,.26,.42],sky:[.24,.28,.44],ground:[.10,.08,.15],fog:[.055,.065,.12],lamp:[.9,.35,.8],fogD:.0046,wet:1,dim:.55,rain:1},
  dusk:{label:'Overcast Dusk',sunDir:[.2,.9,.3],sunCol:[.36,.38,.42],sky:[.55,.59,.66],ground:[.22,.22,.24],fog:[.46,.50,.56],lamp:[.3,.3,.35],fogD:.0042,wet:.55,dim:.72,rain:.45}
};
const HALF=10, NS=1200;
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
  MAP=MAPS[id]||MAPS.city;TRACK=makeTrack(MAP.cp);
  PADS=[.07,.30,.52,.71,.90].map((f,i)=>({d:f*TRACK.len,lat:[-4,4,0,-5,3][i]}));
  RAMPS=[.135,.455,.80].map((f,i)=>({d:f*TRACK.len,lat:[0,3,-3][i]}));
}
setMap('city');
// which surface is under the car? the road itself, or the map's run-off material next to it
const surfaceKind=lat=>Math.abs(lat)<=HALF?'road':MAP.runoff.kind;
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
  const clear=(x,z,r)=>TRACK.pts.every((p,i)=>i%4||(p.x-x)**2+(p.z-z)**2>r*r);
  const cone=(x,z,r0,r1,y0,y1,col,n=7)=>{for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,p=(t,r,y)=>[x+Math.cos(t)*r,y,z+Math.sin(t)*r];
    m.quad(p(a,r0,y0),p(b,r0,y0),p(b,r1,y1),p(a,r1,y1),col,0);if(r1>0)m.tri([x,y1,z],p(a,r1,y1),p(b,r1,y1),col,0);}};
  const snow=MAP===MAPS.snow;
  for(let i=0;i<NS;i+=snow?5:11)for(const k of [-1,1]){
    const off=BAR_LAT+3+rnd()*(snow?30:45),[x,,z]=P(i,k*off,0);
    if(snow){if(!clear(x,z,BAR_LAT+2))continue;const h=4+rnd()*7;cone(x,z,.3,.25,0,h*.3,[.22,.15,.1],5);
      for(let t=0;t<3;t++)cone(x,z,h*(.3-t*.06),0,h*(.22+t*.22),h*(.62+t*.22),t===2?[.85,.9,.95]:[.07,.22,.17]);}
    else{const r=1+rnd()*(rnd()<.18?14:3.5);if(!clear(x,z,BAR_LAT+2+r))continue;const h=r*(.6+rnd()*1.3);
      cone(x,z,r,r*.7,0,h*.55,[.55,.29,.15]);cone(x,z,r*.7,r*(.3+rnd()*.25),h*.55,h,[.68,.40,.2]);}
  }
}
function buildWorld(gl){
  const road=new Mesh(),city=new Mesh(),pads=new Mesh(),deco=new Mesh();
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const P=(i,lat,y)=>{const p=TRACK.pts[wrapI(i)];return [p.x-p.tz*lat,y,p.z+p.tx*lat];};
  const strip=(m,i,j,a,b,y,col,mat)=>m.quad(P(i,a,y),P(i,b,y),P(j,b,y),P(j,a,y),col,mat);
  for(let i=0;i<NS;i+=2){const j=i+2;
    strip(road,i,j,-HALF,HALF,0,[.075,.078,.088],4);
    for(const k of [-1,1]){
      strip(deco,i,j,k*.14,k*.3,.012,[.85,.6,.08],0);
      strip(deco,i,j,k*(HALF-.55),k*(HALF-.35),.012,[.75,.76,.78],0);
      if(i%8<4) strip(deco,i,j,k*4.9,k*5.08,.012,[.62,.63,.66],0);
      // red/white kerb, then the run-off strip (mown stripes so speed is readable), then the guard rail
      strip(deco,i,j,k*HALF,k*(HALF+.9),.013,i%8<4?[.8,.1,.1]:[.88,.88,.9],0);
      strip(deco,i,j,k*(HALF+.9),k*BAR_LAT,.006,i%12<6?MAP.runoff.a:MAP.runoff.b,0);
      const rl=k*(BAR_LAT+.05);
      deco.quad(P(i,rl,.34),P(j,rl,.34),P(j,rl,.72),P(i,rl,.72),[.62,.64,.68],5);              // rail face
      deco.quad(P(i,rl,.72),P(j,rl,.72),P(j,k*(BAR_LAT+.22),.72),P(i,k*(BAR_LAT+.22),.72),[.45,.47,.5],5);
      deco.quad(P(i,rl,.74),P(j,rl,.74),P(j,rl,.82),P(i,rl,.82),k<0?[1,.15,.55]:[.1,.85,1],2);                         // neon strip, as on the old kerb
      if(i%6===0){const [px,,pz]=P(i,k*(BAR_LAT+.2),0);deco.box(px,.4,pz,.12,.8,.12,[.22,.23,.26],0,TRACK.pts[i].h);}
      if(i%24===0)deco.box(...P(i,k*(BAR_LAT-.02),.55),.05,.1,.5,[1,.55,.1],2,TRACK.pts[i].h);          // reflectors
    }
  }
  const urban=MAP===MAPS.city;
  if(urban){
  const clear=(x,z,r)=>TRACK.pts.every((p,i)=>i%4||(p.x-x)**2+(p.z-z)**2>r*r);
  const tones=[[.22,.21,.24],[.30,.27,.25],[.16,.19,.24],[.26,.25,.27],[.12,.12,.15]];
  const placed=[];
  for(let i=0;i<NS;i+=14)for(const k of [-1,1])for(const ring of [0,1]){
    const w=12+rnd()*12,hgt=ring?30+rnd()*60:10+rnd()*30,off=HALF+16+ring*30+rnd()*8,[x,,z]=P(i,k*off,0),rad=w*.75;
    if(!clear(x,z,HALF+4+rad)||placed.some(b=>(b[0]-x)**2+(b[1]-z)**2<(b[2]+rad)**2*.75))continue;
    placed.push([x,z,rad]);const ry=TRACK.pts[i].h,c=tones[(rnd()*tones.length)|0];
    city.box(x,hgt/2,z,w,hgt,w,c,7,ry);city.box(x,hgt+.4,z,w*1.04,.8,w*1.04,c,0,ry);
    if(rnd()<.45){const nc=[[1,.2,.6],[.15,.9,1],[1,.7,.15],[.55,.4,1]][(rnd()*4)|0],[sx,,sz]=P(i,k*(off-w/2-.3),0);
      deco.box(sx,5+rnd()*5,sz,.25,1.2+rnd()*2,w*.55,nc,2,ry);}
  }
  } else scenery(city,P,rnd);
  if(urban) for(let i=6;i<NS;i+=22){const k=(i/22)%2<1?-1:1,h=TRACK.pts[i].h;
    const [x,,z]=P(i,k*(BAR_LAT+1.4),0),[ax,,az]=P(i,k*(HALF-.8),0),armL=BAR_LAT+1.4-(HALF-.8);
    deco.box(x,3.8,z,.22,7.6,.22,[.2,.21,.24],5);deco.box((x+ax)/2,7.6,(z+az)/2,armL,.14,.14,[.2,.21,.24],5,h);
    deco.box(ax,7.5,az,.8,.18,.5,[1,.86,.6],2,h);
  }
  if(urban) for(let i=17;i<NS;i+=31){const k=(i%2)?1:-1,[x,,z]=P(i,k*(BAR_LAT+2.6),0),h=5+rnd()*3;
    for(let s=0;s<5;s++)deco.box(x+s*.12,h*(s+.5)/5,z,.45-s*.04,h/5,.45-s*.04,[.24,.17,.11]);
    const top=[x+.55,h,z];
    for(let a=0;a<7;a++){const t=a/7*6.283,q=(d,y,o)=>[top[0]+Math.cos(t)*d-Math.sin(t)*o,y,top[2]+Math.sin(t)*d+Math.cos(t)*o];
      deco.tri(top,q(1.8,h+.5,.55),q(3.4,h-.9,0),[.09,.25,.12]);deco.tri(top,q(3.4,h-.9,0),q(1.8,h+.5,-.55),[.07,.2,.1]);}
  }
  if(urban) for(const f of [.2,.62]){const i=wrapI(f*NS),h=TRACK.pts[i].h,[x,,z]=P(i,0,0);
    city.box(x,12.4,z,62,1.6,9,[.27,.28,.3],0,h);city.box(x,13.5,z,62,.6,9.4,[.2,.21,.23],0,h);
    for(const k of [-1,1]){const [px,,pz]=P(i,k*(BAR_LAT+2.4),0);city.box(px,5.8,pz,2,11.6,3,[.24,.25,.27],0,h);}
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
  const ground=new Mesh();ground.quad([-500,-.08,-700],[800,-.08,-700],[800,-.08,700],[-500,-.08,700],MAP.ground,0);
  const coin=new Mesh();
  for(let s=0;s<14;s++){const a=s/14*6.283,b=(s+1)/14*6.283,p=(t,r)=>[Math.cos(t)*r,Math.sin(t)*r,0];
    coin.quad(p(a,.45),p(a,.8),p(b,.8),p(b,.45),[1,.75,.12],2);}
  coin.box(0,0,0,.18,.5,.12,[1,.88,.35],2);
  return {road:road.build(gl),city:city.build(gl),deco:deco.build(gl),pads:pads.build(gl),ground:ground.build(gl),coin:coin.build(gl)};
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
  const d=new Mesh(),dark=[.028,.03,.036],trim=[.1,.45,.95],skin=[.55,.36,.26],sleeve=[.06,.065,.08];
  // car space: +z forward, driver sits at x=+0.4 (left side of the screen is +x)
  d.box(0,.74,.82,1.9,.2,.5,dark);d.box(0,.85,.6,1.9,.025,.04,trim,2);d.box(0,.55,.6,1.9,.3,.2,dark);
  d.box(.4,.885,.72,.46,.07,.2,dark);d.box(-.12,.83,.6,.3,.17,.05,[.05,.3,.5],2);
  for(const k of [-1,1]){
    const a=[k*.95,.82,.95],b=[k*.66,1.42,.12];
    d.quad(a,[a[0]-k*.08,a[1],a[2]],[b[0]-k*.07,b[1],b[2]],b,dark,0);
    d.box(k*.99,.62,.15,.12,.5,1.7,dark);d.box(k*.92,.875,.2,.02,.02,1.3,trim,2);
  }
  d.box(0,1.47,.02,1.4,.09,.3,dark);d.box(0,1.375,.16,.3,.08,.05,dark);
  const w=new Mesh();
  for(let i=0;i<28;i++){const a=i/28*6.283,b=(i+1)/28*6.283,p=(t,r,z)=>[Math.cos(t)*r,Math.sin(t)*r,z];
    w.quad(p(a,.17,0),p(a,.205,0),p(b,.205,0),p(b,.17,0),[.22,.23,.27],0);
    w.quad(p(a,.205,0),p(a,.205,.035),p(b,.205,.035),p(b,.205,0),[.36,.38,.45],5);}
  for(const [x,y,sx,sy] of [[-.1,0,.16,.04],[.1,0,.16,.04],[0,-.1,.045,.16]]) w.box(x,y,.01,sx,sy,.02,[.4,.42,.46],5);
  w.box(0,0,0,.11,.08,.04,[.08,.08,.1]);w.box(0,.19,-.006,.025,.035,.006,[1,.2,.2],2);
  for(const k of [-1,1]){w.box(k*.185,.02,-.02,.07,.09,.06,skin);
    const a=[k*.19,.0,-.03],b=[k*.34,-.34,-.16];
    w.quad([a[0]-.03,a[1],a[2]],[a[0]+.03,a[1],a[2]],[b[0]+.055,b[1],b[2]],[b[0]-.055,b[1],b[2]],sleeve,0);}
  return {dash:d.build(gl),wheel:w.build(gl)};
}
