const CACHE='central-piloto-mapas-shell-v02';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.add(new URL('./index.html',self.location.href))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url),root=new URL('./',self.location.href),index=new URL('./index.html',self.location.href);
 if(e.request.method!=='GET'||e.request.mode!=='navigate'||u.origin!==root.origin||![root.pathname,index.pathname].includes(u.pathname))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(index,copy)));}return r;}).catch(()=>caches.match(index)));
});
