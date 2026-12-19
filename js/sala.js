// La serata: una lobby che dura tutta la sera. L'host la crea, tutti entrano una volta con il loro nome,
// l'host mette i posti in senso orario e sceglie il narratore, poi i ruoli e avvia. A fine partita si torna qui.
// Stato condiviso (rete.js), sotto serate/<codice>:
//   host, t, gioc:{cid:{nome,t,pos,noTel}} (noTel: aggiunto dall'host, senza telefono: vede la carta sul telefono del narratore, che lo passa) (pos = ordine al tavolo in senso orario: niente array condivisi, così chi entra insieme non si sovrascrive), narr:cid,
//   p:{k, stato:'lobby'|'formazione'|'gioco'|'fine', codice, posti:[cid] (senza narratore), esito:{t,s,chi:[nomi]}},
//   proposte:{cid:{nome,n,l,sp,vill,t}} (combinazioni proposte dai giocatori all'host),
//   referti:{id:referto}  → ogni telefono li unisce al proprio storico, così la classifica della serata è la stessa per tutti.
import {apri,leggi,online} from './rete.js?v=119';
import * as SUONO from './suono.js?v=119';

const $=s=>document.querySelector(s);
// Firebase può restituire un elenco come oggetto {0:…,1:…}: lo rileggo sempre come array
const lista=v=>Array.isArray(v)?v:v&&typeof v==='object'?Object.keys(v).filter(k=>/^\d+$/.test(k)).sort((a,b)=>a-b).map(k=>v[k]):[];
const L=k=>{try{return JSON.parse(localStorage.getItem('nl2_'+k))}catch(e){return null}};
const W=(k,v)=>{try{localStorage.setItem('nl2_'+k,JSON.stringify(v))}catch(e){}};
const B32='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // senza 0/O e 1/I: si dettano a voce
const nuovoCodice=()=>{const a=new Uint32Array(6);crypto.getRandomValues(a);return [...a].map(x=>B32[x%32]).join('')};
const pulisci=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'0').slice(0,6);
export const linkSerata=c=>location.origin+location.pathname+'#serata='+c;
export const cid=(()=>{let c=L('cid');if(!c){c=nuovoCodice()+nuovoCodice();W('cid',c)}return c})();

let H=null,net=null,S=null,codice=null,stato={ok:false},mostraClass=false,ultimoP=null,daLink=null; // daLink: codice arrivato dal link o dal QR (si chiede solo il nome)
const ico=(n,a='')=>`<img class="ico" src="img/icone/${n}.webp" alt="${a}" width="20" height="20" decoding="async">`; // icone a medaglione (img/icone), al posto delle emoji
const io=()=>S?.gioc?.[cid];
const sonoHost=()=>S?.host===cid;
const nomi=()=>Object.entries(S?.gioc||{}).filter(([,g])=>g?.nome).sort((a,b)=>(a[1].pos??a[1].t)-(b[1].pos??b[1].t)).map(([id,g])=>({id,nome:g.nome,pos:g.pos??g.t,noTel:!!g.noTel}));
export const attiva=()=>!!codice;
export const info=()=>S&&codice?{codice,host:sonoHost(),suoni:S.suoni!==false,proposte:Object.entries(S.proposte||{}).filter(([,x])=>x?.n).sort((a,b)=>a[1].t-b[1].t),narr:S.narr===cid,giocatori:nomi(),narratore:S.narr,p:S.p?{...S.p,posti:lista(S.p.posti)}:null}:null;

export function init(hooks){H=hooks;document.addEventListener('change',ev=>{if(ev.target.id==='ssuoni'&&net&&sonoHost())net.set('suoni',ev.target.checked?null:false)});const c=L('serata');if(c)entra(c,null,true);else disegna();
  addEventListener('hashchange',()=>{const h=location.hash;if(h.startsWith('#serata=')){const c=pulisci(h.slice(8));history.replaceState(null,'','#gioca');H.route();preparaIngresso(c)}});
  if(location.hash.startsWith('#serata=')){const c=pulisci(location.hash.slice(8));history.replaceState(null,'','#gioca');preparaIngresso(c)}}

function preparaIngresso(c){if(codice===c)return disegna();esci(true);daLink=c;disegna();const i=$('#scod');if(i){i.value=c;$('#snom')?.focus()}}

