'use strict';
const CACHE='emberwake-v061-shell-1';
const ROOT=new URL('./',self.location.href),SHELL=new URL('index.html',ROOT).href;
const RELEASE='name="emberwake-release" content="0.6.1"';
const validShell=async r=>{
 if(!r||!r.ok)return false;
 const html=await r.clone().text();
 return html.includes('name="emberwake-release"')&&html.includes('id="emberwake-styles"')&&html.includes('id="emberwake-engine"')&&html.includes('id="emberwake-game"')&&html.includes('id="emberwake-startup"')&&/<\/html>\s*$/.test(html);
};
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch(SHELL,{cache:'reload'});
 if(!await validShell(response)||!(await response.clone().text()).includes(RELEASE))throw Error('Incomplete or stale Emberwake shell');
 const cache=await caches.open(CACHE);await cache.put(SHELL,response);
 // Manifest/icon are optional for loading the actual game. Never block installation on them.
 await Promise.all(['manifest.json','icon-180.png','icon-192.png','icon-512.png','cover.webp'].map(async path=>{try{const url=new URL(path,ROOT).href,r=await fetch(url,{cache:'reload'});if(r.ok)await cache.put(url,r);}catch{}}));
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
   const cached=await cache.match(SHELL);return cached||new Response('Emberwake needs an internet connection for its initial load. Please reconnect and reload.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  })());
 }else if(['manifest.json','icon-180.png','icon-192.png','icon-512.png','cover.webp'].some(path=>url.pathname===new URL(path,ROOT).pathname)){
  event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const r=await fetch(event.request);if(r.ok){await cache.put(url.href,r.clone());return r;}}catch{}return await cache.match(url.href)||new Response('',{status:503});})());
 }
});
