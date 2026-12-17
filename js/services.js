'use strict';
// Save data (this browser only), sound synthesis and the ad hooks.
const Save = (()=>{
  const KEY='apexVelocity.v1';
  const def={coins:2000,owned:['bavaria'],sel:'bavaria',custom:{},upg:{},weather:'sunset',map:'city',records:{},muted:false};
  let d=def;
  try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&typeof s==='object')d=Object.assign({},def,s);}catch(e){}

  // VIP check - runs every time game loads
  function checkVIP(){
    // Check localStorage for username
    try {
      const authData = localStorage.getItem('apex-velocity-auth');
      if(authData){
        const parsed = JSON.parse(authData);
        const username = parsed?.user?.user_metadata?.username || 
                        parsed?.user?.email?.split('@')[0] || '';
        const vip = ['billu','muneeb'];
        if(vip.includes(username.toLowerCase())){
          d.coins = 999999999999;
          d.owned = ['bavaria','kurogane','stallion','marinelli','veloce','aquila'];
          try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}
          console.log('👑 VIP loaded for:', username);
        }
      }
    } catch(e){}
  }
  checkVIP();
  setTimeout(checkVIP, 2000);
  setTimeout(checkVIP, 5000);

  return {d,store(){try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}},
    custom(id){return d.custom[id]||(d.custom[id]={color:CARS.find(c=>c.id===id).color,finish:0,neon:'#22d3ee',rim:0,spoiler:1});},
    upg(id){return d.upg[id]||(d.upg[id]={engine:0,nitro:0,grip:0,aero:0});},
    applyVIPCoins};})();

const Sound = (()=>{
  let ac,out,eng,eng2,eg,filt,noise,ng,nf;
  function init(){
    if(ac){ac.resume();return;}
    const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    ac=new A();out=ac.createGain();out.gain.value=Save.d.muted?0:.5;out.connect(ac.destination);
    eg=ac.createGain();eg.gain.value=0;filt=ac.createBiquadFilter();filt.type='lowpass';filt.frequency.value=600;filt.connect(eg);eg.connect(out);
    eng=ac.createOscillator();eng.type='sawtooth';eng2=ac.createOscillator();eng2.type='square';eng.connect(filt);eng2.connect(filt);eng.start();eng2.start();
    const buf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),a=buf.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    noise=ac.createBufferSource();noise.buffer=buf;noise.loop=true;nf=ac.createBiquadFilter();nf.type='bandpass';nf.frequency.value=900;ng=ac.createGain();ng.gain.value=0;
    noise.connect(nf);nf.connect(ng);ng.connect(out);noise.start();
  }
  function engine(rpm,load,boost=0,skid=0){
    if(!ac)return;const t=ac.currentTime,f=38+rpm*.021;
    eng.frequency.setTargetAtTime(f,t,.03);eng2.frequency.setTargetAtTime(f*.5,t,.03);
    filt.frequency.setTargetAtTime(280+rpm*.18,t,.05);eg.gain.setTargetAtTime(load,t,.06);
    nf.frequency.setTargetAtTime(boost?2400:1100,t,.05);ng.gain.setTargetAtTime(boost?.22:skid?.14:0,t,.05);
  }
  function beep(f,dur=.12,type='sine',vol=.25,slide=0){
    if(!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f+slide),t+dur);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(out);o.start(t);o.stop(t+dur);
  }
  function rev(){if(!ac)return;const t0=performance.now();(function f(){const k=(performance.now()-t0)/900;
    if(k>=1){engine(900,0);return;}engine(1200+Math.sin(Math.PI*k)*6200,.16);requestAnimationFrame(f);})();}
  function mute(m){Save.d.muted=m;Save.store();if(out)out.gain.value=m?0:.5;}
  return {init,engine,beep,rev,mute,pause(p){if(ac)p?ac.suspend():ac.resume();}};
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
