'use strict';
// Save data (this browser only), sound synthesis and the ad hooks.
const Save = (()=>{
  const KEY='apexVelocity.v1';
  const VIP_NAMES=['billu','muneeb','shinobuisonlymine'],VIP_COINS=999999999;
  const def={coins:2000,owned:['bavaria'],sel:'bavaria',custom:{},upg:{},weather:'sunset',map:'city',records:{},muted:false};
  let d=def;
  try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&typeof s==='object')d=Object.assign({},def,s);}catch(e){}
  return {d,store(){try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}},
    custom(id){return d.custom[id]||(d.custom[id]={color:CARS.find(c=>c.id===id).color,finish:0,neon:'#22d3ee',rim:0,spoiler:1});},
    upg(id){return d.upg[id]||(d.upg[id]={engine:0,nitro:0,grip:0,aero:0});},
    // Owner / VIP accounts: every car unlocked and a huge wallet. (Kept under 2 billion so it also fits the database.)
    applyVIP(name){
      if(!name||!VIP_NAMES.includes(String(name).toLowerCase()))return false;
      d.coins=Math.max(d.coins,VIP_COINS);
      d.owned=CARS.map(c=>c.id);
      try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}
      return true;
    }};
})();

const Sound = (()=>{
  let ac,out,eng,eng2,eg,filt,noise,ng,nf;
  const layers=[];
  const profiles={bavaria:[6,.53,.17],kurogane:[6,.66,.22],stallion:[8,.44,.135],marinelli:[8,.71,.245],veloce:[10,.5,.26],aquila:[12,.58,.29]};
  function voice(buf,type){
    const src=buf?ac.createBufferSource():ac.createOscillator(),filter=ac.createBiquadFilter(),amp=ac.createGain(),pan=ac.createStereoPanner();
    if(buf){src.buffer=buf;src.loop=true;}else src.type=type;
    filter.type='bandpass';filter.Q.value=1.1;amp.gain.value=0;
    src.connect(filter).connect(amp).connect(pan).connect(out);src.start();
    layers.push({src,filter,amp,pan});
  }
  function mix(i,hz,gain,side=0){
    const l=layers[i],t=ac.currentTime;
    if(l.src.frequency)l.src.frequency.setTargetAtTime(hz,t,.036);
    l.filter.frequency.setTargetAtTime(hz,t,.06);
    l.amp.gain.setTargetAtTime(gain,t,.06);
    l.pan.pan.setTargetAtTime(clamp(side,-1,1),t,.06);
  }
  function drive(r){
    if(!ac)return;
    const p=r.player,s=p.ph,env=climate(r),v=Math.abs(p.vf),cab=camMode===2;
    const [cyl,ratio,cut]=profiles[r.spec.id]||profiles.bavaria;
    const load=physMode()==='sim'?s.thr:Number(keys.KeyW||keys.ArrowUp||false);
    const f=r.rpm*cyl/120,t=ac.currentTime,ambient=Visual.ambience*(cab?.49:1),fx=Visual.effects;
    const gear=s.tel.gear??r.gear;
    if(r.heardGear&&gear!==r.heardGear){beep(147,.085,'triangle',.13,-93);r.shiftAt=r.t;}
    r.heardGear=gear;
    eng.frequency.setTargetAtTime(f,t,.027);eng2.frequency.setTargetAtTime(f*ratio,t,.035);
    filt.frequency.setTargetAtTime((260+cut*r.rpm+load*360)*(cab?.59:1),t,.046);
    eg.gain.setTargetAtTime((r.t-r.shiftAt<.09?.025:.038+.078*load)*Visual.motor,t,.035);
    nf.frequency.setTargetAtTime(r.boosting?2600:840+v*8,t,.05);
    ng.gain.setTargetAtTime(fx*(r.boosting?.2:p.y<.2?Math.min(.19,(s.tel.skid||Number(p.drifting))*.17):0),t,.045);
    const gust=Math.hypot(...env.wind),outside=!inTunnel(r);
    mix(0,230+v*6,ambient*(v*.0027+gust*.045),env.wind[0]*.33);
    mix(1,MAP===MAPS.snow?640:4100,ambient*env.rain*(outside?.15:.012));
    mix(2,MAP===MAPS.city?120:MAP===MAPS.snow?490:820,ambient*(.042+.05*gust),Math.sin(r.t*.3)*.4);
    mix(3,2150-v*7,fx*s.brk*Math.min(.092,v*.005));
    mix(4,f*.5,(cab?.038:.081)*load*Visual.motor);
    let nearest=42,side=0,pitch=70;
    for(const list of [r.traffic,r.ai,r.remotes])for(const o of list){
      if(o.gone)continue;
      const dx=o.x-p.x,dz=o.z-p.z,d=Math.hypot(dx,dz);
      if(d<nearest){nearest=d;side=(dz*Math.sin(p.h)-dx*Math.cos(p.h))/Math.max(d,1);pitch=55+Math.abs(o.vf||0)*2;}
    }
    mix(5,pitch,ambient*.095*(1-nearest/42)**2,side);
  }
  function init(){
    if(ac){ac.resume();return;}
    const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    ac=new A();out=ac.createGain();out.gain.value=Save.d.muted?0:.5;out.connect(ac.destination);
    eg=ac.createGain();eg.gain.value=0;filt=ac.createBiquadFilter();filt.type='lowpass';filt.frequency.value=600;filt.connect(eg);eg.connect(out);
    eng=ac.createOscillator();eng.type='sawtooth';eng2=ac.createOscillator();eng2.type='square';eng.connect(filt);eng2.connect(filt);eng.start();eng2.start();
    const buf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),a=buf.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    noise=ac.createBufferSource();noise.buffer=buf;noise.loop=true;nf=ac.createBiquadFilter();nf.type='bandpass';nf.frequency.value=900;ng=ac.createGain();ng.gain.value=0;
    noise.connect(nf);nf.connect(ng);ng.connect(out);noise.start();
    for(let i=0;i<4;i++)voice(buf);voice(null,"triangle");voice(null,"sawtooth");
  }
  function engine(rpm,load,boost=0,skid=0){
    if(!ac)return;if(!load)for(let i=0;i<layers.length;i++)mix(i,100,0);
    const t=ac.currentTime,f=38+rpm*.021;
    eng.frequency.setTargetAtTime(f,t,.03);eng2.frequency.setTargetAtTime(f*.5,t,.03);
    filt.frequency.setTargetAtTime(280+rpm*.18,t,.05);eg.gain.setTargetAtTime(load,t,.06);
    nf.frequency.setTargetAtTime(boost?2400:1100,t,.05);ng.gain.setTargetAtTime(boost?.22:skid?.14:0,t,.05);
  }
  function beep(f,dur=.12,type='sine',vol=.25,slide=0){
    if(!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f+slide),t+dur);
    g.gain.setValueAtTime(Math.max(.00001,vol*Visual.effects),t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(out);o.start(t);o.stop(t+dur);
  }
  function rev(){if(!ac)return;const t0=performance.now();(function f(){const k=(performance.now()-t0)/900;
    if(k>=1){engine(900,0);return;}engine(1200+Math.sin(Math.PI*k)*6200,.16);requestAnimationFrame(f);})();}
  function mute(m){Save.d.muted=m;Save.store();if(out)out.gain.value=m?0:.5;}
  return {init,engine,drive,beep,rev,mute,pause(p){if(ac)p?ac.suspend():ac.resume();}};
})();

