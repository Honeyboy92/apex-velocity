'use strict';
// Original low-poly designs and names. No real badges or bodywork are copied.
const CARS = [
 {id:'bavaria',name:'Bavaria GT-Spec',tag:'Balanced handling and drift control',price:0,
  top:280,acc:11.5,grip:7.0,steer:1.00,glide:5.0,color:'#1d4ed8',
  s:{len:4.6,w:1.96,nose:.62,hood:.86,deck:.96,cabF:.55,cabR:-1.25,roof:1.38,tip:.84}},
 {id:'kurogane',name:'Kurogane R-Spec',tag:'AWD launch with high grip',price:15000,
  top:300,acc:14.0,grip:8.6,steer:1.02,glide:5.6,color:'#9ca3af',
  s:{len:4.7,w:2.04,nose:.70,hood:.92,deck:1.04,cabF:.60,cabR:-1.30,roof:1.40,tip:.90}},
 {id:'stallion',name:'Stallion V8',tag:'Front-engine muscle with a long hood',price:25000,
  top:308,acc:14.2,grip:7.8,steer:.98,glide:5.8,color:'#111827',
  s:{len:4.85,w:2.08,nose:.76,hood:.98,deck:1.02,cabF:.15,cabR:-1.3,roof:1.40,tip:.92}},
 {id:'marinelli',name:'Marinelli T-X',tag:'Ultra-light cornering specialist',price:35000,
  top:318,acc:14.6,grip:9.0,steer:1.18,glide:6.2,color:'#dc2626',
  s:{len:4.5,w:2.02,nose:.48,hood:.74,deck:.98,cabF:.85,cabR:-.75,roof:1.22,tip:.76}},
 {id:'veloce',name:'Veloce SV',tag:'Maximum top speed, longest Aero-Flight',price:75000,
  top:348,acc:15.5,grip:8.4,steer:1.05,glide:8.0,color:'#f59e0b',
  s:{len:4.85,w:2.14,nose:.40,hood:.66,deck:.94,cabF:1.05,cabR:-.70,roof:1.14,tip:.66}},
 {id:'aquila',name:'Aquila HyperX',tag:'Flagship hypercar, fastest of all',price:150000,
  top:370,acc:17.0,grip:9.3,steer:1.12,glide:8.5,color:'#e5e7eb',
  s:{len:4.75,w:2.16,nose:.36,hood:.62,deck:.90,cabF:1.15,cabR:-.55,roof:1.10,tip:.60}}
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

// Smooth body shell: spline through the cross-sections, fender bulges and real wheel arches.
function spline(sec,n){const out=[],m=sec.length-1;
  for(let i=0;i<=n;i++){const t=i/n*m,j=Math.min(m-1,Math.floor(t)),u=t-j,p=k=>sec[clamp(j+k,0,m)],a=p(-1),b=p(0),c=p(1),d=p(2);
    out.push(b.map((_,q)=>.5*(2*b[q]+(c[q]-a[q])*u+(2*a[q]-5*b[q]+4*c[q]-d[q])*u*u+(3*b[q]-a[q]-3*c[q]+d[q])*u*u*u)));}
  return out;}
function surface(mesh,grid,color,windows){ // grid[i][k] = point; smooth normals
  const ni=grid.length,nk=grid[0].length,N=grid.map((r,i)=>r.map((p,k)=>{
    const u=V.sub(grid[Math.min(ni-1,i+1)][k],grid[Math.max(0,i-1)][k]),v=V.sub(r[Math.min(nk-1,k+1)],r[Math.max(0,k-1)]);
    let n=V.cross(u,v);if(Math.hypot(...n)<1e-6)n=[0,1,0];n=V.norm(n);
    return n;})); // one consistent winding; the shader turns normals to face the camera
  for(let i=0;i<ni-1;i++)for(let k=0;k<nk-1;k++){const [c,m]=color(i,k);if(m===11)continue;
    for(const [x,y] of [[i,k],[i+1,k],[i+1,k+1],[i,k],[i+1,k+1],[i,k+1 ]])(windows && m===3?windows:mesh).v(grid[x][y],N[x][y],c,m);}
}
const mirrorRing=half=>[...half,...half.slice(0,-1).reverse().map(p=>[-p[0],p[1],p[2]])];

function buildCar(gl,spec,opt={}){
  const s=spec.s,L=s.len/2,W=s.w/2,white=[1,1,1],black=[.02,.02,.025],glass=[.04,.06,.09];
  const wz=[L*.63,-L*.62],AR=.47;
  const body=new Mesh(),stopLamp=new Mesh(),reverseLamp=new Mesh(),caliper=new Mesh();
  const sec=spline([[-L,W*.84,.46,s.deck*.90,W*.68],[-L*.9,W*.95,.34,s.deck*.99,W*.80],[-L*.6,W,.24,s.deck,W*.82],[-L*.25,W*.93,.24,s.deck*.95,W*.76],
    [L*.1,W*.90,.24,s.hood*1.03,W*.74],[L*.45,W*.97,.24,s.hood,W*.70],[L*.72,W*.98,.25,(s.hood+s.nose)/2+.03,W*.66],[L*.92,W*.91,.27,s.nose+.03,W*.60],[L,W*s.tip*.93,.33,s.nose-.07,W*.46]],64);
  const shell=sec.map(([z,w,y0,y1,wt])=>{
    let arch=0,bulge=0;for(const c of wz){const d=Math.abs(z-c);if(d<AR)arch=Math.max(arch,.38+Math.sqrt(AR*AR-d*d));bulge=Math.max(bulge,Math.exp(-((d/.55)**2)));}
    w*=1+bulge*.035;const h=y1-y0,top=Math.max(y1,arch+.09,(s.hood+.15)*bulge),lift=y=>Math.max(y,arch);
    return mirrorRing([[0,y0,z],[w*.55,y0,z],[w*.90,lift(y0+.02),z],[w*.985,lift(y0+h*.22),z],[w,lift(y0+h*.55),z],
      [w*.975,Math.max(lift(y0+h*.8),arch+.03),z],[w*.91,top-.035,z],[wt,top,z],[wt*.55,y1+.012,z],[0,y1+.03,z]]);});
  // Open the cabin beneath the greenhouse instead of painting over the occupants.
  surface(body,shell,(i,k)=>{
    const j=Math.min(k,17-k),z=shell[i][0][2];
    return j<2?[black,0]:j>=7 && z>s.cabR-.24 && z<s.cabF+.32?[black,11]:[white,1];
  });
  for(const i of [0,shell.length-1]){const r=shell[i],c=[0,(r[0][1]+r[9][1])/2,r[0][2]];
    for(let k=0;k<r.length-1;k++)body.tri(c,r[k],r[k+1],k>3&&k<14?white:black,k>3&&k<14?1:0);}
  // cabin: glass all round, painted roof and pillars
  const cf=s.cabF,cr=s.cabR,mid=(cf+cr)/2,R0=s.roof;
  const cab=spline([[cr-.75,W*.62,s.deck-.04,s.deck,W*.40],[cr-.1,W*.74,s.deck-.08,R0-.17,W*.47],[cr+.4,W*.77,s.deck-.1,R0-.03,W*.51],
    [mid+.15,W*.78,s.hood-.08,R0+.02,W*.53],[cf-.3,W*.77,s.hood-.08,R0-.07,W*.52],[cf+.2,W*.75,s.hood-.08,(R0+s.hood)/2-.03,W*.56],[cf+.68,W*.68,s.hood-.1,s.hood,W*.58]],40);
  const green=cab.map(([z,w,y0,y1,wt])=>mirrorRing([[w,y0,z],[w*.95,y0+(y1-y0)*.45,z],[wt*1.08,y1-.07,z],[wt,y1-.018,z],[wt*.6,y1+.008,z],[0,y1+.02,z]]));
  const windows=new Mesh();
  surface(body,green,(i,k)=>{const j=Math.min(k,9-k),roof=j>=3&&i>10&&i<28,pillar=(j===2&&i>8&&i<31)||(j<2&&i>18&&i<21);return roof||pillar?[white,1]:[glass,3];},windows);
  const mirrors = [new Mesh(),new Mesh()];
  // ---- fine detail, laid on the body surface ----
  const zs=shell.map(r=>r[0][2]);
  const at=(z,k)=>{let i=0;while(i<zs.length-2&&zs[i+1]<z)i++;const t=clamp((z-zs[i])/(zs[i+1]-zs[i]||1),0,1);return V.lerp(shell[i][k],shell[i+1][k],t);};
  const out=(p,d=.008)=>{const n=V.norm([p[0],(p[1]-.6)*.8,0]);return [p[0]+n[0]*d,p[1]+n[1]*d,p[2]];};
  const ribbon=(pts,w,col,m,axis)=>{for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],d=V.norm(V.sub(b,a)),side=V.norm(V.cross(d,axis||[a[0],a[1]-.6,0])).map(v=>v*w/2);
    body.quad(V.add(a,side),V.add(b,side),V.sub(b,side),V.sub(a,side),col,m);}};
  const line=[.015,.015,.02],steps=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
  const dF=Math.min(wz[0]-AR-.08,cf+.12),dR=Math.max(wz[1]+AR+.08,cr+.05);
  for(const side of [0,1]){const K=k=>side?17-k:k,sx=side?1:-1;
    // door gaps, sill crease, window-line trim, shoulder crease
    for(const z of [dF,dR]) ribbon([2,3,4,5,6,7].map(k=>out(at(z,K(k)))),.016,line,0,[0,0,1]);
    ribbon(steps(dR,dF,12).map(z=>out(at(z,K(3)))),.014,line,0);
    ribbon(steps(dR,dF,14).map(z=>out(at(z,K(7)),.012)),.03,[.75,.77,.82],5);
    ribbon(steps(-L*.93,L*.9,48).map(z=>out(at(z,K(5)),.006)),.01,line,0);
    // recessed side intake with slats
    const i0=dR-.02,iq=(z,k)=>out(at(z,K(k)),.012);
    body.quad(iq(i0,3),iq(i0-.26,3),iq(i0-.14,5),iq(i0,5),[.012,.012,.015],0);
    for(let n=0;n<3;n++)ribbon([out(at(i0-.02,K(3)),.02),out(at(i0-.2+n*.03,K(4)),.02)].map(p=>[p[0],p[1]+n*.055,p[2]]),.014,[.5,.52,.58],5);
    // handle, fuel cap, side marker
    const h=out(at(dR+.22,K(6)),.02);body.box(h[0],h[1]-.02,h[2],.025,.035,.17,[.8,.82,.86],5);
    const f=out(at(wz[1]+.12,K(6)),.012);if(sx>0)body.cylX(f[0],f[1]+.01,f[2],.06,.015,[.55,.57,.62],5,18);
    const mk=out(at(L*.86,K(4)),.016);body.box(mk[0],mk[1],mk[2],.015,.03,.12,[1,.55,.05],2);
    // wheel-arch trim
    for(const z of wz)ribbon(steps(-1.32,1.32,20).map(a=>{const zz=z+Math.sin(a)*(AR+.015),p=at(zz,K(2));return [p[0]+sx*.02+sx*.015*Math.cos(a),.38+Math.cos(a)*(AR+.015),zz];}),.04,black,0,[1,0,0]);
    // hood creases, canards, headlight daytime strip, mirror glass
    ribbon(steps(cf+.62,L*.92,14).map(z=>{const p=at(z,K(8));return [p[0],p[1]+.012,p[2]];}),.012,line,0,[0,1,0]);
    body.box(sx*W*.78,.30,L-.12,.26,.025,.14,black,5);
    ribbon([[sx*(W*.58-.19),s.nose-.03,L+.02],[sx*(W*.58+.14),s.nose-.015,L-.025],[sx*(W*.58+.2),s.nose+.07,L-.09]],.022,[.75,.92,1],2,[0,0,1]);
    mirrors[sx>0?1:0].box(sx*(W+.06),s.hood+.14,cf+.155,.17,.085,.012,[.25,.35,.45],3);
  }
  // hood shut line, grille mesh, plates, wipers, roof fin, third brake light
  ribbon(steps(-.78,.78,10).map(x=>{const p=at(cf+.62,8);return [x*Math.abs(p[0])*1.3,p[1]+.02,cf+.64];}),.012,line,0,[0,1,0]);
  for(let i=0;i<4;i++)body.box(0,.31+i*.038,L+.025,s.w*.48,.008,.012,[.3,.32,.36],5);
  for(let i=-4;i<=4;i++)body.box(i*s.w*.058,.37,L+.025,.008,.15,.012,[.3,.32,.36],5);
  for(const [z,y] of [[L+.045,.45],[-L-.08,.60]]){body.box(0,y,z,.52,.125,.012,[.9,.91,.93],0);
    for(let i=0;i<6;i++)body.box(-.19+i*.076,y,z+Math.sign(z)*.008,.045,.07,.004,[.06,.08,.14],0);}
  for(const x of [-.32,.12])ribbon([[x,s.hood+.015,cf+.6],[x+.42,s.hood+.13,cf+.36]],.022,line,0,[0,1,0]);
  body.tri([0,s.roof-.04,cr+.75],[0,s.roof+.06,cr+.45],[0,s.roof-.09,cr+.34],black,0);
  body.box(0,s.deck+.045,-L+.34,.24,.022,.03,[1,.04,.03],2);
  // splitter, side skirts, diffuser, grille, exhausts
  body.box(0,.23,L-.12,s.w*.86,.05,.34,black,5);body.box(0,.37,L-.02,s.w*.52,.16,.08,black);
  body.box(0,.36,-L+.04,s.w*.72,.22,.14,black);for(let i=-2;i<=2;i++)body.box(i*W*.22,.25,-L+.08,.035,.14,.3,[.08,.08,.09],5);
  body.box(0,s.deck*.90-.07,-L-.015,s.w*.66,.035,.04,[1,.05,.03],2);
  for(const k of [-1,1]){
    body.box(k*W*.93,.25,0,.12,.09,s.len*.56,black);
    for(const z of wz){const hi=Math.max(.48,Math.min(.8,s.hood-.18));body.box(k*W*.52,(.3+hi)/2,z,.06,hi-.3,.92,black);}
    const hx=k*W*.58,hz=L-.03,hy=s.nose+.035;
    body.quad([hx-.2,hy-.05,hz+.01],[hx+.2,hy-.03,hz-.04],[hx+.18,hy+.045,hz-.09],[hx-.18,hy+.03,hz-.05],[.93,.96,1],2);
    body.box(k*W*.52,s.deck*.90-.14,-L-.02,W*.42,.05,.04,[1,.08,.05],2);
    body.part('sleeve',(x,y,z)=>[k*W*.3+x,.36+y,-L-.05+z],[.71,.74,.78],5);
    body.box(k*W*.3,.36,-L-.02,.114,.114,.01,black);
    for(let j=0;j<5;j++){
      stopLamp.box(k*W*(.43+.067*j),s.deck*.9-.078,-L-.053,.052,.093,.022,[1,.015,.004],2);
      body.box(hx+(j-2)*.052,s.nose-.018,L+.024,.039,.023,.022,[.72,.9,1],2);
    }
    reverseLamp.box(k*W*.29,.55,-L-.05,.13,.046,.03,[1,1,.96],2);
    const mirror=mirrors[k>0?1:0];mirror.box(k*(W*.82),s.hood+.1,cf+.2,.52,.06,.09,black);mirror.box(k*(W+.06),s.hood+.14,cf+.22,.2,.11,.13,white,1);
  }
  if(spec.id==='veloce'||spec.id==='marinelli'||spec.id==='aquila') for(let i=0;i<5;i++) body.box(0,s.deck+.035,-L*.52-i*.14,W*.75,.02,.06,black);
  if(spec.id==='stallion') for(const k of [-1,1]){body.box(k*.2,s.hood+.055,L*.55,.14,.012,L*.55,[.95,.95,.97],0);body.box(0,s.hood+.07,L*.45,.6,.07,.6,black);}
  const sp=opt.spoiler||0,dk=s.deck;
  if(sp===1) body.box(0,dk+.03,-L+.16,s.w*.78,.05,.2,white,1);
  if(sp===2){body.box(0,dk+.34,-L+.22,s.w*.96,.045,.34,black,5);
    for(const k of [-1,1]){body.box(k*W*.5,dk+.16,-L+.24,.05,.34,.12,black);body.box(k*W*.97,dk+.33,-L+.22,.035,.17,.42,white,1);}}
  // wheels: rounded tyre, rim, spokes, brake disc and caliper
  const wheel=new Mesh(),rim=[.78,.8,.85],style=opt.rim||0;
  const prof=[[-.15,.27],[-.175,.31],[-.17,.355],[-.12,.385],[.12,.385],[.17,.355],[.175,.31],[.15,.27]],SEG=32;
  surfaceRev(wheel,prof,SEG,[.018,.018,.022]);
  wheel.cylX(0,0,0,.07,.21,[.4,.41,.44],5,24);
  for(const k of [-1,1]){
    const x=k*.14;wheel.part('disc',(u,v,w)=>[k*.087+w,v*1.27,u*1.27],[.42,.43,.46],5);
    for(let i=0;i<SEG;i++){const a=i/SEG*6.2832,b=(i+1)/SEG*6.2832,p=(r,t)=>[x+k*.035,Math.sin(t)*r,Math.cos(t)*r];wheel.quad(p(.24,a),p(.272,a),p(.272,b),p(.24,b),rim,5);}
    caliper.box(x-k*.03,.04,-.175,.04,.143,.062,[.85,.08,.05],0);
    const n=[5,10,14][style],t=[.06,.026,.032][style],tw=style===2?.6:.08;
    for(let i=0;i<n;i++){const a=i/n*6.2832,p=(r,q,d)=>[x+k*(.01+r*.1),Math.sin(q)*r+Math.cos(q)*d,Math.cos(q)*r-Math.sin(q)*d];
      for(const off of style===0?[-.05,.05]:[0])wheel.quad(p(.05,a+off*2,t/2),p(.25,a+off+tw,t/2),p(.25,a+off+tw,-t/2),p(.05,a+off*2,-t/2),rim,5);}
    wheel.cylX(x+k*.02,0,0,.065,.03,rim,5,16);
  }
  // tyre tread, sidewall ring, wheel nuts and drilled disc
  for(let i=0;i<36;i++){const a=i/36*6.2832,p=(x,t)=>[x,Math.sin(t)*.3865,Math.cos(t)*.3865];wheel.quad(p(-.11,a),p(.11,a+.035),p(.11,a+.06),p(-.11,a+.025),[.004,.004,.005],0);}
  for(const k of [-1,1]){
    for(let i=0;i<40;i++){const a=i/40*6.2832,b=(i+1)/40*6.2832,p=(r,t)=>[k*.1765,Math.sin(t)*r,Math.cos(t)*r];wheel.quad(p(.318,a),p(.327,a),p(.327,b),p(.318,b),[.16,.16,.17],0);}
    for(let i=0;i<5;i++){const a=i/5*6.2832+.3;wheel.cylX(k*.18,Math.sin(a)*.04,Math.cos(a)*.04,.011,.014,[.2,.2,.22],5,8);}
    for(let i=0;i<14;i++){const a=i/14*6.2832;wheel.cylX(k*.047,Math.sin(a)*.135,Math.cos(a)*.135,.012,.006,[.03,.03,.035],0,6);}
  }
  const distant=new Mesh();
  distant.cylX(0,0,0,.385,.30,[.021,.021,.024],12,12);
  distant.cylX(0,0,0,.252,.314,[.34,.35,.38],5,12);
  const glow=new Mesh(),g=hex(opt.neon||'#22d3ee');
  for(let i=0;i<32;i++){
    const point=a=>[W*1.41*Math.cos(a),.049,L*1.26*Math.sin(a)];
    glow.v([0,.049,0],[0,1,0],g.map(c=>c*2.1),6);
    for(const j of [i,i+1])glow.v(point(j*Math.PI/16),[0,1,0],[0,0,0],6);
  }
  const shadow=new Mesh();
  for(let i=0;i<4;i++){const e=1.14-i*.09,y=.014+i*.002,oct=[[-.75,-1],[.75,-1],[1,-.82],[1,.82],[.75,1],[-.75,1],[-1,.82],[-1,-.82]].map(([x,z])=>[x*W*e,y,z*L*e]);
    for(let k=0;k<8;k++)shadow.tri([0,y,0],oct[k],oct[(k+1)%8],[0,0,0],0);}
  const wing=new Mesh();
  for(const k of [-1,1]){
    wing.quad([k*.1,0,.5],[k*2.1,0,-.35],[k*2.1,0,-.75],[k*.1,0,-.55],[.12,.13,.16],5);
    wing.quad([k*.6,.015,.1],[k*2.1,.015,-.35],[k*2.1,.015,-.45],[k*.6,.015,-.02],[.1,.9,1],2);
    wing.cylX(k*.9,-.04,-.6,.12,.3,[.3,.32,.36],5,10);
  }
  const scrape=new Mesh();
  for(let j=0;j<6;j++){
    const z=.21*Math.sin(j*3.8);
    scrape.box(W+.005,.41+j*.025,z,.014,.012,.45+.13*j,j%2?black:[.54,.55,.57],5);
  }
  return {distant:distant.build(gl),windows:windows.build(gl),caliper:caliper.build(gl),stop:stopLamp.build(gl),reverse:reverseLamp.build(gl),left:mirrors[0].build(gl),right:mirrors[1].build(gl),scrape:scrape.build(gl),body:body.build(gl),wheel:wheel.build(gl),glow:glow.build(gl),wing:wing.build(gl),shadow:shadow.build(gl),spec,wz,wx:W-.11};
}
function surfaceRev(mesh,prof,seg,col){ // lathe around the wheel axle
  for(let i=0;i<seg;i++)for(let j=0;j<prof.length-1;j++){
    const P=(a,q)=>{const t=a/seg*6.2832,[x,r]=prof[q];return [x,Math.sin(t)*r,Math.cos(t)*r];};
    const N=(a,q)=>{const t=a/seg*6.2832,A=prof[Math.max(0,q-1)],B=prof[Math.min(prof.length-1,q+1)];return V.norm([-(B[1]-A[1]),(B[0]-A[0])*Math.sin(t),(B[0]-A[0])*Math.cos(t)]);};
    for(const [a,q] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]])mesh.v(P(a,q),N(a,q),col,12);}
}
function freeCar(gl,c){if(!c)return;for(const k of ['body','wheel','glow','wing','shadow','left','right','scrape','distant','windows','caliper','stop','reverse']){gl.deleteBuffer(c[k].buf);gl.deleteVertexArray(c[k].vao);}}

