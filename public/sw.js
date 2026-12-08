const CACHE_NAME="payvand-shell-v25";
const SHELL=["/","/offline.html","/portal.css?v=16","/portal.js?v=57","/manifest.webmanifest","/icon.svg","/images/feature-messenger.svg","/images/feature-classroom.svg","/images/feature-assignments.svg","/images/feature-timetable.svg","/images/feature-library.svg","/images/feature-progress.svg"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.pathname.startsWith("/api/"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put("/",copy));return response;}).catch(async()=>await caches.match(request)||await caches.match("/")||await caches.match("/offline.html")));
  return;
 }
 event.respondWith(caches.match(request).then(cached=>{
  const network=fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}return response;}).catch(()=>cached);
  return cached||network;
 }));
});
