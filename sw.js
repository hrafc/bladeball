/* Blade Clash: NEXUS — service worker
 * Change VERSION on every deployment that changes index.html or static assets.
 * This worker never reads or deletes game progress (localStorage / IndexedDB).
 */
'use strict';
const VERSION = '2026.12.05-music.2';
const SCOPE = new URL(self.registration.scope);
const PREFIX = `blade-clash-pwa:${SCOPE.pathname}:`;
const SHELL_CACHE = `${PREFIX}${VERSION}:shell`;
const ENGINE_CACHE = `${PREFIX}${VERSION}:engine`;
const MUSIC_CACHE = `${PREFIX}music-v1`;
const ACTIVE_CACHES = new Set([SHELL_CACHE, ENGINE_CACHE, MUSIC_CACHE]);
const absolute = path => new URL(path, SCOPE).href;
const ENTRY = absolute('index.html');
const SHELL = ['index.html', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'].map(absolute);
const MUSIC = [{"path": "music/zany-slowed.ogg", "bytes": 1601479}, {"path": "music/call-the-doctor.ogg", "bytes": 2639704}, {"path": "music/montagem-polychrome-slowed.ogg", "bytes": 2772161}, {"path": "music/limitekk-slowed.ogg", "bytes": 1656550}, {"path": "music/the-one-that-got-away-hardstyle.ogg", "bytes": 1581223}, {"path": "music/s0n6f0rmyd34th-ultra-slowed.ogg", "bytes": 1667760}, {"path": "music/meant-to-be-hardstyle.ogg", "bytes": 2283675}, {"path": "music/cool-for-the-summer.ogg", "bytes": 2975926}];
const MUSIC_URLS = new Map(MUSIC.map(t => [absolute(t.path),t]));
const ENGINE = 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
const ENGINE_MIRROR = 'https://unpkg.com/three@0.160.1/build/three.module.js';
const ADDON_BASE = 'https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/';
const TIMEOUT = 8500;
const ADDON_LIMIT = 90;
const inFlight = new Map();
const localRoutes = new Set([SCOPE.href, ENTRY]);
const coreURLs = new Set([ENGINE, ENGINE_MIRROR]);
function isAddon(url) {
  return url.href.startsWith(ADDON_BASE) && url.pathname.endsWith('.js') && !url.search && !url.hash;
}
function isJavaScript(response) {
  return response.ok && response.type !== 'opaque' && /(?:javascript|ecmascript)/i.test(response.headers.get('content-type') || '');
}
async function timedFetch(input, init = {}, ms = TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(input, {...init, signal: controller.signal}); }
  finally { clearTimeout(timer); }
}
async function fetchCore() {
  let error;
  for (const url of coreURLs) {
    try {
      const response = await timedFetch(url, {mode:'cors', credentials:'omit', cache:'reload'});
      if (!isJavaScript(response)) throw new Error('Invalid Three.js response');
      // Fully consume the body before considering the mirror successful.
      const body = await response.arrayBuffer();
      if (body.byteLength < 100000) throw new Error('Incomplete Three.js response');
      // A synthesized response gives both mirror URLs the same canonical module body.
      return new Response(body, {headers:{'Content-Type':'text/javascript; charset=utf-8'}});
    } catch (e) { error = e; }
  }
  throw error || new Error('Three.js unavailable');
}
async function installRelease() {
  try {
    const [shell, engine] = await Promise.all([caches.open(SHELL_CACHE), caches.open(ENGINE_CACHE)]);
    // Fail installation on a missing required file; never mark an incomplete release ready.
    // Wait for all writes to settle before cleanup, even if a single download fails.
    const tasks = SHELL.map(async url => {
      const response = await timedFetch(url, {cache:'reload', credentials:'same-origin'});
      if (!response.ok || response.type === 'opaque' || response.redirected) throw new Error(`Missing asset: ${url}`);
      const type = response.headers.get('content-type') || '';
      if (url.endsWith('.png') && !type.includes('image/png')) throw new Error(`Invalid icon: ${url}`);
      if (url.endsWith('.json')) {
        const manifest = await response.clone().json();
        if (!manifest.name || !manifest.icons?.length) throw new Error('Invalid manifest');
      }
      if (url === ENTRY && !type.includes('text/html')) throw new Error('Invalid game HTML');
      await shell.put(url, response);
    });
    tasks.push((async () => { const core = await fetchCore(); await engine.put(ENGINE, core); })());
    const results = await Promise.allSettled(tasks);
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
    // Do not skipWaiting automatically: the old game can finish the current session.
  } catch (error) {
    await Promise.all([caches.delete(SHELL_CACHE), caches.delete(ENGINE_CACHE)]);
    throw error;
  }
}
self.addEventListener('install', event => event.waitUntil(installRelease()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Only caches belonging to this app AND its deployment scope are removed.
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && !ACTIVE_CACHES.has(key)) await caches.delete(key);
  }
  await self.clients.claim();
})()));
async function cacheRead(cacheName, key) {
  try { return await (await caches.open(cacheName)).match(key); }
  catch { return undefined; }
}
async function cacheWrite(cacheName, key, response) {
  try { await (await caches.open(cacheName)).put(key, response); return true; }
  catch { return false; } // A quota problem must not break online gameplay.
}
async function serveShell(key, request) {
  const cached = await cacheRead(SHELL_CACHE, key);
  if (cached) return cached;
  try {
    const response = await timedFetch(request);
    if (response.ok && response.type !== 'opaque' && !response.redirected) await cacheWrite(SHELL_CACHE, key, response.clone());
    return response;
  } catch {
    if (key === ENTRY) return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blade Clash — Offline</title><body style="background:#0b111c;color:#eee;font:18px system-ui;padding:32px"><h1>Blade Clash: NEXUS</h1><p>The local game files are unavailable. Reconnect to the internet and reload the game.</p><p>Your progress is stored separately from this cache.</p><button onclick="location.reload()">Retry</button></body>`, {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
    return new Response('Asset unavailable offline', {status:503});
  }
}
async function serveCore() {
  const cached = await cacheRead(ENGINE_CACHE, ENGINE);
  if (cached) return cached;
  const response = await fetchCore();
  await cacheWrite(ENGINE_CACHE, ENGINE, response.clone());
  return response;
}
async function trimAddons() {
  try {
    const cache = await caches.open(ENGINE_CACHE);
    const keys = (await cache.keys()).filter(request => isAddon(new URL(request.url)));
    await Promise.all(keys.slice(0, Math.max(0, keys.length - ADDON_LIMIT)).map(key => cache.delete(key)));
  } catch {} // No impact on the running game.
}
async function serveAddon(request) {
  const cached = await cacheRead(ENGINE_CACHE, request.url);
  if (cached) return cached;
  const response = await timedFetch(request);
  if (isJavaScript(response)) {
    if (await cacheWrite(ENGINE_CACHE, request.url, response.clone())) await trimAddons();
  }
  return response;
}
// Coalesce simultaneous downloads without reusing a consumed response body.
function once(key, load) {
  if (!inFlight.has(key)) {
    const task = Promise.resolve().then(load);
    inFlight.set(key, task);
    task.then(() => inFlight.delete(key), () => inFlight.delete(key));
  }
  return inFlight.get(key).then(response => response.clone());
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (MUSIC_URLS.has(url.href)) { event.respondWith(serveMusic(request)); return; }
  if (request.headers.has('range')) return;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  const clean = new URL(url.href); clean.search = ''; clean.hash = '';
  if (request.mode === 'navigate' && localRoutes.has(clean.href)) {
    event.respondWith(serveShell(ENTRY, request));
  } else if (SHELL.includes(url.href)) {
    event.respondWith(serveShell(url.href, request));
  } else if (coreURLs.has(url.href)) {
    event.respondWith(once(ENGINE, serveCore));
  } else if (isAddon(url)) {
    event.respondWith(once(url.href, () => serveAddon(request)));
  }
  // Other URLs, external services, API traffic and writes are never cached by this worker.
});
async function offlineStatus() {
  const shell = await caches.open(SHELL_CACHE);
  const engine = await caches.open(ENGINE_CACHE);
  const files = await Promise.all(SHELL.map(url => shell.match(url)));
  const core = await engine.match(ENGINE);
  const addons = (await engine.keys()).filter(request => isAddon(new URL(request.url))).length;
  return {type:'PWA_STATUS', version:VERSION, ready:files.every(Boolean) && !!core, cachedAddons:addons};
}
self.addEventListener('message', event => {
  if (event.source?.url && !event.source.url.startsWith(SCOPE.href)) return;
  if (event.data?.type === 'GET_PWA_STATUS') {
    event.waitUntil((async () => {
      let status;
      try { status = await offlineStatus(); }
      catch { status = {type:'PWA_STATUS', version:VERSION, ready:false, cachedAddons:0}; }
      (event.ports?.[0] || event.source)?.postMessage(status);
    })());
  } else if (event.data?.type === 'MUSIC_STATUS' || event.data?.type === 'MUSIC_DOWNLOAD') {
    const port = event.ports?.[0];
    if (port) event.waitUntil(handleMusicMessage(event.data.type, port));
  } else if (event.data?.type === 'ACTIVATE_UPDATE') {
    // Only on explicit user action in Settings. Does not reload or touch the save.
    event.waitUntil(self.skipWaiting());
  }
});

/* Soundtrack cache is independent of release caches and never blocks game installation. */
let musicDownload=null;
async function musicCount(){const cache=await caches.open(MUSIC_CACHE);let n=0;for(const url of MUSIC_URLS.keys()){if(await cache.match(url))n++}return n}
async function cacheMusic(url){const info=MUSIC_URLS.get(url);const cache=await caches.open(MUSIC_CACHE);const saved=await cache.match(url);if(saved)return saved;
  const response=await timedFetch(url,{credentials:'same-origin',cache:'reload'},45000);
  if(response.status!==200||response.redirected)throw new Error('Missing audio: '+info.path);
  const type=response.headers.get('content-type')||'';
  if(!/^(audio\/|application\/ogg|application\/octet-stream)/i.test(type))throw new Error('Invalid audio type: '+info.path);
  const bytes=await response.arrayBuffer();if(bytes.byteLength!==info.bytes)throw new Error('Incomplete audio: '+info.path);
  const full=new Response(bytes,{headers:{'Content-Type':'audio/ogg','Content-Length':String(bytes.byteLength),'Accept-Ranges':'bytes'}});await cache.put(url,full.clone());return full;
}
async function musicRange(full,header){const blob=await full.blob(),size=blob.size;const m=/^bytes=(\d*)-(\d*)$/i.exec(header.trim());let a,b;
  if(m&&m[1]){a=Number(m[1]);b=m[2]?Math.min(Number(m[2]),size-1):size-1}else if(m&&m[2]&&Number(m[2])>0){a=Math.max(0,size-Number(m[2]));b=size-1}
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||a>=size||b<a)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`,'Accept-Ranges':'bytes'}});
  return new Response(blob.slice(a,b+1),{status:206,headers:{'Content-Type':'audio/ogg','Content-Range':`bytes ${a}-${b}/${size}`,'Content-Length':String(b-a+1),'Accept-Ranges':'bytes'}});
}
async function serveMusic(request){const saved=await cacheRead(MUSIC_CACHE,request.url),range=request.headers.get('range');if(saved)return range?musicRange(saved,range):saved;
  // Stream from the network on first listen. Never cache partial 206 responses.
  try{return await timedFetch(request,{},45000)}catch{return new Response('Track not available offline. Download it online first.',{status:503})}
}
async function handleMusicMessage(type,port){try{if(type==='MUSIC_STATUS'){port.postMessage({type:'MUSIC_STATUS',cached:await musicCount(),total:MUSIC.length});return}
  if(!musicDownload){musicDownload=(async()=>{let failures=[];for(const url of MUSIC_URLS.keys()){try{await cacheMusic(url)}catch(e){failures.push(String(e.message||e))}for(const p of musicPorts){try{p.postMessage({type:'MUSIC_PROGRESS',cached:await musicCount(),total:MUSIC.length})}catch{}}}return failures})().finally(()=>{musicDownload=null})}
  musicPorts.add(port);try{const failures=await musicDownload;port.postMessage({type:failures.length?'MUSIC_ERROR':'MUSIC_STATUS',cached:await musicCount(),total:MUSIC.length,message:failures.length?failures[0]:''})}finally{musicPorts.delete(port)}
}catch(e){port.postMessage({type:'MUSIC_ERROR',message:String(e.message||e)})}}
const musicPorts=new Set();
