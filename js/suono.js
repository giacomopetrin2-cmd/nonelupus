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

/* ---------- diario della sincronia (19/12 notte): cosa fa davvero il lettore su un telefono vero ----------
   Si accende dal database, senza toccare i telefoni: serate/<SERATA>/diag = true. Ogni 4 s il telefono manda in
   serate/DIAG00/log/<SERATA>/<telefono> lo stato del lettore e gli eventi (salti, ritocchi, riavvii, pause, blocchi). Spento: non scrive niente. */
const DIARIO = 'https://nonelupus-default-rtdb.europe-west1.firebasedatabase.app/serate/DIAG00/log/';
let diario = [];
function nota(c, d) { if (!api?.S?.diag) return; diario.push({ o: Date.now(), c, ...(d || {}) }); if (diario.length > 80) diario.shift() }
setInterval(() => {
  if (!api?.S?.diag || !api.codice || (!attivo && !diario.length)) return;
  let sd = null, sk = null; try { const x = el?.getStartDate?.(); if (x && !isNaN(x.getTime())) sd = x.getTime() } catch (e) {}
  try { const k = el?.seekable; if (k && k.length) sk = [+k.start(0).toFixed(3), +k.end(k.length - 1).toFixed(3)] } catch (e) {}
  const r = x => x == null ? null : Math.round(x * 1000);
  const corpo = { t: { '.sv': 'timestamp' }, o: Date.now(), ua: navigator.userAgent.slice(0, 140), ev: diario,
    st: { attivo, modo, vis: document.visibilityState, lock: !!lock, paused: el?.paused ?? null, rs: el?.readyState ?? null, vel: el?.playbackRate ?? null, ct: el ? +el.currentTime.toFixed(3) : null, sd, sk,
      err: r(errore), camp: campioni.map(r), salti: mosse, ritocchi, ritmoKO, soglia: r(soglia), scarto: scarto == null ? null : Math.round(scarto), notte: eNotte(), acceso } };
  diario = [];
  fetch(`${DIARIO}${api.codice}/${api.cid}.json`, { method: 'POST', body: JSON.stringify(corpo), keepalive: true }).catch(() => {});
}, 4000);

function metaSchermataBlocco() {
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Suoni della notte', artist: 'NONè Lupus' }) } catch (e) {}
}
function mostraBanner(v) {
  if (v && (!banner || banner.hidden)) nota('striscia riattiva');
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
    el.addEventListener('playing', () => { mostraBanner(false); if (modo && document.visibilityState === 'visible') segnala(true) });
    el.addEventListener('pause', () => { if (modo) segnala(false) });
    for (const e of ['pause', 'playing', 'waiting', 'stalled', 'seeking', 'seeked', 'ended', 'error', 'ratechange', 'emptied', 'loadedmetadata'])
      el.addEventListener(e, () => nota(e, { ct: +el.currentTime.toFixed(3), ...(e === 'error' ? { cod: el.error?.code } : {}), ...(e === 'ratechange' ? { v: el.playbackRate } : {}) }));
    el.addEventListener('timeupdate', () => { if (modo === 'hls' && el.currentTime !== ultimoT) { ultimoT = el.currentTime; avanzato = Date.now(); suonato = true } });
  }
  attivo = true; mostraBanner(false); nota('gesto');
  if (!api.S?.flusso?.[api.cid]) api.set('flusso/' + api.cid, { '.sv': 'timestamp' });
  const hls = el.canPlayType('application/vnd.apple.mpegurl') !== '';
  if (!provato) { // la prima volta un ululato breve: conferma che il telefono suona e permette di regolare il volume
    provato = true; el.loop = false; el.src = PROVA; el.play().catch(() => {});
    el.onended = () => { el.onended = null; avviaFlusso(hls) };
  } else avviaFlusso(hls);
  metaSchermataBlocco();
}

