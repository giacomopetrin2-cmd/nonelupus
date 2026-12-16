// Suoni della notte: ogni telefono della serata suona un pezzo di bosco con i lupi, anche bloccato in tasca.
// Il telefono ascolta una "diretta" HLS dal server del flusso (server-flusso/worker.js): di giorno silenzio,
// di notte il suo programma. Inizio e fine della notte li scrive il narratore (sala.js → p/notte), il server li legge da Firebase.
// iPhone a schermo bloccato non esegue codice ma continua una diretta audio già avviata: per questo basta UN tocco,
// quello su "Tocca per scoprire la carta". Il narratore non suona (il suo telefono lo sta usando).
// Se il telefono non sa leggere la diretta (alcuni Android/Firefox), ripiego: il codice resta sveglio (schermo acceso)
// e suona gli stessi pezzi quando arriva la notte.
export const FLUSSO = (() => { try { return localStorage.getItem('nl_flusso') } catch (e) {} })() || 'https://nonelupus-notte.giacomopetrin2.workers.dev'; // nl_flusso: server di prova
const AUDIO = 'audio/flusso/';
const PROVA = 'audio/prova.m4a';

let ultimoT = -1, avanzato = 0, suonato = false;
const fermo = () => Date.now() - avanzato; // ms da quando la diretta non avanza
// muto: il giocatore ha spento i suoni sul SUO telefono, solo per questa partita (alla prossima ripartono accesi)
const partita = () => `${api?.codice}:${api?.S?.p?.k}`;
let mutoIn = (() => { try { return localStorage.getItem('nl_muto') || '' } catch (e) { return '' } })();
const mutoOra = () => !!mutoIn && mutoIn === partita();
let api = null, el = null, attivo = false, modo = null, provato = false, controllo = null, banner = null, lock = null, locale = null;
const urlFlusso = () => `${FLUSSO}/s/${api.codice}/${api.cid}.m3u8`;

function metaSchermataBlocco() {
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Suoni della notte', artist: 'NONè Lupus' }) } catch (e) {}
}
function mostraBanner(v) {
  if (!banner) {
    banner = document.createElement('button'); banner.type = 'button'; banner.id = 'suonoRiattiva';
    banner.textContent = 'I suoni della notte si sono fermati · tocca per riattivarli';
    banner.onclick = () => gesto(); document.body.appendChild(banner);
  }
  banner.hidden = !v;
}
// puo: il telefono fa parte dei suoni della partita. vuole: e deve partire adesso.
// Se il narratore spegne i suoni per tutti, la diretta resta aperta e il server manda silenzio: così, quando li riaccende, ripartono da soli anche sui telefoni bloccati.
const puo = () => !!api?.codice && !api.narr && api.inGioco;
const vuole = () => puo() && api.suoni && !mutoOra();
/** il giocatore spegne o riaccende i suoni sul suo telefono (il tocco riaccende la diretta) */
export function muta(v) {
  mutoIn = v ? partita() : ''; try { localStorage.setItem('nl_muto', mutoIn) } catch (e) {}
  if (v) { if (attivo) spegni(true) } else gesto();
}
export const eMuto = () => mutoOra();
/** il tasto del giocatore ha senso solo in partita, con i suoni accesi dal narratore */
export const tastoVisibile = () => puo() && !!api.suoni;

