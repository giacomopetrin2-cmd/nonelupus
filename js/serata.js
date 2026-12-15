// Serata di NONè Lupus: referto di ogni partita, storico e classifica "sopra le attese".
// Metodo, formule e test: regolamento/STATISTICA.md (§5 classifica, §6 referto). Nessun accesso al DOM all'import:
// lo usano sia l'app sia gli script in statistica/ (jsc).
import {playGame,P0,shuffle} from './sim.js?v=71';
import {mulberry,newState,team,answer,isBlocked} from './motore.js?v=71';

/* ---------------- punteggio ---------------- */
export const PESI={esito:1,linciaggio:0.5,ruolo:0.5,scala:10};
export const PESO_RUOLO={veggente:0.5,giustiziere:1,wendigo:0.5,boia:1}; // valore di una giocata riuscita del ruolo
export const SD_PARTITA=6;   // dev. std. dei punti di una partita (test di equità in statistica/classifica.mjs)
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
const chiave=ruoli=>'v8|'+ruoli.slice().sort().join(','); // v8: simulatore con matematica identica su ogni telefono e un seme per partita
function calcolo(ruoli,runs,p,seed){ // simulazione a pezzi: step(n) avanza di n partite, fine() salva le medie
  const acc={};let k=0;   // un seme per ogni partita: il risultato non dipende da come si spezza il calcolo, ed è uguale su ogni telefono
  return {step(n){for(const end=Math.min(runs,k+n);k<end;k++){const r=mulberry((seed+Math.imul(k+1,0x9E3779B1))>>>0),g=playGame(shuffle(ruoli,r),p,r);
      for(let i=0;i<g.n;i++){const ro=g.ruoli[i],m=misure(g,i),a=acc[ro]||(acc[ro]={n:0,vinto:0,lin:0,x:0});a.n++;a.vinto+=m.vinto;a.lin+=m.lin;a.x+=m.x||0}}
      return k>=runs},
    fine(key){const out={};for(const [ro,a] of Object.entries(acc))out[ro]={pVince:a.vinto/a.n,pLinciato:a.lin/a.n,x:a.x/a.n};
      if(key){mem.set(key,out);const cache=leggi('attese',{});cache[key]=out;scrivi('attese',cache)}return out}};
}
function dallaCache(key){if(mem.has(key))return mem.get(key);const c=leggi('attese',{})[key];if(c){mem.set(key,c);return c}return null}
export function attese(ruoli,runs=RUNS_ATTESE,p=P0,seed=4242){
  const key=chiave(ruoli),c=dallaCache(key);if(c)return c;
  const k=calcolo(ruoli,runs,p,seed);k.step(runs);return k.fine(key);
}
/** calcola le attese in sottofondo, a pezzi da 200 partite (≈ 10 ms), senza bloccare lo schermo: da chiamare a inizio partita.
    Non lancia mai errori; se nel frattempo la formazione cambia, il calcolo vecchio si ferma e parte quello nuovo. */
let lavoro=null;
const dopo=f=>typeof requestIdleCallback==='function'?requestIdleCallback(f,{timeout:200}):setTimeout(f,0);
export function prepara(ruoli){
  try{
    if(!Array.isArray(ruoli)||!ruoli.length)return;
    const key=chiave(ruoli);if(dallaCache(key))return;
    if(lavoro?.key===key)return;            // già in corso per questa formazione
    const io={key,k:calcolo(ruoli,RUNS_ATTESE,P0,4242)};lavoro=io;
    const vai=()=>{if(lavoro!==io)return;     // formazione cambiata: questo calcolo si ferma
      try{if(mem.has(key)||io.k.step(200)){if(!mem.has(key))io.k.fine(key);lavoro=null}else dopo(vai)}
      catch(e){lavoro=null}};               // in caso di errore niente attese pronte: si calcoleranno all'apertura della classifica
    dopo(vai);
  }catch(e){lavoro=null}
}
/** attese di una partita: quelle scritte nel referto dal narratore (così tutti i telefoni vedono gli stessi punti), altrimenti calcolate qui */
export function attesePartita(g){const A=g?.attese,ok=v=>Number.isFinite(v?.pVince)&&Number.isFinite(v?.pLinciato)&&Number.isFinite(v?.x);
  return A&&typeof A==='object'&&g.ruoli.every(ro=>ok(A[ro]))?A:attese(g.ruoli)}
