// Offline play: network first (so updates arrive), saved copy when there is no internet.
const CACHE='apex-v15-gifts';
const FILES=['./','index.html','css/style.css','manifest.webmanifest','about.html','privacy.html','how-to-play.html',
'js/parts.js','js/gl.js','js/cars.js','js/world.js','js/services.js','js/physics.js','js/fx.js','js/lab.js','js/driver.js','js/podium.js','js/visuals.js','js/updates.js','js/wallet.js','js/game.js','js/post.js','js/menu.js','js/online.js','js/supabase-auth.js','js/auth-ui.js','js/multiplayer.js','js/multiplayer-ui.js',
'icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
