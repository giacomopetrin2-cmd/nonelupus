// Serata di NONè Lupus: referto di ogni partita, storico e classifica "sopra le attese".
// Metodo, formule e test: regolamento/STATISTICA.md (§5 classifica, §6 referto). Nessun accesso al DOM all'import:
// lo usano sia l'app sia gli script in statistica/ (jsc).
import {playGame,P0,shuffle} from './sim.js?v=117';
import {mulberry,newState,team,answer,isBlocked} from './motore.js?v=117';
import * as PT from './punteggio.js?v=117';

/* ---------------- punteggio ----------------
   Dal 16/12 punteggio "Bravura" (punteggio.js, regolamento/PUNTEGGIO.md §3 e §4.1): per ogni notte e giorno da vivo,
   quello che hai fatto meno quello che fa in media il tuo ruolo in quella situazione. Squadra (vittoria − attesa) ×10,
   Giocate (punti fissi per giocata), Linciaggi ×5, Voto al ballottaggio relativo ×10 (solo se il narratore ha segnato i voti: conta aver visto giusto quando altri sbagliavano). */
export const PESI=PT.PESI_BRAVURA;
export const SD_PARTITA=10;  // dev. std. dei punti di una partita con giocatori uguali, con il voto relativo (statistica/punteggio-lab.mjs, scala_16dic_con_voti; 9,6 senza voti)
const RUNS_ATTESE=10000; // con 3.000 e un solo seme l'errore Monte Carlo spostava fino a ±0,4 punti (STATISTICA.md §5.3)

const squadra=(ruoli,i)=>team(newState(ruoli),i);
/** misure individuali di un referto per il giocatore al posto i */
export function misure(g,i){
  const ev=g.eventi,me=e=>e.i===i,ro=g.ruoli[i];
  const lin=ev.some(e=>e.k==='morte'&&me(e)&&e.c==='linciaggio')?1:0;
  const vinto=(g.vincenti||[]).includes(i)?1:0;
  let x=null;
  if(ro==='veggente')x=new Set(ev.filter(e=>e.k==='indagine'&&me(e)&&e.vero).map(e=>e.j)).size; // cattivi veri indagati (il bersaglio vero: l'Insinuo inverte solo la risposta)
  if(ro==='giustiziere')x=ev.filter(e=>e.k==='morte'&&e.c==='giustiziere'&&squadra(g.ruoli,e.i)!=='v').length;
  if(ro==='wendigo')x=ev.filter(e=>e.k==='morte'&&e.c==='wendigo').length;                        // ruoli indovinati
  if(ro==='boia')x=ev.filter(e=>e.k==='morte'&&e.c==='boia').length;                              // tiro riuscito
  return {vinto,lin,x};
}
/** attese per una formazione: medie per ruolo su partite simulate con giocatori tutti uguali (in memoria e nel telefono) */
const mem=new Map();
const chiave=ruoli=>'v11|'+ruoli.slice().sort().join(','); // v11: Criceto come al Cerbero (motore v78); v10: voto relativo nei tassi; v9: con i tassi del punteggio Bravura (v8: matematica identica su ogni telefono e un seme per partita)
const P_SIM={...P0,voti:true}; // registra azioni notturne e voti al ballottaggio: servono ai tassi (stesse estrazioni casuali di P0)
const memT=new Map();
function calcolo(ruoli,runs,p,seed){ // simulazione a pezzi: step(n) avanza di n partite, fine() salva le medie
  ruoli=ruoli.slice().sort(); // v9: le partite simulate non dipendono dall'ordine in cui arrivano i ruoli (prima sì: il primo telefono a calcolare decideva)
  const acc={},T=PT.nuoviTassi();let k=0;   // un seme per ogni partita: il risultato non dipende da come si spezza il calcolo, ed è uguale su ogni telefono
  return {step(n){for(const end=Math.min(runs,k+n);k<end;k++){const r=mulberry((seed+Math.imul(k+1,0x9E3779B1))>>>0),g=playGame(shuffle(ruoli,r),p,r);
      for(let i=0;i<g.n;i++){const ro=g.ruoli[i],m=misure(g,i),a=acc[ro]||(acc[ro]={n:0,vinto:0,lin:0,x:0});a.n++;a.vinto+=m.vinto;a.lin+=m.lin;a.x+=m.x||0}
      PT.imparaTassi(T,g)}
      return k>=runs},
    fine(key){const out={};for(const [ro,a] of Object.entries(acc))out[ro]={pVince:a.vinto/a.n,pLinciato:a.lin/a.n,x:a.x/a.n};
      if(key){mem.set(key,out);memT.set(key,T);const cache=leggi('attese',{});cache[key]=out;scrivi('attese',cache);
        const ct=leggi('tassi',{}),ks=Object.keys(ct);if(ks.length>=30)delete ct[ks[0]];ct[key]=T;scrivi('tassi',ct)} // tassi: ≈ 7 KB a formazione, ne teniamo 30
      return out},T};
}
function dallaCache(key){if(mem.has(key)&&memT.has(key))return mem.get(key);const c=leggi('attese',{})[key],t=leggi('tassi',{})[key];
  if(c&&t){mem.set(key,c);memT.set(key,t);return c}return null}
