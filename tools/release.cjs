const fs=require('node:fs'),crypto=require('node:crypto');
const game=fs.readFileSync('js/updates.js','utf8');
const version=game.match(/const version='([\d.]+)'/)[1];
const build=version.split('.').reduce((n,x)=>n*1000+Number(x),0);
const files={};
for(const name of [...fs.readdirSync('.').filter(x=>x.endsWith('.html')),'manifest.webmanifest',
  ...['js','css','icons'].flatMap(dir=>fs.readdirSync(dir).filter(f=>/\.(js|css|png)$/.test(f)).map(f=>dir+'/'+f))]){
  const data=fs.readFileSync(name);
  files[name]=crypto.createHash('sha256').update(name.endsWith('.png')?data:data.toString().replace(/\r\n/g,'\n')).digest('hex');
}
fs.writeFileSync('version.json',JSON.stringify({version,build,files},null,2)+'\n');
