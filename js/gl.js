'use strict';
// Minimal WebGL2 engine: matrices, mesh builder, shaders. No dependencies.
const M = {
  id: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
  mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;},
  persp(fov,asp,n,f){const t=1/Math.tan(fov/2),o=new Float32Array(16);o[0]=t/asp;o[5]=t;o[10]=(f+n)/(n-f);o[11]=-1;o[14]=2*f*n/(n-f);return o;},
  look(e,c,u=[0,1,0]){const z=V.norm(V.sub(e,c)),x=V.norm(V.cross(u,z)),y=V.cross(z,x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -V.dot(x,e),-V.dot(y,e),-V.dot(z,e),1]);},
  // translate * rotY * rotX * rotZ * scale
  trs(p,ry=0,rx=0,rz=0,s=[1,1,1]){const cy=Math.cos(ry),sy=Math.sin(ry),cx=Math.cos(rx),sx=Math.sin(rx),cz=Math.cos(rz),sz=Math.sin(rz);
    return new Float32Array([(cy*cz+sy*sx*sz)*s[0],(cx*sz)*s[0],(-sy*cz+cy*sx*sz)*s[0],0,
      (-cy*sz+sy*sx*cz)*s[1],(cx*cz)*s[1],(sy*sz+cy*sx*cz)*s[1],0,
      (sy*cx)*s[2],(-sx)*s[2],(cy*cx)*s[2],0, p[0],p[1],p[2],1]);}
};
const V = {
  add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  norm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];},
  lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
};
const clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;

// Material ids: 0 matte, 1 car paint, 2 glowing, 3 glass, 4 asphalt, 5 chrome, 6 additive glow, 7 building
class Mesh {
  constructor(){this.d=[];}
  v(p,n,c,m){this.d.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],m);}
  tri(a,b,c,col,m=0){const n=V.norm(V.cross(V.sub(b,a),V.sub(c,a)));this.v(a,n,col,m);this.v(b,n,col,m);this.v(c,n,col,m);}
  quad(a,b,c,d,col,m=0){this.tri(a,b,c,col,m);this.tri(a,c,d,col,m);}
  box(x,y,z,w,h,l,col,m=0,ry=0){const cs=Math.cos(ry),sn=Math.sin(ry);
    const P=(i,j,k)=>{const lx=i*w/2,lz=k*l/2;return [x+lx*cs+lz*sn,y+j*h/2,z-lx*sn+lz*cs];};
    this.quad(P(-1,-1,1),P(1,-1,1),P(1,1,1),P(-1,1,1),col,m);this.quad(P(1,-1,-1),P(-1,-1,-1),P(-1,1,-1),P(1,1,-1),col,m);
    this.quad(P(1,-1,1),P(1,-1,-1),P(1,1,-1),P(1,1,1),col,m);this.quad(P(-1,-1,-1),P(-1,-1,1),P(-1,1,1),P(-1,1,-1),col,m);
    this.quad(P(-1,1,1),P(1,1,1),P(1,1,-1),P(-1,1,-1),col,m);this.quad(P(-1,-1,-1),P(1,-1,-1),P(1,-1,1),P(-1,-1,1),col,m);}
  part(name,transform,col,mat=0){
    const {v,f}=AVParts[name],points=v.map(([x,y,z])=>transform(x/1e5,y/1e5,z/1e5));
    for(let i=0;i<f.length;i+=3)this.tri(points[f[i]],points[f[i+1]],points[f[i+2]],col,mat);
  }
  // wheel-like cylinder around the X axis
  cylX(x,y,z,r,w,col,m=0,seg=18){for(let i=0;i<seg;i++){const a=i/seg*6.2832,b=(i+1)/seg*6.2832;
      const p=(t,s)=>[x+s*w/2,y+Math.sin(t)*r,z+Math.cos(t)*r];
      this.quad(p(a,-1),p(a,1),p(b,1),p(b,-1),col,m);
      this.tri([x+w/2,y,z],p(b,1),p(a,1),col,m);this.tri([x-w/2,y,z],p(a,-1),p(b,-1),col,m);}}
  // Group static scenery into spatial ranges in one buffer. The mirror and
  // main camera can reject different cells without duplicating GPU resources.
  buildCells(gl){
    const src=this.d, cells=new Map();
    for(let i=0;i<src.length;i+=30){
      const x=Math.floor(src[i]/180),z=Math.floor(src[i+2]/180),key=x*1024+z;
      if(!cells.has(key))cells.set(key,{x:x*180+90,z:z*180+90,indices:[]});
      cells.get(key).indices.push(i);
    }
    const ranges=[],data=new Float32Array(src.length);
    let dest=0;
    for(const {x,z,indices} of cells.values()){
      ranges.push({x,z,start:dest/10,count:indices.length*3});
      for(const i of indices)for(let j=0;j<30;j++)data[dest++]=src[i+j];
    }
    this.d=data;
    if(typeof requestIdleCallback!=='function')return {...this.build(gl),ranges};
    const mesh={...this.build(gl,true),ranges};
    // Visible cells upload on demand. Stage distant ones between frames.
    let pending=ranges.length;
    mesh.ensure=cell=>{
      if(cell.loaded)return;
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER,cell.start*40,data,cell.start*10,cell.count*10);
      cell.loaded=true;
      if(--pending===0)mesh.ensure=null;
    };
    let cursor=0;
    const pump=deadline=>{
      if(!mesh.ensure)return;
      do{mesh.ensure(ranges[cursor++]);}while(mesh.ensure&&cursor<ranges.length&&deadline.timeRemaining()>4);
      if(mesh.ensure)mesh.job=requestIdleCallback(pump);
    };
    mesh.job=requestIdleCallback(pump);
    return mesh;
  }
  build(gl,defer=false){const vao=gl.createVertexArray(),buf=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,defer?this.d.byteLength:this.d instanceof Float32Array?this.d:new Float32Array(this.d),gl.STATIC_DRAW);
    [[0,3,0],[1,3,12],[2,3,24],[3,1,36]].forEach(([i,s,o])=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,40,o);});
    gl.bindVertexArray(null);return {vao,buf,n:this.d.length/10};}
}