// st: {pos:[x,y,z], h, pitch, roll, spin, steer, paint, finish, wing, neonOn, mirror, squat}
function drawCar(R,car,st){
  let base=M.trs([st.pos[0],st.pos[1]-(st.squat||0),st.pos[2]],st.h,st.pitch||0,st.roll||0);
  if(st.mirror) base=M.mul(M.trs([0,0,0],0,0,0,[1,-1,1]),base);
  if(!st.mirror&&!st.aux){R.blend(true,false,.2);R.gl.depthMask(false);R.draw(car.shadow,M.trs([st.pos[0],0,st.pos[2]],st.h));R.gl.depthMask(true);R.blend(false);}
  const left=st.leftHit||0,right=st.rightHit||0;
  if(left || right){
    // Compress the shell toward the intact sill. Wheel hubs stay on their original track.
    base=M.mul(base,M.trs([(left-right)*.045,0,0],0,0,0,[1-.045*(left+right),1,1]));
    for(const side of [-1,1])if((side<0?left:right)>.015)
      R.draw(car.scrape,M.mul(base,M.trs([0,0,0],0,0,0,[side,1,1])));
  }
  R.draw(car.body,base,st.paint,st.finish);
  if(left<.55)R.draw(car.left,base,st.paint,st.finish);
  if(right<.55)R.draw(car.right,base,st.paint,st.finish);
  if(st.brake)R.draw(car.stop,base);
  if(st.reverse)R.draw(car.reverse,base);
  if(st.pilot && !st.mirror){
    const dims=car.spec.s;
    const inner=M.mul(base,M.trs([0,dims.roof-1.38,(dims.cabF+dims.cabR)*.39+.086]));
    Driver.drive(R,st.pilot,inner,cockpit,st,false);
  }
  if(st.pilot&&!st.mirror){R.blend(true,false,.45);R.gl.depthMask(false);}
  R.draw(car.windows,base);
  if(st.pilot&&!st.mirror){R.gl.depthMask(true);R.blend(false);}
  let hubs=base;
  if(st.road!=null){
    hubs=M.trs([st.pos[0],st.pos[1]+(st.pos[1]>0?-.05:st.road),st.pos[2]],st.h,st.pos[1]>0?st.pitch:0,st.pos[1]>0?st.roll:0);
    if(st.mirror)hubs=M.mul(M.trs([0,0,0],0,0,0,[1,-1,1]),hubs);
  }
  for(let i=0;i<4;i++){const front=i<2,x=(i%2?1:-1)*car.wx;
    if(!st.far && !st.mirror)R.draw(car.caliper,M.mul(hubs,M.trs([x,.38,car.wz[front?0:1]],front?-(st.steer||0)*.45:0)));
    R.draw(st.far?car.distant:car.wheel,M.mul(hubs,M.trs([x,.38,car.wz[front?0:1]],front?-(st.steer||0)*.45:0,front?(st.spin||0):(st.spinR!==undefined?st.spinR:(st.spin||0)),0)));}
  if(st.wing>.02) R.draw(car.wing,M.mul(base,M.trs([0,car.spec.s.deck-.12,-.5],0,0,0,[st.wing,1,1])));
}
