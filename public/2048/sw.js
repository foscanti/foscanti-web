// Offline mode: save every file on first visit, serve from the saved copy,
// and refresh it in the background whenever there is a connection.
// Scope is this folder only, so the rest of the site is untouched.
const PREFIX='slide2048-', CACHE=PREFIX+'v1';
const FILES=['./','rubik.woff2','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(
  caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
  const key=e.request.mode==='navigate'?self.registration.scope:e.request;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),hit=await c.match(key,{ignoreSearch:true});
    const net=fetch(e.request).then(async r=>{if(r.ok&&!r.redirected)await c.put(key,r.clone());return r});
    if(!hit)return net;
    e.waitUntil(net.catch(()=>{}));
    return hit;
  })());
});