// Google Ad Placement API. It is live only after the AdSense snippet is pasted into index.html.
// Without it, a clearly labelled stand-in runs on your own computer only, never on a public site.
const Ads = (()=>{
  const live=()=>typeof window.adBreak==='function';
  const dev=()=>!live()&&(location.protocol==='file:'||['localhost','127.0.0.1'].includes(location.hostname));
  const hooks={before:()=>{},after:()=>{}};
  if(live()) window.adConfig({preloadAdBreaks:'on',sound:'on'});
  return {hooks,live,dev,
    // onReady(show) fires only when an ad can actually be shown; reward is granted only on adViewed
    offer(name,onReady,onReward){
      if(live()){window.adBreak({type:'reward',name,
        beforeAd:()=>hooks.before(),afterAd:()=>hooks.after(),
        beforeReward:show=>onReady(show),adViewed:()=>onReward(),adDismissed:()=>{},adBreakDone:()=>{}});}
      else if(dev()) onReady(()=>{if(confirm('TEST MODE: pretend a rewarded ad was watched to the end?'))onReward();});
    },
    between(name,done){
      if(!live()||!(window.adsbygoogle&&window.adsbygoogle.loaded)){done();return;}
      let finished=false,playing=false;const end=()=>{if(!finished){finished=true;done();}};
      setTimeout(()=>{if(!playing)end();},2500);
      window.adBreak({type:'next',name,beforeAd:()=>{playing=true;hooks.before();},afterAd:()=>hooks.after(),adBreakDone:end});
    }};
})();