/** punti di ogni giocatore in una partita. Si usano i ruoli di partenza: le attese sono quelle di inizio partita. */
export function punti(g,A=attesePartita(g)){
  return g.ruoli.map((ro,i)=>{const m=misure(g,i),e=A[ro]||{pVince:0,pLinciato:0,x:0};
    const esito=m.vinto-e.pVince,linciaggio=-(m.lin-e.pLinciato),ruolo=m.x==null?0:(PESO_RUOLO[ro]||0)*(m.x-e.x);
    const squadra=PESI.scala*PESI.esito*esito,tu=PESI.scala*(PESI.linciaggio*linciaggio+PESI.ruolo*ruolo); // squadra: quasi tutta fortuna; tu: linciaggio e giocate del ruolo
    return {i,nome:nomeDi(g,i),ruolo:ro,vinto:m.vinto,attesa:+e.pVince.toFixed(3),linciato:m.lin,esito:+esito.toFixed(3),linciaggio:+linciaggio.toFixed(3),ruoloPunti:+ruolo.toFixed(3),
      squadra:+squadra.toFixed(2),tu:+tu.toFixed(2),tot:+(squadra+tu).toFixed(2)}});
}
const nomeDi=(g,i)=>(g.nomi?.[i]||'').trim()||`n. ${i+1}`;
/** classifica di più partite: somma dei punti per nome (senza distinzione di maiuscole) */
export function classifica(referti){
  const T={};
  for(const g of referti)for(const s of punti(g)){const k=(g.nomi?.[s.i]||'').trim()?s.nome.toLowerCase():g.id+'#'+s.i, // senza nome non si somma tra partite
    t=T[k]||(T[k]={nome:s.nome,partite:0,punti:0,squadra:0,tu:0,vittorie:0,attese:0,linciato:0});
    t.partite++;t.punti+=s.tot;t.squadra+=s.squadra;t.tu+=s.tu;t.vittorie+=s.vinto;t.attese+=s.attesa;t.linciato+=s.linciato}
  return Object.values(T).map(t=>({...t,punti:+t.punti.toFixed(1),squadra:+t.squadra.toFixed(1),tu:+t.tu.toFixed(1),attese:+t.attese.toFixed(1),margine:Math.round(SD_PARTITA*Math.sqrt(t.partite))})).sort((a,b)=>b.punti-a.punti);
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
    ['Bassotto','bassotto'],['Piromane','piromane'],['Uncino','uncino'],['protetto sia','cavnero'],['Lupo','prostituta'],['vittima','prostituta'],['Appestato','appestato'],['Rosicone','rosicone'],['narratore','narratore']];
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
export function referto(G){
  return {attese:attesePer(G.base),id:G.refId||(G.refId=Date.now()),data:new Date(G.refId).toISOString(),n:G.n,nomi:G.names.slice(0,G.n),ruoli:G.base.slice(),ruoliFinali:G.role.slice(),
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
    else if(g.attese&&typeof g.attese==='object'){const k=s.findIndex(x=>x.id===g.id);if(k>=0&&!s[k].attese){s[k]={...s[k],attese:g.attese};agg++}}} // le attese del narratore valgono per tutti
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
  ${senzaNome?'<p class="sm">Alcune partite non hanno i nomi: inseriscili in “Chi è seduto dove”, altrimenti i posti non si sommano tra una partita e l’altra.</p>':''}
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
