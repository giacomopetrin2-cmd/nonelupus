// Service worker di NONè Lupus: l'app funziona anche se il Wi-Fi della festa cade.
// Immagini e font: prima la cache (non cambiano). HTML e JS: prima la rete, la cache se manca la connessione.
// Quando cambiano immagini o font, aumentare V (nl-v2, nl-v3…).
const V='nl-v102';
const CORE=['./','./index.html','./js/app.js?v=102','./js/motore.js?v=102','./js/ruoli.js?v=102','./js/sim.js?v=102','./js/serata.js?v=102','./js/valutazione.js?v=102','./js/sala.js?v=102','./js/rete.js?v=102','./js/punteggio.js?v=102','./js/suono.js?v=102','./css/tema.css?v=102','./img/sfondi/notte.webp','./img/sfondi/alba.webp','./img/sfondi/giorno.webp','./img/sfondi/forca.webp','./img/sfondi/cimitero.webp'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET')return;
  if(u.pathname.includes('/audio/'))return; // l'audio va sempre in rete: Safari lo chiede a pezzi (Range) e una risposta intera dalla cache lo blocca
  const fisso=u.pathname.includes('/img/')||u.hostname==='fonts.gstatic.com'||u.hostname==='fonts.googleapis.com';
  const put=res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res};
  if(fisso)e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(put)));
  else if(u.origin===location.origin)e.respondWith(fetch(r).then(put).catch(()=>caches.match(r,{ignoreSearch:true}).then(h=>h||(r.mode==='navigate'?caches.match('./index.html'):undefined))));
});
