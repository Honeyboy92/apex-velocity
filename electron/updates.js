'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const origin='https://apex-velocity-coral.vercel.app/';
const bundled=require('../version.json');
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex');
function validate(meta){
  if(!Number.isSafeInteger(meta.build)||!/^\d+\.\d+\.\d+$/.test(meta.version))throw Error('Bad version');
  const files=Object.entries(meta.files);
  if(!meta.files['index.html']||!meta.files['js/game.js']||files.length>150)throw Error('Incomplete release');
  for(const [key,sum] of files){
    if(!/^(?:[a-z0-9-]+\.html|manifest\.webmanifest|js\/[a-z0-9-]+\.js|css\/[a-z0-9-]+\.css|icons\/[a-z0-9-]+\.png)$/.test(key)||!/^[0-9a-f]{64}$/.test(sum))throw Error('Invalid release file');
  }
  return files;
}
async function fetchBytes(key){
  const res=await fetch(origin+key,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!res.ok)throw Error('Offline');
  const buf=Buffer.from(await res.arrayBuffer());
  if(buf.length>8*1024*1024)throw Error('Too large');
  return buf;
}
module.exports=function(root,download=fetchBytes){
  let active={meta:bundled,dir:path.join(__dirname,'..')},pending;
  async function restore(){
    for(const name of ['a','b']){
      const dir=path.join(root,name);
      try{
        const meta=JSON.parse(await fs.readFile(path.join(dir,'version.json'),'utf8'));
        if(meta.build<=active.meta.build)continue;
        for(const [key,sum] of validate(meta))
          if(hash(await fs.readFile(path.join(dir,key)))!==sum)throw Error('Invalid cache');
        active={dir,meta};
      }catch{/* Missing or interrupted downloads are never launched. */}
    }
    return path.join(active.dir,'index.html');
  }
  async function stage(){
    const meta=JSON.parse((await download('version.json')).toString());
    const list=validate(meta);
    if(meta.build<=active.meta.build)return active.meta.version;
    const dir=path.join(root,active.dir===path.join(root,'a')?'b':'a');
    const files=[];
    for(let i=0;i<list.length;i+=5){
      files.push(...await Promise.all(list.slice(i,i+5).map(async ([key,sum])=>{
        const raw=await download(key);
        const data=key.endsWith('.png')?raw:Buffer.from(raw.toString().replace(/\r\n/g,'\n'));
        if(hash(data)!==sum)throw Error('Release changed');
        return [key,data];
      })));
    }
    for(const [key,data] of files){
      const dest=path.join(dir,key);
      await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data);
    }
    await fs.writeFile(path.join(dir,'version.json'),JSON.stringify(meta));
    return meta.version;
  }
  return {restore,check:()=>pending??=stage().finally(()=>{pending=null;})};
};