/* ---------- telefoni accesi (19/12 notte, richiesta di Giacomo) ----------
   Il bosco si costruisce solo sui telefoni che hanno lo schermo acceso: 10 al tavolo, 6 accesi → bosco da 6, in ordine di posto.
   Ogni telefono dice al server quando si accende e quando si spegne: accesi/<telefono> = {a: ora in cui ha iniziato a suonare,
   via: ora in cui ha smesso}. Vale in ogni momento, anche di giorno: chi è già acceso quando cala la notte è dentro da subito.
   Il server del flusso (server-flusso/worker.js, cerchio()) rifà il cerchio ogni PERIODO ms a partire dal calare della notte:
   chi accende a notte iniziata entra al giro dopo (al massimo PERIODO ms), chi spegne esce e gli altri si richiudono. */
const APPELLO = 2000, PARTENZA = 4000, PERIODO = 15000;   // ms: come nel worker. Il bosco parte PARTENZA ms dopo il calare della notte
let acceso = false, spentoDaSchermo = false;
function segnala(v) {
  if (!api?.codice || v === acceso) return; acceso = v;
  if (!v) return api.set('accesi/' + api.cid + '/via', { '.sv': 'timestamp' });
  const scrivi = () => api.set('accesi/' + api.cid, { a: { '.sv': 'timestamp' } });
  scrivi();
  // se dopo 0,7 s il server non ha confermato (rete lenta, scrittura persa) si riprova una volta: senza segnale il telefono resterebbe fuori dal bosco
  setTimeout(() => { const A = api?.S?.accesi?.[api.cid]; if (acceso && !(A && typeof A.a === 'number' && !A.via)) scrivi() }, 700);
}
/** chi suona in questo momento della notte, in ordine di posto: stessa regola del worker (cerchio()). Serve al ripiego senza diretta */
function cerchioDi(S, N) {
  const F = S.flusso || {}, P = S.p?.posti, posti = Array.isArray(P) ? P : Object.values(P || {}), A = S.accesi || {};
  const fuori = Object.keys(F).filter(d => !posti.includes(d)).sort((a, b) => (F[a] - F[b]) || (a < b ? -1 : 1));
  const tutti = [...posti, ...fuori];
  const C = N.t + APPELLO + Math.max(0, Math.floor((oraServer() - BERSAGLIO * 1000 - N.t - PARTENZA) / PERIODO)) * PERIODO;
  const on = tutti.filter(d => { const x = A[d]; return x && typeof x.a === 'number' && x.a <= C && !(typeof x.via === 'number' && x.via > x.a && x.via <= C) });
  return on.length ? on : tutti;
}
document.addEventListener('visibilitychange', () => nota('visibile: ' + document.visibilityState));
// schermo spento (o app in secondo piano) = telefono zitto. Al ritorno riparte da solo; se il telefono non lo permette, striscia "riattiva"
document.addEventListener('visibilitychange', () => {
  if (!attivo || !el) return;
  if (document.visibilityState !== 'visible') { if (!el.paused) { spentoDaSchermo = true; el.pause() } return }
  if (!spentoDaSchermo) return; spentoDaSchermo = false;
  if (modo === 'hls') avviaFlusso(true); else el.play().catch(() => {});
});

/* ---------- sincronia tra i telefoni (19/12: prova con due telefoni vicini, "sono sconnessi proprio") ----------
   La diretta da sola NON mette i telefoni a tempo: ognuno parte quando ha finito di caricare, con uno scarto suo (da qualche
   decimo a più di un secondo), e lì resta. Qui ogni telefono si corregge da solo: sa che ora è per il server (la ricava dalla
   scaletta, che la porta scritta), sa che ora del bosco sta suonando (getStartDate + currentTime) e si sposta finché suona
   esattamente il bosco di BERSAGLIO secondi fa. Tutti i telefoni puntano allo stesso istante, quindi suonano insieme.
   Gli spostamenti avvengono appena parte la diretta, cioè di giorno, nel silenzio: non si sentono. */
const BERSAGLIO = 6.5;        // s: ogni telefono suona il bosco di (ora del server - 6,5 s). Vicino al ritardo naturale della diretta
/* Due modi di correggere (19/12 sera: "devono essere una soundbar sola"):
   - SALTO: scarto grande (> 0,25 s) → si sposta currentTime. Si sente uno scatto: capita all'avvio, di giorno, nel silenzio.
   - RITOCCO: scarto piccolo → il telefono suona per qualche secondo un filo più veloce o più lento (3% di giorno, 1% di notte)
     finché è a tempo. Non c'è scatto e si arriva a pochi millesimi; così si può correggere anche a notte in corso.
   Se il telefono non accetta il cambio di velocità (si vede: lo scarto non cala), si torna ai soli salti come prima. */