export function attese(ruoli,runs=RUNS_ATTESE,p=P_SIM,seed=4242){
  const key=chiave(ruoli),c=dallaCache(key);if(c)return c;
  const k=calcolo(ruoli,runs,p,seed);k.step(runs);return k.fine(key);
}
/** tassi del punteggio Bravura per una formazione (stessa simulazione delle attese) */
export function tassi(ruoli){const key=chiave(ruoli);if(!dallaCache(key))attese(ruoli);return memT.get(key)}
/** calcola le attese in sottofondo, a pezzi da 200 partite (≈ 10 ms), senza bloccare lo schermo: da chiamare a inizio partita.
    Non lancia mai errori; se nel frattempo la formazione cambia, il calcolo vecchio si ferma e parte quello nuovo. */
let lavoro=null;
const dopo=f=>typeof requestIdleCallback==='function'?requestIdleCallback(f,{timeout:200}):setTimeout(f,0);
export function prepara(ruoli){
  try{
    if(!Array.isArray(ruoli)||!ruoli.length)return;
    const key=chiave(ruoli);if(dallaCache(key))return;
    if(lavoro?.key===key)return;            // già in corso per questa formazione
    const io={key,k:calcolo(ruoli,RUNS_ATTESE,P_SIM,4242)};lavoro=io;
    const vai=()=>{if(lavoro!==io)return;     // formazione cambiata: questo calcolo si ferma
      try{if(mem.has(key)||io.k.step(200)){if(!mem.has(key))io.k.fine(key);lavoro=null}else dopo(vai)}
      catch(e){lavoro=null}};               // in caso di errore niente attese pronte: si calcoleranno all'apertura della classifica
    dopo(vai);
  }catch(e){lavoro=null}
}
/** attese di una partita: quelle scritte nel referto dal narratore (così tutti i telefoni vedono gli stessi punti), altrimenti calcolate qui */
export function attesePartita(g){const A=g?.attese,ok=v=>Number.isFinite(v?.pVince)&&Number.isFinite(v?.pLinciato)&&Number.isFinite(v?.x);
  return A&&typeof A==='object'&&g.ruoli.every(ro=>ok(A[ro]))?A:attese(g.ruoli)}
/** tassi di una partita: quelli scritti nel referto dal narratore, altrimenti calcolati qui (uguali su ogni telefono) */
const okT=T=>{const conta=o=>o&&typeof o==='object'&&Object.values(o).every(v=>Array.isArray(v)&&v.length===2&&Number.isFinite(v[0])&&Number.isFinite(v[1]));
  return T&&typeof T==='object'&&conta(T.k)&&conta(T.r)&&conta(T.vin)};
export function tassiPartita(g){const T=g?.tassi;return g?.punteggio===PT.VERSIONE&&okT(T)&&g.ruoli.every(ro=>T.vin[ro])?T:tassi(g.ruoli)} // tassi di un'altra versione del calcolo: si ricalcolano qui
/** true se il referto viene da un telefono con un calcolo più nuovo: questo telefono va aggiornato (ricarica la pagina) */
export const daAggiornare=g=>Number.isFinite(g?.punteggio)&&g.punteggio>PT.VERSIONE;
const r2=x=>+x.toFixed(2);
/** punti di ogni giocatore in una partita (Bravura). Si usano i ruoli di partenza.
    tot = squadra + tu; tu = giocate + linciaggi + voti. momenti = giocate fatte; voti = dettaglio dei voti al ballottaggio. */
