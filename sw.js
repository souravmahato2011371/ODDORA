const CACHE="oddora-release-1.0.7";
const CORE=["./","./index.html","./style.css","./manifest.json","./src/main.js","./src/audio.js","./src/save.js","./assets/backdrop.svg","./assets/cracked-garden.webp","./assets/cracked-garden-background.webp","./assets/mimo.svg","./assets/mimo-atlas.png","./assets/watcher.svg","./assets/watcher-atlas.png","./assets/keeper.svg","./assets/thegardenkeeper-atlas.png","./assets/thornlet.svg","./assets/thornlet-atlas.png","./assets/mimic-atlas.png","./assets/seed.svg","./assets/bounceseed-atlas.png","./assets/reality-mixing-atlas.png","./assets/icon.svg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET")return;
 event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
  if(response&&response.ok&&new URL(event.request.url).origin===location.origin){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}
  return response;
 }).catch(()=>caches.match("./index.html"))));
});