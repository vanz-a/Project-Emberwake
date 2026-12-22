'use strict';
const CACHE='emberwake-v065-shell-1';
const ROOT=new URL('./',self.location.href),SHELL=new URL('index.html',ROOT).href;
const RELEASE='name="emberwake-release" content="0.6.5"';
const assets=["siege-of-eons-v065.webmanifest", "siege-of-eons-v065-180.png", "siege-of-eons-v065-192.png", "siege-of-eons-v065-512.png", "cover.webp", "art/clan0.webp", "art/clan1.webp", "art/clan2.webp", "art/clan3.webp", "art/clan4.webp", "art/clan5.webp", "art/items.webp", "art/motion0.webp","art/motion1.webp","art/motion2.webp","art/motion3.webp","art/motion4.webp","art/motion5.webp", "art/paths.webp", "art/sky0.webp", "art/sky1.webp", "art/sky2.webp", "art/sky3.webp", "art/sky4.webp", "art/sky5.webp"];
const validShell=async r=>{
 if(!r||!r.ok)return false;
 const html=await r.clone().text();
 return html.includes('name="emberwake-release"')&&html.includes('id="emberwake-styles"')&&html.includes('id="emberwake-engine"')&&html.includes('id="emberwake-game"')&&html.includes('id="emberwake-startup"')&&/<\/html>\s*$/.test(html);
};
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(SHELL+'?v=065',{cache:'reload'});
 if(!await validShell(response)||!(await response.clone().text()).includes(RELEASE))throw Error('Incomplete or stale Siege of Eons shell');
 const cache=await caches.open(CACHE);await cache.put(SHELL,response);
 // Visuals and manifest are optional for loading the actual game. Never block installation on them.
 await Promise.all(assets.map(async path=>{try{const url=new URL(path,ROOT).href,r=await fetch(url,{cache:'reload'});if(r.ok)await cache.put(url,r);}catch{}}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith('emberwake-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);if(url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
 if(event.request.mode==='navigate'&&(url.pathname===ROOT.pathname||url.pathname===new URL(SHELL).pathname)){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   try{const r=await fetch(event.request,{cache:'reload'});if(await validShell(r)){await cache.put(SHELL,r.clone());return r;}}catch{}
   const cached=await cache.match(SHELL);return cached||new Response('Siege of Eons needs an internet connection for its initial load. Please reconnect and reload.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  })());
 }else if(assets.some(path=>url.pathname===new URL(path,ROOT).pathname)){
  event.respondWith((async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(url.href);if(hit&&url.pathname.includes('/art/'))return hit;try{const r=await fetch(event.request);if(r.ok){await cache.put(url.href,r.clone());return r;}}catch{}return await cache.match(url.href)||new Response('',{status:503});})());
 }
});
