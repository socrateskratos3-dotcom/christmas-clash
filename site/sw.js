// Offline cache. Change VERSION whenever you upload a new game file so players get the update.
const VERSION = 'cclash-v71',CORE=['./','index.html','play.html','ranks.html','manifest.webmanifest','assets/site.css','assets/site.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==VERSION).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||r.url.endsWith('config.js')||/^\/(idle|v2|cards2|squads)\//.test(new URL(r.url).pathname)||r.url.endsWith('.mp4')||r.headers.has('range'))return;
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{const copy=res.clone();caches.open(VERSION).then(c=>c.put(r,copy));return res}).catch(()=>caches.match('play.html'))));
});
