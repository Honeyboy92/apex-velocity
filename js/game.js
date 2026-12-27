'use strict';
const $=id=>document.getElementById(id);
let R;
try{R=new Renderer($('gl'));}catch(e){document.body.innerHTML='<p style="padding:24px;font:16px system-ui;color:#fff">This game needs WebGL2. '+e.message+'</p>';throw e;}
setMap(Save.d.map);
let world;
const gl=R.gl, room=buildShowroom(gl), cockpit=buildCockpit(gl);
const post=new Post(R);
R.light=new Lighting(R);
if(Save.d.gfx===undefined)Save.d.gfx=matchMedia('(pointer:coarse)').matches?'touch':'low';
const high=()=>Save.d.gfx==='high'&&!R.failed;
world=buildWorld(gl);
function changeMap(id){for(const k in world){if(world[k].job!=null)cancelIdleCallback(world[k].job);gl.deleteBuffer(world[k].buf);gl.deleteVertexArray(world[k].vao);}Save.d.map=MAPS[id]?id:'city';Save.store();setMap(Save.d.map);world=buildWorld(gl);}
const LAPS=3, CAMS=['Chase','Cinematic','Cockpit','Hood'];
const PRIZES=[3000,2000,1400,1000,700,500];
let state='lobby', viewIdx=Math.max(0,CARS.findIndex(c=>c.id===Save.d.sel)), lobbyCar=null, race=null, camMode=0, clock=0, swapT=1, testDrive=null;
const keys={}, touch={};
const isTouch=matchMedia('(pointer:coarse)').matches;

/* ---------------- lobby ---------------- */
const fmt=n=>Math.floor(n).toLocaleString('en-US');
function car(){return CARS[viewIdx];}
function refreshLobbyCar(){freeCar(gl,lobbyCar);const c=Save.custom(car().id);lobbyCar=buildCar(gl,car(),c);}
function stats(spec){const u=Save.upg(spec.id);return {
  top:spec.top*(1+u.engine*.02),acc:spec.acc*(1+u.engine*.04),grip:spec.grip*(1+u.grip*.06),steer:spec.steer*(1+u.grip*.015),
  nitro:1+u.nitro*.15,glide:Math.min(10,spec.glide+u.aero*.5)};}
function renderLobby(){
  $('showcar').textContent=car().name;
  $('showstats').textContent=Phys.DEF[car().id].layout+'   /   '+car().top+' KM/H';
  const c=car(),own=Save.d.owned.includes(c.id),s=stats(c),cu=Save.custom(c.id),u=Save.upg(c.id);
  $('coins').textContent=fmt(Gifts.total());$('carName').textContent=c.name;$('carTag').textContent=c.tag;
  const bars=[['🚀 Top Speed',s.top/380],['⚡ Acceleration',s.acc/19],['🎯 Handling',(s.grip*s.steer)/15],['🔥 Nitro & Glide',(s.glide/10+s.nitro/1.75)/2]];
  $('stats').innerHTML=bars.map(([n,v])=>`<div class="stat"><span>${n}</span><i><b style="width:${clamp(v,0,1)*100}%"></b></i></div>`).join('');
  const b=$('buyBtn');b.hidden=own;b.textContent=`🔓 Unlock for ${fmt(c.price)} 🪙`;b.disabled=Gifts.total()<c.price;
  $('raceBtn').disabled=$('trialBtn').disabled=!own&&testDrive!==c.id;
  $('tdNote').hidden=testDrive!==c.id;
  $('paint').value=cu.color;$('neon').value=cu.neon;
  $('finishBtn').textContent=FINISHES[cu.finish];$('rimBtn').textContent=RIMS[cu.rim];$('spoilerBtn').textContent=SPOILERS[cu.spoiler];
  $('upgrades').innerHTML=Object.entries({engine:'🔧 Engine',nitro:'🔥 Nitro Tank',grip:'🛞 Tire Grip',aero:'🪽 Aero-Thrusters'}).map(([k,n])=>{
    const l=u[k],cost=1500*(l+1);
    return `<button data-up="${k}" ${!own||l>=5||Gifts.total()<cost?'disabled':''}><span>${n} <em>${'●'.repeat(l)}${'○'.repeat(5-l)}</em></span><b>${l>=5?'MAX':fmt(cost)}</b></button>`;}).join('');
  $('weather').value=Save.d.weather;$('muteBtn').textContent=Save.d.muted?'🔇 Muted':'🔊 Sound';$('gfxBtn') && ($('gfxBtn').textContent='Graphics: '+(high()?'High':'Low'));
  offerLobbyAds();
}
let offered='';
function offerLobbyAds(){
  const own=Save.d.owned.includes(car().id),key=car().id+own;
  if(offered===key)return;offered=key;
  const a=$('adCoins'),t=$('adDrive');a.hidden=t.hidden=true;
  const id=car().id;
  Ads.offer('bonus-coins',show=>{a.hidden=false;a.onclick=()=>{a.hidden=true;show();};},
    ()=>{Save.d.coins+=1000;Save.store();offered='';renderLobby();toast('+1,000 coins');});
  if(!own) Ads.offer('test-drive',show=>{if(car().id!==id)return;t.hidden=false;t.onclick=()=>{t.hidden=true;show();};},
    ()=>{testDrive=id;offered='';renderLobby();toast('Test drive ready: 1 race');});
}
function switchCar(d){Sound.init();viewIdx=(viewIdx+d+CARS.length)%CARS.length;if(Save.d.owned.includes(car().id)){Save.d.sel=car().id;Save.store();}
  swapT=0;refreshLobbyCar();renderLobby();Sound.rev();}
$('prev').onclick=()=>switchCar(-1);$('next').onclick=()=>switchCar(1);
$('buyBtn').onclick=async()=>{const c=car();if(Save.d.owned.includes(c.id)||!await Gifts.spend(c.price))return;Save.d.owned.push(c.id);Save.d.sel=c.id;Save.store();Sound.init();Sound.beep(520,.4,'triangle',.3,600);renderLobby();};
$('upgrades').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const u=Save.upg(car().id),k=b.dataset.up,cost=1500*(u[k]+1);
  if(u[k]>=5||!await Gifts.spend(cost))return;u[k]++;Save.store();Sound.init();Sound.beep(660,.2,'triangle',.3,300);renderLobby();};
function customize(k,v){Save.custom(car().id)[k]=v;Save.store();refreshLobbyCar();renderLobby();}
$('paint').oninput=e=>customize('color',e.target.value);$('neon').oninput=e=>customize('neon',e.target.value);
$('finishBtn').onclick=()=>customize('finish',(Save.custom(car().id).finish+1)%3);
$('rimBtn').onclick=()=>customize('rim',(Save.custom(car().id).rim+1)%3);
$('spoilerBtn').onclick=()=>customize('spoiler',(Save.custom(car().id).spoiler+1)%3);
$('weather').onchange=e=>{Save.d.weather=e.target.value;Save.store();};
$('muteBtn').onclick=()=>{Sound.init();Sound.mute(!Save.d.muted);renderLobby();};
$('raceBtn').onclick=()=>startRace('race');$('trialBtn').onclick=()=>startRace('trial');

/* ---------------- race setup ---------------- */
function makeRacer(model,cu,dist,lat){const p=trackAt(dist,lat);
  return {model,paint:hex(cu.color),finish:cu.finish,x:p.x,y:0,z:p.z,h:p.h,vf:0,vl:0,vy:0,dist,lat,idx:wrapI(dist/TRACK.step),spin:0,steer:0,wing:0,squat:0,roll:0,rv:0,pitch:0,spinR:0,kick:0,ph:null};}
function startRace(mode,cfg){
  const online=mode==='online',lab=mode==='lab';
  const spec=lab?Lab.car():online?(CARS.find(c=>c.id===Save.d.sel&&Save.d.owned.includes(c.id))||CARS[0]):car();
  if(!online&&!lab&&!Save.d.owned.includes(spec.id)&&testDrive!==spec.id)return;
  if(online)Online.applyConfig(cfg);                  // the host's map and weather
  Sound.init();const cu=Save.custom(spec.id),st=stats(spec);
  const idx=online?Math.max(0,cfg.grid.findIndex(g=>g.id===currentPlayer.id)):0;
  const player=makeRacer(buildCar(gl,spec,cu),cu,online?-8-idx*5.5:(mode==='race'?-34:-8),online?(idx%2?3.5:-3.5):(mode==='race'?2.5:0));
  const ai=[],traffic=[];let tm=[];
  if(mode==='race'){
    const cols=['#e5e7eb','#111827','#16a34a','#7c3aed','#ea580c'],names=['Blaze','Viper','Nitro','Drift King','Ghost'];
    for(let i=0;i<5;i++){const sp=CARS[i%4],c={color:cols[i],finish:0,neon:'#ff2d95',rim:i%3,spoiler:(i+1)%3};
      const a=makeRacer(buildCar(gl,sp,c),c,-8-i*5.5,i%2?3.5:-3.5);
      a.base=(stats(spec).top/3.6)*(.86+i*.03);a.skill=.80+i*.045;a.line=a.lat;a.name=names[i];ai.push(a);}
  }
  if(!online&&!lab){                                  // traffic is random per device, so it is left out of online races
    const tc=['#b91c1c','#9ca3af','#f8fafc','#1e3a8a'];
    tm=tc.map((c,i)=>buildCar(gl,CARS[i%2],{color:c,rim:i%3,spoiler:0,neon:'#000000'}));
    for(let i=0;i<14;i++){const dir=i%2?1:-1,lat=dir>0?(i%4===1?6.8:2.6):(i%4===0?-6.8:-2.6),d=90+i*TRACK.len/14;
      const t=makeRacer(tm[i%4],{color:tc[i%4],finish:0},d,lat);t.dir=dir;t.v=(dir>0?19:15)+(i%3)*2;t.line=lat;t.signal=0;t.brake=false;t.miss=0;traffic.push(t);}
  }
  const total=online?cfg.grid.length:6,laps=online?(cfg.laps||LAPS):LAPS;
  FX.clear();FX.marksClear();
  const pcfg=Phys.config(spec,st);player.ph=Phys.create();
  race={mode,player,ai,traffic,remotes:[],tm,st,spec,cfg:pcfg,plan:mode==='race'?buildPlan(pcfg):null,railCd:0,total,laps,coins:lab?[]:makeCoins(),earned:0,t:0,count:lab?0:3.6,lastCount:4,nitro:1,fly:0,flyMax:st.glide,flight:false,
    slow:0,shake:0,parts:[],progress:player.dist,finished:false,place:1,drift:0,msgT:0,padCd:0,rampCd:0,lapShown:1,paused:false,nitroAdUsed:false,cam:null,finT:null};
  if(testDrive===spec.id){testDrive=null;offered='';}
  if(lab){race.surfFn=p=>Lab.surfaceAt(p.x,p.z);Lab.onStart(race);}
  race.manualGear=1;race.shiftTimer=0;
  $('shiftUp').hidden=$('shiftDown').hidden=!manual();
  state='race';
  const lobby=$('lobby');
  lobby.hidden=true;
  lobby.style.display='none';
  $('results').hidden=true;$('hud').hidden=false;$('pause').hidden=true;$('restart').hidden=online;
  $('touch').hidden=!isTouch;toast(mode==='trial'?'Time Trial · 2 laps':`${laps} laps · ${total} racers`);
}
const lapsOf=r=>r.mode==='trial'?2:(r.laps||LAPS);
function leaveRace(){
  race?.still?.remove();
  if(!race)return;if(race.mode==='lab')Lab.onLeave();for(const a of [race.player,...race.ai,...race.remotes])freeCar(gl,a.model);race.tm.forEach(m=>freeCar(gl,m));race=null;
}
function toLobby(){
  const wasOnline=race&&race.mode==='online';
  if(typeof Podium!=='undefined')Podium.end(true);
  leaveRace();
  if(wasOnline)Online.restore();
  state='lobby';
  Sound.engine(900,0);
  $('hud').hidden=true;
  $('results').hidden=true;
  $('pause').hidden=true;
  $('touch').hidden=true;
  $('cluster').hidden=true;
  // Fix: use both hidden and style.display
  const lobby=$('lobby');
  lobby.hidden=false;
  lobby.style.display='';
  lobby.style.removeProperty('display');
  offered='';
  renderLobby();
  if(wasOnline&&typeof afterOnlineRace==='function')afterOnlineRace();     // back to the lobby room for a rematch
  if(typeof showMainMenu==='function')showMainMenu();
}
function toast(t){const e=$('toast');e.textContent=t;e.classList.remove('show');void e.offsetWidth;e.classList.add('show');}
function reward(n,label){race.earned+=n;if(label)toast(`${label}  +${n}`);}

