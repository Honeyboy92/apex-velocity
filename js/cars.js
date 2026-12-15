'use strict';
// Original low-poly designs and names. No real badges or bodywork are copied.
const CARS = [
 {id:'bavaria',name:'Bavaria GT-Spec',tag:'Balanced handling and drift control',price:0,
  top:280,acc:11.5,grip:7.0,steer:1.00,glide:5.0,color:'#1d4ed8',
  s:{len:4.6,w:1.96,nose:.62,hood:.86,deck:.96,cabF:.55,cabR:-1.25,roof:1.38,tip:.84}},
 {id:'kurogane',name:'Kurogane R-Spec',tag:'AWD launch with high grip',price:15000,
  top:300,acc:14.0,grip:8.6,steer:1.02,glide:5.6,color:'#9ca3af',
  s:{len:4.7,w:2.04,nose:.70,hood:.92,deck:1.04,cabF:.60,cabR:-1.30,roof:1.40,tip:.90}},
 {id:'marinelli',name:'Marinelli T-X',tag:'Ultra-light cornering specialist',price:35000,
  top:318,acc:14.6,grip:9.0,steer:1.18,glide:6.2,color:'#dc2626',
  s:{len:4.5,w:2.02,nose:.48,hood:.74,deck:.98,cabF:.85,cabR:-.75,roof:1.22,tip:.76}},
 {id:'veloce',name:'Veloce SV',tag:'Maximum top speed, longest Aero-Flight',price:75000,
  top:348,acc:15.5,grip:8.4,steer:1.05,glide:8.0,color:'#f59e0b',
  s:{len:4.85,w:2.14,nose:.40,hood:.66,deck:.94,cabF:1.05,cabR:-.70,roof:1.14,tip:.66}}
];
const RIMS=['Five-spoke','Mesh','Turbofan'], SPOILERS=['None','Lip','GT wing'], FINISHES=['Metallic','Matte','Pearlescent'];
const hex = h => [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);

// Join cross-sections [z, halfWidth, yBottom, yTop, topHalfWidth] into a shell
function loft(m,sec,col,mat,sideMat,sideCol){
  const ring=([z,w,y0,y1,wt])=>[[-w*.9,y0,z],[-w,(y0+y1)*.5,z],[-wt,y1,z],[wt,y1,z],[w,(y0+y1)*.5,z],[w*.9,y0,z]];
  for(let i=0;i<sec.length-1;i++){const a=ring(sec[i]),b=ring(sec[i+1]);
    for(let k=0;k<6;k++){const j=(k+1)%6,side=(k===1||k===3);
      m.quad(a[k],b[k],b[j],a[j],side&&sideCol?sideCol:col,side&&sideMat!==undefined?sideMat:mat);}}
  for(const s of [sec[0],sec[sec.length-1]]){const r=ring(s);for(let k=1;k<5;k++)m.tri(r[0],r[k],r[k+1],col,mat);}
}

