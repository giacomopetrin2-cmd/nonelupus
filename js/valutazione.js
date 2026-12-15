// Valutazione dei giocatori di NONè Lupus: schermata "Classifica" con due schede, Stasera e Di sempre.
// I punteggi vengono da serata.js (punti sopra le attese, STATISTICA.md §5); qui ci sono solo la classifica di sempre,
// l'etichetta "sopra / nella / sotto la media", l'importazione da un altro telefono e l'HTML.
// Stile: classi proprie con prefisso "val-", colori presi dal testo (currentColor), così regge qualunque tema.
import * as SER from './serata.js?v=74';

/** quante deviazioni standard servono perché un risultato non sia "solo fortuna" (≈ 7% di falsi positivi per lato) */
export const SOGLIA=1.5;
/** partite "fittizie a zero" della media prudente: chi ha giocato poco resta vicino a zero (media bayesiana, τ ≈ 2 punti) */
export const PRUDENZA=8;
const SD=SER.SD_PARTITA;

/** baffo (mezza ampiezza) attorno ai punti totali di n partite, e attorno alla media a partita */
export const baffoTot=n=>SOGLIA*SD*Math.sqrt(n);
export const baffoMedia=n=>SOGLIA*SD/Math.sqrt(n);
/** 'sopra' / 'sotto' solo se il baffo non tocca lo zero; altrimenti 'media' */
/** sotto MIN_PARTITE nessun giudizio: una partita sola è quasi tutta fortuna */
export const MIN_PARTITE=3;
export function etichetta(punti,partite){if(partite<MIN_PARTITE)return 'poche';const m=baffoTot(partite);return punti>m?'sopra':punti<-m?'sotto':'media'}
const PAROLE={sopra:'sopra la media',media:'nella media',sotto:'sotto la media',poche:'poche partite'};
const vinte=(v,n)=>`${v} ${v===1?'vinta':'vinte'} su ${n}`;

const finite=P=>P.filter(g=>g.vincitore&&g.vincitore!=='nessuno');
/** classifica di stasera: totale dei punti */
export function stasera(){const P=SER.serata();return {partite:P,righe:SER.classifica(P).map(t=>({...t,et:etichetta(t.punti,t.partite)}))}}
/** classifica di sempre: media a partita prudente = punti / (partite + PRUDENZA) */
export function sempre(){const P=finite(SER.storico());
  const righe=SER.classifica(P).map(t=>({...t,media:t.punti/t.partite,prudente:t.punti/(t.partite+PRUDENZA),et:etichetta(t.punti,t.partite)}))
    .filter(t=>!/^n\. \d+$/.test(t.nome)) // i posti senza nome non sono giocatori
    .sort((a,b)=>b.prudente-a.prudente);
  const giorni=new Set(P.map(g=>new Date(g.id).toDateString())).size;
  return {partite:P,righe,serate:giorni}}
/** importa il JSON di "Copia i dati" di un altro telefono */
export function importa(testo){let d;try{d=JSON.parse(testo)}catch(e){return {errore:'Il testo non è un file di dati di NONè Lupus.'}}
  const P=Array.isArray(d)?d:d?.partite;if(!Array.isArray(P))return {errore:'Nel file non ci sono partite.'};
  return SER.unisci(P)}

/* ---------------- HTML ---------------- */
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=(x,d=1)=>Number(x).toLocaleString('it-IT',{minimumFractionDigits:d,maximumFractionDigits:d}),segno=(x,d=1)=>(x>0.05?'+':x<-0.05?'−':'')+num(Math.abs(x),d);
const CSS=`<style id="val-css">
.val{line-height:1.35}
.val-tabs{display:flex;gap:6px;margin:0 0 10px}
.val-tabs button{flex:1;padding:8px 10px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;opacity:.55;font:inherit;cursor:pointer}
.val-tabs button.val-on{opacity:1;font-weight:700}
.val-h{margin:4px 0 2px;font-size:1.15em}
.val-nota{opacity:.75;font-size:.85em;margin:4px 0 10px}
.val-riga{padding:8px 0;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.val-top{display:flex;align-items:baseline;gap:8px}
.val-pos{width:1.6em;opacity:.6;text-align:right}
.val-nome{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.val-tot{font-weight:800;font-size:1.15em;font-variant-numeric:tabular-nums}
.val-det{font-size:.82em;opacity:.75;margin:2px 0 4px 2.2em;font-variant-numeric:tabular-nums}
.val-det span{white-space:nowrap}
.val-bar{position:relative;height:14px;margin:0 0 0 2.2em}
.val-asse{position:absolute;left:0;right:0;top:6px;height:2px;background:currentColor;opacity:.12}
.val-zero{position:absolute;left:50%;top:0;bottom:0;width:1px;background:currentColor;opacity:.35}
.val-baffo{position:absolute;top:5px;height:4px;border-radius:2px;background:currentColor;opacity:.28}
.val-punto{position:absolute;top:2px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:currentColor}
.val-et{font-size:.75em;padding:1px 7px;border-radius:9px;border:1px solid currentColor;opacity:.55;white-space:nowrap}
.val-et.val-sopra{opacity:1;font-weight:700}
.val-et.val-sotto{opacity:.9;border-style:dashed}
.val-et.val-poche{opacity:.4;border-style:dotted}
.val-bot{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.val-bot button,.val-imp button{padding:8px 12px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer}
.val-imp textarea{width:100%;min-height:70px;margin:6px 0;box-sizing:border-box;font:inherit;font-size:.8em;background:transparent;color:inherit;border:1px solid currentColor;border-radius:8px;opacity:.85}
.val-msg{font-size:.85em;margin:6px 0 0}
.val details{margin-top:10px;font-size:.85em}
.val details p{margin:6px 0}
</style>`;
const pct=(v,S)=>50+50*Math.max(-1,Math.min(1,v/S));
function barra(v,b,S){const a=pct(v-b,S),z=pct(v+b,S);
  return `<div class="val-bar" aria-hidden="true"><div class="val-asse"></div><div class="val-zero"></div><div class="val-baffo" style="left:${a}%;width:${Math.max(z-a,1)}%"></div><div class="val-punto" style="left:${pct(v,S)}%"></div></div>`}