/* ---------------- input ---------------- */
$('transmission').value=Save.d.transmission||'auto';
$('transmission').onchange=e=>{Save.d.transmission=e.target.value;Save.store();};
function manual(){return Save.d.transmission==='manual'&&physMode()==='sim';}
function shiftGear(delta){
  if(!race||!manual()||race.paused||race.shiftTimer>0||race.player.vf<-.5)return;
  const g=clamp(race.manualGear+delta,1,6);
  if(g===race.manualGear)return;
  if(delta<0&&race.player.vf>race.cfg.vmax/1.38**(6-g)){toast('RPM TOO HIGH');return;}
  race.manualGear=g;race.shiftTimer=.105;
}
addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&state==='race')e.preventDefault();
  keys[e.code]=true;if(e.repeat)return;
  if(state==='lobby'){if(e.code==='ArrowLeft')switchCar(-1);if(e.code==='ArrowRight')switchCar(1);return;}
  if(state==='podium'){if(e.code==='Space'||e.code==='Escape')Podium.skip();if(e.code==='Enter'&&!$('podiumContinue').hidden)Podium.end(false);return;}
  if(state!=='race')return;
  if(e.code==='KeyQ'||e.code==='KeyE')shiftGear(e.code==='KeyQ'?-1:1);
  if(e.code==='KeyZ'||e.code==='KeyX'){
    const side=e.code==='KeyZ'?-1:1;
    race.indicator=race.indicator===side?0:side;
    toast(race.indicator?(side<0?'LEFT SIGNAL':'RIGHT SIGNAL'):'SIGNALS OFF');
  }
  if(e.code==='KeyC')nextCam(e.shiftKey);if(e.code==='KeyF')tryFlight(false);if(e.code==='KeyR')resetCar();
  if(e.code==='Escape'||e.code==='KeyP')setPause($('pause').hidden);
});
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;for(const k in touch)touch[k]=false;});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='race')setPause(true);});
for(const b of document.querySelectorAll('#touch button')){const k=b.dataset.k;
  const down=e=>{e.preventDefault();Sound.init();if(k==='downGear'||k==='upGear')shiftGear(k==='upGear'?1:-1);else if(k==='cam')nextCam();else if(k==='fly')tryFlight(false);else touch[k]=true;};
  const up=()=>touch[k]=false;
  b.addEventListener('pointerdown',down);for(const ev of ['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,up);}
function nextCam(extras=false){
  if(!race)return;
  const from=race.pendingCam??camMode;
  race.pendingCam=extras?(from===1?3:1):(from===2?0:2);
  toast(CAMS[race.pendingCam]+' camera');
}
function finishCameraSwitch(r){
  if(r.pendingCam==null)return;
  // Capture before WebGL invalidates its back buffer. No simulation pause.
  const still=document.createElement('canvas');
  still.width=R.canvas.width;still.height=R.canvas.height;
  still.getContext('2d').drawImage(R.canvas,0,0);
  still.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  r.still?.remove();r.still=still;
  document.body.append(still);
  const fade=still.animate([{opacity:1},{opacity:0}],{duration:225,easing:'ease-out'});
  fade.onfinish=()=>{still.remove();if(r.still===still)r.still=null;};
  camMode=r.pendingCam;r.pendingCam=null;r.transition=.24;r.cam=null;
}
$('camBtn').onclick=e=>nextCam(e.shiftKey);
$('camBtn').oncontextmenu=e=>{e.preventDefault();nextCam(true);};$('pauseBtn').onclick=()=>setPause(true);
$('resume').onclick=()=>setPause(false);$('restart').onclick=()=>{const m=race.mode,id=race.spec.id;leaveRace();testDrive=Save.d.owned.includes(id)?null:id;startRace(m);};
$('quit').onclick=toLobby;
if($('labBtn'))$('labBtn').onclick=()=>startRace('lab');
$('podiumSkip').onclick=()=>Podium.skip();$('podiumContinue').onclick=()=>Podium.end(false);
function setPause(p){
  if(!race||race.finished)return;
  if(race.mode==='online'){$('pause').hidden=!p;$('adNitro').hidden=true;return;}   // an online race never freezes for one player
  race.paused=p;$('pause').hidden=!p;Sound.engine(900,0);
  const n=$('adNitro');n.hidden=true;
  if(p&&!race.nitroAdUsed){const r=race;Ads.offer('nitro-refill',show=>{if(race!==r||!r.paused)return;n.hidden=false;n.onclick=()=>{n.hidden=true;show();};},
    ()=>{if(race!==r)return;r.nitro=1;r.nitroAdUsed=true;toast('Nitro refilled');});}
}
Ads.hooks.before=()=>{Sound.pause(true);if(race)race.paused=true;};
Ads.hooks.after=()=>{Sound.pause(false);if(race&&$('pause').hidden)race.paused=false;};

function resetCar(){const r=race,p=r.player,q=trackAt(p.dist,0);Object.assign(p,{x:q.x,z:q.z,y:0,h:q.h,vf:0,vl:0,vy:0});r.flight=false;}
function tryFlight(fromRamp){
  const r=race;if(!r||r.flight||r.count>0||r.finished||r.paused)return;const p=r.player;
  if(!fromRamp){
    if(p.y>.1)return;
    if(p.vf*3.6<220){toast('Aero-Flight needs 220+ km/h');return;}
    if(r.nitro<.98){toast('Aero-Flight needs full Nitro');return;}
    r.nitro=0;
  }
  r.flight=true;r.fly=r.flyMax;p.vy=fromRamp?11:8;p.y=Math.max(p.y,.2);r.slow=fromRamp?.8:.35;
  toast('AERO-FLIGHT');Sound.beep(180,.7,'sawtooth',.2,900);
}
function spark(x,y,z,n,col,spread=6,life=.6,size=.14){FX.spark(x,y,z,n,col,spread,life,size);}

/* ---------------- simulation ---------------- */
function updatePlayerClassic(dt){
  const r=race,p=r.player,st=r.st;
  const gas=keys.KeyW||keys.ArrowUp||(isTouch&&!touch.brake)?1:0, brake=keys.KeyS||keys.ArrowDown||touch.brake?1:0;
  const sIn=(keys.KeyD||keys.ArrowRight||touch.right?1:0)-(keys.KeyA||keys.ArrowLeft||touch.left?1:0);
  p.steer+=(sIn-p.steer)*Math.min(1,dt*9);
  const driftKey=keys.Space||touch.drift;                       // Space / DRIFT button = drift
  const boosting=(keys.ShiftLeft||keys.ShiftRight||touch.nitro)&&r.nitro>.01&&!r.flight;
  r.boosting=boosting;
  const top=st.top/3.6+(boosting?17:0)+(r.flight?8:0);
  if(boosting){r.nitro=Math.max(0,r.nitro-dt*.28/st.nitro);p.vf+=14*dt;}
  if(gas&&p.vf<top) p.vf+=st.acc*(1-.6*clamp(p.vf/top,0,1))*dt*(p.vf<0?2:1);
  if(brake&&!driftKey){if(p.vf>0)p.vf-=(sIn?14:30)*dt;else p.vf=Math.max(-12,p.vf-8*dt);}
  if(!gas&&!brake&&!driftKey)p.vf-=Math.sign(p.vf)*Math.min(Math.abs(p.vf),3*dt);
  if(p.vf>top)p.vf-=(p.vf-top)*Math.min(1,dt*.9);
  const sp=Math.abs(p.vf);
  const drifting=((driftKey&&Math.abs(sIn)>.1&&p.vf>18)||(brake&&Math.abs(p.steer)>.3&&p.vf>22))&&p.y<.1;
  if(driftKey&&p.vf>18)p.vf-=8*dt;                                // a drift costs a little speed but keeps momentum
  const yaw=p.steer*st.steer*clamp(sp/12,0,1)*(1.75-.95*clamp(sp/95,0,1))*(drifting?(driftKey?1.8:1.35):1)*(r.flight?1.05:1)*Math.sign(p.vf||1);
  p.h-=yaw*dt;
  p.vl+=yaw*p.vf*dt*(drifting?.5:.12);
  p.vl*=Math.exp(-(drifting?1.4:st.grip)*dt);
  p.drifting=drifting;
  if(drifting){r.nitro=Math.min(1,r.nitro+dt*.16);r.drift+=dt*Math.abs(p.vl)*6;
    if(Math.random()<.5)spark(p.x-Math.sin(p.h)*2,.15,p.z-Math.cos(p.h)*2,1,[.5,.5,.55],2,.5,.8);}
  else if(r.drift>8){reward(Math.min(600,Math.round(r.drift)),'DRIFT');r.drift=0;}else r.drift=0;
  const fx=Math.sin(p.h),fz=Math.cos(p.h),rx=-fz,rz=fx;
  p.x+=(fx*p.vf+rx*p.vl)*dt;p.z+=(fz*p.vf+rz*p.vl)*dt;
  // vertical
  if(r.flight){r.fly-=dt;const alt=6.5+(gas?1.6:0)-(brake?3:0);p.vy+=((alt-p.y)*5-p.vy*3)*dt;p.y+=p.vy*dt;if(r.fly<=0){r.flight=false;p.vy=0;}}
  else if(p.y>0){p.vy-=16*dt;p.y+=p.vy*dt;
    if(p.y<=0){p.y=0;if(p.vy<-5){p.squat=.16;r.shake=.35;spark(p.x,.15,p.z,50,[1,.65,.2],14,.5,.16);Sound.beep(90,.25,'square',.3,-50);}p.vy=0;}}
  p.wing+=((r.flight?1:0)-p.wing)*Math.min(1,dt*5);p.squat*=Math.exp(-6*dt);
  // track limits
  const n=nearest(p.x,p.z,p.idx);p.idx=n.i;p.lat=n.lat;
  const lim=(p.y>2.5?22:HALF-1.05)+railAt(n.i,Math.sign(n.lat))-BAR_LAT;
  if(Math.abs(n.lat)>lim){const tp=TRACK.pts[n.i],over=n.lat-Math.sign(n.lat)*lim;
    p.x+=tp.tz*over;p.z-=tp.tx*over;
    let dh=tp.h-p.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));if(Math.abs(dh)>1.57)dh+=dh>0?-3.1416:3.1416;
    p.h+=dh*Math.min(1,dt*6);
    if(sp>20){p.vf*=Math.exp(-1.1*dt);r.shake=Math.max(r.shake,.12);spark(p.x,.5,p.z,2,[1,.7,.25],9,.3,.12);}p.vl*=.5;}
  let dd=n.i*TRACK.step+n.along-(((p.dist%TRACK.len)+TRACK.len)%TRACK.len);
  if(dd>TRACK.len/2)dd-=TRACK.len;if(dd<-TRACK.len/2)dd+=TRACK.len;
  p.dist+=dd;
  p.spin+=p.vf*dt/.38;
  const rollT=r.flight?p.steer*.6:p.steer*clamp(sp/50,0,1)*(.11+(drifting?.08:0));      // + = leans to the car's right
  p.rv+=((rollT-p.roll)*95-p.rv*10)*dt;p.roll+=p.rv*dt;                                // spring: leans in with a little overshoot
  p.pitch=r.flight?clamp(-p.vy*.05-(gas?.05:0)+(brake?.06:0),-.4,.4):lerp(p.pitch,boosting?-.03:brake&&p.vf>5?.035:(gas&&p.vf<top*.6?-.014:0),dt*6);
  // pads and ramps
  r.padCd-=dt;r.rampCd-=dt;
  const gap=(d)=>{let g=(((p.dist-d)%TRACK.len)+TRACK.len)%TRACK.len;return g>TRACK.len/2?g-TRACK.len:g;};
  if(p.y<.3&&r.padCd<=0)for(const q of PADS){const g=gap(q.d);
    if(g>-4&&g<12&&Math.abs(p.lat-q.lat)<3){p.vf=Math.max(p.vf,Math.min(p.vf+14,top+14));r.padCd=1;r.padGlow=.8;toast('BOOST PAD');Sound.beep(300,.35,'sawtooth',.25,1300);}}
  if(p.y<.3&&r.rampCd<=0)for(const q of RAMPS){const g=gap(q.d);
    if(g>2&&g<11&&Math.abs(p.lat-q.lat)<3.8&&p.vf>33){r.rampCd=2;p.y=1.5;tryFlight(true);}}
  for(const c of r.coins)if(!c.gone&&(c.x-p.x)**2+(c.z-p.z)**2<9&&Math.abs(c.y-p.y-.8)<2){
    c.gone=true;reward(c.y>3?100:50);Sound.beep(1100,.12,'sine',.2,500);spark(c.x,c.y,c.z,10,[1,.8,.2],5,.4,.2);}
}
/* ═══════════════ PHASE 2: TYRE-BASED DRIVING (see js/physics.js) ═══════════════ */
const physMode=()=>(race&&race.physOverride)||(Save.d.physics==='classic'?'classic':'sim');
const assistLevel=()=>{const a=Save.d.assist;return a==null?(isTouch?.9:.7):a;};
const SURF_CUR={name:'',mu:1,rr:.013,dust:null,key:'road'};
const SURF_KEY={road:0,dirt:1,sand:2,grass:3,snow:4};

function surfaceUnder(lat,i){                                   // road (dry or wet) or the map's run-off material
  const k=surfaceKind(lat,i);
  if(k==='road'){const w=wetRoad(race),A=Phys.SURF.asphalt,W=Phys.SURF.wet;
    SURF_CUR.name=w>.5?W.name:A.name;SURF_CUR.mu=lerp(A.mu,W.mu,w);SURF_CUR.rr=lerp(A.rr,W.rr,w);SURF_CUR.dust=null;SURF_CUR.key='road';return SURF_CUR;}
  const S=Phys.SURF[k];SURF_CUR.name=S.name;SURF_CUR.mu=S.mu;SURF_CUR.rr=S.rr;SURF_CUR.dust=S.dust;SURF_CUR.key=k;return SURF_CUR;
}
// Grip-limited speed along the track for a given car (used by the AI so it follows the same physics limits as the player)
function buildPlan(c,frac=.70){
  const plan=new Float32Array(NS),W=c.m*9.81;
  const kap=TRACK.pts.map((q,i)=>Math.abs(Math.atan2(Math.sin(TRACK.pts[(i+6)%NS].h-TRACK.pts[(i+NS-6)%NS].h),Math.cos(TRACK.pts[(i+6)%NS].h-TRACK.pts[(i+NS-6)%NS].h)))/(12*TRACK.step));
  for(let i=0;i<NS;i++){let v=c.vmax;for(let n=0;n<6;n++){const aL=frac*c.mu*9.81*(1+.5*1.2*c.d.clA*v*v/W);v=Math.min(c.vmax,Math.sqrt(aL/Math.max(kap[i],1e-5)));}plan[i]=v;}
  for(let pass=0;pass<3;pass++)for(let i=NS-1;i>=0;i--){const v1=plan[(i+1)%NS],aB=frac*.9*c.mu*9.81*(1+.5*1.2*c.d.clA*v1*v1/W);plan[i]=Math.min(plan[i],Math.sqrt(v1*v1+2*aB*TRACK.step));}
  return plan;
}
function updatePlayer(dt){if(physMode()==='sim')updatePlayerSim(dt);else updatePlayerClassic(dt);}

function updatePlayerSim(dt){
  const r=race,p=r.player,st=r.st,c=r.cfg,s=p.ph,lab=r.mode==='lab';
  const gas=keys.KeyW||keys.ArrowUp||(isTouch&&!touch.brake)?1:0, brake=keys.KeyS||keys.ArrowDown||touch.brake?1:0;
  const sIn=(keys.KeyD||keys.ArrowRight||touch.right?1:0)-(keys.KeyA||keys.ArrowLeft||touch.left?1:0);
  const hbKey=(keys.Space||touch.drift)?1:0;                                 // Space / DRIFT button = handbrake
  const boosting=(keys.ShiftLeft||keys.ShiftRight||touch.nitro)&&r.nitro>.01&&!r.flight;
  r.boosting=boosting;
  if(boosting)r.nitro=Math.max(0,r.nitro-dt*.28/st.nitro);
  s.u=p.vf;s.v=-p.vl;                                                         // pads, collisions and the ramp code edit vf / vl, so read them back in
  if(!lab && p.y<.12 && !r.flight){
    const grade=TRACK.relief*(.006*Math.sin(p.z*.006));
    const gravity=9.81*grade*dt;
    if(Math.abs(s.u)>.4||gas)s.u-=gravity*Math.cos(p.h);
    if(Math.abs(s.u)>.4)s.v+=gravity*Math.sin(p.h);
  }
  r.shiftTimer=Math.max(0,r.shiftTimer-dt);
  const surf=lab?r.surfFn(p):surfaceUnder(p.lat,p.idx);
  const inp={throttle:gas,brake:brake,steer:sIn,handbrake:hbKey,boost:boosting};
  const air=p.y>.12||r.flight;
  if(air)Phys.stepAir(s,c,inp,{flight:r.flight},dt);
  else Phys.step(s,c,inp,{
    manualGear:manual()?r.manualGear:0,shifting:r.shiftTimer>0,
    abs:Save.d.abs,tc:Save.d.tc,stability:Save.d.stability,
    wet:lab ? Number(surf.name===Phys.SURF.wet.name) : wetRoad(r),
    kerb:!lab && !onBranch(p.idx,p.lat) && Math.abs(Math.abs(p.lat)-HALF)<.42,
    assist:r.assistOverride!=null?r.assistOverride:assistLevel(),touch:isTouch,surf,rollStyle:Save.d.rollStyle||'arcade'},dt);
  p.h+=s.r*dt;
  const sn=Math.sin(p.h),cs=Math.cos(p.h);
  p.x+=(s.u*sn+s.v*cs)*dt;p.z+=(s.u*cs-s.v*sn)*dt;
  p.vf=s.u;p.vl=-s.v;
  p.steer=clamp(-s.delta/c.lock,-1,1);                                       // what the front wheels really do (includes counter-steer assist)
  const sp=Math.abs(p.vf),T=s.tel,drifting=!air&&!!T.drifting;
  p.drifting=drifting;
  if(drifting){r.nitro=Math.min(1,r.nitro+dt*.16);r.drift+=dt*Math.abs(p.vl)*6;}
  else if(r.drift>8){reward(Math.min(600,Math.round(r.drift)),'DRIFT');r.drift=0;}else r.drift=0;
  // vertical (ramps, flight, landing)
  const top=c.vmax+(boosting?17:0)+(r.flight?8:0);
  if(r.flight){r.fly-=dt;const alt=6.5+(gas?1.6:0)-(brake?3:0);p.vy+=((alt-p.y)*5-p.vy*3)*dt;p.y+=p.vy*dt;if(r.fly<=0){r.flight=false;p.vy=0;}}
  else if(p.y>0){p.vy-=16*dt;p.y+=p.vy*dt;
    if(p.y<=0){p.y=0;s.hv=Math.min(1.8,-p.vy*.13);if(p.vy<-5){p.kick=.16;r.shake=.35;spark(p.x,.15,p.z,50,[1,.65,.2],14,.5,.16);Sound.beep(90,.25,'square',.3,-50);}p.vy=0;}}
  p.wing+=((r.flight?1:0)-p.wing)*Math.min(1,dt*5);p.kick*=Math.exp(-6*dt);
  // body attitude: the suspension model drives it on the ground, a bank / nose angle takes over in the air
  if(air){const rollT=r.flight?p.steer*.6:p.steer*.05;p.rv+=((rollT-p.roll)*95-p.rv*10)*dt;p.roll+=p.rv*dt;
    p.pitch=r.flight?clamp(-p.vy*.05-(gas?.05:0)+(brake?.06:0),-.4,.4):lerp(p.pitch,clamp(-p.vy*.03,-.3,.3),dt*5);p.squat=p.kick;}
  else{p.roll=s.roll;p.rv=s.rvv;p.pitch=boosting?s.pitch-.02:s.pitch;p.squat=s.heave+p.kick;}
  p.spin=s.spinF;p.spinR=s.spinR;
  // ---- track limits: run-off strip, then a guard rail you can hit ----
  if(lab){Lab.constrain(p);if(!r.flight&&p.y<=0)p.y=0;}
  else{
    const n=nearest(p.x,p.z,p.idx);p.idx=n.i;p.lat=n.lat;const tp=TRACK.pts[n.i];
    const lim=railAt(n.i,Math.sign(n.lat))-1.05;
    if(p.y>2.5){if(Math.abs(n.lat)>lim+13){const over=n.lat-Math.sign(n.lat)*(lim+13);p.x+=tp.tz*over;p.z-=tp.tx*over;p.vl*=.5;}}
    else if(Math.abs(n.lat)>lim)barrierHit(dt,n,tp,lim);
    r.railTouch=Math.max(0,(r.railTouch||0)-dt);
    let dd=n.i*TRACK.step+n.along-(((p.dist%TRACK.len)+TRACK.len)%TRACK.len);
    if(dd>TRACK.len/2)dd-=TRACK.len;if(dd<-TRACK.len/2)dd+=TRACK.len;
    p.dist+=dd;
    // pads and ramps
    r.padCd-=dt;r.rampCd-=dt;
    const gap=(d)=>{let g=(((p.dist-d)%TRACK.len)+TRACK.len)%TRACK.len;return g>TRACK.len/2?g-TRACK.len:g;};
    if(p.y<.3&&r.padCd<=0)for(const q of PADS){const g=gap(q.d);
      if(g>-4&&g<12&&Math.abs(p.lat-q.lat)<3){p.vf=Math.max(p.vf,Math.min(p.vf+14,top+14));r.padCd=1;r.padGlow=.8;toast('BOOST PAD');Sound.beep(300,.35,'sawtooth',.25,1300);}}
    if(p.y<.3&&r.rampCd<=0)for(const q of RAMPS){const g=gap(q.d);
      if(g>2&&g<11&&Math.abs(p.lat-q.lat)<3.8&&p.vf>33){r.rampCd=2;p.y=1.5;tryFlight(true);}}
    for(const cn of r.coins)if(!cn.gone&&(cn.x-p.x)**2+(cn.z-p.z)**2<9&&Math.abs(cn.y-p.y-.8)<2){
      cn.gone=true;reward(cn.y>3?100:50);Sound.beep(1100,.12,'sine',.2,500);spark(cn.x,cn.y,cn.z,10,[1,.8,.2],5,.4,.2);}
  }
}

// Hitting the guard rail: the car is pushed back, bounces off, scrapes along it and is turned to line up with it
function barrierHit(dt,n,tp,lim){
  const r=race,p=r.player,s=p.ph,sgn=Math.sign(n.lat),over=Math.min(Math.abs(n.lat)-lim,8);
  p.x+=tp.tz*sgn*over;p.z-=tp.tx*sgn*over;
  const nx=-tp.tz*sgn,nz=tp.tx*sgn;                                          // outward normal, towards the rail
  const vw=Phys.worldVel(s,p.h),vn=vw[0]*nx+vw[1]*nz;
  r.railCd=(r.railCd||0)-dt;
  if(vn>.4){
    if(vn>2){
      const side=nx*Math.cos(p.h)-nz*Math.sin(p.h)>0?'rightHit':'leftHit';
      p[side]=Math.min(1,(p[side]||0)+vn*vn*r.cfg.m/800000);
    }
    const e=Math.max(.06,.32-vn*.009),jn=(1+e)*vn;vw[0]-=jn*nx;vw[1]-=jn*nz;
    const fr=Math.min(.45,.10+.025*vn);vw[0]*=1-fr;vw[1]*=1-fr;
    Phys.setWorldVel(s,p.h,vw[0],vw[1]);
    let dh=tp.h-p.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));if(Math.abs(dh)>1.5708)dh+=dh>0?-Math.PI:Math.PI;
    s.r+=clamp(dh,-1,1)*Math.min(2.5,vn*.2);                               // swing round towards the rail direction
    r.shake=Math.max(r.shake,Math.min(.75,vn*.04));
    for(let i=0;i<Math.min(16,vn);i++)FX.flecks(p.x+nx,.61,p.z+nz,-nx*vn,-nz*vn,[.31,.32,.34]);
    FX.spark(p.x+nx*1.1,.5,p.z+nz*1.1,Math.round(clamp(vn*3,6,70)),[1,.72,.28],10,.45,.13);
    if(r.railCd<=0&&vn>3){Sound.beep(70,.28,'sawtooth',.35,-30);r.railCd=.25;}
    p.vf=s.u;p.vl=-s.v;
  }
  if(Math.abs(p.vf)>12){s.u*=Math.exp(-.9*dt);p.vf=s.u;                    // scraping along the rail
    if(Math.random()<.5)FX.spark(p.x+nx*1.05,.45,p.z+nz*1.05,1,[1,.7,.25],7,.3,.11);r.shake=Math.max(r.shake,.1);}
}

