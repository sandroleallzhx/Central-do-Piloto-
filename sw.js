const CACHE='central-piloto-shell-v051';
const SHELL=['./','./index.html','./style.css','./config.js','./app.mjs','./core.mjs','./operacao.mjs','./importacao.mjs','./mapa.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('central-piloto-shell-')||k==='central-piloto-mapas-shell-v02')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 const known=SHELL.some(s=>new URL(s,self.registration.scope).pathname===u.pathname);if(!known)return;
 const canonical=new URL(u.pathname,u.origin).href;
 e.respondWith(fetch(r).then(async res=>{if(res.ok){const c=await caches.open(CACHE);await c.put(canonical,res.clone())}return res}).catch(async()=>{const c=await caches.open(CACHE);return await c.match(canonical)||Response.error()}));
});
