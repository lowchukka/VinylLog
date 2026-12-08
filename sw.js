// Shared release policy. Supported canonical version grammar: MAJOR.MINOR.PATCH[-alpha.N|-beta.N|-rc.N].
// No implicit coercion; a release channel is never inferred from the display label.
const RELEASE_FILES_VL=Object.freeze(['index.html','app.js','sw.js','manifest.webmanifest','icon-192.png','icon-512.png','zxing-worker.js','zxing_reader.wasm','zxing-LICENSE.txt']);
function parseReleaseVersionVL(value){
  if(typeof value!=='string')return null;
  const m=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/.exec(value);
  if(!m||m[0]!==value)return null;
  const n=[Number(m[1]),Number(m[2]),Number(m[3]),m[4]?Number(m[5]):0];
  if(!n.every(Number.isSafeInteger))return null;
  return [n[0],n[1],n[2],m[4]?{alpha:0,beta:1,rc:2}[m[4]]:3,n[3]];
}
function compareReleaseVersionsVL(a,b){
  const x=parseReleaseVersionVL(a),y=parseReleaseVersionVL(b);
  if(!x||!y)throw Error('Ungültige Versionskennung');
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]<y[i]?-1:1;
  return 0;
}
function validReleaseVL(release){
  if(!release||typeof release!=='object'||!parseReleaseVersionVL(release.version))return false;
  const f=release.files;
  return !!f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===RELEASE_FILES_VL.length&&RELEASE_FILES_VL.every(k=>Object.prototype.hasOwnProperty.call(f,k)&&typeof f[k]==='string'&&f[k].length===64&&/^[a-f0-9]{64}$/.test(f[k]));
}
// END SHARED RELEASE POLICY

const VERSION='0.1.0-alpha.52';
const PREFIX='VinylLog:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION;
const FILES=["index.html", "app.js", "sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "zxing-worker.js", "zxing_reader.wasm", "zxing-LICENSE.txt"];
const url=f=>new URL(f,self.registration.scope).href;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function checked(f){const response=await fetch(url(f),{cache:'no-store',redirect:'error'});if(!response.ok)throw Error(f+' HTTP '+response.status);return response;}
self.addEventListener('install',e=>e.waitUntil((async()=>{const manifestResponse=await checked('release.json'),release=await manifestResponse.clone().json();if(!validReleaseVL(release)||release.version!==VERSION)throw Error('Ungültige Release-Datei');const entries=await Promise.all(FILES.map(async f=>{const res=await checked(f);const buf=await res.clone().arrayBuffer();const digest=hex(await crypto.subtle.digest('SHA-256',buf));if(digest!==release.files[f])throw Error('Inkonsistente Datei: '+f);if(f==='index.html'||f==='app.js'||f==='sw.js'){const text=new TextDecoder().decode(buf);const match=f==='index.html'?text.match(/name="vinyllog-build" content="([^"]+)"/):f==='app.js'?text.match(/const APP_VERSION='([^']+)'/):text.match(/const VERSION='([^']+)'/);if(match?.[1]!==VERSION||(f==='app.js'&&text.match(/const VERSION='([^']+)'/)?.[1]!==VERSION))throw Error('Versionskonflikt: '+f);}return [f,res];}));const c=await caches.open(CACHE);const existing=await c.match(url('release.json'));if(existing){const old=await existing.json();if(JSON.stringify(old)!==JSON.stringify(release))throw Error('Versionsnummer bereits verwendet');const complete=await Promise.all(FILES.map(async f=>{const r=await c.match(url(f));return r&&hex(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))===release.files[f]}));if(complete.every(Boolean))return;throw Error('Bestehender Versionscache beschädigt');}try{await Promise.all([...entries,['release.json',manifestResponse]].map(([f,res])=>c.put(url(f),res)));}catch(err){await caches.delete(CACHE);throw err;}})()));
self.addEventListener('message',e=>{if(e.data?.type==='VINYLLOG_GET_VERSION'){e.ports[0]?.postMessage({type:'VINYLLOG_VERSION',version:VERSION});}else if(e.data?.type==='VINYLLOG_ACTIVATE_UPDATE'&&e.data.version===VERSION){e.waitUntil((async()=>{const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>c.url.startsWith(self.registration.scope));const port=e.ports[0];if(windows.length>1){port?.postMessage({ok:false,error:'Bitte andere VinylLog-Fenster schließen und erneut prüfen.'});return;}port?.postMessage({ok:true});await self.skipWaiting();})());}});
self.addEventListener('activate',e=>e.waitUntil((async()=>{await self.clients.claim();for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);})()));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;if(u.searchParams.has('check')&&u.pathname===new URL(url('release.json')).pathname)return;const root=new URL(self.registration.scope);const nav=r.mode==='navigate'&&(u.pathname===root.pathname||u.pathname===new URL(url('index.html')).pathname);const file=[...FILES,'release.json'].find(f=>u.pathname===new URL(url(f)).pathname);if(nav||file)e.respondWith((async()=>{const c=await caches.open(CACHE);return (await c.match(url(nav?'index.html':file)))||Response.error();})());});
