'use strict';
// Apply the desktop release preset once, before the controls read stored values.
if(window.electronAPI?.isDesktop && !Save.d.desktopHighV14){
  Save.d.gfx='high';
  Save.d.visual={...Save.d.visual,scale:1,cap:2160,fps:0,aa:1,post:1,detail:3,
    pbr:1,ibl:1,shadow:1,headlights:1,water:1,fog:1,particles:1,grade:1};
  Save.d.desktopHighV14=true;
  Save.store();
}
// Persist numbers only. The Low preset bypasses the costly offscreen passes.
const economy=()=>['low','touch'].includes(Save.d.gfx);
const particleRate=()=>Visual.count*({touch:.2,low:.36,medium:.66,high:1}[Save.d.gfx]||1);
const Visual=(()=>{
  const options=Save.d.visual??={}, groups=[
    ['Display',['scale','Render scale',.5,1.2,.05,1],['cap','Max height (px)',360,2160,180,1080],['fps','FPS limit (0 = off)',0,120,15,0],['aa','High MSAA'],['post','Post-processing'],['detail','Texture detail',1,3,1,3]],
    ['Audio',['motor','Engine',0,1,.05,.8],['effects','Effects',0,1,.05,.8],['ambience','Environment',0,1,.05,.65]],
    ['Camera',['height','Chase height (m)',1.55,4,.05,2.35],['shake','Shake',0,1.5,.05,.5],['lag','Follow time (s)',.06,.32,.01,.14]],
    ['Lighting',['pbr','Physical materials'],['ibl','HDR environment'],['shadow','Sun shadows'],['headlights','Headlight shadows'],['resolution','Shadow pixels',512,1536,512,1024],['sunRate','Sun update frames',1,4,1,1]],
    ['Water',['water','Planar reflections'],['width','Reflection pixels',256,1024,256,512],['interval','Frames per update',1,6,1,2],['range','Distance (m)',80,480,20,260]],
    ['Atmosphere',['fog','Volume scattering'],['density','Density',0,2,.05,1],['haze','Fog tint',-1,1,.1,0],['falloff','Height (m)',6,100,2,36],['reach','Distance (m)',100,900,50,600],['samples','Ray samples',2,8,2,4]],
    ['Particles',['particles','Enable effects'],['count','Emission',.2,1,.1,1],['life','Lifetime',.5,1.5,.1,1],['size','Size',.5,1.5,.1,1],['velocity','Velocity',.5,1.5,.1,1],['opacity','Opacity',.2,1,.1,1]],
    ['Colour grading',['grade','Map profile'],['exposure','Exposure (EV)',-1,1,.05,0],['contrast','Contrast',.7,1.3,.05,1],['sat','Saturation',.5,1.5,.05,1],['temp','White balance',-1,1,.1,0],['black','Shadows',-.2,.2,.01,0],['mid','Midtones',-.2,.2,.01,0],['white','Highlights',-.2,.2,.01,0]]
  ];
  const host=document.getElementById('visualOptions');
  for(const [name,...rows] of groups){
    const section=document.createElement('details');
    section.innerHTML='<summary>'+name+'</summary>';host.append(section);
    for(const [key,label,min,max,step,value] of rows){
      const row=document.createElement('label'),flag=min===undefined;
      row.innerHTML='<span>'+label+'</span><input type="'+(flag?'checkbox':'range')+'"><output></output>';
      const input=row.querySelector('input'),out=row.lastChild;
      input.dataset.option=key;
      if(flag)input.checked=options[key]!==0;
      else Object.assign(input,{min,max,step,value:options[key]??value});
      function update(){
        options[key]=flag?Number(input.checked):input.valueAsNumber;
        out.textContent=flag?'':options[key];
      }
      update();input.oninput=update;input.onchange=()=>{update();Save.store();};
      section.append(row);
    }
  }
  return options;
})();