function buildCar(gl,spec,opt={}){
  const s=spec.s,L=s.len/2,W=s.w/2,white=[1,1,1],black=[.03,.03,.035],glass=[.05,.08,.11];
  const body=new Mesh();
  loft(body,[[-L,W*.86,.42,s.deck*.94,W*.74],[-L*.82,W,.30,s.deck,W*.84],[-L*.45,W*.98,.28,s.deck*.99,W*.78],
    [0,W*.90,.28,s.hood*1.02,W*.76],[L*.55,W*.99,.28,s.hood,W*.72],[L*.86,W*.95,.30,(s.hood+s.nose)/2,W*.70],[L,W*s.tip,.34,s.nose,W*.56]],white,1);
  const cf=s.cabF,cr=s.cabR,mid=(cf+cr)/2,cab=new Mesh();
  loft(cab,[[cr-.55,W*.70,s.deck-.06,s.deck+.02,W*.56],[cr+.25,W*.76,s.deck-.08,s.roof-.04,W*.52],
    [mid+.15,W*.77,s.hood-.08,s.roof,W*.54],[cf-.25,W*.77,s.hood-.08,s.roof-.08,W*.52],[cf+.55,W*.72,s.hood-.1,s.hood+.01,W*.60]],glass,3);
  body.d.push(...cab.d);
  loft(body,[[cr+.3,W*.50,s.roof-.07,s.roof-.015,W*.50],[mid+.15,W*.55,s.roof-.05,s.roof+.025,W*.53],[cf-.28,W*.52,s.roof-.11,s.roof-.055,W*.50]],white,1);
  body.box(0,.30,0,s.w*.93,.14,s.len*.93,black);
  body.box(0,.34,L+.01,s.w*.62,.13,.1,black);body.box(0,.55,-L-.01,s.w*.6,.2,.08,black);
  for(const k of [-1,1]){
    body.box(k*W*.55,s.nose-.07,L-.02,W*.34,.07,.12,[.95,.97,1],2);
    body.box(k*W*.48,s.deck-.17,-L-.03,W*.56,.08,.06,[1,.08,.05],2);
    body.cylX(k*W*.3,.40,-L-.05,.09,.04,[.6,.62,.66],5,12);
    body.box(k*(W*.86),s.hood+.1,cf+.2,.34,.04,.05,black);body.box(k*(W+.02),s.hood+.14,cf+.2,.18,.11,.14,white,1);
  }
  if(spec.id==='veloce'||spec.id==='marinelli') for(let i=0;i<4;i++) body.box(0,s.deck+.012,-L*.55-i*.17,W*.8,.025,.07,black);
  const sp=opt.spoiler||0;
  if(sp===1) body.box(0,s.deck+.03,-L+.14,s.w*.82,.07,.24,white,1);
  if(sp===2){body.box(0,s.deck+.36,-L+.22,s.w*.98,.06,.38,black,5);
    for(const k of [-1,1]){body.box(k*W*.55,s.deck+.17,-L+.22,.07,.34,.14,black);body.box(k*W*.98,s.deck+.34,-L+.22,.05,.18,.44,white,1);}}
  const wheel=new Mesh(),rim=[.78,.8,.85],style=opt.rim||0;
  wheel.cylX(0,0,0,.38,.34,[.025,.025,.028]);
  for(const k of [-1,1]){
    const x=k*.175;wheel.cylX(x,0,0,.265,.015,style===2?[.45,.47,.52]:[.07,.07,.08],style===2?5:0);
    const n=[5,12,9][style],t=[.075,.028,.05][style];
    for(let i=0;i<n;i++){const a=i/n*6.2832,b=a+(style===2?.55:0),p=(r,q,d)=>[x+k*.014,Math.sin(q)*r+Math.cos(q)*d,Math.cos(q)*r-Math.sin(q)*d];
      wheel.quad(p(.05,a,t/2),p(.26,b,t/2),p(.26,b,-t/2),p(.05,a,-t/2),rim,5);}
    wheel.cylX(x+k*.02,0,0,.06,.02,rim,5,10);
  }
  const glow=new Mesh(),g=hex(opt.neon||'#22d3ee');
  for(let i=0;i<3;i++){const e=.86+i*.13,y=.035+i*.002;glow.quad([-W*e,y,-L*e],[W*e,y,-L*e],[W*e,y,L*e],[-W*e,y,L*e],g,6);}
  const wing=new Mesh();
  for(const k of [-1,1]){
    wing.quad([k*.1,0,.5],[k*2.1,0,-.35],[k*2.1,0,-.75],[k*.1,0,-.55],[.12,.13,.16],5);
    wing.quad([k*.6,.015,.1],[k*2.1,.015,-.35],[k*2.1,.015,-.45],[k*.6,.015,-.02],[.1,.9,1],2);
    wing.cylX(k*.9,-.04,-.6,.12,.3,[.3,.32,.36],5,10);
  }
  return {body:body.build(gl),wheel:wheel.build(gl),glow:glow.build(gl),wing:wing.build(gl),spec,
    wz:[L*.63,-L*.62],wx:W-.09};
}
function freeCar(gl,c){if(!c)return;for(const k of ['body','wheel','glow','wing']){gl.deleteBuffer(c[k].buf);gl.deleteVertexArray(c[k].vao);}}

// st: {pos:[x,y,z], h, pitch, roll, spin, steer, paint, finish, wing, neonOn, mirror, squat}
function drawCar(R,car,st){
  let base=M.trs([st.pos[0],st.pos[1]-(st.squat||0),st.pos[2]],st.h,st.pitch||0,st.roll||0);
  if(st.mirror) base=M.mul(M.trs([0,0,0],0,0,0,[1,-1,1]),base);
  R.draw(car.body,base,st.paint,st.finish);
  for(let i=0;i<4;i++){const front=i<2,x=(i%2?1:-1)*car.wx;
    R.draw(car.wheel,M.mul(base,M.trs([x,.38,car.wz[front?0:1]],front?-(st.steer||0)*.45:0,st.spin||0,0)));}
  if(st.wing>.02) R.draw(car.wing,M.mul(base,M.trs([0,car.spec.s.deck-.12,-.5],0,0,0,[st.wing,1,1])));
}
