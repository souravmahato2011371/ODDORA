const CACHE="oddora-release-1.0.5";
const CORE=["./","./index.html","./style.css","./manifest.json","./src/main.js","./src/audio.js","./src/save.js","./assets/backdrop.svg","./assets/cracked-garden.webp","./assets/mimo.svg","./assets/mimo-atlas.png","./assets/watcher.svg","./assets/keeper.svg","./assets/thornlet.svg","./assets/seed.svg","./assets/icon.svg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET")return;
 event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
  if(response&&response.ok&&new URL(event.request.url).origin===location.origin){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}
  return response;
 }).catch(()=>caches.match("./index.html"))));
});