// smoke, dust and tyre marks come from what the tyres are really doing (physics telemetry + surface)
function vehicleEffects(dt){
  const r=race,p=r.player;if(!p.ph||physMode()!=='sim'||r.finished){return;}
  const T=p.ph.tel,sp=Math.abs(p.vf),m=p.model,sn=Math.sin(p.h),cs=Math.cos(p.h);
  const wz=m.wz,wx=Array.isArray(m.wx)?Math.abs(m.wx[0]):Math.abs(m.wx);
  const wheel=(i)=>{const fz=wz[i<2?0:1],sx=(i%2?1:-1)*wx;return [p.x+sn*fz+cs*sx,p.z+cs*fz-sn*sx];};
  const grounded=p.y<.25&&!r.flight,key=SURF_CUR.key,off=key!=='road',kind=SURF_KEY[key]||0;
  const skid=grounded?(T.skid||0):0,A=r.fxAcc||(r.fxAcc={s:0,d:0,f:0});
  // tyre marks: rear wheels when they slide / spin / lock, front wheels when they push wide
  const rearOn=skid>.28&&sp>4,frontOn=grounded&&T.slipF>.25&&sp>8;
  const wd=off?.30:.24;
  const wRL=wheel(2),wRR=wheel(3),wFL=wheel(0),wFR=wheel(1);
  FX.markPoint(0,wRL[0],wRL[1],rearOn&&!(off&&key==='snow'&&skid<.5),kind,wd,off?.014:.022);FX.markPoint(1,wRR[0],wRR[1],rearOn&&!(off&&key==='snow'&&skid<.5),kind,wd,off?.014:.022);
  FX.markPoint(2,wFL[0],wFL[1],frontOn,kind,wd*.85,off?.014:.022);FX.markPoint(3,wFR[0],wFR[1],frontOn,kind,wd*.85,off?.014:.022);
  // tyre smoke on tarmac; coloured dust / grass / snow when the wheels are off the road
  const wet=grounded&&!off&&MAP!==MAPS.snow&&!inTunnel(r)&&r.mode!=='lab'&&wetRoad(r);
  if(wet && sp>8 && Math.random()<wet*sp*dt){
    const w=Math.random()<.5?wRL:wRR;
    FX.emit(w[0],.15,w[1],sn*sp*.34,2+Math.random(),cs*sp*.34,.42,.56,.75,.95,.32,.13,.85,1,8);
  }
  if(r.boosting&&Math.random()<dt*42){
    const side=(Math.random()<.5?-1:1)*r.spec.s.w*.15;
    const z=-r.spec.s.len*.5-.17;
    FX.emit(p.x+sn*z-cs*side,p.y+.35,p.z+cs*z+sn*side,
      sn*(p.vf-8),.18,cs*(p.vf-8),.12,1,.44,.08,.71,.21,-.13,0,-.4);
  }
  if(grounded&&sp>8&&r.mode!=='lab'&&MAP!==MAPS.desert&&Math.random()<dt*.9){
    FX.emit(p.x+sn*17+cs*5,2,p.z+cs*17-sn*5,-1,.2,.5,2,.54,.41,.15,.6,.12,0,1,1.4);
  }
  if(skid>.3&&sp>5&&!off){A.s+=dt*skid*Math.min(1,sp/25)*55;
    while(A.s>1){A.s-=1;const w=Math.random()<.5?wRL:wRR;FX.smoke(w[0],.18,w[1],Math.sin(p.h)*p.vf*.35,Math.cos(p.h)*p.vf*.35,Math.min(1.4,skid));}}
  if(off&&grounded&&sp>3){A.d+=dt*Math.min(1,sp/30)*(70+skid*40);
    const col=MAP===MAPS.desert&&r.mode!=='lab'?[.86,.64,.36]:SURF_CUR.dust||[.6,.5,.35];
    while(A.d>1){A.d-=1;const w=[wFL,wFR,wRL,wRR][(Math.random()*4)|0];const vx=Math.sin(p.h)*p.vf,vz=Math.cos(p.h)*p.vf;
      FX.dust(w[0],.2,w[1],vx,vz,col,Math.min(1.3,.5+sp/50));if(key==='grass'||key==='snow'||key==='dirt')if(Math.random()<.5)FX.flecks(w[0],.2,w[1],vx,vz,col);}}
  else A.d=0;
}