export function punti(g,A=attesePartita(g),T=tassiPartita(g)){
  const B=PT.puntiBravura(g,T),PV=PT.puntiVoti(g,T),G=PT.giocate(g),dec=new Set(PT.votiDecisivi(g,PV)),fat=new Set(PT.votiFatali(g,PV));
  return g.ruoli.map((ro,i)=>{const b=B[i],c=b.c,e=A[ro]||{pVince:0},lin=g.eventi.some(x=>x.k==='morte'&&x.i===i&&x.c==='linciaggio')?1:0;
    const mieiV=PV.filter(x=>x.i===i),contati=mieiV.filter(x=>x.conta);
    return {i,nome:nomeDi(g,i),ruolo:ro,vinto:b.vinto,attesa:+e.pVince.toFixed(3),linciato:lin,
      squadra:r2(b.squadra),giocate:r2(10*PESI.az*c.az),linciaggi:r2(10*(PESI.lin*c.lin+PESI.bal*c.bal)),voti:r2(10*(PESI.vb*c.vb+PESI.vn*c.vn)),
      votiGiusti:contati.filter(x=>x.obs>0).length,votiContati:contati.length,tu:r2(b.tu),tot:r2(b.tot),
      momenti:G.filter(x=>x.attore===i).map(x=>({t:x.t,cosa:x.cosa,nome:PT.NOME_GIOCATA[x.cosa]||x.cosa,su:x.bersaglio,punti:r2(10*PESI.az*(PT.PUNTI[PT.chiaveGioc(g,x)]??0))})),
      votiDett:mieiV.map(x=>x.conta?{t:x.t,giro:x.giro,su:x.j,contro:x.altro,giusto:x.obs>0,punti:r2(x.punti),decisivo:dec.has(x),fatale:fat.has(x),...(x.chiude?{chiude:true}:{})}:{t:x.t,giro:x.giro,su:x.j,contro:x.altro,conta:false,perche:x.motivo})}});
}
const nomeDi=(g,i)=>(g.nomi?.[i]||'').trim()||`n. ${i+1}`;
/** classifica di più partite: somma dei punti per nome (senza distinzione di maiuscole) */
export function classifica(referti){
  const T={};
  for(const g of referti)for(const s of punti(g)){const k=(g.nomi?.[s.i]||'').trim()?s.nome.toLowerCase():g.id+'#'+s.i, // senza nome non si somma tra partite
    t=T[k]||(T[k]={nome:s.nome,partite:0,punti:0,squadra:0,tu:0,giocate:0,linciaggi:0,voti:0,votiGiusti:0,votiContati:0,vittorie:0,attese:0,linciato:0});
    t.partite++;t.punti+=s.tot;t.squadra+=s.squadra;t.tu+=s.tu;t.giocate+=s.giocate;t.linciaggi+=s.linciaggi;t.voti+=s.voti;t.votiGiusti+=s.votiGiusti;t.votiContati+=s.votiContati;
    t.vittorie+=s.vinto;t.attese+=s.attesa;t.linciato+=s.linciato}
  const f1=x=>+x.toFixed(1);
  return Object.values(T).map(t=>({...t,punti:f1(t.punti),squadra:f1(t.squadra),tu:f1(t.tu),giocate:f1(t.giocate),linciaggi:f1(t.linciaggi),voti:f1(t.voti),attese:f1(t.attese),
    margine:Math.round(1.5*SD_PARTITA*Math.sqrt(t.partite))})).sort((a,b)=>b.punti-a.punti); // margine = baffo di valutazione.js (SOGLIA 1,5)
}

/* ---------------- referto: agganci da chiamare in app.js ----------------
   notte(G)            all'inizio di "Il villaggio si sveglia", PRIMA di dawn/apply e dell'azzeramento di G.act
   morte(G,i,cause,why) in kill(), per ogni morto (cause: 'Notte N' / 'Linciato (giorno N)' / 'Giorno N')
   ballottaggio(G,cand) · parita(G) · resurrezione(G,i)
   fine(G)             quando la partita finisce (schermata finale): salva o aggiorna il referto nello storico */