const FINE = 0.008, FINE_NOTTE = 0.015;      // s: sotto questo scarto non si tocca niente (di notte un po' più larghi: meno ritocchi)
const SALTO = 0.25;                          // s: sopra, salto; sotto, ritocco di velocità
const PASSO = 0.03, PASSO_NOTTE = 0.01;      // quanto più veloce/lento durante un ritocco
let scarto = null, errore = null, mosse = 0, ritocchi = 0, ultimaMossa = 0, orologioT = 0, misurando = false;   // scarto: ora del server - ora del telefono (ms)
let campioni = [], spinta = null, attesa = null, falliti = 0, piccoli = 0, soglia = FINE, ritoccoT = 0;   // soglia: sotto questo scarto non si tocca (si allarga se i ritocchi piccoli non servono)
// ritmoKO: su questo telefono i ritocchi di velocità non vanno (o sono spenti a mano con ?ritocchi=0): solo salti
try { const q = new URLSearchParams(location.search).get('ritocchi'); if (q != null) localStorage.setItem('nl_ritocchi', q === '0' ? '0' : '') } catch (e) {}
let ritmoKO = (() => { try { return localStorage.getItem('nl_ritocchi') === '0' } catch (e) { return false } })();
const niente = () => { ritmoKO = true; try { localStorage.setItem('nl_ritocchi', '0') } catch (e) {} };
async function misuraOrologio() {
  if (misurando || !api?.codice) return; misurando = true; orologioT = Date.now();
  let meglio = null;
  for (let i = 0; i < 8; i++) {
    try {
      const t0 = performance.now(), d0 = Date.now();
      const txt = await (await fetch(urlFlusso() + '?o=' + d0, { cache: 'no-store' })).text(), giro = performance.now() - t0;
      const td = +/TARGETDURATION:(\d+)/.exec(txt)[1], off = +/TIME-OFFSET=(-?[\d.]+)/.exec(txt)[1];
      const D = +[...txt.matchAll(/EXTINF:([\d.]+)/g)].pop()[1], ultimo = Date.parse([...txt.matchAll(/PROGRAM-DATE-TIME:(\S+)/g)].pop()[1]);
      // il server scrive TIME-OFFSET = -(fine scaletta - (ora - RITARDO)), con RITARDO = max(2.2, 3*TD - D + 0.2): da lì la sua ora
      const server = ultimo + D * 1000 + off * 1000 + Math.max(2.2, 3 * td - D + 0.2) * 1000;
      if (!meglio || giro < meglio.giro) meglio = { giro, scarto: server - (d0 + giro / 2) };
    } catch (e) {}
    await new Promise(r => setTimeout(r, 150));
  }
  if (meglio) scarto = meglio.scarto;
  nota('orologio', { scarto: meglio ? Math.round(meglio.scarto) : null, giro: meglio ? Math.round(meglio.giro) : null });   // tra 8 misure vale quella col giro più corto: è la meno sporcata dalla rete
  misurando = false;
}
const oraServer = () => Date.now() + (scarto || 0);
const eNotte = () => { const N = api?.S?.p?.notte; return !!N && typeof N.t === 'number' && !(typeof N.fine === 'number' && Date.now() - N.fine > 12000) };
const mediana = a => [...a].sort((x, y) => x - y)[a.length >> 1];
/** di quanti secondi questo telefono è in ritardo (> 0) o in anticipo (< 0) sul bosco che dovrebbe suonare; null se non si può sapere */
function leggiErrore() {
  if (modo === 'locale') return erroreLocale();
  if (modo !== 'hls' || fermo() > 1200) return null;
  let sd = null; try { sd = el.getStartDate?.() } catch (e) {}
  if (!sd || isNaN(sd.getTime())) return null;          // solo Safari dice l'ora del pezzo che suona
  return (oraServer() - (sd.getTime() + el.currentTime * 1000)) / 1000 - BERSAGLIO;
}
function fermaSpinta() {
  if (spinta) { clearTimeout(spinta); spinta = null; ultimaMossa = Date.now() }
  try { if (el && el.playbackRate !== 1) el.playbackRate = 1 } catch (e) {}
  campioni = [];
}
function azzeraAllinea() { fermaSpinta(); mosse = 0; ritocchi = 0; ultimaMossa = Date.now(); errore = null; attesa = null; falliti = 0; piccoli = 0; soglia = FINE }
function allinea() {
  if (!attivo || !el || document.visibilityState !== 'visible') return;
  const ora = Date.now();
  // rete di sicurezza: se dopo un ritocco di velocità la diretta si pianta (in Chromium succede), mai più ritocchi e si fa ripartire
  if (ritoccoT && ora - ritoccoT < 15000 && modo === 'hls' && fermo() > 2500) { nota('piantato dopo ritocco', { fermo: fermo() }); ritoccoT = 0; niente(); fermaSpinta(); avviaFlusso(true); return }
  if (el.paused || scarto == null) return;
  if (spinta) return;                                    // ritocco in corso: si rimisura quando è finito
  if (ora - orologioT > 300000) misuraOrologio();        // l'orologio del telefono scivola: ogni 5 minuti si rimisura
  if (el.playbackRate !== 1) fermaSpinta();
  if (ora - ultimaMossa < 1200) { campioni = []; return } // dopo una mossa si aspetta che il suono si assesti
  const e = leggiErrore();
  if (e == null) { campioni = []; return }
  campioni.push(e); if (campioni.length > 5) campioni.shift();
  if (campioni.length < 5) { if (errore == null) errore = e; return }
  const m = errore = mediana(campioni), a = Math.abs(m), notte = eNotte();   // 5 letture in 1 s, vale quella di mezzo
  if (attesa != null) {                                  // l'ultimo ritocco ha funzionato? Se lo scarto non è calato, il telefono non cambia velocità
    const p = Math.abs(attesa); attesa = null;
    if (a <= p * 0.6) { falliti = 0; piccoli = 0 }
    else if (p > 0.05) { if (++falliti >= 2) niente() }
    // su alcuni lettori ogni cambio di velocità costa qualche millesimo (Chromium: ~20): se i ritocchi piccoli non migliorano, ci si ferma lì
    else if (++piccoli >= 2) { nota('soglia allargata', { p: Math.round(p * 1000) }); piccoli = 0; soglia = Math.min(0.035, Math.max(soglia, p * 1.25)) }
  }
  if (a < Math.max(soglia, notte ? FINE_NOTTE : FINE)) return;
  if (a > SALTO || ritmoKO) {
    if (ritmoKO && a < (notte ? 0.08 : 0.035)) return;   // solo salti: piccoli scarti non valgono uno scatto nell'audio
    if (mosse >= 30) return;
    const dove = el.currentTime + m;
    if (modo === 'hls') { const s = el.seekable; if (!s || !s.length || dove < s.start(0) + 0.3 || dove > s.end(s.length - 1) - 1.2) return }
    else if (dove < 0 || dove > el.duration - 1) return;
    nota('salto', { err: Math.round(m * 1000), da: +el.currentTime.toFixed(3), a: +dove.toFixed(3) });
    el.currentTime = dove; ultimaMossa = ora; mosse++; campioni = []; return;
  }
  const r = notte ? PASSO_NOTTE : PASSO;
  try { el.playbackRate = 1 + Math.sign(m) * r } catch (e) { niente(); return }
  ritoccoT = ora;
  if (Math.abs(el.playbackRate - 1) < r / 2) { niente(); return }
  ritocchi++; attesa = m; nota('ritocco', { err: Math.round(m * 1000), r: Math.sign(m) * r, ms: Math.round(a / r * 1000) });
  spinta = setTimeout(fermaSpinta, a / r * 1000);
}
setInterval(allinea, 200);
// a schermo bloccato il codice si ferma: mai restare a velocità diversa da 1
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') fermaSpinta() });
addEventListener('pagehide', fermaSpinta);