const VS=`#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in float m;
uniform vec2 wind;uniform float relief,time;uniform mat4 vp,model;out vec3 W,N,C;flat out int T;
void main(){vec4 w=model*vec4(p,1.);T=int(m+.5);
 if(T!=9)w.y+=relief*(1.-cos(w.z*.006));
 if(T==8)w.xz+=wind*.16*sin(time*2.1+w.z*.42+w.x*.26)*clamp(p.y+.5,0.,1.5);
 if(T==9)w.y+=.038*sin(w.x*.24+w.z*.37+time*1.7);
 W=w.xyz;N=mat3(model)*n;
 if(T!=9)N.z-=N.y*relief*(.006*sin(w.z*.006));
 C=c;gl_Position=vp*w;}`;
const FS=`#version 300 es
precision highp float;in vec3 W,N,C;flat in int T;out vec4 o;
uniform vec3 eye,sunDir,sunCol,sky,ground,fogCol,paint,lamp;uniform float fogD,wet,alpha,finish,time,dim;
uniform sampler2D sunDepth,reflectMap,probe,lampDepth;
uniform mat4 lampVP;uniform bool lampOn;
uniform mat4 sunVP,waterVP;
uniform vec4 flags,atmos,beam;
uniform vec2 fogParams;
uniform int passType,biome;
vec3 radiance(vec3 d,float rough){
 vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);
 return textureLod(probe,uv,rough*6.).rgb;
}
float occlusion(vec3 pos){
 vec3 q=(sunVP*vec4(pos,1.)).xyz*.5+.5;
 float edge=max(abs(q.x-.5),abs(q.y-.5));
 if(edge>.498||q.z<0.||q.z>1.)return 0.;
 vec2 stepUV=1./vec2(textureSize(sunDepth,0));
 float blocked=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)
   blocked+=step(texture(sunDepth,q.xy+vec2(i,j)*stepUV).r+.00032,q.z);
 return blocked/9.*(1.-smoothstep(.39,.49,edge));
}
float lampVisibility(vec3 p){
 if(!lampOn)return 1.;
 vec4 clip=lampVP*vec4(p,1.);
 vec3 q=clip.xyz/max(.001,clip.w)*.5+.5;
 if(clip.w<.1||min(q.x,q.y)<0.||max(q.x,q.y)>1.)return 0.;
 float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
   s+=step(q.z-.00034,texture(lampDepth,q.xy+vec2(i,j)/512.).r);
 return s/9.;
}
float headlight(vec3 p){
 vec2 delta=p.xz-beam.xy;float along=dot(delta,beam.zw);
 float lateral=abs(dot(delta,vec2(beam.w,-beam.z)));
 return smoothstep(1.,5.,along)*(1.-smoothstep(12.,43.,along))*
   (1.-smoothstep(.48,1.,lateral/(1.+max(along,0.)*.29)));
}
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
 if(passType==1){o=vec4(1.);return;}
 if(passType==2 && (W.y< -1.795||T==9))discard;
 vec3 n=normalize(N),v=normalize(eye-W);if(dot(n,v)<0.)n=-n;
 vec3 base=T==1?paint:C;float a=alpha;
 if(T==6){o=vec4(C,alpha*.2);return;}
 vec3 amb=mix(ground,sky,n.y*.5+.5);float dif=max(dot(n,sunDir),0.);
 vec3 r=reflect(-v,n),hv=normalize(sunDir+v);
 vec3 env=mix(ground*.6,sky*1.5,smoothstep(-.15,.55,r.y))+lamp*pow(max(sin(r.x*9.)*sin(r.z*7.),0.),6.)*step(0.,r.y)*.6;
 if(flags.y>.5)env=mix(env,radiance(r,T==3?.035:T==1?.16:.38),.66);
 float fr=pow(1.-clamp(dot(n,v),0.,1.),4.);
 env+=sky*.42*exp(-abs(r.y-.34)*26.)+lamp*.28*pow(abs(sin(r.x*8.+r.z*3.)),24.)*smoothstep(-.1,.5,r.y);
 vec3 col=base*(amb+sunCol*dif);
 if(T==1){
  float shin=finish>.5&&finish<1.5?8.:90.,gloss=finish>.5&&finish<1.5?.04:.3;
  if(finish>1.5){base=mix(base,base.gbr,fr*1.6);col=base*(amb+sunCol*dif);}
  col+=env*(gloss*.5+fr*gloss*1.6)+sunCol*pow(max(dot(n,hv),0.),shin)*gloss*2.;
  if(shin>9.){col+=(vec3(.10)+sky*.25)*exp(-pow((r.y-.12)*9.,2.))*.8+sunCol*pow(max(dot(n,hv),0.),600.)*1.5;col*=.82+.18*smoothstep(.2,.8,W.y-floor(W.y/20.)*20.);}
 }else if(T==2){col=C*1.35;}
 else if(T==3){col=C*.47+env*(.35+fr)+sunCol*pow(max(dot(n,hv),0.),200.);}
 else if(T==10){
   float strata=noise(vec2(W.x*.029+W.z*.033,W.y*.64));
   col*=.78+.23*strata+.17*noise(W.xz*.3);
 }else if(T==9){
   float wave=noise(W.xz*.39+vec2(time*.32,time*.12))-.5;
   vec3 ray=reflect(-v,normalize(vec3(.19*wave,1.,.06*sin(W.z+time))));
   float stripe=pow(abs(sin(ray.x*42.+wave*1.7)),11.);
   col=mix(C*(.68+wave*.4),sky*(.76+wave*.3)+lamp*.38*stripe,.33+.62*fr);
   col+=sunCol*pow(max(dot(ray,sunDir),0.),110.);
 }else if(T==4){
  float g=noise(W.xz*11.),pud=clamp((sin(W.x*.37+W.z*.14)*cos(W.z*.27)-.31)*3.,0.,1.)*wet;
  col*=.86+g*.27;
  float crack=smoothstep(.035,0.,abs(noise(W.xz*.55)-.5))*step(.62,noise(W.xz*.09+7.));
  col*=1.-crack*.45;col*=.88+.24*noise(W.xz*.23);
  float gl=mix(.05,.45,wet)+pud*.4;
  col=mix(col,env*.75,gl*(.25+fr*.75))+sunCol*pow(max(dot(n,hv),0.),mix(20.,300.,wet))*wet*.6;
  a=alpha<1.?mix(.97,.62,max(wet*.7,pud)):1.;
 }else if(T==5){col=C*(env*1.6+.15)+sunCol*pow(max(dot(n,hv),0.),60.);}
 else if(T==7&&abs(n.y)<.5){
  vec2 g=vec2((W.x+W.z)/2.6,W.y/3.2),f=fract(g);
  if(f.x>.18&&f.x<.82&&f.y>.25&&f.y<.8&&W.y>3.){float l=h(floor(g));
   col=l>dim?mix(vec3(1.,.78,.45),vec3(.6,.8,1.),h(floor(g)+7.))*(.7+.35*step(.5,f.y)):env*.45+sky*.08;
    if(abs(f.x-.5)<.025||abs(f.y-.52)<.025)col*=.4;}
   else if(W.y>3.){col*=f.y<.1?1.45:f.y>.9?.65:.9+.2*noise(W.xz*3.+W.y*5.);}
   else{col*=.6;if(f.x>.08&&f.x<.92&&W.y>.3&&W.y<2.6)col=mix(vec3(1.,.72,.4),vec3(.4,.8,1.),h(floor(g*vec2(.5,1.))))*.55;}
 }
 if(flags.w>.5&&T==9){
   vec4 clip=waterVP*vec4(W,1.);
   vec2 uv=clip.xy/max(clip.w,.01)*.5+.5;
   uv+=vec2(.002,.008)*(noise(W.xz*.6+time*.45)-.5);
   vec2 edge=min(uv,1.-uv);
   float mask=smoothstep(0.,.035,min(edge.x,edge.y))*(1.-smoothstep(fogParams.y*.64,fogParams.y,length(W-eye)));
   if(clip.w>0.)col=mix(col,texture(reflectMap,uv).rgb,mask*(.58+.34*fr));
 }
 float shade=flags.z>.5?occlusion(W):0.;
 if(flags.x>.5&&T!=2&&T!=9){
   float rough=T==12?.96:T==13?.64:T==10?.93:T==1?(finish>.5&&finish<1.5?.72:.23):T==3?.095:T==4?mix(.85,.27,wet):T==5?.31:T==8?.76:T==7?.56:.9;
   float metal=T==5?.92:T==1?.42:.0;
   if(T==0){
     // Spatial pores and cavity attenuation on non-metallic solids.
     float oc=noise(W.xz*5.+W.y);
     base*=.91+.11*oc;
   }
   if(T==4){
     base*=biome==2?vec3(1.29,1.13,.92):biome==1?vec3(.9,.98,1.07):vec3(1.);
     float detail=noise(W.xz*13.);
     n=normalize(n+vec3(detail-.5,0.,noise(W.zx*11.)-.5)*.12);
   }
   float nv=max(dot(n,v),.002),nl=max(dot(n,sunDir),0.),nh=max(dot(n,hv),0.);
   float a2=pow(rough,4.),k=pow(rough+1.,2.)*.125;
   float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)+.00001);
   float visibility=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
   vec3 f0=mix(vec3(.04),base,metal),F=f0+(1.-f0)*pow(1.-clamp(dot(hv,v),0.,1.),5.);
   vec3 direct=((1.-F)*(1.-metal)*base*.31831+D*visibility*F)*nl*sunCol*2.25;
   vec3 diffuse=flags.y>.5?mix(amb,radiance(n,.98),.38):amb;
   vec3 lit=base*diffuse*(1.-metal*.67)+env*(f0+(1.-f0)*fr)*(1.-rough*.63)+direct;
   col=mix(col,lit,T==7?.21:T==3?.35:T==4?.48:.67);
   float beamLight=headlight(W);
   if(beamLight>.001)col+=lampVisibility(W)*beamLight*vec3(.38,.36,.31)*max(n.y,.13)*(1.-dim*.72);
 }
 if(T!=2)col*=1.-shade*(T==1||T==3?.23:.39);
 float dist=length(eye-W);
 float fg=1.-exp(-pow(dist*fogD,1.6));
 vec3 haze=fogCol;
 if(atmos.x>0.){
   float extent=min(dist,atmos.z),ds=extent/atmos.w;
   vec3 ray=-v,scatter=vec3(0.);
   float trans=1.,phase=.12+.88*pow(max(dot(ray,sunDir),0.),8.);
   for(int i=0;i<8;i++){
     if(float(i)>=atmos.w)break;
     vec3 pos=eye+ray*(float(i)+.5)*ds;
     float sigma=fogD*atmos.x*exp(-max(pos.y,0.)/atmos.y)*(biome==1?1.34:biome==2?.77:1.);
     float opacity=1.-exp(-sigma*ds);
     float lit=flags.z>.5&&i==0?1.-occlusion(pos):1.;
     scatter+=trans*opacity*(sunCol*phase*.42*lit+headlight(pos)*vec3(.62,.56,.43));
     trans*=1.-opacity;
   }
   haze+=vec3(.09,.015,-.09)*fogParams.x;
   col=col*trans+haze*(1.-trans)+scatter;
   fg*=.59;
 }
 o=vec4(mix(col,haze,fg),a);
}`;
const PVS=`#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec4 c;layout(location=2) in float s;uniform mat4 vp;uniform float px,relief;out vec4 C;
void main(){C=c;gl_Position=vp*vec4(p.x,p.y+relief*(1.-cos(p.z*.006)),p.z,1.);gl_PointSize=clamp(s*px/max(gl_Position.w,.1),1.,80.);}`;
const PFS=`#version 300 es
precision mediump float;in vec4 C;uniform float round_;out vec4 o;
void main(){float a=1.;if(round_>.5){a=smoothstep(.5,0.,length(gl_PointCoord-.5));}o=vec4(C.rgb,C.a*a);}`;