const ev=G=>G.ev||(G.ev=[]);
export function notte(G){
  const t='N'+G.night,a=G.act||{};
  const v=a.veggente;
  if(v?.t?.length&&!v.skip&&!isBlocked(G,'veggente')){const an=answer(G,'veggente');const j=v.t[0],me=G.role.indexOf('veggente');
    if(an&&!an.blocked&&me>=0&&G.alive[me])ev(G).push({t,k:'indagine',i:me,j,lupo:!!an.evil,vero:team(G,j)!=='v'})}
  for(const id of ['wendigo','boia'])if(a[id]?.t?.length&&a[id].g)ev(G).push({t,k:'tiro',ruolo:id,j:a[id].t[0],g:a[id].g});
  (G.hist||(G.hist=[])).push({night:G.night,act:JSON.parse(JSON.stringify(a))}); // azioni grezze della notte, per analisi future
}
export function causa(why=''){
  const W=[['Lupi','lupi'],['Giustiziere','giustiziere'],['Wendigo','wendigo'],['Boia ha sbagliato','boia-errore'],['Boia','boia'],['Ape muore','ape-muore'],['Ape','ape'],
    ['Bassotto','bassotto'],['Piromane','piromane'],['Uncino','uncino'],['protetto sia','cavnero'],['Lupo','prostituta'],['vittima','prostituta'],['Appestato','appestato'],['Rosicone','rosicone'],['guardato dal Veggente','veggente'],['narratore','narratore']];
  for(const [k,c] of W)if(why.includes(k))return c;return 'altro'}
export function morte(G,i,cause='',why=''){
  const m=/(\d+)/.exec(cause),n=m?+m[1]:G.night;
  const c=/Rosicone/.test(why)?'rosicone':cause.startsWith('Linciato')?'linciaggio':causa(why); // chi muore al posto del Rosicone non è stato linciato dal villaggio
  const t=(cause.startsWith('Notte')?'N':'G')+n;
  if(ev(G).some(e=>e.k==='morte'&&e.i===i&&e.t===t))return; // la stessa morte registrata due volte (doppio tocco)
  ev(G).push({t,k:'morte',i,c});
}
export const ballottaggio=(G,cand)=>ev(G).push({t:'G'+G.night,k:'ballottaggio',cand:cand.slice()});
export const voto=(G,e)=>ev(G).push(e); // {t:'G<n>',k:'voto',fase:'ball',giro,i:votante,j:candidato}
export const parita=G=>ev(G).push({t:'G'+G.night,k:'parità'});
export const resurrezione=(G,i,t=(G.phase==='day'?'G':'N')+G.night)=>ev(G).push({t,k:'resurrezione',i});
const attesePer=ruoli=>{try{const A=attese(ruoli);return Object.fromEntries([...new Set(ruoli)].filter(ro=>A[ro]).map(ro=>[ro,A[ro]]))}catch(e){return undefined}};
const tassiPer=ruoli=>{try{return tassi(ruoli)}catch(e){return undefined}};
export function referto(G){
  return {attese:attesePer(G.base),tassi:tassiPer(G.base),punteggio:PT.VERSIONE,id:G.refId||(G.refId=Date.now()),data:new Date(G.refId).toISOString(),n:G.n,nomi:G.names.slice(0,G.n),ruoli:G.base.slice(),ruoliFinali:G.role.slice(),
    sindaco:G.mayor??null,vincitore:G.winner?.id??null,vincenti:G.winner?.who||[],notti:G.night,eventi:(G.ev||[]).slice(),hist:G.hist||[],gruppo:'nostro'};
}
export function fine(G){if(!G?.winner)return;const r=referto(G),s=storico();const k=s.findIndex(x=>x.id===r.id);if(k>=0)s[k]=r;else s.push(r);scrivi('storico',s);
  try{prepara(r.ruoli)}catch(e){}} // se non sono già pronte (si preparano a inizio partita), le attese si calcolano ora in sottofondo

/* ---------------- storico e serata ---------------- */
const LS=typeof localStorage!=='undefined'?localStorage:null;
function leggi(k,d){try{return JSON.parse(LS?.getItem('nl2_'+k))??d}catch(e){return d}}
function scrivi(k,v){try{LS?.setItem('nl2_'+k,JSON.stringify(v))}catch(e){}}
export const storico=()=>leggi('storico',[]);
/** partite della serata in corso: dall'ultimo "Nuova serata", oppure delle ultime 12 ore */
export function serata(){const da=leggi('serataDa',0)||Date.now()-12*3600e3;return storico().filter(g=>g.id>=da&&g.vincitore&&g.vincitore!=='nessuno')}
export const nuovaSerata=()=>scrivi('serataDa',Date.now());
/** unisce allo storico partite esportate da un altro telefono (senza doppioni, per id). Restituisce quante sono nuove. */
export function unisci(partite){const s=storico(),ids=new Set(s.map(g=>g.id));let nuove=0,agg=0;
  for(const g of partite||[])if(g&&g.id!=null&&Array.isArray(g.ruoli)&&Array.isArray(g.eventi)){
    if(!ids.has(g.id)){s.push(g);ids.add(g.id);nuove++}
    else{const k=s.findIndex(x=>x.id===g.id);if(k<0)continue;let x=s[k],cambiato=false; // attese e tassi del narratore valgono per tutti
      if(g.attese&&typeof g.attese==='object'&&!x.attese){x={...x,attese:g.attese};cambiato=true}
      if(okT(g.tassi)&&g.punteggio===PT.VERSIONE&&!(okT(x.tassi)&&x.punteggio===PT.VERSIONE)){x={...x,tassi:g.tassi,punteggio:g.punteggio};cambiato=true}
      if(cambiato){s[k]=x;agg++}}}
  if(nuove||agg){s.sort((a,b)=>a.id-b.id);scrivi('storico',s)}return {nuove,aggiornate:agg,totali:s.length}}