const chip=et=>`<span class="val-et val-${et}">${PAROLE[et]}</span>`;

function htmlStasera(){const {partite:P,righe:C}=stasera();
  if(!P.length)return `<h2 class="val-h">Classifica di stasera</h2><p class="val-nota">Nessuna partita finita stasera. La classifica si riempie da sola a fine partita.</p>`;
  const dett=t=>t.giocate==null?'':`<div class="val-det"><span>Giocate ${segno(t.giocate)}</span> · <span>Linciaggi ${segno(t.linciaggi)}</span> · <span>Voto ${t.votiContati?segno(t.voti)+` (${t.votiGiusti} ${t.votiGiusti===1?'giusto':'giusti'} su ${t.votiContati})`:'—'}</span></div>`;
  const S=Math.max(1,...C.map(t=>Math.abs(t.punti)+baffoTot(t.partite)));
  const senzaNome=C.some(t=>/^n\. \d+$/.test(t.nome));
  const vecchio=P.some(g=>SER.daAggiornare?.(g))?'<p class="val-nota"><b>Ricarica la pagina per vedere i punti giusti:</b> alcune partite sono state calcolate da un telefono con l’app più nuova.</p>':'';
  return `<h2 class="val-h">Classifica di stasera</h2>${vecchio}
  <p class="val-nota">${P.length} ${P.length===1?'partita':'partite'}. I punti dicono quanto avete fatto meglio (o peggio) di quello che le carte vi davano: vincere con un ruolo difficile vale di più. <b>Squadra</b> è com'è andata la vostra squadra, quasi tutta fortuna; <b>Tu</b> sono le cose tue: le <b>giocate</b> del ruolo, i <b>linciaggi</b> (farsi linciare da innocente costa; andare al ballottaggio no) e il <b>voto</b> al ballottaggio, se il narratore lo segna. Da Lupo le uccisioni sono di squadra e i voti non contano: votare il compagno può servire a coprirsi.</p>
  ${C.map((t,k)=>`<div class="val-riga"><div class="val-top"><span class="val-pos">${k+1}</span><span class="val-nome">${esc(t.nome)}</span>${chip(t.et)}<span class="val-tot">${segno(t.punti)}</span></div>
    <div class="val-det">${vinte(t.vittorie,t.partite)} (attese ${num(t.attese)}) · <span>Squadra ${segno(t.squadra)}</span> · <span>Tu ${segno(t.tu)}</span></div>${dett(t)}${barra(t.punti,baffoTot(t.partite),S)}</div>`).join('')}
  <p class="val-nota">La barra è la fortuna: il pallino sono i tuoi punti, la striscia quanto possono spostarli le carte in ${P.length===1?'una partita':P.length+' partite'}. Solo se la striscia non tocca la riga dello zero sei davvero sopra o sotto la media; prima di ${MIN_PARTITE} partite non si giudica.</p>
  ${senzaNome?'<p class="val-nota">Alcune partite non hanno i nomi: inseriscili in “Chi è seduto dove”, altrimenti i posti non si sommano tra una partita e l’altra.</p>':''}
  <details><summary>Partita per partita</summary>${P.map((g,k)=>{const S2=SER.punti(g);return `<p><b>Partita ${k+1}</b> · vince ${esc(g.vincitore)}<br>${S2.slice().sort((a,b)=>b.tot-a.tot).map(s=>`${esc(s.nome)} (${esc(s.ruolo)}${s.vinto?', vince':''}${s.linciato?', linciato':''}) ${segno(s.tot,0)}`).join(' · ')}</p>`}).join('')}</details>`}