function avviaFlusso(hls) {
  if (!attivo) return;
  nota('avvio diretta', { hls, modo });
  misuraOrologio(); svegliaSchermo();
  if (hls || modo === 'hls') {
    modo = 'hls'; avanzato = Date.now(); azzeraAllinea(); el.loop = false; el.src = urlFlusso(); el.play().catch(() => mostraBanner(true));
    // se in 12 secondi la diretta non avanza, il telefono non la sa leggere: ripiego
    const t0 = el.currentTime; clearTimeout(controllo);
    controllo = setTimeout(() => { if (attivo && modo === 'hls' && el.currentTime - t0 < 1) { nota('12 s senza avanzare', { t0, ct: el.currentTime }); ripiego() } }, 12000);
    el.onerror = () => { if (modo !== 'hls') return; if (suonato) mostraBanner(true); else ripiego() }; // errore dopo aver suonato = buco di rete, non telefono incompatibile
  } else ripiego();
}

/* ---------- ripiego senza diretta: stessi pezzi, decisi qui, con lo schermo acceso ---------- */
function ripiego() {
  if (modo === 'locale') return; nota('ripiego'); modo = 'locale'; el.onerror = null; clearTimeout(controllo);
  api.toast?.('Su questo telefono i suoni della notte vanno con lo schermo acceso: lascialo a faccia in giù.');
  svegliaSchermo(); silenzioLoop(); aggiornaLocale();
}
// Schermo acceso per tutta la partita (19/12, deciso da Giacomo): a schermo bloccato il telefono non può correggere il tempo.
// Vale anche con la diretta. Se il giocatore blocca lo stesso il telefono, i suoni continuano come prima, solo senza correzione.
async function svegliaSchermo() { try { if (attivo && navigator.wakeLock && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); nota('schermo tenuto acceso'); lock.addEventListener('release', () => { lock = null; nota('schermo rilasciato') }) } } catch (e) { nota('schermo acceso NEGATO', { e: String(e.name || e) }) } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !attivo) return;
  svegliaSchermo();
  if (modo === 'locale') { if (el.paused) el.play().catch(() => {}) }
  else if (el?.paused || fermo() > 6000) mostraBanner(true); // in pausa, o bloccato (es. il Wi-Fi è caduto a telefono bloccato)
});
let infoF = null;
const info = async () => infoF || (infoF = await (await fetch(AUDIO + 'info.json')).json());
function silenzioLoop() { progLocale = null; el.onended = null; el.loop = true; el.src = AUDIO + 'sil.aac'; el.play().catch(() => {}) }
async function aggiornaLocale() {
  if (modo !== 'locale' || !attivo) return;
  const N = api.inGioco && api.suoni ? api.S?.p?.notte : null, k = N && typeof N.t === 'number' ? `${N.n}|${N.t}|${N.fine || ''}` : null;
  if (k === locale) return; locale = k;
  if (!k || typeof N.fine === 'number') return silenzioLoop(); // giorno, o alba: silenzio
  clearTimeout(giroT); giroT = setTimeout(() => { if (locale === k) { locale = null; aggiornaLocale() } }, PERIODO); // a ogni giro il cerchio può cambiare
  // stessa regola del server (server-flusso/worker.js, dove()): il programma del proprio posto, nel bosco della taglia giusta
  const I = await info();
  await new Promise(r => setTimeout(r, Math.max(0, N.t + APPELLO + 800 - oraServer())));   // si aspetta la fine dell'appello: il cerchio è deciso
  if (locale !== k) return;
  const cerchio = cerchioDi(api.S, N), r = cerchio.indexOf(api.cid);
  if (r < 0) return silenzioLoop();                    // non ancora nel cerchio: tace, entra al prossimo giro
  const taglie = I.taglie ? Object.keys(I.taglie).map(Number).sort((a, b) => a - b) : null;
  const taglia = taglie ? (taglie.find(t => t >= cerchio.length) || taglie[taglie.length - 1]) : I.programmi.length;
  const i = cerchio.length < taglia ? Math.floor(r * taglia / cerchio.length) : r;   // meno telefoni della taglia più piccola: sparsi sul cerchio
  const mcd = (a, b) => b ? mcd(b, a % b) : a; let passo = 3; if (taglie) while (mcd(passo, taglia) !== 1) passo++;
  const prog = (taglie ? `n${taglia}/` : '') + 'p' + (i + passo * (N.n || 0)) % taglia;
  if (prog === progLocale && !el.loop) return;         // stesso programma di prima: si continua senza ricaricare
  progLocale = prog;
  const parti = await Promise.all(Array.from({ length: I.pezzi }, (_, i) => fetch(`${AUDIO}${prog}/${i}.aac`).then(r => r.arrayBuffer())));
  if (locale !== k) return;
  el.loop = false; el.src = URL.createObjectURL(new Blob(parti, { type: 'audio/aac' }));
  el.onended = () => { if (modo === 'locale' && locale === k) { el.currentTime = I.intro * I.pezzo; el.play().catch(() => {}) } };
  giroLocale = { I, t: N.t }; azzeraAllinea();
  el.play().catch(() => {});
}
// ripiego: il bosco è un file solo, il punto giusto si calcola: lo stesso istante che suonano i telefoni con la diretta
let giroLocale = null, progLocale = null, giroT = null;
function erroreLocale() {
  if (!giroLocale || !locale || el.loop) return null;
  const { I, t } = giroLocale, D = I.pezzo, T = I.pezzi * D, t0 = I.intro * D;
  let p = (oraServer() / 1000 - BERSAGLIO) - Math.ceil((t + PARTENZA) / 1000 / D) * D;      // s dall'inizio del bosco, come lo conta il server
  if (p < 0) return null;
  if (p >= T) p = t0 + (p - t0) % (T - t0);
  return p - el.currentTime;
}

