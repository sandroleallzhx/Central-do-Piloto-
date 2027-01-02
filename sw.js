const CACHE='central-piloto-shell-v100rc2';
const SHELL=['./','./index.html','./style.css','./config.js','./app.mjs','./core.mjs','./operacao.mjs','./backup.mjs','./sample.mjs','./importacao.mjs','./mapa.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const OPTIONAL=['./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const REQUIRED=SHELL.filter(s=>!OPTIONAL.includes(s));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(REQUIRED.map(s=>new Request(new URL(s,self.registration.scope),{cache:'reload'})));
 await Promise.allSettled(OPTIONAL.map(s=>cache.add(new Request(new URL(s,self.registration.scope),{cache:'reload'}))));
 // Let open tabs finish their work before activation; only initial install activates immediately.
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();await Promise.all(keys.filter(k=>(k.startsWith('central-piloto-shell-')||k==='central-piloto-mapas-shell-v02')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 const known=SHELL.some(s=>new URL(s,self.registration.scope).pathname===u.pathname);if(!known)return;
 const canonical=new URL(u.pathname,u.origin).href;
 event.respondWith((async()=>{
 const cache=await caches.open(CACHE);
 // A changed server configuration must be visible when online.
 if(r.mode==='navigate'||u.pathname.endsWith('/config.js')){try{const res=await fetch(r,{cache:'no-store'});if(res.ok){await cache.put(canonical,res.clone());return res;}}catch{}return await cache.match(canonical)||Response.error();}
 const hit=await cache.match(canonical);
 if(hit)return hit;
 try{const res=await fetch(r);if(res.ok)await cache.put(canonical,res.clone());return res;}catch{return Response.error();}
 })());
});