// Direct-to-screen path for small GPUs. No texture fetches or fog ray marching.
const SIMPLE_FS=`#version 300 es
precision highp float;in vec3 W,N,C;flat in int T;out vec4 o;
uniform vec3 eye,sunDir,sunCol,sky,ground,fogCol,paint,lamp;
uniform float fogD,wet,alpha,time,dim;
void main(){
 vec3 v=normalize(eye-W),n=normalize(N);if(dot(n,v)<0.)n=-n;
 vec3 c=T==1?paint:C;
 float f=1.-clamp(dot(v,n),0.,1.);
 c*=mix(ground,sky,n.y*.5+.5)+sunCol*max(dot(n,sunDir),0.);
 if(T==1||T==3||T==5)c+=sky*(.13+f*f*.67)+sunCol*pow(max(dot(reflect(-v,n),sunDir),0.),40.);
 if(T==2)c=C*1.22;
 if(T==4)c=mix(c,sky,.19*wet);
 if(T==7&&fract((W.x+W.z)*.35)>.36&&fract(W.y*.33)>.39)c+=vec3(1.,.81,.51)*(1.-dim);
 if(T==9)c=mix(C,sky,.47+sin(W.z*1.4+W.x*.42+time)*.09);
 if(T==6){o=vec4(C,alpha*.2);return;}
 o=vec4(mix(c,fogCol,smoothstep(50.,460.,length(eye-W))*max(.8,fogD*150.)),alpha);
}`;
class Renderer {
  constructor(canvas){
    const gl=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
    if(!gl) throw new Error('WebGL2 is not available on this device');
    this.gl=gl;this.canvas=canvas;this.simple=this.program(VS,SIMPLE_FS);
    try{this.full=this.program(VS,FS);}catch(error){console.warn(error);this.failed=true;this.full=this.simple;}
    this.prog=this.full;this.pprog=this.program(PVS,PFS);this.u={};
    for(const k of ['vp','model','eye','sunDir','sunCol','sky','ground','fogCol','paint','lamp','fogD','wet','alpha','finish','time','dim','relief','wind']) this.u[k]=gl.getUniformLocation(this.prog,k);
    this.fullU=this.u;
    this.simpleU=Object.fromEntries(Object.keys(this.u).map(k=>[k,gl.getUniformLocation(this.simple,k)]));
    this.pu={relief:gl.getUniformLocation(this.pprog,'relief'),vp:gl.getUniformLocation(this.pprog,'vp'),px:gl.getUniformLocation(this.pprog,'px'),round:gl.getUniformLocation(this.pprog,'round_')};
    this.pvao=gl.createVertexArray();this.pbuf=gl.createBuffer();gl.bindVertexArray(this.pvao);gl.bindBuffer(gl.ARRAY_BUFFER,this.pbuf);
    [[0,3,0],[1,4,12],[2,1,28]].forEach(([i,s,o])=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,s,gl.FLOAT,false,32,o);});
    gl.bindVertexArray(null);this.ident=M.id();
  }
  program(v,f){const gl=this.gl,p=gl.createProgram();
    for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh);}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));return p;}
  resize(){const d=Math.min(Visual.cap/Math.max(innerHeight,1),Math.min(window.devicePixelRatio||1,1.6)*Visual.scale*({touch:.55,low:.7,medium:.86,high:1}[Save.d.gfx]||1)),w=Math.round(innerWidth*d),h=Math.round(innerHeight*d);
    if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}}
  begin(vp,eye,env){
    const lite=economy()||this.failed;
    this.prog=lite?this.simple:this.full;this.u=lite?this.simpleU:this.fullU;
    const gl=this.gl,u=this.u;this.vp=vp;this.eye=eye;gl.useProgram(this.prog);
    if(!lite)this.light?.bind(env,eye);
    this.relief=env.relief||0;gl.uniform2fv(u.wind,env.wind||[0,0]);
    gl.uniform1f(u.relief,this.relief);gl.uniform1f(u.time,env.clock||0);
    gl.uniformMatrix4fv(u.vp,false,vp);gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.sunDir,V.norm(env.sunDir));gl.uniform3fv(u.sunCol,env.sunCol);
    gl.uniform3fv(u.sky,env.sky);gl.uniform3fv(u.ground,env.ground);gl.uniform3fv(u.fogCol,env.fog);gl.uniform3fv(u.lamp,env.lamp);
    gl.uniform1f(u.fogD,env.fogD);gl.uniform1f(u.wet,env.wet);gl.uniform1f(u.dim,env.dim);gl.uniform1f(u.alpha,1);gl.uniform1f(u.finish,0);
    gl.uniform3f(u.paint,1,1,1);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true);}
  draw(mesh,model,paint,finish){const gl=this.gl,u=this.u;gl.uniformMatrix4fv(u.model,false,model||this.ident);
    if(paint){gl.uniform3fv(u.paint,paint);gl.uniform1f(u.finish,finish||0);}
    gl.bindVertexArray(mesh.vao);
    if(mesh.ranges){
      for(const cell of mesh.ranges){
        const dx=cell.x-this.eye[0],dz=cell.z-this.eye[2];
        if(dx*dx+dz*dz>(this.prog===this.simple?660*660:1100*1100))continue;
        const fw=dx*this.vp[3]+dz*this.vp[11];
        if(this.vp[15]!==1 && Math.abs(dx*this.vp[0]+dz*this.vp[8])>fw+210*(1+Math.hypot(this.vp[0],this.vp[8])))continue;
        if(dx*this.vp[3]+dz*this.vp[11]<-245)continue;
        if(!cell.loaded)mesh.ensure?.(cell);
        gl.drawArrays(gl.TRIANGLES,cell.start,cell.count);
      }
    }else gl.drawArrays(gl.TRIANGLES,0,mesh.n);}
  blend(on,additive,alpha=1){const gl=this.gl;if(on){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);}else gl.disable(gl.BLEND);
    gl.useProgram(this.prog);gl.uniform1f(this.u.alpha,alpha);}
  // data: x,y,z,r,g,b,a,size per vertex
  particles(data,mode,round,additive=true,count){if(!data.length)return;const gl=this.gl;gl.useProgram(this.pprog);gl.uniformMatrix4fv(this.pu.vp,false,this.vp);
    gl.uniform1f(this.pu.relief,this.relief);gl.uniform1f(this.pu.px,this.canvas.height*.9);gl.uniform1f(this.pu.round,round?1:0);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    const n=count||data.length/8,arr=(data instanceof Float32Array)?data.subarray(0,n*8):new Float32Array(data);
    gl.bindVertexArray(this.pvao);gl.bindBuffer(gl.ARRAY_BUFFER,this.pbuf);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STREAM_DRAW);
    gl.drawArrays(mode,0,n);gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(this.prog);}
}