setInterval(() => { if (attivo && modo === 'hls' && document.visibilityState === 'visible' && el && (el.paused || fermo() > 8000) && banner?.hidden !== false) mostraBanner(true) }, 3000);

export function spegni(tieni) { // tieni: resta tra chi ascolta (muto del singolo), così gli altri non cambiano programma
  attivo = false; mostraBanner(false); clearTimeout(controllo); clearTimeout(giroT); fermaSpinta(); segnala(false); progLocale = null;
  if (el) { el.onended = null; el.onerror = null; el.pause(); el.removeAttribute('src'); el.load() }
  lock?.release?.(); lock = null; modo = null; locale = null; spentoDaSchermo = false;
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
  let on = false; try { on = localStorage.getItem('nl_ritardo') === '1' || !!localStorage.getItem('nl_flusso') } catch (e) {}   // sul server di prova la misura è sempre accesa
  if (!on || !attivo) { if (misura) misura.hidden = true; return }
  if (!misura) { misura = document.createElement('div'); misura.id = 'suonoRitardo'; document.body.appendChild(misura) }
  misura.hidden = false;
  let r = 'n.d.'; try { const sd = el.getStartDate?.(); if (sd && !isNaN(sd.getTime())) r = ((oraServer() - (sd.getTime() + el.currentTime * 1000)) / 1000).toFixed(1) + ' s' } catch (e) {}
  const N = api?.S?.p?.notte, f = x => ((Date.now() - x) / 1000).toFixed(0) + ' s fa';
  const notte = !N || typeof N.t !== 'number' ? 'giorno' : typeof N.fine === 'number' ? `alba ${f(N.fine)}` : `notte ${N.n} aperta ${f(N.t)}`;
  misura.textContent = `🔊 ritardo del suono: ${r} · fuori tempo: ${errore == null ? 'n.d.' : Math.round(errore * 1000) + ' ms'} · salti: ${mosse} · ritocchi: ${ritocchi}${ritmoKO ? ' (velocità NO)' : ''} · orologio: ${scarto == null ? 'n.d.' : Math.round(scarto) + ' ms'} · ${notte} · ${modo || ''}${el?.paused ? ' · IN PAUSA' : ''}`;
}, 500);
export const stato = () => ({ attivo, modo, paused: el?.paused, src: el?.src, t: el?.currentTime, banner: banner ? !banner.hidden : false, schermo: !!lock, errore, mosse, ritocchi, ritmoKO, soglia, scarto, vel: el?.playbackRate });
/** vero se questo telefono sta tenendo lo schermo acceso per i suoni: l'interfaccia deve coprire la carta (schermata notte) */
export const schermoAcceso = () => attivo && !!lock;
window.nlSuono = { stato, gesto, spegni, muta, schermoAcceso, el: () => el };