async function entra(c,nome,riprendi=false){
  c=pulisci(c);if(c.length!==6){H.toast('Il codice della serata ha 6 caratteri');return}
  if(!riprendi){const x=await leggi(c);if(x===undefined){H.toast('Non riesco a collegarmi: controlla internet');return}if(!x?.host){H.toast('Serata non trovata: controlla il codice');return}}
  codice=c;W('serata',c);net?.close();
  net=apri(c,(s,st)=>{const prima=S;S=s;stato=st;if(!S&&riprendi&&st.ok){esci(true);return disegna()}/* serata cancellata: non basta che manchi l'host, può essere uscito */reagisci(prima);disegna()});
  if(nome){const x=riprendi?null:await leggi(c),gi=x?.gioc||{},nk=nome.trim().toLowerCase();
    const vecchio=Object.entries(gi).find(([id,g])=>id!==cid&&g?.nome?.trim().toLowerCase()===nk)?.[0];
    if(vecchio){ // stesso nome già al tavolo: è la stessa persona con un altro telefono → prende il suo posto, il ruolo di host/narratore e la carta
      const o=gi[vecchio],up={['gioc/'+cid]:{nome:o.nome,t:Date.now(),pos:o.pos??o.t},['gioc/'+vecchio]:null};
      if(x.host===vecchio)up.host=cid;if(x.narr===vecchio)up.narr=cid;const pi=lista(x.p?.posti).indexOf(vecchio);if(pi>=0)up['p/posti/'+pi]=cid;
      await net.patch('',up);H.toast('Bentornato '+o.nome+': hai ripreso il tuo posto. Se sei un’altra persona con lo stesso nome, esci e rientra con un nome diverso (es. '+o.nome+' B.)')}
    else if(!gi[cid])await net.patch('gioc/'+cid,{nome,t:Date.now(),pos:Date.now()});
    else await net.patch('gioc/'+cid,{nome})} // ri-entrare con lo stesso telefono tiene il posto
}
async function crea(nome){const c=nuovoCodice();codice=c;W('serata',c);W('mioNome',nome);
  try{localStorage.setItem('nl2_serataDa',JSON.stringify(Date.now()))}catch(e){}
  net?.close();net=apri(c,(s,st)=>{const prima=S;S=s;stato=st;reagisci(prima);disegna()});
  const t=Date.now();await net.set('',{host:cid,t,gioc:{[cid]:{nome,t,pos:t}},p:{k:0,stato:'lobby'}})}
async function lascia(){const n=net;if(!n||!S)return;/* tengo la connessione anche se nel frattempo si esce */const altri=nomi().filter(x=>x.id!==cid);
  if(sonoHost()&&altri.length)await n.set('host',null); // l'host se ne va: chiunque al tavolo può prenderne il posto (non sappiamo chi ha il telefono)
  if(S.narr===cid)await n.set('narr',null);await n.set('gioc/'+cid,null)}
function esci(silenzioso){daLink=null;net?.close();net=null;S=null;codice=null;W('serata',null);H.setLock(false);if(!silenzioso)disegna()}

/* quando cambia lo stato condiviso: unisci i referti, prepara la carta o la partita del narratore */
function reagisci(prima){if(!S)return;if(scrittoA&&typeof S.p?.notte?.t==='number'&&Math.abs(S.p.notte.t-scrittoA)<30000){offOra=S.p.notte.t-scrittoA;scrittoA=0}
  if(S.t&&L('serataDa')!==S.t)W('serataDa',S.t); // la classifica "Stasera" parte dall'inizio di questa serata, non da serate precedenti
  if(S.referti)H.SER.unisci(Object.values(S.referti));
  const p=S.p||{},seat=lista(p.posti).indexOf(cid)+1,chiave=[p.k,p.stato,seat,S.narr===cid].join('|');if(chiave===ultimoP)return;ultimoP=chiave; // si riapplica anche se cambia il mio posto (telefono cambiato) o il narratore
  if((p.stato==='formazione'||p.stato==='gioco')&&p.codice){
    if(seat){H.setMine(p.codice,seat);H.setLock(p.stato==='formazione');if(p.stato==='formazione')H.vaiAlTavolo()} // chi faceva il narratore prima torna a giocare
    if(S.narr===cid&&p.stato==='formazione')H.avviaNarratore(p.codice,lista(p.posti).map(id=>S.gioc?.[id]?.nome||'?'),{codice,k:p.k,noTel:lista(p.posti).map((id,i)=>S.gioc?.[id]?.noTel?i:-1).filter(i=>i>=0)});
  }else{H.setLock(false);if(p.stato==='lobby'){H.setMine(null);H.annullata?.()}} // al tavolo la carta della partita prima sparisce
  if(p.stato==='gioco'&&seat&&prima?.p?.stato==='formazione'){navigator.vibrate?.(200);H.toast('Ecco la tua carta: guardala senza farla vedere')}
  if(p.stato==='lobby'&&['formazione','gioco'].includes(prima?.p?.stato)&&Date.now()-chiudoIo>8000)H.toast(prima.p.stato==='gioco'?'Partita chiusa: tutti al tavolo':'Avvio annullato: tutti al tavolo'); // chi non ha toccato il tasto capisce perché la carta è sparita
}

/* ---------- azioni dell'host ---------- */
const sposta=(k,d)=>{const g=nomi(),j=k+d;if(j<0||j>=g.length)return;let a=g[k].pos,b=g[j].pos;if(a===b)b=a+d;net.patch('gioc',{[g[k].id+'/pos']:b,[g[j].id+'/pos']:a})};
/* ordine del tavolo a trascinamento: si prende un nome dalla maniglia ⠿ e lo si lascia al suo posto (frecce su/giù da tastiera) */
let trascina=false,daRidisegnare=false;
function riordina(k,j){const g=nomi(),ids=g.map(x=>x.id),[m]=ids.splice(k,1);ids.splice(j,0,m);const base=Math.min(...g.map(x=>x.pos)),up={};
  ids.forEach((id,i)=>{if(g.find(x=>x.id===id).pos!==base+i)up[id+'/pos']=base+i});if(Object.keys(up).length)net.patch('gioc',up)}