function updateOthers(dt){
  const r=race,p=r.player;
  if(r.mode==='online')Online.update(dt);
  for(const a of r.ai){
    const i=wrapI(a.dist/TRACK.step),curve=Math.abs(TRACK.pts[wrapI(i+22)].curve)+Math.abs(TRACK.pts[i].curve)*.4;
    const band=1+clamp((p.dist-a.dist)/600,-.12,.12);
    let target=a.base*band/(1+curve*.75);
    if(r.plan&&physMode()==='sim')target=Math.min(target,r.plan[wrapI(i+3)]*(a.skill||.9)*band);
    let lane=a.line;
    for(const t of r.traffic){let g=(((t.dist-a.dist)%TRACK.len)+TRACK.len)%TRACK.len;if(g<32&&Math.abs(t.lat-lane)<2.6)lane=t.lat+(t.lat>0?-4.2:4.2);}
    // Keep passing decisions for a short interval so two rivals do not weave together.
    a.passTime=Math.max(0,(a.passTime||0)-dt);
    for(const other of r.ai){
      if(other===a)continue;
      const gap=(other.dist-a.dist+TRACK.len)%TRACK.len;
      if(gap>32||Math.abs(a.lat-other.lat)>2.5)continue;
      if(!a.passTime&&a.vf>other.vf-.5){
        const side=other.lat>0?-1:1;
        const proposal=clamp(other.lat+side*4,-8,8);
        const blocked=o=>o!==a&&Math.abs(o.dist-a.dist)<14&&Math.abs(o.lat-proposal)<2.6;
        if(!r.ai.some(blocked)&&!r.traffic.some(blocked)&&!blocked(p)){
          a.passLane=proposal;a.passTime=1.65;
        }
      }
      if(gap<11)target=Math.min(target,Math.max(0,other.vf+gap-7));
    }
    if(a.passTime)lane=a.passLane;
    a.lat+=clamp(lane-a.lat,-6*dt,6*dt);
    a.brake=target<a.vf-2;a.vf+=clamp(target-a.vf,-28*dt,10*dt);a.dist+=a.vf*dt;
    const q=trackAt(a.dist,a.lat);a.steer=clamp(-TRACK.pts[i].curve*2,-1,1);a.roll=lerp(a.roll,a.steer*clamp(a.vf/50,0,1)*.08,dt*5);a.x=q.x;a.z=q.z;a.h=q.h;a.spin+=a.vf*dt/.38;
  }
  for(const t of r.traffic){
    let ahead=1e9;
    for(const o of r.traffic)if(o!==t&&o.dir===t.dir&&Math.abs(o.lat-t.lat)<2){const g=((((o.dist-t.dist)*t.dir)%TRACK.len)+TRACK.len)%TRACK.len;ahead=Math.min(ahead,g);}
    const curve=Math.abs(TRACK.pts[wrapI(t.dist/TRACK.step+14*t.dir)].curve);
    const target=ahead<14?t.v*.4:t.v/(1+curve*.5);
    t.brake=target<t.vf-1;t.vf+=clamp(target-t.vf,-12*dt,5*dt);t.dist+=t.vf*t.dir*dt;
    if(t.signal<=0&&Math.random()<dt*.05){t.line=Math.sign(t.line)*(Math.abs(t.line)>4?2.6:6.8);t.signal=3;}
    t.signal-=dt;t.lat+=clamp((t.signal<2?t.line:t.lat)-t.lat,-1.8*dt,1.8*dt);
    const q=trackAt(t.dist,t.lat);t.x=q.x;t.z=q.z;t.h=q.h+(t.dir<0?Math.PI:0);t.spin+=t.vf*dt/.38;
  }
  // collisions, near misses, drafting
  const fx=Math.sin(p.h),fz=Math.cos(p.h);
  for(const o of [...r.traffic,...r.ai]){
    const dx=o.x-p.x,dz=o.z-p.z,d=Math.hypot(dx,dz);
    if(d>30){o.near=false;continue;}
    const f=dx*fx+dz*fz,s=Math.abs(-dx*fz+dz*fx);
    if(p.y<1.3&&Math.abs(f)<4.3&&s<1.95){
      const push=1.97-s,side=(-dx*fz+dz*fx)>0?-1:1;p.x+=-fz*side*push;p.z+=fx*side*push;
      if(!o.hit){o.hit=true;const oncoming=o.dir<0;
        if(physMode()==='sim'){
          const closing=Math.max(0,Math.sign(f)*(p.vf-o.vf*Math.cos(p.h-o.h)));
          const impulse=closing*1.12*1500/(1500+r.cfg.m);
          p.vf-=Math.sign(f)*impulse;
          o.vf=clamp(o.vf+Math.sign(f)*impulse*(oncoming?-1:1)*.55,0,100);
          if(!oncoming&&o.skill){o.passLane=clamp(o.lat-side*1.3,-8,8);o.passTime=.6;}
          const panel=side>0?'rightHit':'leftHit';
          p[panel]=Math.min(1,(p[panel]||0)+impulse*impulse/800);
        }else p.vf*=oncoming?.35:(f>0?.72:.94);if(p.ph)p.ph.r+=(f>0?-side:side)*clamp(Math.abs(p.vf)/70,.1,1)*1.3;r.shake=.4;spark((p.x+o.x)/2,.7,(p.z+o.z)/2,25,[1,.6,.2],10,.4,.13);Sound.beep(70,.3,'sawtooth',.35,-30);}
      o.near=false;continue;
    }
    o.hit=false;
    if(f>4&&f<18&&s<1.8&&p.vf>30&&o.dir!==-1&&p.y<1)r.nitro=Math.min(1,r.nitro+dt*.12);
    if(o.dir!==undefined){
      if(Math.abs(f)<4&&s<3.6&&p.y<1.3&&p.vf>33)o.near=true;
      else if(o.near&&Math.abs(f)>=4){o.near=false;r.nitro=Math.min(1,r.nitro+.2);r.slow=.45;reward(75,'NEAR MISS');Sound.beep(700,.2,'triangle',.2,-300);}
    }
  }
}
function step(dt){
  const r=race;
  if(r.count>0){r.count-=dt;const n=Math.ceil(r.count-.6);
    if(n!==r.lastCount&&n>=0&&n<=3){r.lastCount=n;toast(n?String(n):'GO!');Sound.beep(n?440:880,.25,'square',.2);}
    if(r.count>.6){Sound.engine(keys.KeyW||keys.ArrowUp?5200:1100,.1);return;}}
  r.t+=dt;
  if(!r.finished){updatePlayer(dt);vehicleEffects(dt);} else {const p=r.player;p.vf*=Math.exp(-dt*.8);p.dist+=p.vf*dt;const q=trackAt(p.dist,p.lat);p.x=q.x;p.z=q.z;p.h=q.h;p.y=Math.max(0,p.y-8*dt);r.boosting=false;}
  if(r.mode==='lab'){Lab.step(r,dt);FX.update(dt);FX.marksUpdate(dt);const k=Math.abs(r.player.vf)*3.6,g=k<1?0:Math.min(6,Math.floor(k/58));r.rpm=r.player.ph.tel.rpm??clamp(1100+((k-g*58)/58)*5200+g*330,900,8600);Sound.drive(r);return;}
  updateOthers(dt);
  const p=r.player,laps=lapsOf(r);
  if(!(r.mode==='online'&&r.finished))r.place=1+r.ai.filter(a=>a.dist>p.dist).length+r.remotes.filter(a=>!a.gone&&(a.finT!=null||a.dist>p.dist)).length;
  if(r.mode==='online'&&r.finished&&!r.completed&&(Online.allDone()||r.t-r.finT>10))completeRace(r);   // everyone is in (or 10 s passed)
  const lap=clamp(Math.floor(p.dist/TRACK.len)+1,1,laps);
  if(lap>r.lapShown){r.lapShown=lap;toast(lap===laps?'FINAL LAP':'LAP '+lap);}
  if(!r.finished&&p.dist>=laps*TRACK.len)finish();
  FX.update(dt);FX.marksUpdate(dt);
  const kmh=Math.abs(p.vf)*3.6,gear=kmh<1?0:Math.min(6,Math.floor(kmh/58)),rpm=clamp(1100+((kmh-gear*58)/58)*5200+gear*330,900,8600);
  const engine=physMode()==='sim'?p.ph.tel:null;
  r.rpm=engine?.rpm??rpm;r.gear=engine?.gear??gear+1;
  Sound.drive(r);
}
const ORD=['1st 🥇','2nd 🥈','3rd 🥉','4th','5th','6th'];
function myName(){return (typeof currentPlayer!=='undefined'&&currentPlayer&&currentPlayer.username)||'Guest';}
function standingsOf(r){
  const online=r.mode==='online';
  const L=[{name:myName(),racer:r.player,isPlayer:true,fin:r.finished?r.finT:null,dist:r.player.dist}];
  for(const a of r.ai)L.push({name:a.name,racer:a,isPlayer:false,fin:null,dist:a.dist});
  for(const a of r.remotes)if(!a.gone)L.push({name:a.name,racer:a,isPlayer:false,fin:a.finT,dist:a.dist});
  L.sort((x,y)=>{
    if(online){const fx=x.fin!=null,fy=y.fin!=null;if(fx&&fy)return x.fin-y.fin;if(fx!==fy)return fx?-1:1;}
    return y.dist-x.dist;});
  return L;
}
function finish(){
  const r=race;r.finished=true;r.flight=false;r.finT=r.t;
  if(r.mode==='online'){Online.flush();toast('Finished! Waiting for the others…');return;}   // step() calls completeRace when everyone is in
  if(r.mode==='race')r.final=standingsOf(r);                                                // frozen at the line
  setTimeout(()=>{if(race===r)completeRace(r);},1600);
}
function completeRace(r){
  if(race!==r||r.completed)return;r.completed=true;
  let prize=0,title,sub,final=null;
  const time=r.finT,key='trial-v10-'+(Save.d.map==='city'?'':Save.d.map+'-')+r.spec.id;
  if(r.mode==='race'||r.mode==='online'){
    final=r.final||standingsOf(r);r.final=final;
    r.place=final.findIndex(x=>x.isPlayer)+1;
    prize=PRIZES[Math.min(r.place,PRIZES.length)-1];
    title=ORD[Math.min(r.place,6)-1]+' Place!';
    sub=`Race time ${time.toFixed(2)}s`;
    if(r.mode==='online'&&typeof reportOnlineResult==='function')reportOnlineResult(r.place,time);
  } else {
    const best=Save.d.records[key];
    if(!best||time<best){Save.d.records[key]=time;prize=1500;title='New Record! 🏆';}
    else{prize=300;title='Time Trial Done';}
    sub=`Your time ${time.toFixed(2)}s · Best ${Save.d.records[key].toFixed(2)}s`;
  }
  const total=prize+r.earned;
  Save.d.coins+=total;Save.d.xp=(Save.d.xp||0)+total+200;if(r.place===1&&final)Save.d.gems=(Save.d.gems||0)+1;Save.store();   // xp fills the level bar, a win earns a gem
  const show=()=>showResults(r,{title,sub,total,prize,final});
  if(final&&final.length>=2&&typeof Podium!=='undefined')Podium.start(final.map(f=>({name:f.name,racer:f.racer})),show);   // ceremony, then the results card
  else show();
}
function showResults(r,o){
  if(race!==r)return;
  state='race';$('hud').hidden=false;$('podiumSkip').hidden=true;
  $('resTitle').textContent=o.title;
  $('resSub').textContent=o.sub;
  $('resCoins').textContent=`+${fmt(o.total)} 🪙  (prize ${fmt(o.prize)} + track ${fmt(r.earned)})`+(r.place===1&&o.final?'   +1 💎':'');
  let standingsEl=document.getElementById('raceStandings');
  if(!standingsEl){standingsEl=document.createElement('div');standingsEl.id='raceStandings';$('resCoins').after(standingsEl);}
  const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icons=['🥇','🥈','🥉','4️⃣','5️⃣','6️⃣'];
  standingsEl.innerHTML=o.final?`<div class="standings-title">Final Standings</div>`+o.final.map((x,i)=>
    `<div class="standing-row ${x.isPlayer?'standing-you':''}"><span class="standing-pos">${icons[i]||i+1}</span><span class="standing-name">${esc(x.name)}${x.isPlayer?' (You)':''}</span></div>`).join(''):'';
  const b=$('adDouble');b.hidden=true;
  Ads.offer('double-coins',show=>{if(race!==r)return;b.hidden=false;b.onclick=()=>{b.hidden=true;show();};},
    ()=>{Save.d.coins+=o.total;Save.store();$('resCoins').textContent=`+${fmt(o.total*2)} coins`;});
  $('results').hidden=false;$('touch').hidden=true;
}