/** chiamato al tocco su "scopri la carta" (e dalla striscia "riattiva"): l'unico momento in cui il telefono permette di far partire l'audio */
export function gesto() {
  if (!vuole()) return;
  if (attivo && el && !el.paused && fermo() < 4000) return; // sta davvero suonando: niente da fare (se è bloccato dopo un buco di rete, riparte)
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch (e) {}
  if (!el) {
    el = new Audio(); el.preload = 'auto';
    el.crossOrigin = 'anonymous'; // scaletta (Cloudflare) e pezzi (GitHub) stanno su siti diversi: Chrome li vuole in CORS
    el.addEventListener('pause', () => { if (attivo && modo === 'hls') setTimeout(() => { if (el.paused && attivo) mostraBanner(true) }, 1500) });
    el.addEventListener('playing', () => mostraBanner(false));
    el.addEventListener('timeupdate', () => { if (modo === 'hls' && el.currentTime !== ultimoT) { ultimoT = el.currentTime; avanzato = Date.now(); suonato = true } });
  }
  attivo = true; mostraBanner(false);
  if (!api.S?.flusso?.[api.cid]) api.set('flusso/' + api.cid, { '.sv': 'timestamp' });
  const hls = el.canPlayType('application/vnd.apple.mpegurl') !== '';
  if (!provato) { // la prima volta un ululato breve: conferma che il telefono suona e permette di regolare il volume
    provato = true; el.loop = false; el.src = PROVA; el.play().catch(() => {});
    el.onended = () => { el.onended = null; avviaFlusso(hls) };
  } else avviaFlusso(hls);
  metaSchermataBlocco();
}

function avviaFlusso(hls) {
  if (!attivo) return;
  if (hls || modo === 'hls') {
    modo = 'hls'; avanzato = Date.now(); el.loop = false; el.src = urlFlusso(); el.play().catch(() => mostraBanner(true));
    // se in 12 secondi la diretta non avanza, il telefono non la sa leggere: ripiego
    const t0 = el.currentTime; clearTimeout(controllo);
    controllo = setTimeout(() => { if (attivo && modo === 'hls' && el.currentTime - t0 < 1) ripiego() }, 12000);
    el.onerror = () => { if (modo !== 'hls') return; if (suonato) mostraBanner(true); else ripiego() }; // errore dopo aver suonato = buco di rete, non telefono incompatibile
  } else ripiego();
}

/* ---------- ripiego senza diretta: stessi pezzi, decisi qui, con lo schermo acceso ---------- */
function ripiego() {
  if (modo === 'locale') return; modo = 'locale'; el.onerror = null; clearTimeout(controllo);
  api.toast?.('Su questo telefono i suoni della notte vanno con lo schermo acceso: lascialo a faccia in giù.');
  svegliaSchermo(); silenzioLoop(); aggiornaLocale();
}
async function svegliaSchermo() { try { if (attivo && modo === 'locale' && navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null) } } catch (e) {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !attivo) return;
  if (modo === 'locale') { svegliaSchermo(); if (el.paused) el.play().catch(() => {}) }
  else if (el?.paused || fermo() > 6000) mostraBanner(true); // in pausa, o bloccato (es. il Wi-Fi è caduto a telefono bloccato)
});
let infoF = null;
const info = async () => infoF || (infoF = await (await fetch(AUDIO + 'info.json')).json());
function silenzioLoop() { el.onended = null; el.loop = true; el.src = AUDIO + 'sil.aac'; el.play().catch(() => {}) }
async function aggiornaLocale() {
  if (modo !== 'locale' || !attivo) return;
  const N = api.inGioco && api.suoni ? api.S?.p?.notte : null, k = N && typeof N.t === 'number' ? `${N.n}|${N.t}|${N.fine || ''}` : null;
  if (k === locale) return; locale = k;
  if (!k || typeof N.fine === 'number') return silenzioLoop(); // giorno, o alba: silenzio
  // stessa regola del server (server-flusso/worker.js, dove()): il programma del proprio posto, nel bosco della taglia giusta
  const I = await info(), F = api.S.flusso || {}, P = api.S.p?.posti, posti = Array.isArray(P) ? P : Object.values(P || {});
  const fuori = Object.keys(F).filter(d => !posti.includes(d)).sort((a, b) => (F[a] - F[b]) || (a < b ? -1 : 1));
  const cerchio = [...posti, ...fuori], i = Math.max(0, cerchio.indexOf(api.cid));
  const taglie = I.taglie ? Object.keys(I.taglie).map(Number).sort((a, b) => a - b) : null;
  const taglia = taglie ? (taglie.find(t => t >= cerchio.length) || taglie[taglie.length - 1]) : I.programmi.length;
  const mcd = (a, b) => b ? mcd(b, a % b) : a; let passo = 3; if (taglie) while (mcd(passo, taglia) !== 1) passo++;
  const prog = (taglie ? `n${taglia}/` : '') + 'p' + (i + passo * (N.n || 0)) % taglia;
  const parti = await Promise.all(Array.from({ length: I.pezzi }, (_, i) => fetch(`${AUDIO}${prog}/${i}.aac`).then(r => r.arrayBuffer())));
  if (locale !== k) return;
  el.loop = false; el.src = URL.createObjectURL(new Blob(parti, { type: 'audio/aac' }));
  el.onended = () => { if (modo === 'locale' && locale === k) { el.currentTime = I.intro * I.pezzo; el.play().catch(() => {}) } };
  el.play().catch(() => {});
}

