'use strict';
// Sky with sun and clouds, plus bloom and colour grading. "Low" graphics skips both passes.
const FULL=`#version 300 es
out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}`;
const SKY=`#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform vec3 f,r,u,sunDir,sunCol,sky,fog;uniform float time,cloud;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),k=fract(p);k=k*k*(3.-2.*k);return mix(mix(h(i),h(i+vec2(1,0)),k.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),k.x),k.y);}
void main(){vec2 q=uv*2.-1.;vec3 d=normalize(f+r*q.x+u*q.y);float y=max(d.y,0.);
 vec3 c=mix(fog,sky*.85,smoothstep(0.,.4,y));
 float s=max(dot(d,normalize(sunDir)),0.);c+=sunCol*(pow(s,900.)*1.4+pow(s,12.)*.22);
 vec2 p=d.xz/(y+.12)*1.6+time*.008;float v=n(p)*.55+n(p*2.3)*.3+n(p*5.1)*.15;
 float m=smoothstep(.52-cloud*.14,.82,v)*smoothstep(.01,.18,y);
 c=mix(c,mix(sky*.7,fog+sunCol*.25,v),m*.85);o=vec4(c,1.);}`;
const PASS=`#version 300 es
precision mediump float;in vec2 uv;out vec4 o;uniform sampler2D a,b;uniform vec2 dir;uniform int mode;uniform float glow;
uniform vec4 grade,tones;
uniform vec3 balance;
void main(){
 if(mode==0){vec3 c=texture(a,uv).rgb;float m=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.78,1.,m),1.);}
 else if(mode==1){vec3 c=texture(a,uv).rgb*.227;
  for(int i=1;i<5;i++){float w=i==1?.1946:i==2?.1216:i==3?.054:.0162;vec2 s=dir*float(i);c+=(texture(a,uv+s).rgb+texture(a,uv-s).rgb)*w;}o=vec4(c,1.);}
 else{vec3 c=texture(a,uv).rgb+texture(b,uv).rgb*glow;
  if(tones.w>.5){
    c*=balance*exp2(grade.x)*vec3(1.+grade.w*.15,1.,1.-grade.w*.15);
    float l=clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.);
    c=mix(vec3(l),c,grade.z);
    c=(c-.42)*grade.y+.42+dot(tones.xyz,vec3((1.-l)*(1.-l),4.*l*(1.-l),l*l));
    c=max(c,vec3(0.));
    c=mix(c,1.-.34*exp(-max(c-.66,0.)/.34),smoothstep(.66,.93,c));
  }
  vec2 q=uv-.5;o=vec4(c*(1.-dot(q,q)*.45),1.);}
}`;
class Post{
  constructor(R){this.R=R;const gl=R.gl;this.sky=R.program(FULL,SKY);this.pass=R.program(FULL,PASS);this.vao=gl.createVertexArray();this.w=0;this.on=false;
    this.format=gl.getExtension('EXT_color_buffer_float')?gl.RGBA16F:gl.RGBA8;
    const loc=(p,list)=>Object.fromEntries(list.map(k=>[k,gl.getUniformLocation(p,k)]));
    this.su=loc(this.sky,['f','r','u','sunDir','sunCol','sky','fog','time','cloud']);this.pu=loc(this.pass,['a','b','dir','mode','glow','grade','tones','balance']);}
  target(w,h){const gl=this.R.gl,t=gl.createTexture(),f=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,this.format,w,h);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return {t,f,w,h};}
  release(){
    if(!this.w)return;
    const gl=this.R.gl;
    for(const k of ['full','A','B']){gl.deleteTexture(this[k].t);gl.deleteFramebuffer(this[k].f);}
    gl.deleteFramebuffer(this.ms);this.rb.forEach(r=>gl.deleteRenderbuffer(r));this.w=0;
  }
  resize(){const gl=this.R.gl,w=this.R.canvas.width,h=this.R.canvas.height;if(w===this.w&&h===this.h&&this.aa===Visual.aa)return;this.aa=Visual.aa;
    this.release();
    this.w=w;this.h=h;this.full=this.target(w,h);this.A=this.target(w>>2||1,h>>2||1);this.B=this.target(w>>2||1,h>>2||1);
    this.ms=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.ms);const supported=gl.getInternalformatParameter(gl.RENDERBUFFER,this.format,gl.SAMPLES);
    const s=!this.aa||w*h>2100000?0:Array.from(supported).find(n=>n<=4&&gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES).includes(n))||0;
    this.rb=[[this.format,gl.COLOR_ATTACHMENT0],[gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]].map(([fmt,at])=>{const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER,s,fmt,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,r);return r;});}
  begin(high){
    this.on=!!(high&&Visual.post);const gl=this.R.gl;
    if(this.on){
      this.resize();gl.bindFramebuffer(gl.FRAMEBUFFER,this.ms);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE)return;
      this.R.failed=true;this.on=false;
    }
    this.release();gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  drawSky(eye,tgt,fov,asp,env,time){if(!this.on)return;const gl=this.R.gl,u=this.su,f=V.norm(V.sub(tgt,eye)),r=V.norm(V.cross(f,[0,1,0])),up=V.cross(r,f),t=Math.tan(fov/2);
    gl.useProgram(this.sky);gl.uniform3fv(u.f,f);gl.uniform3fv(u.r,r.map(v=>v*t*asp));gl.uniform3fv(u.u,up.map(v=>v*t));
    gl.uniform3fv(u.sunDir,env.sunDir);gl.uniform3fv(u.sunCol,env.sunCol);gl.uniform3fv(u.sky,env.sky);gl.uniform3fv(u.fog,env.fog);gl.uniform1f(u.time,time);gl.uniform1f(u.cloud,env.wet);
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(this.vao);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);}
  end(glow=.75){if(!this.on)return;const gl=this.R.gl,u=this.pu;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.full.f);gl.blitFramebuffer(0,0,this.w,this.h,0,0,this.w,this.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.useProgram(this.pass);gl.uniform1f(u.glow,glow);
    const v=Visual,profiles={city:[1.01,.99,1.035],snow:[.954,1,1.048],desert:[1.065,1.01,.932],coast:[.97,1.02,1.04]};
    gl.uniform3fv(u.balance,profiles[Save.d.map]||profiles.city);
    gl.uniform4f(u.grade,v.exposure,v.contrast*1.045,v.sat*(MAP===MAPS.city?1.06:.98),v.temp+(Save.d.weather==='sunset'?.17:0));
    gl.uniform4f(u.tones,v.black+.015,v.mid,v.white-.025,v.grade);gl.bindVertexArray(this.vao);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.uniform1i(u.a,0);gl.uniform1i(u.b,1);
    const run=(dst,src,mode,dx,dy)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,dst?dst.f:null);gl.viewport(0,0,dst?dst.w:this.w,dst?dst.h:this.h);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,src.t);gl.uniform1i(u.mode,mode);gl.uniform2f(u.dir,dx,dy);gl.drawArrays(gl.TRIANGLES,0,3);};
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);
    run(this.A,this.full,0,0,0);
    for(let i=1;i<=2;i++){run(this.B,this.A,1,i/this.A.w,0);run(this.A,this.B,1,0,i/this.A.h);}
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.A.t);run(null,this.full,2,0,0);
    gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.enable(gl.DEPTH_TEST);}
}