function trascinabile(ol,lascia=riordina,locale=false){
  ol.addEventListener('keydown',ev=>{const h=ev.target.closest('[data-drag]');if(!h)return;const k=+h.dataset.drag,j=k+(ev.key==='ArrowUp'?-1:ev.key==='ArrowDown'?1:0);if(j===k)return;ev.preventDefault();if(j>=0&&j<ol.children.length)lascia(k,j)});
  ol.addEventListener('pointerdown',ev=>{const h=ev.target.closest('[data-drag]');if(!h||ev.button>0)return;ev.preventDefault();
    const li=h.closest('li'),items=[...ol.children],k=items.indexOf(li),rects=items.map(x=>x.getBoundingClientRect()),passo=rects.length>1?rects[1].top-rects[0].top:rects[0].height,y0=ev.clientY;
    let j=k;trascina=true;li.classList.add('drag');ol.classList.add('drg');try{h.setPointerCapture(ev.pointerId)}catch(e){}navigator.vibrate?.(15);
    const muovi=e=>{const dy=e.clientY-y0,c=rects[k].top+rects[k].height/2+dy;li.style.transform=`translateY(${dy}px)`;j=k;
      rects.forEach((r,i)=>{const m=r.top+r.height/2;if(i<k&&c<m)j=Math.min(j,i);if(i>k&&c>m)j=Math.max(j,i)});
      items.forEach((x,i)=>{if(i!==k)x.style.transform=k<j&&i>k&&i<=j?`translateY(${-passo}px)`:j<k&&i>=j&&i<k?`translateY(${passo}px)`:''})};
    const fine=e=>{h.removeEventListener('pointermove',muovi);h.removeEventListener('pointerup',fine);h.removeEventListener('pointercancel',fine);trascina=false;ol.classList.remove('drg');
      if(e.type==='pointercancel'||j===k){items.forEach(x=>x.style.transform='');li.classList.remove('drag');if(daRidisegnare)disegna();return}
      if(locale){items.forEach(x=>x.style.transform='');li.classList.remove('drag');lascia(k,j);if(daRidisegnare)disegna();return}
      li.style.transform=`translateY(${rects[j].top-rects[k].top+(j>k?rects[j].height-rects[k].height:0)}px)`;lascia(k,j);setTimeout(()=>{if(!trascina)disegna()},1500)};
    h.addEventListener('pointermove',muovi);h.addEventListener('pointerup',fine);h.addEventListener('pointercancel',fine)})}
/* chi non ha il telefono (o l'ha scarico): l'host lo mette al tavolo a mano, con un id che nessun telefono avrà mai */
let apertoNT=false,apertoCh=false,chiudoIo=0;
async function aggiungiSenza(nome){nome=nome.trim();if(!nome){H.toast('Scrivi il nome');return false}if(nomi().some(x=>x.nome.trim().toLowerCase()===nome.toLowerCase())){H.toast('C’è già qualcuno con questo nome');return false}
  const t=Date.now();await net.patch('gioc/x'+nuovoCodice(),{nome,t,pos:t,noTel:true});return true}
const togli=id=>{net.set('gioc/'+id,null);if(S.narr===id)net.set('narr',null)};
/** dal narratore in partita: suoni della notte accesi o spenti su tutti i telefoni (il server manda silenzio) */
export function suoniTutti(v){if(net)net.set('suoni',v?null:false)}
export function prontoPerRuoli(){const g=nomi();return sonoHost()&&S.narr&&g.length-1>=4}
/** chiamato dalla preparazione del narratore quando l'host preme "Avvia": pubblica la partita */
let avviando=false;
export async function avvia(codicePartita,n){
  if(avviando)return false;if(S?.p?.stato==='formazione'||S?.p?.stato==='gioco'){H.toast('La partita è già avviata');location.hash='#gioca';return false} // un secondo tocco non la rilancia
  avviando=true;try{
  const posti=nomi().map(x=>x.id).filter(id=>id!==S.narr);
  if(posti.length!==n){H.toast(`Al tavolo ci sono ${posti.length} giocatori, ma hai preparato i ruoli per ${n}: porta i giocatori a ${posti.length} oppure aspetta chi manca`);return false}
  const ok=await confermaPosti(posti);if(!ok)return false;
  await net.set('p',{k:(S.p?.k||0)+1,stato:'formazione',codice:codicePartita,posti:ok});net.set('proposte',null);return true}finally{avviando=false}}