export const esporta=(tutto=true)=>JSON.stringify({app:'NONè Lupus',versione:1,esportato:new Date().toISOString(),partite:tutto?storico():serata()});

/* ---------------- schermata ---------------- */
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=x=>Number(x).toLocaleString('it-IT',{maximumFractionDigits:1}),segno=x=>(x>0?'+':'')+num(x);
const R='style="text-align:right"';
export function html(){
  const P=serata();
  if(!P.length)return `<div class="box"><h2>Classifica della serata</h2><p class="mut">Nessuna partita finita stasera. La classifica si riempie da sola a fine partita.</p>${bottoni()}</div>`;
  const C=classifica(P),senzaNome=C.some(t=>/^n\. \d+$/.test(t.nome));
  return `<div class="box"><h2>Classifica della serata</h2>
  <p class="mut sm" style="margin-top:0">${P.length} ${P.length===1?'partita':'partite'}. Punti = quanto avete fatto meglio (o peggio) di quello che le carte vi davano: vincere con un ruolo difficile vale di più. Sbranati di notte non si perde niente; linciati da innocenti sì.</p>
  <table class="cls" style="width:100%;border-collapse:collapse"><thead><tr><th></th><th style="text-align:left">Giocatore</th><th ${R}>Vinte</th><th ${R}>Attese</th><th ${R}>Punti</th></tr></thead><tbody>
  ${C.map((t,k)=>`<tr><td>${k+1}</td><td>${esc(t.nome)}</td><td ${R}>${t.vittorie} su ${t.partite}</td><td ${R}>${num(t.attese)}</td><td ${R}><b>${segno(t.punti)}</b> <span class="mut sm">±${t.margine}</span></td></tr>`).join('')}
  </tbody></table>
  <p class="mut sm">Il ± è quanto vale la fortuna con queste partite: chi è dentro il margine degli altri è praticamente pari. Una serata premia soprattutto chi ha avuto le carte giuste al momento giusto.</p>
  ${senzaNome?'<p class="sm">Alcune partite non hanno i nomi: il narratore li scrive in “I nomi dei giocatori”, quando prepara la partita, altrimenti i posti non si sommano tra una partita e l’altra.</p>':''}
  <details><summary>Partita per partita</summary>${P.map((g,k)=>{const S=punti(g);return `<p class="sm"><b>Partita ${k+1}</b> · ${esc(g.vincitore)}<br>${S.slice().sort((a,b)=>b.tot-a.tot).map(s=>`${esc(s.nome)} (${esc(s.ruolo)}${s.vinto?', vince':''}${s.linciato?', linciato':''}) ${segno(Math.round(s.tot))}`).join(' · ')}</p>`}).join('')}</details>
  ${bottoni()}</div>`;
}
const bottoni=()=>`<div class="nav2"><button type="button" data-ser="copia">Copia i dati delle partite</button><button type="button" data-ser="nuova">Nuova serata</button></div>`;
/** gestisce i bottoni della schermata dentro el (una volta sola) */
export function attach(el,ridisegna=()=>{el.innerHTML=html()}){
  if(el.dataset.ser)return;el.dataset.ser=1;
  el.addEventListener('click',async ev=>{const b=ev.target.closest('[data-ser]');if(!b)return;
    if(b.dataset.ser==='copia'){const t=esporta();try{await navigator.clipboard.writeText(t);b.textContent='Copiati ✓'}catch(e){
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'application/json'}));a.download=`nonelupus-partite-${new Date().toISOString().slice(0,10)}.json`;a.click();b.textContent='Scaricati ✓'}}
    if(b.dataset.ser==='nuova'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sicuro? Tocca ancora';return}nuovaSerata();ridisegna()}});
}