class Lighting {
  constructor(R){
    this.R=R;this.g=R.gl;this.frame=0;
    this.u={};
    for(const key of ['lampDepth','lampVP','lampOn','sunDepth','reflectMap','probe','sunVP','waterVP','flags','atmos','fogParams','beam','passType','biome'])
      this.u[key]=this.g.getUniformLocation(R.prog,key);
  }
  texture(unit,tex){
    const g=this.g;
    g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,tex);
  }
  // Bake a linear, floating-point latitude/longitude radiance image with a
  // bright solar disc, horizon and city lights. Mips integrate wider lobes.
  bake(env){
    const g=this.g,key=Visual.detail+Save.d.map+Save.d.weather+(env.key==='cycle'?Math.floor(env.tick/60):0);
    if(key===this.skyKey)return;
    this.skyKey=key;this.hdr??=g.createTexture();this.texture(4,this.hdr);
    const w=32<<Visual.detail,h=w/2,data=new Float32Array(w*h*4),sun=V.norm(env.sunDir);
    const tint=MAP===MAPS.snow?[.93,1.08,1.22]:MAP===MAPS.desert?[1.26,1,.78]:[1,1,1.12];
    for(let i=0;i<w*h;i++){
      const a=((i%w+.5)/w-.5)*Math.PI*2,b=((Math.floor(i/w)+.5)/h-.5)*Math.PI;
      const y=Math.sin(b),s=Math.max(0,V.dot([Math.cos(a)*Math.cos(b),y,Math.sin(a)*Math.cos(b)],sun));
      const lights=MAP===MAPS.city&&Math.abs(y)<.12?Math.pow(Math.abs(Math.sin(a*47)),18)*2:0;
      for(let j=0;j<3;j++)data[i*4+j]=tint[j]*((y<0?env.ground[j]:env.sky[j]*(.85+.4*y))+
        env.sunCol[j]*(20*s**2600+.7*s**24)+lights*env.lamp[j]);
      data[i*4+3]=1;
    }
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,w,h,0,g.RGBA,g.FLOAT,data);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
    g.generateMipmap(g.TEXTURE_2D);g.activeTexture(g.TEXTURE0);
  }
  target(key,w,h,depth){
    const g=this.g;
    let t=this[key];
    if(t&&t.w===w&&t.h===h)return t;
    if(t){g.deleteFramebuffer(t.f);g.deleteTexture(t.tex);if(t.rb)g.deleteRenderbuffer(t.rb);}
    t=this[key]={w,h,tex:g.createTexture(),f:g.createFramebuffer()};
    g.bindFramebuffer(g.FRAMEBUFFER,t.f);this.texture(0,t.tex);
    g.texStorage2D(g.TEXTURE_2D,1,depth?g.DEPTH_COMPONENT24:g.RGBA8,w,h);
    for(const p of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,p,depth?g.NEAREST:g.LINEAR);
    for(const p of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,p,g.CLAMP_TO_EDGE);
    g.framebufferTexture2D(g.FRAMEBUFFER,depth?g.DEPTH_ATTACHMENT:g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t.tex,0);
    if(depth){g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);}
    else{
      t.rb=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,t.rb);
      g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,w,h);
      g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,t.rb);
    }
    if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error(key+' framebuffer incomplete');
    g.bindTexture(g.TEXTURE_2D,null);
    return t;
  }
  bind(env,eye){
    const g=this.g,u=this.u,v=Visual,pass=env.pass||0,enabled=!!env.lighting;
    const shadow=enabled&&pass!==1&&env.shadow,water=enabled&&!pass&&env.water;
    g.uniform1i(u.passType,pass);
    g.uniform4f(u.flags,enabled?v.pbr:0,enabled&&!env.medium?v.ibl:0,shadow?1:0,water?1:0);
    g.uniform4f(u.atmos,enabled&&!env.medium&&!pass&&v.fog?v.density:0,v.falloff,v.reach,v.samples);
    g.uniform2f(u.fogParams,v.haze,v.range);
    g.uniform1i(u.biome,MAP===MAPS.snow?1:MAP===MAPS.desert?2:0);
    if(enabled){
      const p=race.player;
      g.uniform4f(u.beam,p.x,p.z,Math.sin(p.h),Math.cos(p.h));
    }
    for(const [name,i,tex] of [['sunDepth',2,shadow?this.sun.tex:null],['reflectMap',3,water?this.water.tex:null],['probe',4,enabled?this.hdr:null]]){
      g.uniform1i(u[name],i);this.texture(i,tex);
    }
    const lamp=!!(enabled&&!pass&&env.headlights);
    g.uniform1i(u.lampOn,Number(lamp));g.uniform1i(u.lampDepth,5);
    this.texture(5,lamp?this.lamp.tex:null);
    if(lamp)g.uniformMatrix4fv(u.lampVP,false,this.lamp.vp);
    if(shadow)g.uniformMatrix4fv(u.sunVP,false,this.sun.vp);
    if(water)g.uniformMatrix4fv(u.waterVP,false,this.water.vp);
    g.activeTexture(g.TEXTURE0);
  }
  prepare(c,env,asp){
    const v=Visual,g=this.g,p=race.player,R=this.R;
    if(!high()){
      if(Save.d.gfx==='medium'&&!R.failed){env.lighting=true;env.medium=true;}
      return;
    }
    env.lighting=true;this.bake(env);this.frame++;
    const lab=race.mode==='lab',y=terrainY(p.z,env.relief);
    const draw=(target,eye,pass)=>{
      R.begin(target.vp,eye,{...env,pass});
      if(!lab){R.draw(world.city);R.draw(world.deco);R.draw(world.pads);}
      for(const a of [p,...race.ai,...race.traffic,...race.remotes]){
        if((target===this.lamp&&a===p)||a.gone||!a.model||Math.hypot(a.x-p.x,a.z-p.z)>(pass===1?75:v.range))continue;
        drawCar(R,a.model,{pos:[a.x,a.y,a.z],h:a.h,paint:a.paint,finish:a.finish,roll:a.roll,pitch:a.pitch,
          squat:a.squat,steer:a.steer,spin:a.spin,far:true,aux:true,road:a.ph?.road});
      }
    };
    if(v.shadow){
      const n=v.resolution,t=this.target('sun',n,n,true),dir=V.norm(env.sunDir);
      if(t.owner===race.player&&this.frame-t.frame<v.sunRate){
        env.shadow=true;
      }else{
      t.owner=race.player;t.frame=this.frame;
      const center=[p.x+Math.sin(p.h)*18,y,p.z+Math.cos(p.h)*18];
      const eye=center.map((x,i)=>x+dir[i]*140);
      const view=M.look(eye,center),half=53;
      for(const i of [12,13])view[i]=Math.round(view[i]*n/(2*half))*2*half/n;
      t.vp=M.mul([1/half,0,0,0,0,1/half,0,0,0,0,-1/150,0,0,0,0,1],view);
      g.bindFramebuffer(g.FRAMEBUFFER,t.f);g.viewport(0,0,n,n);g.clear(g.DEPTH_BUFFER_BIT);
      g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1,2);
      draw(t,eye,1);g.disable(g.POLYGON_OFFSET_FILL);env.shadow=true;
      }
    }
    if(v.headlights && env.wet>.2 && !lab && p.y<1.5){
      const t=this.target('lamp',512,512,true);
      const spot=(d,h)=>[p.x+d*Math.sin(p.h),terrainY(p.z+d*Math.cos(p.h))+h,p.z+d*Math.cos(p.h)];
      const origin=spot(2,.79);
      t.vp=M.mul(M.persp(.87,1,.45,45),M.look(origin,spot(25,.08)));
      g.bindFramebuffer(g.FRAMEBUFFER,t.f);g.viewport(0,0,512,512);g.clear(g.DEPTH_BUFFER_BIT);
      draw(t,origin,1);env.headlights=true;
    }
    if(v.water&&!lab&&MAP!==MAPS.desert&&Math.abs(p.z)<v.range+96&&
       (MAP!==MAPS.snow||Math.abs(p.x-32)<v.range+192)){
      const t=this.target('water',v.width,Math.max(64,Math.round(v.width/asp)),false);
      if(t.owner!==p||this.frame-t.frame>=v.interval||t.mode!==camMode){
        const reflect=([x,y,z])=>[x,-3.6-y,z],eye=reflect(c.eye),at=reflect(c.tgt);
        t.vp=M.mul(M.persp(c.fov,asp,.1,v.range+150),M.look(eye,at));
        t.frame=this.frame;t.owner=p;t.mode=camMode;
        g.bindFramebuffer(g.FRAMEBUFFER,t.f);g.viewport(0,0,t.w,t.h);
        g.clearColor(...env.fog,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
        post.drawSky(eye,at,c.fov,asp,env,clock);
        draw(t,eye,2);R.draw(world.road);R.draw(world.ground);
      }
      env.water=true;
    }
    g.bindFramebuffer(g.FRAMEBUFFER,null);
  }
}