/* prima di avviare: l'host controlla che i numeri delle carte seguano il giro del tavolo */
function confermaPosti(posti){return new Promise(res=>{let d=$('#sconf');if(!d){d=document.createElement('div');d.id='sconf';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');document.body.append(d)}
  const ord=posti.slice(),nome=id=>H.esc(S.gioc?.[id]?.nome||'?');
  d.innerHTML=`<div class="scin"><h3>Siete seduti così?</h3><p class="mut sm">In senso orario. Il numero è quello che ognuno vedrà sulla carta, e il voto gira in quest’ordine. Se qualcuno è al posto sbagliato, tieni premuto ⠿ e trascinalo qui.</p><ol class="sgiro tav"></ol><div class="nav2"><button type="button" id="sconfno">Annulla</button><button type="button" class="pri" id="sconfsi">Sì, mostra la formazione</button></div></div>`;d.hidden=false;
  const ol=d.querySelector('.sgiro'),lista_=()=>{ol.innerHTML=ord.map((id,i)=>`<li><button type="button" class="tdrag" data-drag="${i}" aria-label="Sposta ${nome(id)}: trascina, oppure frecce su e giù">⠿</button><b>${i+1}</b> <span class="tn">${nome(id)}${S.gioc?.[id]?.noTel?' '+ico('notel','senza telefono'):''}</span></li>`).join('')};lista_();
  trascinabile(ol,(k,j)=>{const [m]=ord.splice(k,1);ord.splice(j,0,m);lista_()},true);
  const fine=v=>{d.hidden=true;if(v&&ord.some((id,i)=>id!==posti[i]))salvaOrdine(ord);res(v?ord:null)};$('#sconfsi').onclick=()=>fine(true);$('#sconfno').onclick=()=>fine(false)})}
/* l'ordine sistemato nella finestra torna anche nella lobby (il narratore resta dov'era) */
function salvaOrdine(ord){const g=nomi(),base=Math.min(...g.map(x=>x.pos)),q=ord.slice(),full=g.map(x=>x.id===S.narr||!ord.includes(x.id)?x.id:q.shift()),up={};
  full.forEach((id,i)=>{if(g.find(x=>x.id===id).pos!==base+i)up[id+'/pos']=base+i});if(Object.keys(up).length)net.patch('gioc',up)}
/** un giocatore propone all'host la combinazione che ha provato */
export async function proponi(c){await net.set('proposte/'+cid,{...c,nome:io()?.nome||'?',t:Date.now()});H.toast('Proposta mandata all’host')}
/** dal narratore */
export const iniziaNotte=()=>net?.set('p/stato','gioco');
export async function fine(G,referto){if(!net||!S?.p)return;
  await net.set('referti/'+referto.id,referto);
  await net.patch('p',{stato:'fine',esito:{t:G.winner.t,s:G.winner.s||'',chi:G.winner.who.map(i=>G.names[i]),ruoli:G.base.map((r,i)=>({n:G.names[i],r}))}})}
/** dal narratore: inizio (n = numero della notte) e fine (null) della notte, per i suoni su tutti i telefoni */
/** dal narratore, per i suoni della notte (il server del flusso legge p/notte = {n, t, fine}).
 *  inizia: cala la notte · ultimo: si apre l'ultimo ruolo, il bosco sfuma (ma dura almeno 45 s) ·
 *  iniziaUltimo: cala la notte direttamente sull'ultimo ruolo (o si torna alla notte dall'alba) ·
 *  riprendi: si torna indietro dall'ultimo ruolo · alba: la notte è finita (se non stava già sfumando) */
let offOra=0,scrittoA=0;const oraServer=()=>Date.now()+offOra;
export const notte=(n,cosa)=>{if(!net)return;const N=S?.p?.notte,t=typeof N?.t==='number'?N.t:null;
  if(cosa==='inizia'||cosa==='iniziaUltimo'){scrittoA=Date.now();return net.set('p/notte',{n,t:{'.sv':'timestamp'},...(cosa==='iniziaUltimo'?{fine:oraServer()+45000}:{})})} // notte con un solo ruolo: una scrittura sola, così inizio e dissolvenza non si sovrascrivono
  if(cosa==='ultimo')return net.set('p/notte/fine',Math.max(oraServer()+8000,(t??oraServer())+45000)); // sfuma ~8 s dopo l'apertura dell'ultimo ruolo
  if(cosa==='riprendi'){if(typeof N?.fine==='number'&&N.fine>oraServer()+1500)return net.set('p/notte/fine',null);scrittoA=Date.now();return net.set('p/notte',{n,t:{'.sv':'timestamp'}})}
  if(cosa==='alba'&&N&&(typeof N.fine!=='number'||N.fine>oraServer()))return net.set('p/notte/fine',{'.sv':'timestamp'})};
export const allaLobby=()=>(chiudoIo=Date.now(),net?.patch('p',{stato:'lobby',codice:null,posti:null,esito:null,notte:null,buio:null}));
/** per il narratore, prima della notte: quanti telefoni dei giocatori sono accesi (suono.js scrive accesi/<telefono> = {a, via}). Chi è senza telefono non conta */
export const accesi=()=>{if(!S?.p)return null;const A=S.accesi||{},ids=lista(S.p.posti).filter(id=>!S.gioc?.[id]?.noTel);
  const on=id=>{const x=A[id];return !!x&&typeof x.a==='number'&&!(typeof x.via==='number'&&x.via>x.a)};
  return {n:ids.filter(on).length,m:ids.length,spenti:ids.filter(id=>!on(id)).map(id=>S.gioc?.[id]?.nome||'?')}};
export const buio=v=>net?.set('p/buio',v?true:null); // dal narratore: true dal calare della notte al giorno (la schermata notte dei giocatori) // tutti tornano al tavolo da soli, restando nella serata

/* ---------- schermata notte (19/12): di notte il telefono del giocatore resta acceso a faccia in su (suoni e sincronia),
   quindi chi apre gli occhi vedrebbe lo schermo del vicino. Dal calare della notte all'alba lo copre un nero quasi totale, uguale per tutti:
   niente carta, ruolo o fazione; i tocchi non passano. Il narratore non lo vede. Restano sopra la striscia "riattiva i suoni" e la misura del ritardo.
   Uscita d'emergenza (narratore sparito, rete caduta): tenere premuto 3 secondi la luna. Vale solo per quella notte. */
let nnEl=null,nnSalta=null;
const nnChiave=()=>`${codice}|${S?.p?.k}|${S?.p?.notte?.n}`;
function eNotte(){const p=S?.p;return !!p&&p.stato==='gioco'&&p.buio===true&&S.narr!==cid&&lista(p.posti).includes(cid)} // p.buio lo scrive il narratore: p.notte.fine no, perché il bosco sfuma anche a notte in corso
function schermoNotte(){const on=eNotte()&&nnSalta!==nnChiave();
  if(!nnEl){if(!on)return;nnEl=document.createElement('div');nnEl.id='notteNera';nnEl.setAttribute('role','dialog');nnEl.setAttribute('aria-modal','true');nnEl.setAttribute('aria-label','Notte');nnEl.hidden=true;
    nnEl.innerHTML=`<div class="nn-in"><div class="nn-luna" aria-hidden="true"></div><p class="nn-t">Notte</p><p class="nn-s">Occhi chiusi.<br>Lo schermo torna all’alba.</p></div><p class="nn-esci">Per riaccenderlo prima: tieni premuta la luna 3 secondi</p>`;
    document.body.append(nnEl);
    const luna=nnEl.querySelector('.nn-luna');let tt=null;const via=()=>{clearTimeout(tt);luna.classList.remove('preme')};
    luna.addEventListener('pointerdown',e=>{e.preventDefault();luna.classList.add('preme');tt=setTimeout(()=>{via();nnSalta=nnChiave();schermoNotte()},3000)});
    for(const t of ['pointerup','pointercancel','pointerleave'])luna.addEventListener(t,via);
    nnEl.addEventListener('contextmenu',e=>e.preventDefault())}
  if(on===!nnEl.hidden)return;
  if(on){for(const w of document.querySelectorAll('#mine .cw')){w.querySelector('.tc')?.classList.remove('flip');const cv=w.querySelector('.cover');if(cv)cv.hidden=false} // all'alba la carta si ritrova coperta
    nnEl.classList.remove('via');nnEl.hidden=false;document.body.classList.add('notte-nera')} // compare con un'animazione CSS: niente requestAnimationFrame, che a schermo in background non parte
  else{nnEl.classList.add('via');document.body.classList.remove('notte-nera');setTimeout(()=>{if(nnEl.classList.contains('via'))nnEl.hidden=true},700)}}
export const notteNera=()=>!!nnEl&&!nnEl.hidden;

/* ---------- disegno ---------- */
function disegna(){if(trascina){daRidisegnare=true;return}daRidisegnare=false;H.aggiorna?.();try{SUONO.aggiorna({codice:S?codice:null,cid,S,set:(p,v)=>net?.set(p,v),toast:H.toast,narr:S?.narr===cid,suoni:S?.suoni!==false,inGioco:['formazione','gioco'].includes(S?.p?.stato)})}catch(e){console.error('suono:',e)}try{schermoNotte()}catch(e){console.error('notte:',e)}const el=$('#sala');if(!el)return;const man=$('#manuale');
  if(!codice){H.setLock(false);if(man)man.hidden=false;
    const n=L('mioNome')||'';
    if(daLink&&man)man.hidden=true; // dal link: niente "codice partita" sotto, per non confondere
    el.innerHTML=daLink?`<div class="box"><h2>Entra nella serata</h2>
      <p class="mut" style="margin-top:0">Ti hanno invitato alla serata <b class="scod-in">${H.esc(daLink)}</b>. Scrivi il tuo nome: resti dentro tutta la sera, partita dopo partita.</p>
      <input id="scod" type="hidden" value="${H.esc(daLink)}">
      <label for="snom">Il tuo nome</label><input id="snom" type="text" autocomplete="off" maxlength="16" value="${H.esc(n)}" placeholder="come ti chiamano gli altri">
      <button type="button" class="pri" id="sentra" style="width:100%;margin-top:12px">Entra nella serata</button>
      <p style="text-align:center;margin:14px 0 0"><button type="button" class="lnk" id="saltro">Ho un altro codice</button></p></div>`
    :`<div class="box"><h2>Entra nella serata</h2>
      <p class="mut" style="margin-top:0">Una serata dura tutta la sera: entri una volta con il tuo nome e restate insieme partita dopo partita.</p>
      <label for="scod">Codice della serata</label><input id="scod" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="7" placeholder="es. K7PX2M">
      <label for="snom">Il tuo nome</label><input id="snom" type="text" autocomplete="off" maxlength="16" value="${H.esc(n)}" placeholder="come ti chiamano gli altri">
      <button type="button" class="pri" id="sentra" style="width:100%;margin-top:12px">Entra</button>
      <p class="mut sm" style="margin:14px 0 6px">Sei tu a organizzare?</p>
      <button type="button" id="screa" style="width:100%">Crea una serata nuova</button>
      ${online()?'':'<p class="cap">Modalità prova: senza server la serata funziona solo tra schede di questo browser.</p>'}</div>`;
    $('#sentra').onclick=()=>{const nome=$('#snom').value.trim();if(!nome)return H.toast('Scrivi il tuo nome');W('mioNome',nome);entra($('#scod').value,nome)};
    if($('#screa'))$('#screa').onclick=()=>{const nome=$('#snom').value.trim();if(!nome)return H.toast('Scrivi prima il tuo nome');crea(nome)};
    if($('#saltro'))$('#saltro').onclick=()=>{daLink=null;disegna();$('#scod')?.focus()};
    return}
  if(man)man.hidden=true;
  if(!S){el.innerHTML=`<div class="box"><h2>Serata ${codice}</h2><p class="mut">${stato.ok?'Serata non trovata.':'Mi collego…'}</p><button type="button" id="sesci">Esci</button></div>`;$('#sesci').onclick=()=>esci();return}
  if(!io()){el.innerHTML=`<div class="box"><h2>Serata ${codice}</h2><p class="mut">Non sei più al tavolo: l’host ti ha tolto, oppure qualcuno è entrato con il tuo nome da un altro telefono.</p><button type="button" class="pri" id="srientra">Rientra</button> <button type="button" id="sesci">Esci</button></div>`;
    $('#srientra').onclick=()=>entra(codice,L('mioNome')||'Giocatore');$('#sesci').onclick=()=>esci();return}
  const p=S.p||{stato:'lobby'},g=nomi(),host=sonoHost(),seat=lista(p.posti).indexOf(cid)+1,narr=S.narr===cid;
  const conn=(!stato.ok&&!stato.finta?'<p class="cap">Connessione persa: riprovo…</p>':'')+(!S.gioc?.[S.host]?'<p class="cap">L’host ha lasciato la serata. <button type="button" class="chip" id="sprendi">Diventa host tu</button></p>':'');
  const testa=`<div class="sh"><div><span class="mut sm">Serata</span><div class="scod">${codice}</div></div><button type="button" id="sinv">Invita</button></div>${conn}`;
  let corpo='';
  if(p.stato==='lobby'||!p.stato){
    const nn=S.narr&&S.gioc[S.narr]?S.gioc[S.narr].nome:null;
    const props=Object.entries(S.proposte||{}).filter(([,x])=>x?.n).sort((a,b)=>a[1].t-b[1].t);
    const nums=(()=>{let num=0;return g.map(x=>x.id===S.narr?0:++num)})(),mioNum=nums[g.findIndex(x=>x.id===cid)],hn=S.gioc?.[S.host]?.nome;
    const altriHost=g.filter(x=>x.id!==cid&&!x.noTel);const dopo=!!Object.keys(S.referti||{}).length; // dopo la prima partita: testo corto, si sa già come funziona
    corpo=(H.tappe?.(0)||'')+(host?'':`<p class="cap ordine">${dopo?(narr?`<b>Prossima partita: fai tu il narratore.</b> Quando ${hn?H.esc(hn):'l’host'} la avvia, qui si apre la tua schermata.`:`<b>Prossima partita.</b> ${mioNum?`Sei il numero <b>${mioNum}</b>. `:''}${hn?H.esc(hn):'L’host'} sceglie i ruoli: poi vedrai le carte in gioco e la tua.`):narr?`<b>Ci sei, ${H.esc(io().nome)}: fai tu il narratore.</b> Quando ${hn?H.esc(hn):'l’host'} avvia la partita, sul tuo telefono si apre la schermata del narratore.`:`<b>Ci sei, ${H.esc(io().nome)}!</b> ${mioNum?`Per ora sei il numero <b>${mioNum}</b>. `:''}${hn?H.esc(hn)+' ('+ico('host','host')+', chi organizza)':'L’host'} mette i nomi come siete seduti e sceglie i ruoli. Poi sul tuo telefono vedrai le carte in gioco e, subito dopo, la tua.`}</p>`)+`<h3 class="gh">Al tavolo (${g.length})</h3>
      ${host?`<p class="cap ordine"><b>I numeri delle carte seguono quest’ordine.</b> Metti i nomi come siete seduti, in senso orario: tieni premuto ${'<span class="tdrag-i" aria-hidden="true">⠿</span>'} e trascina. Poi tocca <b>narra</b> accanto a chi fa il narratore.</p>`:''}
      <ol class="tav${host?' ed':''}">${nums.map((nn,k)=>[g[k],k,nn]).map(([x,k,nn])=>`<li class="${x.id===S.narr?'nr':''}${x.id===cid?' me':''}" data-k="${k}">${host?`<button type="button" class="tdrag" data-drag="${k}" aria-label="Sposta ${H.esc(x.nome)}: trascina, oppure frecce su e giù">⠿</button>`:''}<span class="tnum">${nn||'—'}</span><span class="tn">${H.esc(x.nome)}${x.noTel?' '+ico('notel','senza telefono'):''}${x.id===cid?' <i>(tu)</i>':''}${x.id===S.host?' '+ico('host','host'):''}</span>${x.id===S.narr&&!host?'<span class="tg">narratore</span>':''}
        ${host?`<span class="tb">${x.noTel?'':`<button type="button" class="bnarr" data-narr="${x.id}" aria-label="Narratore" aria-pressed="${x.id===S.narr}">${ico('narratore')}<span>${x.id===S.narr?'narratore':'narra'}</span></button>`}${x.id!==cid?`<button type="button" data-via="${x.id}" aria-label="Togli ${H.esc(x.nome)}">✕</button>`:''}</span>`:''}</li>`).join('')}</ol>
      ${host?`<details class="more" id="sntd"${apertoNT?' open':''}><summary class="mut sm">Qualcuno non ha il telefono, o è scarico?</summary><p class="mut sm" style="margin:6px 0">Aggiungilo qui con il nome: la sua carta la vedrà sul telefono del narratore, che glielo passa prima della notte. Se poi entra con il suo telefono e lo stesso nome, prende questo posto.</p><div class="row"><input id="snt" type="text" maxlength="16" autocomplete="off" placeholder="nome"><button type="button" id="sntok" style="flex:0 0 auto">Aggiungi ${ico('notel','senza telefono')}</button></div></details>
      ${altriHost.length?`<details class="more"><summary class="mut sm">Passare il ruolo di host a qualcun altro?</summary><p class="mut sm" style="margin:6px 0">L’host sistema il tavolo e avvia le partite. Tocca un nome due volte.</p><div class="hostp">${altriHost.map(x=>`<button type="button" class="chip" data-host="${x.id}">${ico('host')} ${H.esc(x.nome)}</button>`).join('')}</div></details>`:''}
      <button type="button" class="pri" id="sruoli" style="width:100%;margin-top:14px" ${prontoPerRuoli()?'':'disabled'}>${!S.narr?'Scegli prima il narratore':g.length-1<4?'Servono almeno 5 persone (4 giocatori + narratore)':`Scegli i ruoli · ${g.length-1} giocatori`}</button>`
        :''}
      ${props.length?`<h3 class="gh">Proposte</h3><ul class="prop">${props.map(([id,x])=>`<li><div><b>${H.esc(x.nome)}</b> propone: ${H.titolo(x.l,x.sp)}<div class="mut sm">${x.n} giocatori${x.vill!=null?` · villaggio ${x.vill}%`:''}${x.n!==g.length-1?' · <b>numero diverso dal tavolo</b>':''}</div></div>${host?`<button type="button" data-usa="${id}">Usa</button>`:id===cid?`<button type="button" data-ritira="${id}">Ritira</button>`:''}</li>`).join('')}</ul>`:''}
      ${!host?`<button type="button" id="sprova" style="width:100%;margin-top:8px">Prova le combinazioni e proponi</button>`:''}`;
    if(host)corpo+=`<label class="ck" style="margin-top:10px"><input type="checkbox" id="ssuoni" ${S.suoni!==false?'checked':''}> ${ico('ululato')} Suoni della notte sui telefoni dei giocatori</label><p class="mut sm" style="margin:2px 0 0">Si attivano quando ognuno scopre la carta. Il telefono resta acceso sul tavolo: di notte lo schermo diventa nero.</p>`;
  }else if(p.stato==='formazione'||p.stato==='gioco'){
    if(narr)corpo=(H.tappe?.(p.stato==='formazione'?2:p.notte?4:3)||'')+`<p class="cap">Sei il narratore di questa partita.</p><button type="button" class="pri" id="snarr" style="width:100%">Apri la schermata del narratore</button>`;
    else if(seat)corpo=p.stato==='formazione'?`${H.tappe?.(2)||''}<p class="cap"><b>Ecco la formazione.</b> Guardatela insieme: la tua carta arriva quando il narratore preme “Dai le carte”.</p>`:`${H.tappe?.(p.notte?4:3)||''}<p class="cap">Partita in corso: sei il numero <b>${seat}</b>.</p>`;
    else if(!narr)corpo=`<p class="cap">Partita in corso: sei arrivato dopo, entri dalla prossima.</p>`;
    const chiudi=`<button type="button" id="sannulla" style="width:100%;margin-top:8px">${p.stato==='formazione'?'Annulla l’avvio e torna al tavolo':'Chiudi la partita: tutti al tavolo'}</button>`;
    if(narr||(host&&p.stato==='formazione'))corpo+=chiudi;
    else if(host)corpo+=`<details class="more" id="schd"${apertoCh?' open':''}><summary class="mut sm">Il narratore non può andare avanti?</summary><p class="mut sm" style="margin:6px 0">Se il narratore se n’è andato o ha il telefono spento, puoi chiudere la partita: finisce senza vincitori e tutti tornano al tavolo.</p>${chiudi}</details>`; // l'host che gioca non ha un tasto di chiusura in vista: lo trova solo se serve
  }else if(p.stato==='fine'){const e=p.esito||{};
    corpo=`<div class="box win" style="margin:0"><h3>${H.esc(e.t||'Fine partita')}</h3>${e.chi?.length?`<p class="mut">Vincono: ${e.chi.map(H.esc).join(', ')}</p>`:''}
      ${e.ruoli?`<details><summary class="mut sm">Chi era chi</summary><ul class="chi">${e.ruoli.map(x=>`<li>${H.esc(x.n)}: <b>${H.esc(H.nomeRuolo(x.r))}</b></li>`).join('')}</ul></details>`:''}</div>
      ${host?'<button type="button" class="pri" id="srigioca" style="width:100%;margin-top:12px">Rigioca con gli stessi ruoli</button><button type="button" id="slobby" style="width:100%;margin-top:8px">Torna al tavolo</button>':'<p class="cap">L’host vi riporta al tavolo per la prossima partita.</p>'}`;
  }
  el.innerHTML=`<div class="box">${testa}${classCima()}<div id="sclbox"></div>${corpo}
    <div class="nav2" style="margin-top:12px"><button type="button" id="sesci">Esci</button></div></div>`;
  const on=(s,f)=>{const b=$(s);if(b)b.onclick=f};
  on('#sinv',()=>{const u=linkSerata(codice);if(navigator.share)navigator.share({title:'NONè Lupus',text:'Entra nella serata '+codice,url:u}).catch(()=>{});else navigator.clipboard?.writeText(u).then(()=>H.toast('Link copiato'))});
  on('#sesci',e=>{const b=e.currentTarget;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sicuro? Tocca ancora';return}lascia().finally(()=>esci())});
  on('#sprendi',()=>net.set('host',cid));
  for(const b of el.querySelectorAll('[data-host]'))b.onclick=()=>{if(!b.dataset.sure){b.dataset.sure=1;b.classList.add('sure');b.textContent='Passa l’host a '+(S.gioc?.[b.dataset.host]?.nome||'lui')+'?';return}net.set('host',b.dataset.host)};
  on('#sruoli',()=>H.preparaRuoli(g.length-1));
  on('#sntok',()=>{aggiungiSenza($('#snt').value).then(ok=>{if(ok&&$('#snt'))$('#snt').value=''})});
  {const d=$('#sntd');if(d)d.ontoggle=()=>{apertoNT=d.open}}
  {const d=$('#schd');if(d)d.ontoggle=()=>{apertoCh=d.open}}
  on('#sprova',()=>H.preparaRuoli(g.length-1,true));
  for(const b of el.querySelectorAll('[data-usa]'))b.onclick=()=>{const x=S.proposte?.[b.dataset.usa];if(x)H.usaProposta({...x,n:g.length-1})};
  for(const b of el.querySelectorAll('[data-ritira]'))b.onclick=()=>net.set('proposte/'+b.dataset.ritira,null);
  on('#snarr',()=>{location.hash='#master'});
  on('#slobby',()=>allaLobby());
  on('#srigioca',()=>H.rigioca?.());
  on('#sannulla',e=>{const b=e.currentTarget;if(!b.dataset.sure){b.dataset.sure=1;b.textContent=S.p?.stato==='gioco'?'Finisce per tutti: tocca ancora':'Sicuro? Tocca ancora';return}apertoCh=false;allaLobby()});
  on('#sclass',e=>{mostraClass=!mostraClass;e.currentTarget.textContent=mostraClass?'Chiudi':'Dettagli';disegnaClass()});
  const tav=el.querySelector('.tav.ed');if(tav)trascinabile(tav);
  for(const b of el.querySelectorAll('[data-narr]'))b.onclick=()=>{const id=b.dataset.narr,togli=S.narr===id; // cambiare o togliere il narratore chiede un secondo tocco: un tocco sbagliato non lo sposta
    if(S.narr&&!b.dataset.sure){b.dataset.sure=1;b.classList.add('sure');b.innerHTML=`<span>${togli?'Togli narratore?':'Narra lui?'}</span>`;return}net.set('narr',togli?null:id)};
  for(const b of el.querySelectorAll('[data-via]'))b.onclick=()=>{if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Togli?';return}togli(b.dataset.via)};
  disegnaClass();
  if(!$('#sqr')&&p.stato!=='gioco')mostraQR(el);
}
/* classifica sempre nello stesso posto (20/12): in cima alla Serata, per tutti, i primi quattro e la propria riga; "Dettagli" apre quella completa */
function classCima(){let C;try{C=H.VAL.stasera().righe}catch(e){return ''}if(!C?.length)return `<div class="ccima"><div class="ccapo"><h3>Classifica</h3><button type="button" class="lnk" id="sclass">${mostraClass?'Chiudi':'Apri'}</button></div><p class="mut sm">Si riempie da sola a fine partita.</p></div>`;const me=(io()?.nome||'').trim().toLowerCase(),k=C.findIndex(t=>(t.nome||'').trim().toLowerCase()===me);
  const vedi=C.map((t,i)=>[t,i]).filter(([,i])=>i<4||i===k),f=x=>(x>0?'+':x<0?'−':'')+Math.abs(x).toFixed(1).replace('.',',');
  return `<div class="ccima"><div class="ccapo"><h3>Classifica</h3><button type="button" class="lnk" id="sclass">${mostraClass?'Chiudi':'Dettagli'}</button></div><ol>${vedi.map(([t,i])=>`<li class="${i===k?'tu':''}"><span class="cp">${i+1}</span><b>${H.esc(t.nome)}${i===k?' <small>tu</small>':''}</b><span class="cv">${f(t.punti)}</span></li>`).join('')}</ol>${C.length>vedi.length?`<p class="mut sm">Dopo ${H.VAL.stasera().partite.length} ${H.VAL.stasera().partite.length===1?'partita':'partite'} · altri ${C.length-vedi.length} sotto</p>`:''}</div>`}
function disegnaClass(){const box=$('#sclbox');if(!box)return;if(!mostraClass){box.innerHTML='';return}box.innerHTML=H.VAL.html();H.VAL.attach(box)}
async function mostraQR(el){if(!sonoHost()||(S.p?.stato&&S.p.stato!=='lobby'))return;const d=document.createElement('div');d.className='qrb';d.id='sqr';
  d.innerHTML='<div id="sqrc"></div><p class="mut sm">Inquadratelo con la fotocamera per entrare nella serata, oppure detta il codice.</p>';el.querySelector('.box').insertBefore(d,el.querySelector('.box').children[1]);
  try{await H.loadQR();const q=qrcode(0,'M');q.addData(linkSerata(codice));q.make();$('#sqrc').innerHTML=q.createSvgTag({cellSize:5,margin:2,scalable:true})}catch(e){d.remove()}}