function htmlSempre(){const {partite:P,righe:C,serate}=sempre();
  if(!C.length)return `<h2 class="val-h">Classifica di sempre</h2><p class="val-nota">Ancora nessuna partita con i nomi salvata su questo telefono. Puoi importare i dati di un altro telefono qui sotto.</p>`;
  const S=Math.max(1,...C.map(t=>Math.abs(t.media)+baffoMedia(t.partite)));
  return `<h2 class="val-h">Classifica di sempre</h2>
  <p class="val-nota">${P.length} partite in ${serate} ${serate===1?'serata':'serate'}, salvate su questo telefono. L'ordine è per <b>media prudente a partita</b>: chi ha giocato poco resta vicino a zero finché non accumula partite, così due partite fortunate non bastano per andare in testa.</p>
  ${C.map((t,k)=>`<div class="val-riga"><div class="val-top"><span class="val-pos">${k+1}</span><span class="val-nome">${esc(t.nome)}</span>${chip(t.et)}<span class="val-tot">${segno(t.prudente)}</span></div>
    <div class="val-det">${t.partite} ${t.partite===1?'partita':'partite'} · ${t.vittorie} ${t.vittorie===1?'vinta':'vinte'} (attese ${num(t.attese)}) · <span>totale ${segno(t.punti)}</span> · <span>Squadra ${segno(t.squadra)}</span> · <span>Tu ${segno(t.tu)}</span></div>${barra(t.media,baffoMedia(t.partite),S)}</div>`).join('')}
  <p class="val-nota">La barra mostra la media a partita con la sua incertezza. Con 30-40 partite a testa la classifica comincia a dire chi gioca meglio; prima è soprattutto fortuna.</p>`}

export function html(scheda='stasera'){
  const su=scheda==='sempre';
  return `${CSS}<div class="val box"><div class="val-tabs" role="tablist"><button type="button" data-val="stasera" class="${su?'':'val-on'}">Stasera</button><button type="button" data-val="sempre" class="${su?'val-on':''}">Di sempre</button></div>
  ${su?htmlSempre():htmlStasera()}
  <div class="val-bot"><button type="button" data-val="copia">Copia i dati delle partite</button>${su?'':'<button type="button" data-val="nuova">Nuova serata</button>'}</div>
  ${su?`<details class="val-imp"><summary>Importa i dati di un altro telefono</summary><p class="val-nota">Sull'altro telefono tocca “Copia i dati delle partite”, poi incolla qui il testo oppure scegli il file scaricato. Le partite già presenti non si doppiano.</p>
    <textarea data-val="testo" placeholder="Incolla qui i dati"></textarea><div class="val-bot"><button type="button" data-val="unisci">Unisci</button><button type="button" data-val="file">Scegli un file…</button></div><input type="file" accept=".json,application/json,text/plain" data-val="input" hidden><p class="val-msg" data-val="msg"></p></details>`:''}
  </div>`}

/** collega i bottoni della schermata dentro el (una volta sola) */
export function attach(el){
  if(el.dataset.valScheda)return;el.dataset.valScheda='stasera'; // attributo data-val-scheda: non deve somigliare a data-val dei bottoni
  const ridisegna=()=>{el.innerHTML=html(el.dataset.valScheda)};
  const esito=r=>{const m=el.querySelector('[data-val="msg"]');const t=r.errore?r.errore:r.nuove?`Aggiunte ${r.nuove} ${r.nuove===1?'partita':'partite'}.`:'Nessuna partita nuova: erano già tutte qui.';
    if(r.errore||!r.nuove){if(m)m.textContent=t;return}ridisegna();const m2=el.querySelector('[data-val="msg"]');if(m2){m2.textContent=t;m2.closest('details').open=true}};
  el.addEventListener('click',async ev=>{const b=ev.target.closest('[data-val]');if(!b||!el.contains(b)||b.tagName==='TEXTAREA'||b.tagName==='INPUT')return;const a=b.dataset.val;
    if(a==='stasera'||a==='sempre'){el.dataset.valScheda=a;ridisegna();return}
    if(a==='copia'){const t=SER.esporta();try{await navigator.clipboard.writeText(t);b.textContent='Copiati ✓'}catch(e){
      const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([t],{type:'application/json'}));l.download=`nonelupus-partite-${new Date().toISOString().slice(0,10)}.json`;l.click();b.textContent='Scaricati ✓'}return}
    if(a==='nuova'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sicuro? Tocca ancora';return}SER.nuovaSerata();ridisegna();return}
    if(a==='unisci'){esito(importa(el.querySelector('[data-val="testo"]').value));return}
    if(a==='file'){el.querySelector('[data-val="input"]').click();return}});
  el.addEventListener('change',async ev=>{const f=ev.target.closest('[data-val="input"]')?.files?.[0];if(f)esito(importa(await f.text()))});
}