$('resLobby').onclick=()=>{
  $('results').hidden=true;
  // Remove standings for next race
  const s=document.getElementById('raceStandings');
  if(s) s.remove();
  Ads.between('after-race',toLobby);
};

/* ---------------- drawing ---------------- */
const homeShift=[0,0],driverSlot=[2.45,.8];
// ── the driver who stands next to the car in the garage / home screen ──
let lobbyDrv=null,lobbyDrvKey='',driverShadow=null;
function getLobbyDriver(cu){
  const name=(typeof currentPlayer!=='undefined'&&currentPlayer&&currentPlayer.username)||'Guest',key=cu.color+'|'+name;
  if(lobbyDrv&&key===lobbyDrvKey)return lobbyDrv;
  if(lobbyDrv)Driver.free(gl,lobbyDrv);
  let h=7;for(const ch of name)h=(h*31+ch.charCodeAt(0))>>>0;
  const suit=hex(cu.color);
  lobbyDrv=Driver.build({suit,accent:[1,1,1],skin:[[.96,.80,.69],[.80,.58,.42],[.58,.40,.28],[.90,.70,.55]][h%4],
    hair:[[.1,.08,.07],[.36,.21,.10],[.76,.60,.26],[.16,.16,.19]][(h>>>3)%4],hairStyle:(h>>>5)%3,female:(h%5)===0,helmet:suit.map(v=>Math.min(1,v*1.15+.05))});
  lobbyDrvKey=key;
  if(!driverShadow){const m=new Mesh();for(let i=0;i<20;i++){const a=i/20*6.2832,b=(i+1)/20*6.2832;m.tri([0,0,0],[Math.cos(a)*.62,0,Math.sin(a)*.62],[Math.cos(b)*.62,0,Math.sin(b)*.62],[0,0,0]);}driverShadow=m.build(gl);}
  return lobbyDrv;
}
function drawLobby(dt){
  const env={sunDir:[.3,.8,.45],sunCol:[.85,.88,1],sky:[.40,.44,.62],ground:[.12,.10,.18],fog:[.025,.028,.05],lamp:[.9,.9,1],fogD:.022,wet:1,dim:.6};
  swapT=Math.min(1,swapT+dt*1.6);const e=1-Math.pow(1-swapT,3);
  const asp=R.canvas.width/R.canvas.height,home=window.homeView!=='garage',a=home?.84+.22*Math.sin(clock*.24):clock*.22+.6,rad=(asp<1?6.8/Math.max(asp,.45):home?Math.max(7.3,10/asp):7.4)+(1-e)*2.5;
  const eye=[Math.sin(a)*rad,2.3+(1-e)*1.2,Math.cos(a)*rad];
  // Home screen: slide the car to the right/lower part of the screen so the menu has room on the left
  const wantX=home?(asp>1?.29:0):0,wantY=home?(asp>1?-.14:.04):0;
  homeShift[0]+=(wantX-homeShift[0])*Math.min(1,dt*4);homeShift[1]+=(wantY-homeShift[1])*Math.min(1,dt*4);
  const vp=M.mul([1,0,0,0,0,1,0,0,0,0,1,0,homeShift[0],homeShift[1],0,1],M.mul(M.persp(.74,asp,.1,200),M.look(eye,[0,asp<1?-.2:.3,0])));
  post.begin(high());gl.viewport(0,0,R.canvas.width,R.canvas.height);gl.clearColor(.025,.028,.05,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  R.begin(vp,eye,env);
  const cu=Save.custom(car().id),stc={pilot:home?getLobbyDriver(cu):null,pos:[0,0,(1-e)*-6],h:0,paint:hex(cu.color),finish:cu.finish,spin:(1-e)*14};
  drawCar(R,lobbyCar,{...stc,mirror:true});
  R.blend(true,false);R.draw(room.floor);R.blend(false);
  R.draw(room.room);
  R.blend(true,true);R.draw(lobbyCar.glow,M.trs(stc.pos));R.blend(false);
  drawCar(R,lobbyCar,stc);
  if(!home && typeof Driver!=='undefined'){                         // the driver, standing by the car with the helmet in hand
    const D=getLobbyDriver(cu),home=window.homeView!=='garage';
    // placed relative to the camera so he always stays beside the car, never in front of the menu
    const wantR=asp<1.25?-1.4:(home?2.45:-2.05),wantD=asp<1.25?1.0:(home?.8:1.0);
    driverSlot[0]+=(wantR-driverSlot[0])*Math.min(1,dt*3);driverSlot[1]+=(wantD-driverSlot[1])*Math.min(1,dt*3);
    const tcx=Math.sin(a),tcz=Math.cos(a),dp=[tcx*driverSlot[1]+tcz*driverSlot[0],0,tcz*driverSlot[1]-tcx*driverSlot[0]];
    const dbase=M.trs(dp,Math.atan2(eye[0]-dp[0],eye[2]-dp[2])+(home?-.45:.45)),pose=Driver.idle(clock,1);
    R.blend(true,false,.4);gl.depthMask(false);R.draw(driverShadow,M.trs([dp[0],.012,dp[2]]));gl.depthMask(true);R.blend(false);
    Driver.draw(R,D,dbase,pose);Driver.drawHelmet(R,D,Driver.helmetMatrix(dbase,pose,1));
  }
  R.blend(true,true);gl.depthMask(false);R.draw(room.beams);gl.depthMask(true);R.blend(false);
  post.end(.15);
}
function camera(dt){
  const r=race,p=r.player,fx=Math.sin(p.h),fz=Math.cos(p.h),spd=clamp(Math.abs(p.vf)/100,0,1);
  const asp=R.canvas.width/R.canvas.height;
  let eye,tgt,fov=1.0+spd*.14+(r.boosting?.16:0)+(r.flight?.12:0);
  const L=(f,u,s=0)=>[p.x+fx*f-fz*s,p.y+u,p.z+fz*f+fx*s];
  if(camMode<2){
    const back=(camMode?10.6:6.35)+spd*.92+(r.boosting?.82:0)+(r.flight?1.4:0);
    const up=Visual.height+(camMode?1.8:0)+clamp(-p.vy*.045,-.45,.7);
    const want=[-back,up];
    if(!r.cam)r.cam={h:p.h,back:want[0],up:want[1]};
    const slide=(p.ph&&physMode()==='sim'&&p.y<.3)?clamp(p.ph.tel.beta||0,-.9,.9)*.4:0;
    let dh=p.h+slide-r.cam.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));r.cam.h+=dh*(1-Math.exp(-dt/(Visual.lag*(camMode?1.45:1))));
    r.cam.back=lerp(r.cam.back,want[0],Math.min(1,dt*4));r.cam.up=lerp(r.cam.up,want[1],Math.min(1,dt*4));
    const hx=Math.sin(r.cam.h),hz=Math.cos(r.cam.h);
    // Sweep the boom against the same variable-width boundary used for car contact.
    let safe=-r.cam.back;
    if(r.mode!=='lab'){
      for(let d=1;d<=safe;d+=.4){
        const q=nearest(p.x-hx*d,p.z-hz*d,p.idx,10);
        if(Math.abs(q.lat)>railAt(q.i,Math.sign(q.lat))-.42){
          safe=Math.max(1.15,d-.55);break;
        }
      }
      for(const o of [...r.ai,...r.traffic,...r.remotes]){
        const dx=p.x-o.x,dz=p.z-o.z,d=dx*hx+dz*hz;
        if(d>2&&d<safe+2&&Math.abs(dx*hz-dz*hx)<1.35&&Math.abs(p.y-o.y)<1.4)
          r.cam.up=Math.max(r.cam.up,3.25);
      }
    }
    r.cam.arm=Math.min(safe,(r.cam.arm??safe)+dt*9);
    const lift=Math.max(0,3.6-r.cam.arm)*.56;
    eye=[p.x-hx*r.cam.arm,p.y+r.cam.up+lift,p.z-hz*r.cam.arm];tgt=L(5+spd*3,.88);
  }else if(camMode===2){const sway=clamp(p.ph.ay*.002,-.05,.05);
    eye=L(-.29-clamp(p.ph.ax*.003,-.05,.05),1.21-p.squat*.42,-.38+sway);
    tgt=L(12,.52-p.pitch*2,-.38-p.steer*.42);fov=1.08+(r.boosting?.12:0);}
  else{eye=L(r.spec.s.len*.30,r.spec.s.hood+.3);tgt=L(20,.8);fov+=.08;}
  if(asp<1)fov=Math.min(1.5,fov+.25);
  if(r.slow>0)fov-=.2*Math.min(1,r.slow*2);
  r.shake*=Math.exp(-5*dt);
  const shake=Visual.shake*(r.shake*.28+(r.boosting?.013:0)+
    Math.abs(p.ph.hv)*.025+Math.abs(p.ph.ax)*.00065+spd*(SURF_CUR.dust?.057:.006));
  eye[0]+=Math.sin(clock*49)*shake;eye[1]+=Math.sin(clock*67)*shake;
  if(r.transition>0){
    r.transition=Math.max(0,r.transition-dt);
    fov+=.09*Math.sin(Math.PI*r.transition/.24);
  }
  if(r.mode!=='lab'){eye[1]+=terrainY(eye[2]);tgt[1]+=terrainY(tgt[2]);}
  return {eye,tgt,fov};
}
function drawScene(vp,eye,env,opt){
  const r=race,p=r.player;R.begin(vp,eye,env);
  const all=[p,...r.ai,...r.traffic,...r.remotes.filter(a=>!a.gone)],st=(c,extra)=>({pos:[c.x,c.y,c.z],h:c.h,paint:c.paint,finish:c.finish,spin:c.spin,steer:c.steer,wing:c.wing,squat:c.squat,roll:c.roll,pitch:c.pitch,spinR:c.spinR,road:c.ph?.road,leftHit:c.leftHit,rightHit:c.rightHit,
    brake:c.brake||c.ph?.brk>.08,reverse:c.vf<-.5,ax:c.ph?.ax,ay:c.ph?.ay,hit:c===p?r.shake:0,
    far:(c.x-eye[0])**2+(c.z-eye[2])**2>45**2,
    pilot:!extra?.mirror && (c===p||(c.x-eye[0])**2+(c.z-eye[2])**2<(economy()?10:32)**2)?getLobbyDriver(Save.custom(r.spec.id)):null,...extra});
  const vis=all.filter(c=>(c.x-eye[0])**2+(c.z-eye[2])**2<(economy()?125:220)**2&&!(c===p&&opt.hideSelf));
  if(r.mode==='lab'){const L=Lab.mesh;R.draw(L.ground);R.draw(L.patches);R.draw(L.lines);FX.marksDraw(R,gl);
    if(!opt.hideSelf)drawCar(R,p.model,st(p));R.blend(true,true);gl.depthMask(false);R.draw(p.model.glow,M.trs([p.x,0,p.z],p.h));gl.depthMask(true);R.blend(false);FX.draw(R,gl);return;}
  if(!economy()&&env.wet>0&&!opt.lite)for(const c of vis)drawCar(R,c.model,st(c,{mirror:true}));
  if(!economy()&&env.wet>0&&!opt.lite)R.blend(true,false,.9);R.draw(world.road);R.blend(false);
  R.draw(world.ground);R.draw(world.city);R.draw(world.deco);R.draw(world.pads);FX.marksDraw(R,gl);
  for(const c of r.coins)if(!c.gone&&(c.x-eye[0])**2+(c.z-eye[2])**2<200*200)R.draw(world.coin,M.trs([c.x,c.y+Math.sin(clock*3+c.x)*.12,c.z],clock*3));
  for(const c of vis)drawCar(R,c.model,st(c));
  R.blend(true,true);gl.depthMask(false);
  for(const c of [p,...r.ai,...r.remotes])if(vis.includes(c)&&c.y<1)R.draw(c.model.glow,M.trs([c.x,0,c.z],c.h));
  gl.depthMask(true);R.blend(false);
  const pts=[];const dot=(x,y,z,c,a,s)=>pts.push(x,y,z,c[0],c[1],c[2],a,s);
  const local=(c,f,u,s)=>{const fx=Math.sin(c.h),fz=Math.cos(c.h);return [c.x+fx*f-fz*s,c.y+u,c.z+fz*f+fx*s];};
  if(r.indicator && !opt.hideSelf && Math.sin(clock*8)>0){
    const shape=r.spec.s;
    for(const end of [-1,1])dot(...local(p,end*(shape.len*.5+.091),
      end<0?shape.deck*.9-.13:shape.nose,r.indicator*shape.w*.35),[1,.37,.02],1,.49);
  }
  if(Visual.particles && !opt.hideSelf && p.ph.thr>.18 && !r.flight){
    for(const s of [-1,1])for(let i=0;i<6;i++){
      const t=(clock*2+i/6)%1;
      dot(...local(p,-r.spec.s.len/2-.14-t*.58,.36+t*t*.14,s*r.spec.s.w*.15),[.62,.66,.73],.09*(1-t),.075+t*.18);
    }
  }
  if(Visual.particles&&(r.boosting||r.flight)&&!opt.hideSelf)for(let i=0;i<46*particleRate();i++){const k=Math.random(),s=(i%2?1:-1)*p.model.spec.s.w*.15,
    q=local(p,-p.model.spec.s.len/2-.1-k*1.5,.4+(Math.random()-.5)*.12*k,s);dot(...q,k<.3?[.25,.55,1]:[1,.45,.08],(1-k)*.8,.45*(1-k*.6));}
  for(const t of r.traffic){if((t.x-eye[0])**2+(t.z-eye[2])**2>150*150)continue;const L2=t.model.spec.s.len/2,W2=t.model.spec.s.w/2;
    if(t.brake)for(const s of [-.5,.5])dot(...local(t,-L2-.1,.8,s*W2*1.4),[1,.05,.02],.95,.55);
    if(t.signal>0&&Math.sin(clock*12)>0){const s=(t.line-t.lat)*t.dir>0?1:-1;dot(...local(t,-L2-.08,.75,s*W2*.95),[1,.6,0],1,.4);dot(...local(t,L2+.08,.6,s*W2*.8),[1,.6,0],1,.35);}}
  FX.draw(R,gl);
  R.particles(pts,gl.POINTS,true);
}
function inTunnel(r){
  const i=r.player.idx;
  return r.mode!=='lab' && i>=TRACK.tunnel && i<TRACK.tunnel+64 && r.player.y<10;
}
const precipitation=new Float32Array(900*16);
function drawRain(env,eye){
  if(!Visual.particles||!env.rain||inTunnel(race))return;
  if(MAP===MAPS.snow&&race.mode!=='lab'){
    const flakes=precipitation;let offset=0;
    for(let i=0;i<650*env.rain*particleRate();i++){
      const t=clock+i;
      flakes[offset++]=eye[0]+(i*17.33)%46-23+Math.sin(t)+env.wind[0]*Math.sin(clock);
      flakes[offset++]=15-(clock*3*Visual.velocity+i*2.73)%15;
      flakes[offset++]=eye[2]+(i*5.73)%46-23;
      flakes[offset++]=.92;flakes[offset++]=.96;flakes[offset++]=1;
      flakes[offset++]=.76*Visual.opacity;flakes[offset++]=.082*Visual.size;
    }
    if(offset)R.particles(flakes,gl.POINTS,true,false,offset/8);return;
  }
  const out=precipitation,n=Math.floor(900*env.rain*particleRate()),p=race.player,vx=Math.sin(p.h)*p.vf*.02,vz=Math.cos(p.h)*p.vf*.02;
  for(let i=0;i<n;i++){const a=(i*127.1)%50-25,b=(i*311.7)%50-25,y=18-((clock*22*Visual.velocity+i*7.3)%18);
    for(let j=0;j<2;j++){
      let o=i*16+j*8;
      out[o++]=eye[0]+a-(vx+env.wind[0])*.6*j;out[o++]=y+j*.75*Visual.size;out[o++]=eye[2]+b-(vz+env.wind[1])*.6*j;
      out[o++]=.6;out[o++]=.7;out[o++]=.9;out[o++]=j?0:.22*Visual.opacity;out[o]=1;
    }
  }
  if(n)R.particles(out,gl.LINES,false,true,n*2);
}
function drawRace(dt){
  const r=race,p=r.player,W=R.canvas.width,H=R.canvas.height;
  const env={...climate(r),clock};
  if(inTunnel(r))env.wet=0;
  const c=camera(dt),proj=M.persp(c.fov,W/H,.08,900),vp=M.mul(proj,M.look(c.eye,c.tgt));r.vp=vp;
  post.on=high()&&Visual.post;
  try{R.light.prepare(c,env,W/H);}catch(e){
    console.warn('Lighting fallback',e);R.failed=true;gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  post.begin(high());
  gl.viewport(0,0,W,H);gl.clearColor(env.fog[0],env.fog[1],env.fog[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  post.drawSky(c.eye,c.tgt,c.fov,W/H,env,clock);
  const cockpitView=camMode===2;
  drawScene(vp,c.eye,env,{hideSelf:cockpitView||camMode===3});
  drawRain(env,c.eye);
  if(cockpitView){
    // rear view mirror: second pass, flipped left to right
    const mw=Math.round(W*.2),mh=Math.round(H*.12),mx=Math.round((W-mw)/2),my=Math.round(H-mh-H*.13);
    gl.enable(gl.SCISSOR_TEST);gl.scissor(mx-4,my-4,mw+8,mh+8);gl.clearColor(.02,.02,.025,1);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.scissor(mx,my,mw,mh);gl.viewport(mx,my,mw,mh);gl.clearColor(env.fog[0],env.fog[1],env.fog[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const fx=Math.sin(p.h),fz=Math.cos(p.h),eye=[p.x-fx*1.5,p.y+1.5+terrainY(p.z-fz*1.5,env.relief),p.z-fz*1.5];
    const flip=M.persp(.6,mw/mh,.2,500);flip[0]*=-1;
    drawScene(M.mul(flip,M.look(eye,[p.x-fx*20,p.y+1+terrainY(p.z-fz*20,env.relief),p.z-fz*20])),eye,env,{hideSelf:true,lite:true});
    gl.disable(gl.SCISSOR_TEST);gl.viewport(0,0,W,H);
    gl.clear(gl.DEPTH_BUFFER_BIT);R.begin(vp,c.eye,env);
    const base=M.trs([p.x,p.y-p.squat,p.z],p.h,p.pitch,p.roll);
    Driver.drive(R,getLobbyDriver(Save.custom(r.spec.id)),base,cockpit,
      {steer:p.steer,ax:p.ph.ax,ay:p.ph.ay,hit:r.shake},true);
    // pin the digital cluster to the dashboard
    const at=[.38,.945,.62],m=base,w=[0,1,2].map(i=>m[i]*at[0]+m[4+i]*at[1]+m[8+i]*at[2]+m[12+i]);
    w[1]+=terrainY(w[2],env.relief);
    const cl=[0,1,3].map(i=>vp[i]*w[0]+vp[4+i]*w[1]+vp[8+i]*w[2]+vp[12+i]);
    const e=$('cluster');e.hidden=false;e.style.left=((cl[0]/cl[2])*.5+.5)*innerWidth+'px';e.style.top=(.5-(cl[1]/cl[2])*.5)*innerHeight+'px';
    const arrow=r.indicator&&Math.sin(clock*8)>0?(r.indicator<0?'◀ ':'▶ '):'';
    e.innerHTML=`<b>${arrow}${Math.round(Math.abs(p.vf)*3.6)}</b><small>KM/H · ${p.vf<-.5?'R':'G'+(r.gear||1)}${p.ph.brk>.12?' · BRAKE':''}</small><i style="width:${(r.rpm||900)/86}%"></i>`;
  }else $('cluster').hidden=true;
  post.end();finishCameraSwitch(r);
}

/* ---------------- HUD ---------------- */
const map=$('map').getContext('2d'),fxc=$('fx'),fx=fxc.getContext('2d');
function hud(){
  const r=race,p=r.player,laps=lapsOf(r);
  $('pos').textContent=r.mode==='trial'?'Time Trial':`${['1st','2nd','3rd','4th','5th','6th'][Math.min(5,Math.max(0,r.place-1))]} / ${r.total}`;
  $('lap').textContent=`Lap ${r.lapShown} / ${laps} · ${r.t.toFixed(1)} s`;
  $('hcoins').textContent=fmt(Gifts.total()+(r.finished?0:r.earned));
  const gear=p.vf<-.5?'R':manual()?r.manualGear:r.gear||p.ph.tel.gear||1;
  const sector=1+Math.floor(Math.max(0,p.dist)%TRACK.len*4/TRACK.len);
  $('driveData').textContent=(manual()?'M':'A')+gear+' · '+Math.round(r.rpm||900)+' RPM'+(r.mode==='lab'?'':' · S'+sector+'/4');
  $('speed').textContent=Math.round(Math.abs(p.vf)*3.6);$('rpm').style.width=(r.rpm||900)/86+'%';
  $('nitroBar').style.width=r.nitro*100+'%';$('flyBar').style.width=(r.flight?r.fly/r.flyMax:(r.nitro>.98&&p.vf*3.6>220?1:0))*100+'%';
  if(r.mode==='lab'){$('pos').textContent='HANDLING LAB';$('lap').textContent=r.t.toFixed(1)+' s';map.clearRect(0,0,180,180);fxc.width=innerWidth;return;}
  map.clearRect(0,0,180,180);map.save();map.translate(90,90);map.rotate(p.h+Math.PI);map.translate(p.x*.55,-0+p.z*-.55);
  // screen space: x mirrored so that right stays right
  map.restore();map.save();map.translate(90,110);
  const fxh=Math.sin(p.h),fzh=Math.cos(p.h),to=(x,z)=>{const dx=x-p.x,dz=z-p.z;return [(-dx*fzh+dz*fxh)*.55,-(dx*fxh+dz*fzh)*.55];};
  map.lineWidth=10;map.strokeStyle='#8b93a7';map.beginPath();
  for(let i=0;i<=NS;i+=6){const t=TRACK.pts[i%NS],q=to(t.x,t.z);i?map.lineTo(...q):map.moveTo(...q);}map.stroke();
  map.lineWidth=5;map.strokeStyle='#4deaff';map.beginPath();
  for(let i=0;i<NS;i+=3){
    const t=TRACK.pts[i],q=to(t.x-t.tz*t.branch,t.z+t.tx*t.branch);
    if(Math.abs(t.branch)<4)map.moveTo(...q);else map.lineTo(...q);
  }
  map.stroke();
  const blip=(o,c,s)=>{const q=to(o.x,o.z);map.fillStyle=c;map.beginPath();map.arc(q[0],q[1],s,0,7);map.fill();};
  r.traffic.forEach(t=>blip(t,'#e5e7eb',2.5));r.ai.forEach(a=>blip(a,'#ff3d8b',4));r.remotes.forEach(a=>{if(!a.gone)blip(a,'#34d399',4.5);});
  map.fillStyle='#22d3ee';map.beginPath();map.moveTo(0,-8);map.lineTo(6,7);map.lineTo(-6,7);map.fill();map.restore();
  // screen effects: speed streaks, rain on the glass, pad flash
  const w=fxc.width=innerWidth,h=fxc.height=innerHeight,env=climate(r);
  const s=clamp((Math.abs(p.vf)-55)/45,0,1)+(r.boosting?.6:0);
  if(s>0){fx.strokeStyle=`rgba(200,225,255,${.16*s})`;fx.lineWidth=1.5;fx.beginPath();
    for(let i=0;i<34;i++){const a=Math.random()*6.283,d=Math.max(w,h)*(.38+Math.random()*.2),l=40+Math.random()*130*s;
      fx.moveTo(w/2+Math.cos(a)*d,h/2+Math.sin(a)*d);fx.lineTo(w/2+Math.cos(a)*(d+l),h/2+Math.sin(a)*(d+l));}fx.stroke();}
  if(camMode===2){
    const glass=fx.createLinearGradient(0,0,0,h*.61);
    glass.addColorStop(0,'rgba(31,85,113,.32)');glass.addColorStop(.33,'rgba(92,168,218,.027)');
    glass.addColorStop(.8,'rgba(175,209,238,.014)');glass.addColorStop(1,'rgba(166,222,255,.07)');
    fx.fillStyle=glass;fx.fillRect(0,0,w,h*.61);
  }
  if(Visual.particles&&camMode===2&&env.rain&&MAP!==MAPS.snow&&!inTunnel(r)){fx.strokeStyle='rgba(190,215,255,.22)';fx.beginPath();
    for(let i=0;i<60*env.rain;i++){const x=(i*173.3)%w,y=((i*97.7)+clock*(60+Math.abs(p.vf)*4))%(h*.55);fx.moveTo(x,y);fx.lineTo(x+(x-w/2)*.02,y+6+Math.abs(p.vf)*.25);}fx.stroke();}
  r.padGlow=(r.padGlow||0)*.93;
  if(r.padGlow>.03){fx.fillStyle=`rgba(40,220,255,${r.padGlow*.18})`;fx.fillRect(0,0,w,h);}
  // user names above the other online drivers
  if(r.mode==='online'&&r.vp){const vp=r.vp;fx.textAlign='center';
    for(const a of r.remotes){if(a.gone)continue;const X=a.x,Y=a.y+1.9,Z=a.z;
      if((X-p.x)**2+(Z-p.z)**2>150*150)continue;
      const cw=vp[3]*X+vp[7]*Y+vp[11]*Z+vp[15];if(cw<=.5)continue;
      const sx=((vp[0]*X+vp[4]*Y+vp[8]*Z+vp[12])/cw*.5+.5)*w,sy=(.5-(vp[1]*X+vp[5]*Y+vp[9]*Z+vp[13])/cw*.5)*h;
      const fs=clamp(300/cw+9,11,17),label=a.name+(a.finT!=null?' 🏁':'');fx.font=`700 ${fs}px system-ui,sans-serif`;
      const tw=fx.measureText(label).width;fx.fillStyle='#0b1020b8';fx.fillRect(sx-tw/2-6,sy-fs,tw+12,fs+7);
      fx.fillStyle='#fff';fx.fillText(label,sx,sy);}}
  $('slowmo').style.opacity=r.slow>0?1:0;
}

let last=performance.now();
function loop(now){
  const limit=Visual.fps||({touch:30,low:60}[Save.d.gfx]||0);
  if(limit&&now-last<1000/limit-.65){requestAnimationFrame(loop);return;}
  const dt=Math.min(.1,(now-last)/1000);last=now;R.resize();
  if(state==='lobby'){clock+=dt;drawLobby(dt);}
  else if(state==='podium'){clock+=dt;Podium.frame(dt);}
  else if(race){
    if(!race.paused){
      race.slow=Math.max(0,race.slow-dt);
      const sim=dt*(race.slow>0?.45:1);clock+=sim;
      const active=race;
      active.residual=(active.residual||0)+sim;
      while(race===active && active.residual+1e-10>=1/90){
        active.residual-=1/90;
        step(1/90);
      }
    }
    drawRace(race.paused?0:dt);hud();
    if(race.mode==='online')Online.tick(dt);
  }
  requestAnimationFrame(loop);
}
$('weather').innerHTML=Object.entries(WEATHER).map(([k,w])=>`<option value="${k}">${w.label}</option>`).join('');
$('weather').value=Save.d.weather||'rain';
// Init map button on load
(function(){
  const m=Save.d.map||'city';
  const names={city:'Neon City',desert:'Desert Canyon',snow:'Snow Forest'};
  const emojis={city:'🌆',desert:'🏜️',snow:'❄️'};
  const em=document.getElementById('mapBtnEmoji');
  const nm=document.getElementById('mapBtnName');
  if(em) em.textContent=emojis[m]||'🌆';
  if(nm) nm.textContent=names[m]||'Neon City';
})();
refreshLobbyCar();renderLobby();requestAnimationFrame(loop);
window.Apex={get race(){return race;},tryFlight,setCam(n){if(!Number.isInteger(n)||n<0||n>3)return;if(race)race.pendingCam=n;else camMode=n;}};
