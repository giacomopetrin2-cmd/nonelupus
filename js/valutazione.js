// Valutazione dei giocatori di NONè Lupus: schermata "Classifica" con due schede, Stasera e Di sempre.
// I punteggi vengono da serata.js (punti sopra le attese, STATISTICA.md §5); qui ci sono solo la classifica di sempre,
// l'etichetta "sopra / nella / sotto la media", l'importazione da un altro telefono e l'HTML.
// Stile: classi proprie con prefisso "val-", colori presi dal testo (currentColor), così regge qualunque tema.
import * as SER from './serata.js?v=112';
import {RB} from './ruoli.js?v=112';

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
.val{line-height:1.35;--vo:var(--osso,#f3e3b3)}
.val-tabs{display:flex;gap:6px;margin:0 0 12px;padding:4px;border-radius:14px;background:#00000040}
.val-tabs button{flex:1;padding:9px 10px;border-radius:10px;border:0;background:transparent;color:inherit;opacity:.6;font:inherit;font-weight:800;cursor:pointer}
.val-tabs button.val-on{opacity:1;background:var(--vo);color:#120e1a}
.val-h{margin:2px 0 4px;font-size:1.3em}
.val-nota{opacity:.75;font-size:.85em;margin:4px 0 12px}
.val-nota b{opacity:1}
.val-riga{margin:0 0 8px;border-radius:16px;background:#ffffff0d;border:1px solid #ffffff14}
.val-riga[open]{background:#ffffff14}
.val-riga>summary{list-style:none;cursor:pointer;padding:10px 12px 8px}
.val-riga>summary::-webkit-details-marker{display:none}
.val-top{display:flex;align-items:center;gap:10px}
.val-pos{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:900;font-size:.9em;background:#00000055}
.val-riga:nth-of-type(1) .val-pos{background:var(--vo);color:#120e1a}
.val-nome{flex:1;min-width:0;font-weight:900;font-size:1.1em;line-height:1.15;overflow-wrap:anywhere}
.val-tot{flex:none;font-weight:900;font-size:1.35em;font-variant-numeric:tabular-nums}
.val-sub{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:6px 0 0 38px;font-size:.8em;opacity:.8}
.val-parti{display:flex;gap:6px;margin:8px 0 0 38px}
.val-parte{flex:1;padding:6px 8px;border-radius:10px;background:#00000040;font-size:.78em;line-height:1.2}
.val-parte b{display:block;font-size:1.35em;font-variant-numeric:tabular-nums}
.val-parte.val-brav{background:#f3e3b31f}
.val-voci{margin:6px 0 0 38px;font-size:.78em;opacity:.75;font-variant-numeric:tabular-nums}
.val-voci span{white-space:nowrap}
.val-bar{position:relative;height:14px;margin:8px 0 0 38px}
.val-asse{position:absolute;left:0;right:0;top:6px;height:2px;background:currentColor;opacity:.12}
.val-zero{position:absolute;left:50%;top:0;bottom:0;width:1px;background:currentColor;opacity:.35}
.val-baffo{position:absolute;top:5px;height:4px;border-radius:2px;background:currentColor;opacity:.28}
.val-punto{position:absolute;top:2px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:var(--vo)}
.val-apri{margin:6px 0 0 38px;font-size:.75em;opacity:.55}
.val-riga[open] .val-apri{display:none}
.val-et{font-size:.92em;padding:1px 8px;border-radius:9px;border:1px solid currentColor;opacity:.7;white-space:nowrap}
.val-et.val-sopra{opacity:1;font-weight:800;background:var(--vo);color:#120e1a;border-color:var(--vo)}
.val-et.val-sotto{border-style:dashed}
.val-et.val-poche{opacity:.5;border-style:dotted}
.val-dett{padding:0 12px 12px 50px;font-size:.84em}
.val-pg{margin:10px 0 0;padding:8px 10px;border-radius:12px;background:#00000040}
.val-pg h4{margin:0 0 4px;font-size:1em;display:flex;justify-content:space-between;gap:8px}
.val-pg ul{margin:4px 0 0;padding:0;list-style:none}
.val-pg li{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-top:1px solid #ffffff12}
.val-pg li:first-child{border-top:0}
.val-pg li span:last-child{flex:none;font-weight:800;font-variant-numeric:tabular-nums}
.val-pg .val-no{opacity:.55}
.val-tag{font-size:.8em;padding:0 6px;border-radius:7px;border:1px solid currentColor;margin-left:4px;opacity:.8;white-space:nowrap}
.val-bot{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.val-bot button,.val-imp button{padding:8px 12px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer}
.val-imp textarea{width:100%;min-height:70px;margin:6px 0;box-sizing:border-box;font:inherit;font-size:.8em;background:transparent;color:inherit;border:1px solid currentColor;border-radius:8px;opacity:.85}
.val-msg{font-size:.85em;margin:6px 0 0}
.val>details{margin-top:10px;font-size:.85em}
.val details p{margin:6px 0}
</style>`;
const pct=(v,S)=>50+50*Math.max(-1,Math.min(1,v/S));
function barra(v,b,S){const a=pct(v-b,S),z=pct(v+b,S);
  return `<div class="val-bar" aria-hidden="true"><div class="val-asse"></div><div class="val-zero"></div><div class="val-baffo" style="left:${a}%;width:${Math.max(z-a,1)}%"></div><div class="val-punto" style="left:${pct(v,S)}%"></div></div>`}
const chip=et=>`<span class="val-et val-${et}">${PAROLE[et]}</span>`;

const nomeIn=(g,i)=>(g.nomi?.[i]||'').trim()||`n. ${i+1}`;
const ruoloN=id=>RB[id]?.n||id;
const quando=t=>String(t||'').replace(/^G/,'Giorno ').replace(/^N/,'Notte ');
/** riga di un giocatore: tocca per il dettaglio partita per partita */
function riga(t,k,P,tot,bar){return `<details class="val-riga"><summary>
  <div class="val-top"><span class="val-pos">${k+1}</span><span class="val-nome">${esc(t.nome)}</span><span class="val-tot">${segno(tot)}</span></div>
  <div class="val-sub">${chip(t.et)}<span>${vinte(t.vittorie,t.partite)} · attese ${num(t.attese)}</span></div>
  <div class="val-parti"><div class="val-parte"><b>${segno(t.squadra)}</b>Squadra</div><div class="val-parte val-brav"><b>${segno(t.tu)}</b>Bravura</div></div>
  ${t.giocate==null?'':`<div class="val-voci"><span>giocate ${segno(t.giocate)}</span> · <span>linciaggi ${segno(t.linciaggi)}</span> · <span>voto ${t.votiContati?segno(t.voti)+` (${t.votiGiusti}/${t.votiContati} giusti)`:'—'}</span></div>`}
  ${bar}<div class="val-apri">Tocca per vedere come sono calcolati ›</div></summary>
  <div class="val-dett">${dettaglio(t.nome,P)}</div></details>`}
/** cosa è stato calcolato, partita per partita, per un nome */
function dettaglio(nome,P){const key=nome.toLowerCase();let k=0;const out=[];
  for(const g of P){k++;const i=(g.nomi||[]).findIndex(x=>(x||'').trim().toLowerCase()===key);if(i<0)continue;
    const PS=SER.punti(g),s=PS[i];if(!s)continue;const n=j=>esc(nomeIn(g,j));
    const tutti=v=>{const L=PS.flatMap(x=>x.votiDett||[]).filter(x=>x.conta!==false&&x.t===v.t&&x.giro===v.giro);return L.length>1&&L.every(x=>x.su===v.su)};
    const pv0=x=>Math.abs(x)<1?'≈ 0':segno(x);
    const li=(a,b,cl='')=>`<li${cl?` class="${cl}"`:''}><span>${a}</span><span>${b}</span></li>`;
    const gio=s.momenti?.length?s.momenti.map(m=>li(`${quando(m.t)}: ${esc(m.nome)}${m.su!=null?' su '+n(m.su):''}`,segno(m.punti))).join(''):li('nessuna','','val-no');
    const vot=(s.votiDett||[]).map(v=>v.conta===false
      ?li(`${quando(v.t)}${v.giro?` (dopo ${v.giro} parità)`:''}: hai votato ${n(v.su)} contro ${n(v.contro)} · non conta: ${esc(v.perche)}`,'—','val-no')
      :li(`${quando(v.t)}${v.giro?` (dopo ${v.giro} parità)`:''}: hai votato ${n(v.su)} contro ${n(v.contro)} · <b>${v.giusto?'giusto':'sbagliato'}</b>${tutti(v)?', come tutti':''}${v.decisivo?'<span class="val-tag">voto decisivo</span>':''}${v.fatale?'<span class="val-tag">ha fatto linciare un innocente</span>':''}${v.chiude?'<span class="val-tag">ha chiuso il voto</span>':''}`,pv0(v.punti))).join('');
    const pv=Math.round(100*s.attesa);
    out.push(`<div class="val-pg"><h4><span>Partita ${k} · ${esc(ruoloN(s.ruolo))}</span><span>${segno(s.tot)}</span></h4><ul>
      ${li(`<b>Squadra</b>: ${s.vinto?'hai vinto':'hai perso'}; con questo ruolo e questi ruoli in gioco si vince il ${pv}% delle volte`,segno(s.squadra))}
      ${li(`<b>Linciaggi</b>: ${s.linciato?'ti hanno linciato':'non ti hanno linciato'}, rispetto a quanto capita di solito a chi ha il tuo ruolo`,segno(s.linciaggi))}
      <li><span><b>Giocate del ruolo</b></span><span>${segno(s.giocate)}</span></li>${gio}${s.momenti?.length||Math.abs(s.giocate)>0.05?li(`meno quanto fa di solito un ${esc(ruoloN(s.ruolo))} nelle notti in cui eri vivo`,segno(s.giocate-(s.momenti||[]).reduce((a,m)=>a+m.punti,0)),'val-no'):''}
      ${vot?`<li><span><b>Voto al ballottaggio</b><br><small class="val-no">conta rispetto agli altri del villaggio: se votate tutti giusto vale poco, se vedi giusto quando gli altri sbagliano vale tanto</small></span><span>${segno(s.voti)}</span></li>${vot}`:li('<b>Voto al ballottaggio</b>: nessun voto segnato','—','val-no')}
    </ul></div>`)}
  return out.join('')||'<p class="val-nota">Nessuna partita con questo nome.</p>'}

function htmlStasera(){const {partite:P,righe:C}=stasera();
  if(!P.length)return `<h2 class="val-h">Classifica di stasera</h2><p class="val-nota">Nessuna partita finita stasera. La classifica si riempie da sola a fine partita.</p>`;
  const S=Math.max(1,...C.map(t=>Math.abs(t.punti)+baffoTot(t.partite)));
  const senzaNome=C.some(t=>/^n\. \d+$/.test(t.nome));
  const vecchio=P.some(g=>SER.daAggiornare?.(g))?'<p class="val-nota"><b>Ricarica la pagina per vedere i punti giusti:</b> alcune partite sono state calcolate da un telefono con l’app più nuova.</p>':'';
  return `<h2 class="val-h">Classifica di stasera</h2>${vecchio}
  <p class="val-nota">${P.length} ${P.length===1?'partita':'partite'}. Punti = <b>Squadra</b> (com'è andata la tua squadra: quasi tutta fortuna) + <b>Bravura</b> (giocate del ruolo, linciaggi, voto al ballottaggio). Tocca un nome per il dettaglio.</p>
  ${C.map((t,k)=>riga(t,k,P,t.punti,barra(t.punti,baffoTot(t.partite),S))).join('')}
  <p class="val-nota">La barra è la fortuna: se la striscia non tocca la riga dello zero sei davvero sopra o sotto la media. Prima di ${MIN_PARTITE} partite non si giudica.</p>
  ${senzaNome?'<p class="val-nota">Alcune partite non hanno i nomi: il narratore li scrive in “I nomi dei giocatori”, quando prepara la partita, altrimenti i posti non si sommano tra una partita e l’altra.</p>':''}
  <details><summary>Partita per partita</summary>${P.map((g,k)=>{const S2=SER.punti(g);return `<p><b>Partita ${k+1}</b> · vince ${esc(g.vincitore)}<br>${S2.slice().sort((a,b)=>b.tot-a.tot).map(s=>`${esc(s.nome)} (${esc(ruoloN(s.ruolo))}${s.vinto?', vince':''}${s.linciato?', linciato':''}) ${segno(s.tot,0)}`).join(' · ')}</p>`}).join('')}</details>`}

function htmlSempre(){const {partite:P,righe:C,serate}=sempre();
  if(!C.length)return `<h2 class="val-h">Classifica di sempre</h2><p class="val-nota">Ancora nessuna partita con i nomi salvata su questo telefono. Puoi importare i dati di un altro telefono qui sotto.</p>`;
  const S=Math.max(1,...C.map(t=>Math.abs(t.media)+baffoMedia(t.partite)));
  return `<h2 class="val-h">Classifica di sempre</h2>
  <p class="val-nota">${P.length} partite in ${serate} ${serate===1?'serata':'serate'} su questo telefono. Il numero grande è la <b>media prudente a partita</b>: chi ha giocato poco resta vicino a zero, così due partite fortunate non bastano per andare in testa. Tocca un nome per il dettaglio.</p>
  ${C.map((t,k)=>riga(t,k,P,t.prudente,barra(t.media,baffoMedia(t.partite),S))).join('')}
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