setInterval(() => { if (attivo && modo === 'hls' && document.visibilityState === 'visible' && el && (el.paused || fermo() > 8000) && banner?.hidden !== false) mostraBanner(true) }, 3000);

export function spegni(tieni) { // tieni: resta tra chi ascolta (muto del singolo), così gli altri non cambiano programma
  attivo = false; mostraBanner(false); clearTimeout(controllo);
  if (el) { el.onended = null; el.onerror = null; el.pause(); el.removeAttribute('src'); el.load() }
  lock?.release?.(); lock = null; modo = null; locale = null;
  if (api?.codice && !tieni) api.set('flusso/' + api.cid, null);
}

/** chiamato da sala.js a ogni cambiamento della serata */
export function aggiorna(a) {
  api = a;
  if (attivo && !puo()) return spegni(); // uscito dalla serata, diventato narratore, partita finita
  if (attivo && modo === 'locale') aggiornaLocale();
}
/* misura del ritardo (si accende aprendo l'app con ?ritardo=1, si spegne con ?ritardo=0): ora del pezzo che suona contro ora attuale.
   La scaletta segna l'ora di ogni pezzo (EXT-X-PROGRAM-DATE-TIME); Safari la espone con getStartDate(). */
try { const q = new URLSearchParams(location.search).get('ritardo'); if (q != null) localStorage.setItem('nl_ritardo', q === '1' ? '1' : '') } catch (e) {}
let misura = null;
setInterval(() => {
  let on = false; try { on = localStorage.getItem('nl_ritardo') === '1' } catch (e) {}
  if (!on || !attivo) { if (misura) misura.hidden = true; return }
  if (!misura) { misura = document.createElement('div'); misura.id = 'suonoRitardo'; document.body.appendChild(misura) }
  misura.hidden = false;
  let r = 'n.d.'; try { const sd = el.getStartDate?.(); if (sd && !isNaN(sd.getTime())) r = ((Date.now() - (sd.getTime() + el.currentTime * 1000)) / 1000).toFixed(1) + ' s' } catch (e) {}
  const N = api?.S?.p?.notte, f = x => ((Date.now() - x) / 1000).toFixed(0) + ' s fa';
  const notte = !N || typeof N.t !== 'number' ? 'giorno' : typeof N.fine === 'number' ? `alba ${f(N.fine)}` : `notte ${N.n} aperta ${f(N.t)}`;
  misura.textContent = `🔊 ritardo del suono: ${r} · ${notte} · ${modo || ''}${el?.paused ? ' · IN PAUSA' : ''}`;
}, 500);
export const stato = () => ({ attivo, modo, paused: el?.paused, src: el?.src, t: el?.currentTime, banner: banner ? !banner.hidden : false });
window.nlSuono = { stato, gesto, spegni, muta, el: () => el };
