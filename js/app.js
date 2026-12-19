// Interfaccia di NONè Lupus: card del giocatore, preparazione, narratore guidato, regole.
import {R,RB,SP,FZ,DET,WIN,LUM,ART,TC} from './ruoli.js?v=119';
import {AZ,newState,steps,answer,dawn,winCheck,suggest,aliveHolders,holders,team,isBlocked,callOrder,TIERS,tierOf,PRESETS,presetFor,presetWolves,balance,balanceLabel,advice,simulate,tweaks,rolesOf} from './motore.js?v=119';
import * as SER from './serata.js?v=119';
import * as SUONO from './suono.js?v=119';
import * as VAL from './valutazione.js?v=119';
import * as SALA from './sala.js?v=119'; // la serata: lobby condivisa, posti, narratore, avvio (js/rete.js) // schermata Classifica: Stasera e Di sempre (regolamento/STATISTICA.md §5) // referto, storico e classifica della serata (regolamento/STATISTICA.md)

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st={get(k,d){try{return JSON.parse(localStorage.getItem('nl2_'+k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem('nl2_'+k,JSON.stringify(v))}catch(e){}}};
addEventListener('error',ev=>{const t=ev.target;if(t.tagName==='IMG'&&t.dataset.em!=null){const s=document.createElement('span');s.setAttribute('aria-hidden','true');s.textContent=t.dataset.em;t.replaceWith(s)}},true);

/* ---------- codice partita: giocatori, lupi, seme, speciali, controllo ---------- */
const B36='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const sum=s=>B36[[...s].reduce((a,c,i)=>a+(B36.indexOf(c)+1)*(i+3),0)%36];
function enc(n,l,seed,sp){const b=B36[n]+B36[l]+seed.toString(36).toUpperCase().padStart(3,'0')+sp.map(i=>B36[i]).sort().join('');return b+sum(b)}
const clean=c=>String(c).toUpperCase().replace(/[^0-9A-Z]/g,'');
export function dec(code){const c=clean(code);if(c.length<6)return null;const b=c.slice(0,-1);if(sum(b)!==c.slice(-1))return null;
  const n=B36.indexOf(b[0]),l=B36.indexOf(b[1]),seed=parseInt(b.slice(2,5),36),sp=[...b.slice(5)].map(x=>B36.indexOf(x));
  if(n<3||l<0||l+sp.length>n||sp.some(i=>!SP[i]))return null;return{n,l,seed,sp}}
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function deck(g){const d=[...Array(g.l).fill(R[0]),...g.sp.map(i=>SP[i])];while(d.length<g.n)d.push(R[1]);const r=rng(g.seed*7919+g.n*131+g.l);for(let i=d.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[d[i],d[j]]=[d[j],d[i]]}return d}
const fmt=c=>clean(c).match(/.{1,4}/g).join('-');

/* ---------- card ---------- */
/* immagini: size 'm' = miniatura 200×300 (img/m), 'hi' = da caricare subito (la propria carta) */
// versione delle immagini cambiate dopo la pubblicazione, per non vedere quelle vecchie in cache
const IMGV={criceto:3,mitomane:3,playlover:3,cavaliere:3,cangiante:2,rosicone:2,illusionista:2,indemoniato:2,villico:2,ludopatico:2,boia:4,investigatore:2};
const ico=(n,a='')=>`<img class="ico" src="img/icone/${n}.webp" alt="${a}" width="20" height="20" decoding="async">`; // icone a medaglione (img/icone), al posto delle emoji
export function art(r,size){if(!ART[r.id])return `<span aria-hidden="true">${r.e}</span>`;
  const iv=IMGV[r.id]?`?i=${IMGV[r.id]}`:'',src=(size==='m'?`img/m/${r.id}.jpg`:ART[r.id])+iv,load=size==='hi'?'loading="eager" fetchpriority="high"':'loading="lazy"';
  return `<img src="${src}" alt="" ${load} decoding="async" data-em="${r.e}"${LUM[r.id]?` style="filter:brightness(${LUM[r.id]})"`:''}>`}
export function face(role,seat,extra='',inner='',size){const t=DET[role.id]||{b:role.d,cosa:role.d,vinci:'',att:''},f=FZ[role.f][0],c=TC[role.f];
  const tag=`<p class="fz" style="color:${c}">${f} · ${role.w==='—'?'Non agisce di notte':role.w}</p>`;
  return `<div class="tc"><i class="pow" aria-hidden="true"></i><div class="in"><div class="sd fr"><div class="art">${art(role,size)}${seat?`<span class="seat">${seat}</span>`:''}</div><h3 style="--tc:${c}">${role.n}</h3><div class="tx">${tag}<p class="ds">${t.b}</p>${extra?`<p class="mt">${extra}</p>`:''}</div></div>
  <div class="sd bk"><h4 style="color:${c}">${role.n}</h4>${tag}<div class="dt"><h5>Cosa fai</h5><p>${t.cosa}</p><h5>Come vinci</h5><p>${t.vinci||WIN[role.f]||''}</p>${t.att?`<h5>Attenzione</h5><p>${t.att}</p>`:''}${extra?`<h5 class="cmp">I tuoi compagni</h5><p class="cmp">${extra}</p>`:''}</div></div></div>${inner}</div>`}
export const cw=(inner,btns='')=>`<div class="cw">${inner}<div class="tcb"><button type="button" data-flip>↻ Gira la carta</button>${btns}</div></div>`;
/* altoparlante: stessa forma dell'occhio. Giocatore = solo il suo telefono (sulla carta, accanto all'occhio); narratore = tutti i telefoni (in alto, accanto a Esci) */
const ALTOP='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="cs" d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="on" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="sl" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
function tastiSuono(){for(const b of document.querySelectorAll('[data-sono]')){const m=SUONO.eMuto();b.hidden=!SUONO.tastoVisibile();b.setAttribute('aria-pressed',m);b.setAttribute('aria-label',m?'Riaccendi i suoni della notte su questo telefono':'Spegni i suoni della notte su questo telefono')}
  const i=SALA.info();for(const b of document.querySelectorAll('[data-sonotutti]')){const off=!i?.suoni;b.hidden=!i;b.setAttribute('aria-pressed',off);b.setAttribute('aria-label',off?'Riaccendi i suoni della notte su tutti i telefoni':'Spegni i suoni della notte su tutti i telefoni')}}
export function playerCard(role,seat,mates=[]){
  const sl=SALA.info(),nomeDi=n=>{const id=sl?.p?.posti?.[n-1],g=sl?.giocatori?.find(x=>x.id===id);return g?`${esc(g.nome)} (${n})`:`n. ${n}`}; // nella serata: i nomi dei compagni, non solo il posto
  const ex=mates.length?`${role.id==='lupo'?'Altri Lupi':'Altri Massoni'}: ${mates.map(nomeDi).join(', ')}`:'';
  const eye=`<button type="button" class="eye" data-eye aria-pressed="${!!st.get('priv',false)}" aria-label="Nascondi nome e immagine"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="sl" d="M4 4l16 16"/></svg></button>`;
  const sono=`<button type="button" class="eye sono" data-sono hidden>${ALTOP}</button>`;
  return cw(face(role,seat,ex,eye+sono+`<button class="cover" type="button"><span class="lg">NONè Lupus</span>Giocatore ${seat}<small>Tocca per scoprire la carta</small></button>`,'hi'),'<button type="button" data-hide>Copri</button>').replace('<div class="tc">',`<div class="tc${st.get('priv',false)?' priv':''}">`)+`<p class="mut" style="text-align:center">Gira la carta per leggere come funziona il tuo ruolo. Poi coprila${SALA.info()?.suoni&&SALA.info()?.p?.stato==='gioco'?' e lascia il telefono acceso sul tavolo: di notte lo schermo diventa nero':' e metti giù il telefono'}.</p>`;
}
/* --- schermata del giocatore: ruoli in partita (pre-partita) e la tua carta --- */
const TCL={l:'#ff9a94',v:'#9cc0f0',s:'#d2b0f5',x:'#e7c66a'}; // colori squadra leggibili su fondo notte
export const mini=id=>`<i class="mini" aria-hidden="true">${art(RB[id],'m')}</i>`;
let mineTab='ruoli',mineLock=false; // mineLock: formazione mostrata a tutti, la carta arriva quando il narratore fa calare la notte
/* la carta si scopre: rotazione di taglio + scoppio da fumetto + riflesso. Identica per ogni ruolo, così non tradisce la squadra */
async function reveal(tc,cv){try{await tc.querySelector('.fr img')?.decode()}catch(e){}
  cv.hidden=true;tc.classList.remove('flip','rv');void tc.offsetWidth;tc.classList.add('rv');setTimeout(()=>tc.classList.remove('rv'),1300)}
function showMine(code,seat){const g=dec(code);const e=$('#jerr');e.textContent='';
  if(!g){e.textContent='Codice non valido: ricontrollalo con il narratore.';return}
  if(!(seat>=1&&seat<=g.n)){e.textContent=`In questa partita i numeri vanno da 1 a ${g.n}.`;return}
  st.set('mine',{code:clean(code),seat});renderMine();$('#mine').scrollIntoView({behavior:'smooth',block:'start'})}
function renderMine(){const m=st.get('mine',null),g=m&&dec(m.code);if(!g)return;
  const d=deck(g),role=d[m.seat-1],cnt={};for(const r of d)cnt[r.id]=(cnt[r.id]||0)+1;
  const grp=[['l','Con i Lupi'],['v','Villaggio'],['s','Solitari e variabili']].map(([k,t])=>[k,t,Object.keys(cnt).filter(id=>k==='s'?RB[id].f==='s'||RB[id].f==='x':RB[id].f===k)]).filter(x=>x[2].length);
  const tot=k=>Object.entries(cnt).filter(([id])=>k==='s'?RB[id].f==='s'||RB[id].f==='x':RB[id].f===k).reduce((a,[,c])=>a+c,0);
  const mates=role.id==='lupo'||role.id==='massoni'?d.map((r,i)=>r.id===role.id&&i+1!==m.seat?i+1:0).filter(Boolean):[];
  if(!document.querySelector('link[data-mycard]')){const l=document.createElement('link');l.rel='preload';l.as='image';l.href=ART[role.id];l.fetchPriority='high';l.dataset.mycard=1;document.head.append(l)}
  const lab=k=>{const n=tot(k);return k==='l'?`${n} con i Lupi`:k==='v'?`${n} nel Villaggio`:`${n} ${n===1?'solitario':'solitari'}`};
  sheetList=grp.flatMap(x=>x[2]);
  if(mineLock)mineTab='ruoli';
  $('#mine').innerHTML=(mineLock?'':`<div class="seg" role="tablist"><button type="button" role="tab" data-tab="ruoli" aria-selected="${mineTab==='ruoli'}">Ruoli in partita</button><button type="button" role="tab" data-tab="mia" aria-selected="${mineTab==='mia'}">La tua carta</button></div>`)+
  (mineTab==='ruoli'?`<div class="pg"><p class="lead">${g.n} giocatori: ${grp.map(([k])=>`<b style="color:${TCL[k]}">${lab(k)}</b>`).join(' · ')}.</p>
    <p class="mut sm">Tocca una carta per leggerla bene. Chi ce l’ha lo scoprirete giocando.</p>
    ${grp.map(([k,t,ids])=>`<h3 class="gh" style="color:${TCL[k]}">${t}</h3><div class="g3">${ids.map(id=>{const r=RB[id];return `<button type="button" class="mc" data-sheet="${id}"><span class="im">${art(r,'m')}</span><span class="nm" style="background:${TC[r.f]}">${r.n}</span>${cnt[id]>1?`<span class="cnt">×${cnt[id]}</span>`:''}</button>`}).join('')}</div>`).join('')}
    ${mineLock?'<p class="cap">La tua carta arriva quando il narratore preme “Dai le carte”.</p>':'<button type="button" class="big1" data-tab="mia">Vai alla tua carta →</button>'}</div>`
  :playerCard(role,m.seat,mates)+`<button type="button" class="big1 ripasso" data-sheet="${sheetList[0]}">Ripassa i ruoli di questa partita</button>`+(document.body.classList.contains('carta-grande')?`<button type="button" class="pri big1" id="cartaVista"${vistaUna?'':' disabled'}>${vistaUna?'Ho visto la mia carta':'Prima scopri la carta'}</button>`:''));tastiSuono()}
/* pre-partita: le tappe, uguali sul telefono del narratore e su quello dei giocatori */
const TAPPE=['Tavolo','Ruoli','Formazione','Carte','Notte'];
export const tappe=k=>`<ol class="tappe" aria-label="A che punto siamo">${TAPPE.map((t,i)=>`<li class="${i<k?'ok':i===k?'on':''}"${i===k?' aria-current="step"':''}>${t}</li>`).join('')}</ol>`;
/* carta aperta a tutto schermo, con frecce per sfogliare */
let sheetList=[];
function openSheet(id,retro=false){let el=$('#sheet');if(!el){el=document.createElement('div');el.id='sheet';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.append(el)}
  const k=sheetList.indexOf(id),prev=sheetList[(k-1+sheetList.length)%sheetList.length],next=sheetList[(k+1)%sheetList.length];
  const n=sheetList.length,carta=cw(face(RB[id],'')).replace('<div class="tc">',`<div class="tc${retro?' flip':''}">`).replace('>↻ Gira la carta<',`>${retro?'↻ Guarda l’immagine':'↻ Come funziona'}<`);
  el.innerHTML=`<div class="shin">${n>1&&k>=0?`<p class="shtop">Ruoli di questa partita · <b>${k+1} di ${n}</b></p>`:''}${carta}<div class="shnav"><button type="button" data-sheet="${prev}" aria-label="Carta precedente">←</button><button type="button" class="pri" data-close>Chiudi</button><button type="button" data-sheet="${next}" aria-label="Carta successiva">→</button></div></div>`;el.hidden=false}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-sheet],[data-close]');if(b){const L=b.closest('[data-list]');if(L)sheetList=L.dataset.list.split(',');if(b.dataset.close!=null){$('#sheet').hidden=true}else openSheet(b.dataset.sheet,!!b.closest('#sheet')&&!!$('#sheet .tc.flip'));return}
  if(ev.target.id==='sheet')ev.target.hidden=true});
addEventListener('keydown',ev=>{const el=$('#sheet');if(el&&!el.hidden&&ev.key==='Escape')el.hidden=true});
/* all'avvio della partita la carta prende tutto lo schermo finché il giocatore non dice di averla vista */
let vistaUna=false; // carta grande: "Ho visto la mia carta" si accende solo dopo averla scoperta almeno una volta
function cartaGrande(on){document.body.classList.toggle('carta-grande',on);if(on){vistaUna=false;scrollTo(0,0)}}
$('#mine').addEventListener('click',ev=>{if(ev.target.closest('#cartaVista')){cartaGrande(false);renderMine();$('#mine').scrollIntoView({block:'start'});return}});
$('#mine').addEventListener('click',ev=>{const b=ev.target.closest('[data-tab]');if(!b)return;mineTab=b.dataset.tab;renderMine();$('#mine').scrollIntoView({block:'start'})});
$('#jf').addEventListener('submit',ev=>{ev.preventDefault();showMine($('#code').value,+$('#seat').value)});
document.addEventListener('click',ev=>{const so=ev.target.closest('[data-sono]');if(so){SUONO.muta(!SUONO.eMuto());tastiSuono();return}
  const tu=ev.target.closest('[data-sonotutti]');if(tu){const on=tu.getAttribute('aria-pressed')==='true';SALA.suoniTutti(on);tu.setAttribute('aria-pressed',!on);return}
  const e=ev.target.closest('[data-eye]');if(e){const on=!st.get('priv',false);st.set('priv',on);e.setAttribute('aria-pressed',on);e.closest('.tc').classList.toggle('priv',on);return}
  const b=ev.target.closest('[data-flip],[data-hide],.cover');if(!b)return;const w=b.closest('.cw');if(!w)return;const tc=w.querySelector('.tc'),cv=w.querySelector('.cover');
  if(b.matches('.cover')){reveal(tc,cv);SUONO.gesto();const cvb=$('#cartaVista');if(cvb&&w.closest('#mine')){vistaUna=true;cvb.disabled=false;cvb.textContent='Ho visto la mia carta'}return} // il tocco sulla carta è anche quello che fa partire i suoni della notte
  if(b.matches('[data-hide]')){tc.classList.remove('flip');if(cv)cv.hidden=false;return}
  if(cv&&!cv.hidden)cv.hidden=true;tc.classList.toggle('flip');if(b.closest('#sheet'))b.textContent=tc.classList.contains('flip')?'↻ Guarda l’immagine':'↻ Come funziona'});

/* ---------- preparazione ---------- */
const ms=st.get('ms',{n:10,l:2,sp:{}});
/* titolo di una formazione = chi sono i cattivi (Lupi + alleati · solitari); sotto, i buoni */
export function formTitle(l,sp){const ids=Object.keys(sp),al=ids.filter(id=>RB[id].f==='l'),so=ids.filter(id=>RB[id].f==='s');
  return `${l} ${l===1?'Lupo':'Lupi'}${al.map(id=>' + '+RB[id].n).join('')}${so.map(id=>' · '+RB[id].n).join('')}`}
/* proposte dei giocatori della serata (solo l'host le vede qui): stessa carta dei preset, si applicano con un tocco */
function cartaProposta([id,x]){const sp=x.sp||{},ids=Object.keys(sp),good=ids.filter(k=>RB[k]&&(RB[k].f==='v'||RB[k].f==='x')),ns=Object.values(sp).reduce((a,b)=>a+b,0);
  return `<button type="button" class="pre prop" data-p="pr:${esc(id)}"><span class="row1"><i class="lvd">Proposta di ${esc(x.nome||'?')}</i><small>${x.l} ${x.l===1?'lupo':'lupi'} + ${ns} speciali</small></span><b>${formTitle(x.l,sp)}</b><span class="faces">${['lupo',...ids].filter(k=>ART[k]).slice(0,7).map(k=>`<img src="${ART[k]}" alt="" loading="lazy">`).join('')}</span><span class="tags">${good.map(k=>`<i class="g">${RB[k].n}${sp[k]>1?' ×'+sp[k]:''}</i>`).join('')}</span><span class="mut">${x.n!==ms.n?`Pensata per ${x.n} giocatori: per ${ms.n} il resto sono villici`:x.vill!=null?`Villaggio ${x.vill}%`:''}</span></button>`}
function drawPresets(){const ok=PRESETS.map((P,i)=>[P,i]).filter(([P])=>ms.n>=P.min&&ms.n<=P.max),sl=SALA.info(),props=sl?.host&&sl.p?.stato!=='gioco'?sl.proposte||[]:[];
  $('#presets').innerHTML=(props.length?`<p class="sez">Proposte dei giocatori</p><div class="rail">${props.map(cartaProposta).join('')}</div><p class="sez">Formazioni pronte</p>`:'')+`<div class="rail">${ok.map(([P,i])=>{const sp=presetFor(P,ms.n),l=presetWolves(P,ms.n),ids=Object.keys(sp),good=ids.filter(id=>RB[id].f==='v'||RB[id].f==='x');
    return `<button type="button" class="pre" data-p="${i}"><span class="row1"><i class="lvd d${P.diff}">${['','Facile','Media','Difficile'][P.diff]}</i><small>${l} lupi + ${Object.values(sp).reduce((a,b)=>a+b,0)} speciali</small></span><b>${formTitle(l,sp)}</b><span class="faces">${['lupo',...ids].slice(0,7).map(id=>`<img src="${ART[id]}" alt="" loading="lazy">`).join('')}</span><span class="tags">${good.map(id=>`<i class="g">${RB[id].n}${sp[id]>1?' ×'+sp[id]:''}</i>`).join('')}</span><span class="mut">${P.d}</span></button>`}).join('')||'<p class="mut">Nessuna partita pronta per questo numero di giocatori.</p>'}</div><div class="alt2"><button type="button" class="chip pri" data-p="s">★ Consigliata per ${ms.n}</button><button type="button" class="chip" data-p="x">Da zero</button></div>`}
$('#presets').addEventListener('click',ev=>{const b=ev.target.closest('[data-p]');if(!b)return;const p=b.dataset.p;
  if(p.startsWith('pr:')){const x=(SALA.info()?.proposte||[]).find(([id])=>id===p.slice(3))?.[1];if(!x)return drawPresets();ms.l=x.l;ms.sp={...(x.sp||{})}}else if(p==='s'){const s=suggest(ms.n);ms.l=s.l;ms.sp={...s.sp}}else if(p==='x')ms.sp={};else{ms.l=presetWolves(PRESETS[+p],ms.n);ms.sp=presetFor(PRESETS[+p],ms.n)}mstep=2;drawM();scrollTo(0,0)});
const cnt=()=>Object.values(ms.sp).reduce((a,b)=>a+b,0);
let ptab='l';
const PT={l:'Con i Lupi',v:'Villaggio',s:'Solitari'},inT=(r,k)=>r.id!=='cangiante'&&(k==='s'?r.f==='s'||r.f==='x':r.f===k);
function drawPick(){const kc=ms.sp.cavaliere||ms.sp.cangiante,k=ptab;
  $('#ptabs').innerHTML=Object.entries(PT).map(([t,n])=>{const c=SP.filter(r=>inT(r,t)&&(r.id==='cavaliere'?kc:ms.sp[r.id])).length;return `<button type="button" role="tab" data-t="${t}" aria-selected="${t===k}">${n}${c?`<b>${c}</b>`:''}</button>`}).join('');
  $('#pick').innerHTML=`<div class="rgrid">${SP.filter(r=>inT(r,k)).map(r=>{const c=r.id==='cavaliere'?kc||0:ms.sp[r.id]||0,id=r.id==='cavaliere'&&ms.sp.cangiante?'cangiante':r.id;return `<button type="button" class="rt" data-r="${r.id}" aria-pressed="${c>0}"><span class="art"><img src="${ART[id]}" alt="" loading="lazy" style="filter:brightness(${LUM[id]||1})"><span class="inf" data-sheet="${id}" aria-label="Cosa fa ${RB[id].n}">i</span><span class="rck">${r.id==='massoni'&&c?'×'+c:'✓'}</span></span><span class="nm">${r.id==='massoni'?'Massoni':RB[id].n}</span></button>`}).join('')}</div>${k==='v'&&kc?`<div class="kmode"><span>Cavaliere:</span><button type="button" class="chip" data-kmode="cavaliere" aria-pressed="${!!ms.sp.cavaliere}">Normale</button><button type="button" class="chip" data-kmode="cangiante" aria-pressed="${!!ms.sp.cangiante}">Cangiante</button><small class="mut">${ms.sp.cangiante?'Può proteggersi da solo, mai la stessa persona due notti di fila.':'Non può proteggere se stesso.'}</small></div>`:''}`}
/* preparazione in 4 passi: giocatori, partita pronta, ruoli, controllo. Barra fissa in basso con il riepilogo */
let mstep=st.get('mstep',0);const MST=['Giocatori','Partita','Ruoli','Controllo'];
function drawSteps(){st.set('mstep',mstep);if(mstep===1)drawPresets(); // le proposte arrivano dalla serata anche dopo il primo disegno
  const s=cnt(),v=ms.n-ms.l-s,ok=v>=0&&ms.l>=1,sm=ok?simOf(ms.n,ms.l,ms.sp):null;
  $('#mst').innerHTML=MST.map((t,i)=>`<li><button type="button" data-s="${i}" class="${i<mstep?'done':''}"${i===mstep?' aria-current="step"':''}><i>${i+1}</i>${t}</button></li>`).join('');
  for(const p of document.querySelectorAll('#setup .pane'))p.classList.toggle('on',+p.dataset.p===mstep);
  $('#msum').innerHTML=`<span><b>${ms.l}</b> lupi · <b>${s}</b> speciali · <b>${Math.max(0,v)}</b> villici</span>${sm?`<span class="mb"><i style="--p:${sm.villaggio}%"></i>villaggio ${sm.villaggio}%</span>`:''}`;
  const sl=SALA.info(),nx=$('#mnext');nx.textContent=mstep<3?`Avanti · ${MST[mstep+1]}`:sl?.host?'Mostra la formazione':sl&&sl.p?.stato!=='gioco'?'Proponi all’host':'Crea partita';nx.disabled=mstep===3&&$('#mk').disabled}
function drawM(){queueMicrotask(()=>{if(location.hash==='#master'&&!G)salaMaster()}); // l'avviso sul numero del tavolo segue i cambi
ms.n=Math.max(4,Math.min(30,ms.n));if(ms.l<1)toast('Serve almeno un Lupo: è l’unico che uccide ogni notte. Il Vampiro gioca con i Lupi ma non uccide.');ms.l=Math.max(1,Math.min(ms.n-1,ms.l));
  $('#nv').textContent=ms.n;$('#lv').textContent=ms.l;const s=cnt(),v=ms.n-ms.l-s;
  $('#sl').textContent=ms.l;$('#ss').textContent=s;$('#sv').textContent=v;
  const rec=suggest(ms.n).l;const lw=rec===1?'1 lupo':`${rec} lupi`;$('#lhint').textContent=ms.l===rec?`Per ${ms.n} giocatori: ${lw}, giusto.`:`Per ${ms.n} giocatori di solito ${lw}.`;
  $('#merr').textContent=v<0?`Troppi ruoli: togline ${-v} o aggiungi giocatori.`:'';$('#mk').disabled=v<0;drawPresets();drawPick();drawAdv();drawSteps();st.set('ms',ms)}
/* stima con il simulatore (tarato sul Cerbero) + ritocchi consigliati */
const simCache=new Map();
function simOf(n,l,sp,runs=600){const k=JSON.stringify([n,l,Object.entries(sp).sort()]);if(!simCache.has(k))simCache.set(k,simulate(rolesOf(n,l,sp),runs));return simCache.get(k)}
const simLabel=s=>s.villaggio<38?['Pende verso i cattivi','l']:s.villaggio>56?['Pende verso il villaggio','v']:['Equilibrata','ok'];
let advT;
function drawAdv(){const A=advice(ms.sp,ms.n,ms.l),hasAl=Object.keys(ms.sp).some(id=>RB[id].f==='l');A.mix=A.mix.filter(m=>!(hasAl&&RB[m.id].f==='l'));const ids=['lupo',...Object.keys(ms.sp)];if(ms.n-ms.l-cnt()>0)ids.push('villico');
  const ok=ms.n-ms.l-cnt()>=0&&ms.l>=1,s=ok?simOf(ms.n,ms.l,ms.sp):null,b=s?simLabel(s):['',''];
  const altri=s?Object.entries(s.altri).filter(([k,v])=>v>0&&k!=='nessuno'):[];
  $('#adv').innerHTML=`<p class="mut sm" style="margin-top:12px">Le carte di questa partita: tocca per leggere cosa fanno.</p><div class="mixl" data-list="${ids.join(',')}">${ids.map(id=>`<button type="button" class="chip" data-sheet="${id}">${mini(id)}${RB[id].n}</button>`).join('')}</div>
  ${s?`<div class="sim"><div class="simb"><span class="v" style="width:${s.villaggio}%">Villaggio ${s.villaggio}%</span><span class="l" style="width:${s.lupi}%">${s.lupi>=12?'Lupi '+s.lupi+'%':''}</span>${altri.map(([k,v])=>`<span class="s" style="width:${v}%">${v>=12?(RB[k]?.n||k)+' '+v+'%':''}</span>`).join('')}</div>
  <p class="sm" style="margin:6px 0 0"><b class="${b[1]}">${b[0]}</b> <span class="mut">· stima su 600 partite simulate con le nostre regole. Partita media: ${s.notti} notti.</span></p></div>
  <div id="tw"><p class="mut sm">Cerco ritocchi…</p></div>`:''}
  ${A.warn.map(w=>`<p class="err" style="min-height:0">${ico('avviso')} ${w}</p>`).join('')}
  ${A.mix.length?`<p class="mut sm" style="margin-top:10px">Sta bene con…</p><div class="mixl">${A.mix.map(m=>`<button type="button" class="chip" data-r="${m.id}">${mini(m.id)}${RB[m.id].n} <span class="mut">— ${m.why}</span></button>`).join('')}</div>`:''}`;
  clearTimeout(advT);if(s&&b[1]==='ok'){$('#tw').innerHTML='<p class="mut sm" style="margin:10px 0 0">Equilibrata: non serve ritoccarla.</p>'}else if(s)advT=setTimeout(()=>{const T=tweaks(ms.n,ms.l,ms.sp,500),el=$('#tw');if(!el)return;
    el.innerHTML=T.best.length?`<p class="mut sm" style="margin:10px 0 4px">Per avvicinarla al 50/50:</p><div class="mixl">${T.best.map((x,k)=>`<button type="button" class="chip" data-tw="${k}">${x.label} <span class="mut">→ villaggio ${x.s.villaggio}%</span></button>`).join('')}</div>`:`<p class="mut sm" style="margin:10px 0 0">Nessun ritocco semplice la migliora: va bene così.</p>`;
    el._tw=T.best},250)}
$('#adv').addEventListener('click',ev=>{const b=ev.target.closest('[data-tw]');if(!b)return;const x=$('#tw')._tw[+b.dataset.tw];ms.l=x.l;ms.sp={...x.sp};drawM()});
$('#adv').addEventListener('click',ev=>{const b=ev.target.closest('[data-r]');if(!b)return;const id=b.dataset.r;ms.sp[id]=id==='massoni'?2:1;drawM()});
$('#setup').addEventListener('click',ev=>{const b=ev.target.closest('[data-st]');if(b){ms[b.dataset.st]+= +b.dataset.d;drawM()}});
$('#pick').addEventListener('click',ev=>{if(ev.target.closest('[data-sheet]'))return;const km=ev.target.closest('[data-kmode]');if(km){delete ms.sp.cavaliere;delete ms.sp.cangiante;ms.sp[km.dataset.kmode]=1;return drawM()}
  const b=ev.target.closest('[data-r]');if(!b)return;const id=b.dataset.r;if(id==='cavaliere'&&ms.sp.cangiante){delete ms.sp.cangiante;return drawM()}const c=ms.sp[id]||0;
  if(id==='massoni')ms.sp[id]=c===0?2:c===2?3:0;else ms.sp[id]=c?0:1;if(!ms.sp[id])delete ms.sp[id];
  if(ms.sp[id]&&(id==='cavaliere'||id==='cangiante'))delete ms.sp[id==='cavaliere'?'cangiante':'cavaliere'];drawM()});
$('#mst').addEventListener('click',ev=>{const b=ev.target.closest('[data-s]');if(!b)return;mstep=+b.dataset.s;drawSteps();scrollTo(0,0)});
$('#ptabs').addEventListener('click',ev=>{const b=ev.target.closest('[data-t]');if(!b)return;ptab=b.dataset.t;drawPick()});
$('#mnext').addEventListener('click',()=>{if(mstep<3){mstep++;drawSteps();scrollTo(0,0)}else $('#mk').click()});
$('#mk').addEventListener('click',()=>{const sp=[];for(const[id,c]of Object.entries(ms.sp)){const i=SP.findIndex(r=>r.id===id);for(let k=0;k<c;k++)sp.push(i)}
  const a=new Uint32Array(1);crypto.getRandomValues(a);const code=enc(ms.n,ms.l,a[0]%46656,sp);
  const sl=SALA.info();if(sl&&!sl.host&&sl.p?.stato!=='gioco'){const sm=simOf(ms.n,ms.l,ms.sp);SALA.proponi({n:ms.n,l:ms.l,sp:{...ms.sp},vill:sm?.villaggio??null});location.hash='#gioca';return}
  if(SALA.info()?.host){SALA.avvia(code,ms.n).then(ok=>{if(ok&&!SALA.info()?.narr)location.hash='#gioca'});return} // il passo del wizard si azzera solo con “Dai le carte” (cala): dalla Formazione si può tornare ai ruoli
  G=newState(deck(dec(code)).map(r=>r.id),st.get('serataNomi',[]));G.code=code;G.phase='lobby';SER.prepara(G.base);save();draw()});

/* ---------- partita guidata ---------- */
let G=st.get('game',null);
/* link e QR per entrare con il codice già inserito */
const joinURL=code=>location.origin+location.pathname+'#entra='+clean(code);
function loadQR(){return window.qrcode?Promise.resolve():new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';sc.onload=res;sc.onerror=rej;document.head.append(sc)})}
async function drawQR(code){const el=$('#qr');if(!el)return;try{await loadQR();const q=qrcode(0,'M');q.addData(joinURL(code));q.make();el.innerHTML=q.createSvgTag({cellSize:6,margin:2,scalable:true})}catch(e){el.innerHTML='<p class="mut sm">QR non disponibile senza internet: usate il codice.</p>'}}
const save=()=>st.set('game',G);
const posN=i=>G?.giro?G.giro.indexOf(i)+1:i+1; // numero al tavolo: dopo che il narratore ha sistemato l'ordine del tavolo, è la posizione nel giro
const nm=i=>G.names[i]?.trim()?`${esc(G.names[i].trim())} (${posN(i)})`:`n. ${posN(i)}`; // il narratore pensa per nomi: nome prima, posto tra parentesi
const alive=()=>G.alive.map((a,i)=>a?i:-1).filter(i=>i>=0);
const S=()=>steps(G);
const cur=()=>S()[G.step];
let timer=null;
const ARTI={mitomane:'la ',prostituta:'la ',strega:'la ',medium:'la ',ape:'l’',indemoniato:'l’',investigatore:'l’',insinuo:'l’',illusionista:'l’',angelo:'l’',appestato:'l’',ammaestratore:'l’',avvochad:'l’',spaccino:'lo '};
const il=id=>id==='lupo'?'i Lupi':id==='massoni'?'i Massoni':(ARTI[id]||'il ')+RB[id].n;

function draw(){
  clearTimeout(timer);
  if(!G){$('#setup').hidden=false;$('#game').innerHTML='';drawPass();return}
  $('#setup').hidden=true;
  ({lobby:drawLobby,carte:drawCarte,tramonto:drawTramonto,night:drawNight,mayor:drawMayor,dawn:drawDawn,day:drawDay,rosicone:drawRosicone,end:drawEnd})[G.phase]();if(G.sala){const st=G.phase==='night'?(G.step>=S().length-1?'u':'n'):null,pr=G.suonoS??null;if(st!==pr){G.suonoS=st;/* suoni della notte: n = notte, u = ultimo ruolo (il bosco comincia a sfumare), null = giorno */if(!pr)SALA.notte(G.night,st==='u'?'iniziaUltimo':'inizia');else if(st==='u')SALA.notte(G.night,'ultimo');if(pr==='u'&&st==='n')SALA.notte(G.night,'riprendi');if(!st)SALA.notte(G.night,'alba');if(!st!==!pr)SALA.buio(!!st)/* schermata notte dei giocatori: segue la fase del narratore, non la dissolvenza del bosco */}}save();sceneNow();salaMaster();tastiSuono()}
const pcBtn='<div class="nav2"><button type="button" id="pcarta">'+ico('notel')+' Mostra la carta a un giocatore</button></div>'; // per chi non ha il telefono o non ricorda la carta
const passFix=()=>{if(!G?.pass){if($('#pass')&&!$('#pass').hidden)drawPass();return}if(G.pass.stage!=='fine'&&G.pass.stage!=='scegli')G.pass.stage='pass';try{history.pushState({nlpass:1},'')}catch(e){}drawPass()}; // dopo una ricarica: mai la carta
/* scheda Narratore dentro una serata: spiega cosa si fa qui e blocca il numero di giocatori su quelli al tavolo */
function salaMaster(){let b=$('#msala');if(!b){b=document.createElement('div');b.id='msala';$('#master').prepend(b)}
  const s=SALA.info(); // il numero di giocatori resta libero: il controllo con il tavolo si fa solo all'avvio
  if(s&&G&&!G.sala){G=null;st.set('game',null);return draw()}
  if(!s||G){b.hidden=true;b.innerHTML='';return}
  const n=s.giocatori.length-1,stato=s.p?.stato||'lobby',nn=s.giocatori.find(x=>x.id===s.narratore)?.nome;b.hidden=false;
  if(stato==='lobby'&&!s.host&&n>=4&&ms.n!==n){ms.n=n;return drawM()} // chi propone lo fa per questo tavolo: il numero segue chi è seduto
  if(stato==='lobby'){$('#setup').hidden=false;const diff=ms.n!==n;
    b.innerHTML=(s.host?tappe(1):'')+`<div class="box"><h2>${s.host?'La partita della serata':'Prova le combinazioni'}</h2><p class="mut" style="margin:0">${s.host?(nn?`Al tavolo siete ${n} giocatori più il narratore (<b>${esc(nn)}</b>). Scegli i ruoli e alla fine premi “Mostra la formazione”: tutti vedranno sul telefono le carte in gioco, poi tu darai le carte.`:'Prima scegli il narratore al tavolo, nella scheda Serata.'):`Qui provi le combinazioni come vuoi e, se ne trovi una buona, la proponi all’host con l’ultimo pulsante. Non crei una partita.`}</p>${diff&&n>=1?`<p class="cap">Al tavolo adesso siete ${n} giocatori più il narratore, qui ne stai preparando ${ms.n}${s.host?': per avviare i numeri devono coincidere.':'.'} <button type="button" class="chip" id="mtav">Usa ${n}</button></p>`:''}</div>`;
    const u=$('#mtav');if(u)u.onclick=()=>{ms.n=n;drawM();salaMaster()};
    if(s.host&&!nn)$('#setup').hidden=true}
  else{$('#setup').hidden=true;b.innerHTML=`<div class="box"><h2>Partita in corso</h2><p class="mut">Il narratore è <b>${esc(nn||'?')}</b>: questa schermata è sua. La tua carta è nella scheda Serata.</p><a class="big1" href="#gioca" style="display:block;text-align:center">Vai alla Serata</a></div>`}}
// scena dipinta dietro l'interfaccia (css/tema.css): una per fase, caricata solo quando serve
const SCN={lobby:'notte',carte:'notte',tramonto:'giorno',night:'notte',mayor:'giorno',dawn:'alba',day:'giorno',rosicone:'forca',end:'giorno'};
function scene(k){const s=document.getElementById('scene');if(!s||s.dataset.k===k)return;s.dataset.k=k;for(const b of s.querySelectorAll('.bg')){if(b.dataset.k===k&&!b.style.backgroundImage)b.style.backgroundImage=`url(img/sfondi/${k}.webp)`;b.classList.toggle('on',b.dataset.k===k)}}
function sceneNow(){let k='notte';if(location.hash.slice(1)==='master'&&G){k=SCN[G.phase]||'notte';if(G.phase==='day'&&G.vote&&G.vote.stage&&G.vote.stage!=='talk')k='forca'}scene(k)}
const succBox=()=>''; // se il sindaco muore non c'è successore: da quel momento tutti i voti valgono 1
const hud=(t,s)=>`<div class="hud"><div><h2>${t}</h2><div class="mut">${s}</div></div><div class="hudb">${G?.sala?`<button type="button" class="eye sono" data-sonotutti hidden>${ALTOP}</button>`:''}<button type="button" id="quit">${G?.sala?'Chiudi partita':'Esci'}</button></div></div>`;

/* segni sul tabellone: cosa è successo a ciascun giocatore */
function marks(i){const m=[];
  if(G.phase==='night')for(const [id,a] of Object.entries(G.act))if((a.t||[]).includes(i))m.push(art(RB[id],'m'));
  if(G.gas[i])m.push(ico('benzina','cosparso di benzina'));if(G.ludo[i])m.push(ico('dadi','ludopatico'));if(G.mate[i])m.push(ico('vampiro','compagno del vampiro'));if(G.link===i)m.push(ico('catena','legato'));if(G.client===i)m.push(ico('cliente','cliente'));if(G.druido[i])m.push(ico('cuore','ha perso una vita'));if(G.lastProt===i&&G.phase==='night'&&G.role.includes('cangiante'))m.push(ico('noscudo','non proteggibile stanotte'));
  return m.join('')}
function board(sel=[],{showRoles=true,deadOk=false,aliveOk=true,dim=[]}={}){
  return `<div class="ppl">${(G.giro||G.role.map((_,i)=>i)).map(i=>{const r=G.role[i],a=G.alive[i],ok=(a&&aliveOk)||(!a&&deadOk);
    return `<button type="button" class="pp${a?'':' dead'}${ok?'':' off'}${!a&&ok&&deadOk?' tgt':''}${dim.includes(i)?' me':''}" data-pick="${i}" aria-pressed="${sel.includes(i)}">
      <span class="av">${showRoles?art(RB[r],'m'):''}</span>${G.names[i]?.trim()?`<span class="pnm">${esc(G.names[i].trim())}</span><b class="nsm">${posN(i)}</b>`:`<b>${posN(i)}</b>`}${showRoles?`<span class="pr" style="color:${TC[RB[r].f]}">${RB[r].n}</span>`:''}${G.mayor===i&&G.alive[i]?`<span class="my" title="Sindaco">${ico('sindaco','Sindaco')}</span>`:''}<span class="mk">${a?marks(i):ico('morto','morto')}</span></button>`}).join('')}</div>`}

function drawLobby(){
  if(G.unTel==null){const nt=G.sala?.noTel?.length||0;G.unTel=G.sala||!nt?0:nt>=G.role.length?1:'sc';G.passSel=(G.sala?.noTel||[]).slice()} // in serata niente giro obbligato: chi è senza telefono guarda la carta dalla schermata “Le carte”, se serve
  const uno=!G.sala&&G.unTel===1;
  $('#game').innerHTML=(G.sala?tappe(2):'')+(!G.sala?telBox():'')+(G.sala?`<div class="box"><h2>Formazione</h2><p class="mut" style="margin-top:0">Tutti vedono sul telefono le carte in gioco. Guardatele insieme, poi premi “Dai le carte”.</p>
  <p class="mut sm">Al tavolo, in senso orario: ${G.names.map((x,i)=>`${i+1}. ${esc(x)}${(G.sala.noTel||[]).includes(i)?' '+ico('notel','senza telefono'):''}`).join(' · ')}</p>${(()=>{const nt=(G.sala.noTel||[]).filter(i=>i<G.names.length);return nt.length?`<p class="mut sm">${ico('notel')} ${nt.map(i=>esc(G.names[i])).join(', ').replace(/, ([^,]*)$/,' e $1')} ${nt.length>1?'sono':'è'} senza telefono: nella schermata dopo ${nt.length>1?'vedranno la loro carta':'vedrà la sua carta'} sul tuo.</p>`:''})()}</div><div class="box"><h2>Regole di questa partita</h2>`:(uno?'':`<div class="box"><h2>Codice partita</h2><div class="big">${fmt(G.code)}</div>
  <div class="qrb"><div id="qr" aria-label="QR code per entrare"></div><p class="mut sm">Inquadratelo con la fotocamera: si apre il sito con il codice già inserito, basta scrivere il proprio numero.</p></div>
  <div class="row"><button type="button" id="cp">Copia codice</button><button type="button" id="sh">Manda il link</button></div>
  <p class="mut">Mandalo nel gruppo o dillo a voce. Assegna i numeri da 1 a ${G.n} <b>in senso orario</b> (conta per l’Appestato e lo Spaccino): ognuno apre il sito e, nella scheda Serata, in “Senza serata: codice partita” inserisce codice e numero e guarda solo il suo.</p></div>`)+`
  <div class="box"><h2>I nomi dei giocatori</h2><p class="mut" style="margin-top:0">Scrivili in ordine di posto, in senso orario: durante la partita vedi i nomi, non i numeri.${uno?' Con un telefono solo servono per dire a chi passarlo.':''} Restano salvati per le partite dopo.</p><div class="seats">${G.role.map((r,i)=>`<label>N. ${i+1}<input type="text" data-nm="${i}" value="${esc(G.names[i]||'')}" autocomplete="off"></label>`).join('')}</div>`)+`
  <label class="ck"><input type="checkbox" id="rv" ${G.reveal?'checked':''}> Rivela il ruolo di chi muore</label>
  <label class="ck"><input type="checkbox" id="cd" ${G.callDead?'checked':''}> Chiama anche i ruoli morti (così nessuno capisce chi è uscito)</label>
  <label>Tempo di discussione di giorno</label><div class="chips">${[2,3,4,5,7,10].map(m=>`<button type="button" class="chip" data-tmin="${m}" aria-pressed="${(G.tmin||4)===m}">${m} min</button>`).join('')}</div>
  ${allies().length?`<label>Notte 0: gli alleati dei Lupi (${allies().map(id=>RB[id].n).join(', ')})</label><div class="chips"><button type="button" class="chip" data-kmo="cerbero" aria-pressed="${knowMode()==='cerbero'}">${NOMEK.cerbero}</button><button type="button" class="chip" data-kmo="tutti" aria-pressed="${knowMode()==='tutti'}">Si vedono tutti</button></div>
  <p class="mut sm">${knowMode()==='cerbero'?'I Lupi sanno chi li aiuta. L’alleato no: dovrà scoprirlo, e può sbagliare.':'Lupi e alleato giocano da squadra: votano insieme e si coprono, ma i loro voti a blocchi possono tradirli.'}</p>
  <div class="cap">Consigliato: <b>${NOMEK[knowTip().m]}</b>, perché ${knowTip().why}</div>
  <details class="more"><summary class="mut sm">Avanzate: ruolo per ruolo</summary><div class="kn">${allies().map(id=>`<label class="knr"><span>${art(RB[id],'m')} ${RB[id].n}</span><select data-know="${id}">${KNOW.map(([k,t])=>`<option value="${k}"${know(id)===k?' selected':''}>${t}</option>`).join('')}</select></label>`).join('')}</div></details>`:''}
  </div><div class="nav2 godock"><button type="button" id="quit">${G.sala?(SALA.info()?.host?'← Cambia i ruoli':'Torna al tavolo'):'Annulla'}</button><button type="button" class="pri" id="go">${G.sala?'Dai le carte':'Inizia: cala la notte'}</button></div>
  <details class="box more ordn"${G.order?' open':''}><summary><b>Ordine della notte</b> <span class="mut sm">· avanzato</span></summary><p class="mut" style="margin-top:8px">Chi viene chiamato e quando, per i ruoli di questa partita. Di default segue la gerarchia qui sotto; puoi spostare un ruolo con le frecce.${G.order?' <button type="button" id="ordreset" class="chip">Ripristina</button>':''}</p>${orderList()}</details>`;
  if(G.sala||uno)return;
  $('#cp').onclick=()=>navigator.clipboard.writeText(fmt(G.code)).then(()=>$('#cp').textContent='Copiato',()=>$('#cp').textContent='Copia non riuscita');
  $('#sh').onclick=()=>{const u=joinURL(G.code);if(navigator.share)navigator.share({title:'NONè Lupus',text:'Entra nella partita:',url:u}).catch(()=>{});else navigator.clipboard.writeText(u).then(()=>$('#sh').textContent='Link copiato')};
  drawQR(G.code);
}

function orderList(){const ids=callOrder(G);let last=-1;
  return `<ol class="ord">${ids.map((id,k)=>{const r=RB[id],t=tierOf(r.o),head=!G.order&&t!==last?`<li class="tier">${TIERS[t][2]}</li>`:'';last=t;
    return head+`<li><span>${art(r,'m')}</span><span><b>${r.n}</b> <span class="mut sm">${r.w}</span></span><button type="button" data-mv="${k}" data-d="-1" aria-label="Prima" ${k?'':'disabled'}>↑</button><button type="button" data-mv="${k}" data-d="1" aria-label="Dopo" ${k<ids.length-1?'':'disabled'}>↓</button></li>`}).join('')}</ol>`}
function strip(list){return `<div class="strip">${list.map((s,k)=>`<span class="sc${k<G.step?' done':''}${k===G.step?' now':''}${s.fake?' fk':''}" title="${RB[s.id].n}">${art(RB[s.id],'m')}</span>`).join('')}</div>`}
function drawNight(){
  const list=S();
  if(G.step>=list.length)return G.night===0?(G.phase='mayor',G.mayor=null,draw()):toDawn();
  if(list[G.step].intro)return drawIntro(list);
  const s=list[G.step],r=RB[s.id],az=AZ[s.id]||{n:0,say:''},a=G.act[s.id]||{},t=a.t||[];
  const who=aliveHolders(G,s.id),plural=s.id==='lupo'||s.id==='massoni'||who.length>1;
  const title=s.id==='lupo'?'I Lupi':s.id==='massoni'?'I Massoni':r.n;
  const ans=s.fake?null:answer(G,s.id);
  const blocked=!s.fake&&isBlocked(G,s.id);
  const needPick=!s.fake&&az.n>0&&!(s.id==='piromane'&&a.c==='Accende tutti')&&!(az.dead&&!G.alive.some(x=>!x));
  let extra='';
  if(!s.fake&&az.choice)extra+=`<div class="chips ch">${az.choice.map(c=>`<button type="button" class="chip" data-choice="${c}" aria-pressed="${a.c===c}">${c}</button>`).join('')}</div>`;
  if(!s.fake&&az.guess&&(az.n===0||t.length)){const inG=[...new Set(G.base.concat(G.role))],chip=id=>`<button type="button" class="chip" data-guess="${id}" aria-pressed="${a.g===id}">${mini(id)}${RB[id].n}</button>`,other=R.map(r=>r.id).filter(id=>!inG.includes(id));
    extra+=`<p class="mut sm">${s.id==='becchino'?'Che ruolo chiede?':'Che ruolo ha detto?'}</p><div class="chips gs">${inG.map(chip).join('')}</div><details class="more"${a.g&&!inG.includes(a.g)?' open':''}><summary class="mut sm">Altri ruoli (non in gioco)</summary><div class="chips gs">${other.map(chip).join('')}</div></details>`}
  if(!s.fake&&az.dead&&!G.alive.some(x=>!x))extra+=`<div class="cap">Nessun morto ancora: ${s.id==='angelo'?'chiamalo':'chiamala'} lo stesso, aspetta qualche secondo e fai segno di niente. Così nessuno capisce che non c’è nulla da fare.</div>`;
  if(s.id==='lupo'&&G.forced!=null)extra+=`<div class="cap">Stanotte l’Ammaestratore li obbliga: la vittima è ${nm(G.forced)}.</div>`;
  if(s.id==='ammaestratore'&&t.length&&G.role[t[0]]==='lupo')extra+=`<div class="cap">Ha indicato un Lupo: l’ordine non vale, i Lupi scelgono come sempre.</div>`;
  const canSkip=!s.fake&&(az.once||az.opt||az.choice);
  $('#game').innerHTML=hud(`Notte ${G.night}`,`Passo ${G.step+1} di ${list.length} · vivi ${alive().length}`)+succBox()+strip(list)+`
  <div class="box step">
    <div class="stp">
      <div class="tok${s.fake||!needPick?' still':''}" id="tok" style="--tc:${TC[r.f]}" aria-hidden="true">${art(r)}</div>
      <div><h3>${title}</h3><div class="mut">${s.usato?'Ha già usato il potere':s.fake?'Tutti morti':`Chi è: ${who.map(nm).join(', ')}`}</div></div>
    </div>
    ${G.step===0?'<div class="say">“Tutti occhi chiusi. È notte.”</div>':''}
    <div class="say">“Che ${il(s.id)} ${plural?'aprano':'apra'} gli occhi: ${az.say}.”</div>
    ${s.usato?`<p class="mut">Il potere è già stato usato: chiamalo lo stesso, aspetta qualche secondo e vai avanti. Così nessuno capisce che l’ha usato.</p>`:s.fake?`<p class="mut">${s.id==='lupo'?'Sono morti tutti: chiamali lo stesso, aspetta qualche secondo e vai avanti.':'È morto: chiamalo lo stesso, aspetta qualche secondo e vai avanti.'}</p>`:blocked?`<div class="ans">${ico('magia')} Bloccato dall’Illusionista: fagli fare la scelta, ma non avrà effetto.</div>`:''}
    ${needPick&&!s.fake?`<p class="mut sm">${az.n===2?'Tocca i due giocatori indicati qui sotto (o trascina su di loro l’immagine del ruolo)':'Tocca il giocatore indicato qui sotto (o trascina su di lui l’immagine del ruolo)'}${az.dead?' (solo morti)':''}.</p>`:''}
    ${extra}
    ${ans&&!s.fake?`<div class="ans">${ans.txt}${ans.sub?`<small>${ans.sub}</small>`:''}</div>`:''}
    <div class="say end">“Grazie mille${s.id==='lupo'?', lupacchiotti':''}: ${plural?'potete':'può'} tornare a dormire.”</div>
    <div class="nav2"><button type="button" id="back" ${G.step===0?'disabled':''}>← Indietro</button>${canSkip?`<button type="button" id="skip"${a.skip?' aria-pressed="true"':''}>Non agisce</button>`:''}<button type="button" class="pri" id="next">${G.step===list.length-1?'Fine della notte →':'Avanti →'}</button></div>
  </div>`+board(t,{deadOk:!!az.dead,aliveOk:!az.dead,dim:who})+log();
}

/* chi riconosce chi la notte 0 (il regolamento non lo dice: si sceglie nella lobby, vedi DUBBI D20) */
const KNOW=[['none','Nessuno'],['vede','Vede i Lupi'],['visto','I Lupi lo vedono'],['both','Si vedono a vicenda']];
const allies=()=>[...new Set(G.role)].filter(id=>RB[id].f==='l'&&id!=='lupo');
/* modalità: 'cerbero' = i Lupi vedono l'alleato (lui no) · 'tutti' = si vedono a vicenda.
   Il consiglio dice cosa cambia al tavolo (dalla sessione delle formazioni, 16/12), non una percentuale: il simulatore non distingue le due regole.
   “Si vedono tutti” con Illusionista (da cieco può bloccare il suo Lupo) e Indemoniato (senza poteri, da cieco gioca da villico) o se il villaggio è molto forte; altrimenti l'alleato non vede i Lupi. */
const NOMEK={cerbero:'L’alleato non vede i Lupi',tutti:'Si vedono tutti'};
function gameBalance(){const sp={};let l=0;for(const r of G.base){if(r==='lupo')l++;else if(r!=='villico')sp[r]=(sp[r]||0)+1}return balance(G.n,l,sp)}
function knowTip(){const al=allies();
  if(al.includes('illusionista'))return {m:'tutti',why:'l’Illusionista che non sa chi sono i Lupi rischia di bloccare proprio un Lupo.'};
  if(al.includes('indemoniato'))return {m:'tutti',why:'l’Indemoniato non ha poteri: se non sa chi sono i Lupi finisce per giocare come un villico.'};
  const sp={};let l=0;for(const r of G.base){if(r==='lupo')l++;else if(r!=='villico')sp[r]=(sp[r]||0)+1}
  if(simOf(G.n,l,sp).villaggio>56)return {m:'tutti',why:'il villaggio ha molti ruoli forti: con Lupi e alleato che giocano da squadra la partita si riequilibra.'};
  return {m:'cerbero',why:'ci sono più bluff e più sorprese: anche l’alleato ha qualcosa da scoprire. Se qualcuno gioca per la prima volta, meglio “Si vedono tutti”.'}}
const knowMode=()=>G.knowMode||knowTip().m;
const know=id=>(G.know||{})[id]||(knowMode()==='tutti'?'both':'visto');
function drawIntro(list){const s=list[G.step],r=RB[s.id],who=aliveHolders(G,s.id),grp=s.id==='lupo'||s.id==='massoni';
  const title=s.id==='lupo'?'I Lupi':s.id==='massoni'?'I Massoni':r.n;
  let note=''; // “si riconoscano” è già nella frase sopra: niente doppione
  if(s.id==='lupo'){const both=allies().filter(id=>know(id)==='both'),seen=allies().filter(id=>know(id)==='visto');
    if(both.length)note+=`<div class="say">“Aprono gli occhi insieme ai Lupi anche: ${both.map(il).join(', ')}. Riconoscetevi tutti.”</div>`;
    for(const id of seen)note+=`<div class="say">“${RB[id].n}, alza il pollice senza aprire gli occhi. Lupi, quello è il vostro alleato.”</div>`}
  if(know(s.id)==='vede'&&RB[s.id].f==='l')note+=`<div class="say">“Lupi, alzate il pollice senza aprire gli occhi. ${r.n}, guarda: sono loro i Lupi.”</div>`;
  if(know(s.id)==='both'&&RB[s.id].f==='l')note+=`<div class="cap">Si è già riconosciuto con i Lupi: qui fagli solo fare un cenno.</div>`;
  if(s.id==='cavbassotto'){const b=aliveHolders(G,'bassotto');note+=`<div class="cap">Mostragli il Bassotto: ${b.length?b.map(nm).join(', '):'nessun Bassotto in gioco'}.</div>`}
  $('#game').innerHTML=hud('Notte 0 · presentazione',`Passo ${G.step+1} di ${list.length} · nessuno agisce stanotte`)+strip(list)+`<div class="box step">
    <div class="stp"><div class="tok still" style="--tc:${TC[r.f]}" aria-hidden="true">${art(r)}</div><div><h3>${title}</h3><div class="mut">Chi è: ${who.map(nm).join(', ')}</div></div></div>
    ${G.step===0?'<div class="say">“Tutti occhi chiusi. È notte.”</div>':''}
    <div class="say">“Che ${il(s.id)} ${grp?'aprano':'apra'} gli occhi${grp?' e si riconoscano':' e si faccia vedere da me'}.”</div>${note}
    <div class="say end">“Grazie mille: ${grp?'potete':'può'} tornare a dormire.”</div>
    <div class="nav2"><button type="button" id="back" ${G.step===0?'disabled':''}>← Indietro</button><button type="button" class="pri" id="next">${G.step===list.length-1?'Fine della presentazione →':'Avanti →'}</button></div>${pcBtn}</div>`+board([],{dim:who})}
/* serata: le carte sono arrivate sui telefoni, tutti le guardano; quando hanno visto, il narratore fa calare la notte 0 */
function drawCarte(){$('#game').innerHTML=(G.sala?tappe(3):'')+hud('Le carte','Prima della notte')+`<div class="box step">
    <div class="say">“Guardate la vostra carta senza farla vedere. Leggete cosa fa il vostro ruolo.”</div>
    <div class="say">“${accesiOn()?'Poi lasciate il telefono acceso sul tavolo, e ditemi quando siete pronti.':'Ditemi quando avete visto tutti.'}”</div>
    ${(()=>{const nt=(G.sala?.noTel||[]).filter(i=>i<G.role.length);const V=G.cvisti||[];return nt.length?`<p class="mut sm" style="margin-bottom:4px"><b>Senza telefono:</b> tocca il nome e passagli il tuo telefono, così vede la sua carta.</p><div class="chips">${nt.map(j=>`<button type="button" class="chip${V.includes(j)?' fatto':''}" data-ntcarta="${j}"${V.includes(j)?` aria-label="${pName(j)}: carta già vista. Tocca per fargliela rivedere"`:''}>${V.includes(j)?'✓':ico('notel')} ${pName(j)}</button>`).join('')}</div>`:'<p class="mut sm">Chi non vede la carta o l’ha persa può guardarla sul tuo telefono.</p>'})()}
    <div id="accesi">${accesiBox()}</div><div class="nav2"><button type="button" class="pri" id="carteok">Tutti hanno visto: cala la notte</button></div>${pcBtn}</div>`+board([])}
/* prima della notte (serata con i suoni): dopo il giorno la notte non cala da sola. Il narratore chiede i telefoni accesi e vede chi manca */
const accesiOn=()=>!!G?.sala&&SALA.info()?.suoni!==false;
function accesiBox(){if(!accesiOn())return '';const a=SALA.accesi?.();if(!a||!a.m)return '';const ok=a.n>=a.m;
  return `<p class="accesi${ok?' ok':''}" aria-live="polite"><b>${ico('ululato')} Telefoni accesi: ${a.n} di ${a.m}</b>${ok?' · tutti pronti':`<br><span class="sm">Mancano: ${a.spenti.map(esc).join(', ')}</span>`}</p>`}
function drawTramonto(){$('#game').innerHTML=hud(`Giorno ${G.night}`,'Prima della notte')+`<div class="box step">
    <div class="say">“Telefono acceso sul tavolo, schermo in su. Quando siete pronti, chiudete gli occhi.”</div>
    <div id="accesi">${accesiBox()}</div><p class="mut sm">Chi manca tocca la sua carta sul telefono per riaccendere i suoni.</p>
    <div class="nav2"><button type="button" class="pri" id="tramok">Cala la notte</button></div></div>`+board([])+log()}
function versoNotte(){clearInterval(clock.t);if(accesiOn()){G.phase='tramonto';return draw()}nextNight()}
function drawMayor(){const sel=G.mayor!=null?[G.mayor]:[];
  $('#game').innerHTML=hud('Giorno 0','Elezione del sindaco')+`<div class="box step"><div class="stp"><div class="tok" id="tok" style="--tc:#6b5112"><span>${ico('sindaco')}</span></div><div><h3>Chi è il sindaco?</h3><div class="mut">Il villaggio si sveglia e vota il sindaco: il suo voto vale doppio. Trascina la medaglia sull’eletto, oppure toccalo.</div></div></div>
  <div class="nav2"><button type="button" id="nomayor">Niente sindaco</button><button type="button" class="pri" id="mayorok" ${sel.length?'':'disabled'}>Conferma${sel.length?' '+nm(sel[0]):''}${accesiOn()?'':' → Notte 1'}</button></div>${pcBtn}</div>`+board(sel)}
function pick(i){
  const s=cur();if(!s||s.fake)return;const az=AZ[s.id];if(!az||!az.n)return;
  if(az.dead?G.alive[i]:!G.alive[i])return toast(az.dead?'Qui si indica un morto':'È morto');
  if(aliveHolders(G,s.id).includes(i)&&!az.self)return toast(s.id==='lupo'?'È un Lupo':'Non può indicare se stesso');
  if(s.id==='cangiante'&&G.lastProt===i&&!(G.act[s.id]?.t||[]).includes(i))return toast('Ha protetto questa persona la notte scorsa: non può ripetere');
  const a=G.act[s.id]||(G.act[s.id]={});let t=a.t||[];
  if(az.n===1)t=t[0]===i?[]:[i];else t=t.includes(i)?t.filter(x=>x!==i):[...t,i].slice(-2);
  a.t=t;a.skip=false;
  if(az.once){if(t.length)G.used[s.id]=G.night;else delete G.used[s.id]}
  if(s.id==='ammaestratore')G.forced=t.length&&G.role[t[0]]!=='lupo'?t[0]:null;
  draw();
  // niente avanzamento automatico se il narratore deve leggere qualcosa (ruolo copiato dal Mitomane, Ammaestratore su un Lupo)
  if(t.length===az.n&&!az.info&&!az.guess&&!az.choice&&s.id!=='mitomane'&&!(s.id==='ammaestratore'&&G.role[t[0]]==='lupo'))timer=setTimeout(()=>{if(cur()?.id===s.id){G.step++;draw()}},700);
}
function toDawn(){const D=dawn(G);G.phase='dawn';G.pending=D.deaths.map(d=>({...d,on:true}));G.notes=D.notes;draw()}

function drawDawn(){
  const dead=G.pending.filter(p=>p.on).map(p=>p.i),rd=i=>`${esc(G.names[i]||'il giocatore n. '+(i+1))}${G.reveal?` (era ${RB[G.role[i]].n})`:''}`;
  const read=!dead.length?'Ed è giorno. Non è morto nessuno.':`Ed è giorno. Questa notte ${dead.length>1?'ci lasciano':'ci lascia'} ${dead.length<=2?dead.map(rd).join(' e '):dead.slice(0,-1).map(rd).join(', ')+' e '+rd(dead.at(-1))}.`;
  $('#game').innerHTML=hud(`Alba ${G.night}`,'Controlla e conferma')+`<div class="box"><h3 class="h3">Da leggere ad alta voce</h3><div class="say read">“${read}”</div><p class="mut sm" style="margin:0">Non dire come sono morti: le cause qui sotto sono solo per te.</p></div><div class="box"><h3 class="h3">Solo per te</h3>
  ${G.notes.map(n=>`<div class="cap">${n}</div>`).join('')}
  <div class="prop">${G.pending.map((p,k)=>`<label><input type="checkbox" data-pd="${k}" ${p.on?'checked':''}> <span><b>${nm(p.i)}</b> <span class="mut">(${RB[G.role[p.i]].n})</span><br><span class="mut">${p.why}</span></span></label>`).join('')||'<p class="mut">Nessun morto: notte tranquilla.</p>'}</div>
  <p class="mut sm">L’app propone, tu hai l’ultima parola: togli la spunta o tocca un giocatore per aggiungerlo.</p>
  <div class="nav2"><button type="button" id="back2">← Torna alla notte</button><button type="button" class="pri" id="sun">${ico('giorno')} Ed è giorno</button></div></div>`+board(G.pending.map(p=>p.i))+log()}

/* giorno: discussione con timer → prima votazione (votano anche i morti) → ballottaggio (solo i vivi, sindaco doppio). 3 parità di fila = stallo, vincono i Lupi */
let clock={left:0,run:false,t:null,end:0,secs:0};
function clockStart(sec){clearInterval(clock.t);clock={left:sec,secs:sec,run:true,end:Date.now()+sec*1000,t:setInterval(tick,250)};tick()}
function tick(){if(!clock.run)return;clock.left=Math.max(0,Math.round((clock.end-Date.now())/1000));const e=$('#clk');if(e){e.textContent=fmtT(clock.left);e.classList.toggle('late',clock.left<=30)}
  if(!clock.left){clock.run=false;clearInterval(clock.t);beep()}}
const fmtT=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
function beep(){try{navigator.vibrate?.([300,150,300]);const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();o.frequency.value=880;o.connect(g);g.connect(c.destination);g.gain.setValueAtTime(.25,c.currentTime);o.start();o.stop(c.currentTime+.6)}catch(e){}toast('Tempo scaduto')}
const clockBox=(label,sec)=>`<div class="clock"><div><span class="mut sm">${label}</span><div id="clk" class="${clock.left<=30&&clock.secs?'late':''}">${fmtT(clock.secs?clock.left:sec)}</div></div><div class="cb"><button type="button" data-clk="${sec}">${clock.secs?'↺ Riparti':'▶ Via'}</button>${clock.secs?`<button type="button" data-clk="p">${clock.run?'⏸ Pausa':'▶ Riprendi'}</button>`:''}<button type="button" data-clk="+60">+1 min</button></div></div>`;
function drawDay(){const V=G.vote||(G.vote={stage:'talk',cand:[],ties:0});
  const may=G.mayor!=null&&G.alive[G.mayor]?` Il sindaco ${nm(G.mayor)} vale doppio.`:'';
  let body='';
  if(V.stage==='talk')body=`<div class="box step"><h3>Discussione</h3>${clockBox('Tempo per parlare',(G.tmin||4)*60)}
    <div class="nav2"><button type="button" class="pri" id="tovote">Si vota →</button></div></div>`+board([]);
  else if(V.stage==='nom')body=`<div class="box step"><div class="stp"><div class="tok" id="tok" style="--tc:#3a2a1a"><span>${ico('mano')}</span></div><div><h3>Prima votazione</h3><div class="mut">Votano <b>tutti, anche i morti</b> (i morti non parlano).${may} Tocca (o trascina la mano su) chi va al ballottaggio: di solito i due più votati.</div></div>${G.alive.some(x=>!x)?'<div class="say">“Chiudete tutti gli occhi: votano prima i morti. Ora aprite gli occhi: si va ai voti.”</div>':'<div class="say">“Si va ai voti.”</div>'}</div>
    ${ordBox('nom')}<div class="nav2"><button type="button" id="nolynch">Nessuno</button><button type="button" class="pri" id="toball" ${V.cand.length>=2?'':'disabled'}>Ballottaggio (${V.cand.length}) →</button></div>
    ${V.cand.length===1?`<div class="nav2"><button type="button" class="red" id="direct">Linciato subito ${nm(V.cand[0])}</button></div>`:''}</div>`+board(V.cand);
  else body=`<div class="box step"><div class="stp"><div class="tok" id="tok" style="--tc:#3a2a1a"><img src="img/linciato.webp" alt="" style="object-position:54% 34%;transform:scale(2.6);transform-origin:54% 34%" onerror="this.outerHTML='<img class=ico src=img/icone/cappio.webp alt>'"></div><div><h3>Ballottaggio${V.ties?` · parità ${V.ties} di 3`:''}</h3><div class="mut">Tra ${V.cand.map(nm).join(' e ')}. Ognuno si difende, poi votano <b>solo i vivi</b>.${may}${V.ties>=1?' Ricorda: alla terza parità vincono i Lupi.':''} ${V.skipV?' Trascina la forca sul linciato, oppure toccalo.':''}</div></div></div>
    ${clockBox('Difesa',30)}${V.skipV?'':votePanel(V)}
    <div class="nav2"><button type="button" id="tie">${ico('parita')} Parità</button><button type="button" class="red" id="lynch" ${G.lynch!=null?'':'disabled'}>Linciato${G.lynch!=null?' '+nm(G.lynch):''}</button></div><div class="nav2"><button type="button" id="backnom">← Torna alla prima votazione</button></div></div>`+board(G.lynch!=null?[G.lynch]:[],{dim:V.cand});
  $('#game').innerHTML=hud(`Giorno ${G.night}`,V.stage==='talk'?'Discussione':V.stage==='nom'?'Prima votazione':'Ballottaggio')+succBox()+body+log()}
/* voti al ballottaggio: il narratore mette ogni votante (vivo, non candidato) su uno dei due riquadri; il sindaco vale doppio */
/* ordine di voto (Cerbero): ogni giro di voto va nel verso opposto al precedente.
   Al primo voto della partita il narratore mette i nomi nell'ordine del tavolo (G.giro), partendo da chi vota per primo:
   quello è il verso "avanti" (+1). Poi l'app alterna: prima votazione → ballottaggio (verso opposto) → dopo una parità
   di nuovo opposto, e il giorno dopo si parte nel verso opposto all'ultimo giro del giorno prima (G.vlast).
   Indietro = la stessa lista al contrario. Il narratore può sempre correggere l'ordine del tavolo. */
const nmC=i=>esc(G.names[i]?.trim()||'n. '+posN(i));
const giro=()=>G.giro||G.giroBozza||(G.giroBozza=Array.from({length:G.n||G.alive.length},(_,i)=>i));
function vDir(st){const V=G.vote;if(V.d0==null)V.d0=G.vlast==null?1:-G.vlast;return st==='nom'?V.d0:V.d0*(V.ties%2?1:-1)}
function seq(st){const V=G.vote,base=giro(),d=vDir(st),dentro=i=>st==='ball'?G.alive[i]&&!V.cand.includes(i):true;
  return (d>0?base:base.slice().reverse()).filter(dentro)}
const votanti=V=>seq('ball');
function ordBox(st){const V=G.vote;if(G.sala&&!G.giro)G.giro=giro().slice(); // nella serata l'ordine è quello dei posti, controllato dall'host prima di avviare: i numeri coincidono con le carte
  if((st==='nom'&&!G.giro)||V.edit){const b=giro();
    return `<div class="vord"><b>Sistema l'ordine del tavolo</b><div class="mut sm">Metti i nomi nell'ordine in cui sono seduti, partendo da chi vota per primo in questa votazione. Tocca un nome e poi il posto dove spostarlo. Dopo, l'app ti dice ogni volta il verso: si alterna a ogni giro di voto.</div>
    <div class="vgiro">${b.map((i,k)=>`<button type="button" class="vch${V.gsel===i?' on':''}${G.alive[i]?'':' vdead'}" data-gp="${i}"><small>${k+1}.</small> ${nmC(i)}</button>`).join('')}</div>
    <div class="nav2"><button type="button" class="pri" data-gok="1">L'ordine è giusto ✓</button></div></div>`}
  const q=seq(st),d=vDir(st);if(!q.length)return '';
  const prima=st==='nom'?'Prima votazione':V.ties?`Ballottaggio dopo ${V.ties} parità`:'Ballottaggio';
  return `<div class="vord"><span class="mut sm">${prima} · ${d>0?'verso del primo giro':'verso opposto al primo giro'} · comincia <b>${nmC(q[0])}</b></span><div class="vseq">${q.map(i=>`<span${G.alive[i]?'':' class="vdead"'}>${nmC(i)} <small>${posN(i)}</small></span>`).join('<span class="varr">→</span>')}</div>
  ${G.sala?'':'<div class="nav2"><button type="button" data-gedit="1">Correggi l\'ordine del tavolo</button></div>'}</div>`}
const peso=i=>G.mayor===i&&G.alive[i]?2:1;
function conta(V){const c={};for(const x of V.cand)c[x]=0;for(const [v,j] of Object.entries(V.v||{}))if(j in c)c[j]+=peso(+v);return c}
function votePanel(V){if(V.cand.length!==2)return '';const vv=V.v||(V.v={}),c=conta(V),vot=votanti(V),liberi=vot.filter(i=>vv[i]==null),fatto=!liberi.length;
  const chip=i=>`<button type="button" class="vch${V.sel===i?' on':''}" data-vc="${i}">${esc(G.names[i]?.trim()||'n.')} <small>${posN(i)}</small>${peso(i)>1?` ${ico('sindaco','sindaco')}×2`:''}</button>`;
  const [a,b]=V.cand,esito=fatto?(c[a]===c[b]?'Parità: tocca “Parità”.':`Più voti a ${nm(c[a]>c[b]?a:b)}: confermalo sotto.`):`Mancano ${liberi.length} ${liberi.length===1?'votante':'votanti'}.`;
  return `${ordBox('ball')}<p class="mut sm vhow"><b>Trascina ogni nome sul riquadro di chi ha votato</b> (oppure tocca il nome, poi il riquadro). Tocca un voto per toglierlo. I candidati non votano.</p><div class="vball">${V.cand.map(x=>`<div class="vbox${V.sel!=null?' tgt':''}" data-vb="${x}"><div class="vhd"><b>${nm(x)}</b><span class="vn">${c[x]}</span></div><div class="vls">${vot.filter(i=>vv[i]===x).sort((a,b)=>(V.qv||[]).indexOf(a)-(V.qv||[]).indexOf(b)).map(chip).join('')}</div>${liberi.length?`<button type="button" class="vrest" data-vrest="${x}">Tutti i restanti qui</button>`:''}</div>`).join('')}</div>
  <div class="vpool">${liberi.length?liberi.map(chip).join(''):'<span class="mut sm">Tutti hanno votato.</span>'}</div>
  <p class="sm vstato"><b>${esito}</b></p>
  <div class="nav2"><button type="button" id="vskip">Salta i voti</button>${Object.keys(vv).length?'<button type="button" id="vclr">Azzera i voti</button>':''}</div>`}
function vSet(V,i,j){const vv=V.v||(V.v={}),qv=V.qv||(V.qv=[]);if(i>=0){const k=qv.indexOf(i);if(k>=0)qv.splice(k,1);if(j!=null)qv.push(i)}if(j==null)delete vv[i];else vv[i]=j;V.sel=null; // qv: l'ordine in cui il narratore mette i voti = l'ordine in cui si è votato
  const c=conta(V),[a,b]=V.cand;if(!votanti(V).some(x=>vv[x]==null))G.lynch=c[a]===c[b]?null:(c[a]>c[b]?a:b);draw()}
/* registra nel referto i voti del giro in corso (giro = numero di parità già fatte quel giorno) */
function vSalva(V){if(V.skipV||V.cand.length!==2)return;const vv=V.v||{},t='G'+G.night,q=seq('ball'),qv=V.qv||[],ord=i=>qv.includes(i)?qv.indexOf(i):qv.length+q.indexOf(i); // conta l'ordine in cui i voti sono stati messi; chi manca segue il giro
  for(const [v,j] of Object.entries(vv))if(V.cand.includes(j)&&G.alive[+v])SER.voto(G,{t,k:'voto',fase:'ball',giro:V.ties,i:+v,j,ord:ord(+v)})}
function drawRosicone(){const sel=G.rosicone!=null?[G.rosicone]:[];
  $('#game').innerHTML=hud(`Giorno ${G.night}`,'Il Rosicone si vendica')+`<div class="box step"><div class="stp"><div class="tok" id="tok" style="--tc:${TC.v}">${art(RB.rosicone)}</div><div><h3>Il Rosicone non ci sta!</h3><div class="mut">${nm(G.rosLinciato)} è il Rosicone: non muore. Chiedigli chi deve morire al posto suo (vale una volta sola). Annuncia solo chi muore.</div></div></div>
  <div class="nav2"><button type="button" id="nores">Non sceglie: muore lui</button><button type="button" class="red" id="res" ${sel.length?'':'disabled'}>Conferma</button></div></div>`+board(sel)+log()}
function drawEnd(){const w=G.winner;SER.fine(G);if(G.sala&&G.salaFine!==G.night){G.salaFine=G.night;SALA.fine(G,{...SER.referto(G),attese:(()=>{try{const A=SER.attese(G.base),o={};for(const r of new Set(G.base))if(A[r])o[r]=A[r];return o}catch(e){return null}})()})} // le attese del narratore viaggiano con il referto: tutti i telefoni contano gli stessi punti
  const hostQui=G.sala&&SALA.info()?.host; // fine partita (20/12): rigiocare con gli stessi ruoli è il tasto principale; "Continua" diventa una riga piccola
  $('#game').innerHTML=`<div class="box win fin"><p class="fin-k">${G.night>0?`${G.night} ${G.night===1?'giorno':'giorni'}`:'Fine partita'}</p><h3>${w.t}</h3><p>${w.s}</p>${w.who.length?`<p class="mut">Vincono: ${w.who.map(nm).join(', ')}</p>`:''}
  <div class="fin-az">${hostQui?'<button type="button" class="pri" id="rigioca">Rigioca con gli stessi ruoli</button><button type="button" id="tavolo">Torna al tavolo</button>':G.sala?'<button type="button" class="pri" id="tavolo">Torna al tavolo</button>':'<button type="button" class="pri" id="quit">Nuova partita</button>'}
  <p class="fin-cont">La partita non è finita? <button type="button" class="lnk" id="cont">Continua</button></p>
  <p class="fin-cont">${G.sala?'Classifica aggiornata: la trovi in cima alla Serata.':''} <button type="button" class="lnk" id="ser">${G.sala?'Apri':'Classifica'}</button></p></div></div><div id="serbox"></div>`+board(w.who)+log()}
/* ---------- un telefono solo: si passa il telefono del narratore ----------
   G.unTel: 0 = ognuno sul suo telefono · 1 = tutti su questo telefono · 'sc' = solo i giocatori scelti (G.passSel; in serata di default chi è senza telefono).
   G.pass = {list:[i…], k, stage:'scegli'|'pass'|'count'|'card'|'fine', poi:'night'|null}. Si salva con la partita, ma una ricarica,
   il tasto indietro o il telefono che va in background riportano sempre a “Passa il telefono a …”: la carta non resta mai a schermo. */
const passList=()=>G.unTel===1?G.role.map((_,i)=>i):G.unTel==='sc'?(G.passSel||[]).slice().sort((a,b)=>a-b):[];
const pName=i=>esc(G.names[i]?.trim()||`Giocatore ${i+1}`);
function passMates(i){const id=G.role[i];if(id!=='lupo'&&id!=='massoni')return '';
  const m=G.role.map((r,j)=>r===id&&j!==i?j:-1).filter(j=>j>=0);
  return m.length?`${id==='lupo'?'Altri Lupi':'Altri Massoni'}: ${m.map(j=>`${pName(j)} (${posN(j)})`).join(', ')}`:''}
let passT=null,passLock=0;
function passStart(list,poi){if(!list.length)return false;G.pass={list,k:0,stage:'pass',poi};save();
  try{history.pushState({nlpass:1},'')}catch(e){}drawPass();return true}
function passEl(){let el=$('#pass');if(!el){el=document.createElement('div');el.id='pass';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.append(el)}return el}
function drawPass(){clearTimeout(passT);const P=G?.pass,el=$('#pass');
  if(!P){if(el){el.hidden=true;el.innerHTML=''}document.documentElement.classList.remove('passing');return}
  const e=passEl();e.hidden=false;document.documentElement.classList.add('passing');
  const i=P.list[P.k],tot=P.list.length,cnt=tot>1?`<p class="pcnt">${P.k+1} di ${tot}</p>`:'';
  passLock=Date.now()+900; // dopo un cambio di schermata i tocchi aspettano un attimo: un doppio tocco su “Letta” non scopre la carta del successivo
  if(P.stage==='scegli'){ // il narratore sceglie a chi far vedere la carta: qui solo nomi, nessun ruolo
    e.innerHTML=`<div class="pin"><p class="pk">Mostra la carta</p><h2>A chi?</h2><p class="mut">Tocca il nome: poi passi il telefono a quella persona.</p><div class="chips">${G.role.map((_,j)=>`<button type="button" class="chip" data-passone="${j}">${pName(j)} <small>${posN(j)}</small></button>`).join('')}</div>
      <button type="button" class="pstop" data-pass="annulla">Annulla</button></div>`;return}
  if(P.stage==='fine'){
    e.innerHTML=`<div class="pin"><p class="pk">Fatto</p><h2>Ridai il telefono<br>al narratore</h2><p class="mut">${P.list.length>1?'Tutti hanno visto la propria carta.':'Carta vista e coperta.'}</p>
      <button type="button" class="pri" data-pass="fine">Sono il narratore: ${P.poi==='night'?'cala la notte':'torna al tabellone'}</button>
      ${P.list.length>1||P.poi==='night'?`<details class="more"><summary class="mut sm">Qualcuno deve rivedere la sua carta?</summary><div class="chips">${G.role.map((_,j)=>`<button type="button" class="chip" data-passone="${j}">${pName(j)}</button>`).join('')}</div></details>`:''}</div>`;return}
  if(P.stage==='count'){let n=3;e.innerHTML=`<div class="pin"><p class="pk">${pName(i)}</p><div class="pcd" aria-live="assertive">${n}</div><p class="mut">Gli altri guardino altrove</p></div>`;
    const go=()=>{if(G?.pass!==P||P.stage!=='count')return;n--;if(n>0){const d=e.querySelector('.pcd');if(d){d.textContent=n;d.style.animation='none';void d.offsetWidth;d.style.animation=''}passT=setTimeout(go,800)}else{P.stage='card';drawPass()}};
    passT=setTimeout(go,800);return}
  if(P.stage==='card'){const role=RB[G.role[i]];
    e.innerHTML=`<div class="pin pcard">${cw(face(role,posN(i),passMates(i),'','hi'))}<button type="button" class="pri" data-pass="letta">Letta e memorizzata</button></div>`;
    const tc=e.querySelector('.tc');tc.classList.add('rv');setTimeout(()=>tc.classList.remove('rv'),1300);return}
  e.innerHTML=`<div class="pin">${cnt}<p class="pk">Passa il telefono a</p><h2>${pName(i)}</h2><p class="mut">posto ${posN(i)}</p>
    <button type="button" class="pri" data-pass="scopri">Sono ${pName(i)}: scopri la carta</button>
    <p class="mut sm">Prima di toccare, gli altri guardino altrove.</p>
    <button type="button" class="pstop" data-pass="stop">Interrompi (narratore)</button></div>`}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-pass],[data-passone]');if(!b||!G?.pass||!b.closest('#pass'))return;const P=G.pass;
  if(Date.now()<passLock)return;
  if(b.dataset.passone!=null){G.pass={list:[+b.dataset.passone],k:0,stage:'pass',poi:P.poi};save();return drawPass()}
  const a=b.dataset.pass;
  if(a==='scopri'){P.stage='count';return drawPass()} // il conto alla rovescia non si salva: una ricarica torna a “Passa il telefono”
  if(a==='letta'){const V=G.cvisti||(G.cvisti=[]);if(!V.includes(P.list[P.k]))V.push(P.list[P.k]);P.k++;P.stage=P.k>=P.list.length?'fine':'pass';save();return drawPass()} // chi ha visto la carta sul telefono del narratore: in “Le carte” il suo nome prende la spunta
  if(a==='annulla'){G.pass=null;save();return drawPass()}
  if(a==='stop'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Interrompo? Tocca ancora';return}G.pass=null;save();drawPass();return draw()}
  if(a==='fine'){const poi=P.poi;G.pass=null;if(poi==='night')return cala();save();drawPass();draw();if(location.hash!=='#master')location.hash='#master'}});
/* la carta non deve sopravvivere: indietro, cambio app, schermo spento → si torna alla schermata neutra della stessa persona */
const passCover=()=>{const P=G?.pass;if(P&&(P.stage==='card'||P.stage==='count')){P.stage='pass';save();drawPass()}};
addEventListener('popstate',()=>{if(!G?.pass)return;try{history.pushState({nlpass:1},'')}catch(e){}passCover()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)passCover()});
addEventListener('pagehide',passCover);
/* inizio della notte 0 (anche dopo il giro del telefono) */
/* rigioca con gli stessi ruoli (20/12): l'host riparte dai ruoli che ha preparato (ms, salvati sul suo telefono) e va dritto a "Siete seduti così?" */
function rigioca(){const t=SALA.info()?.giocatori?.length;if(t&&t-1!==ms.n)return toast(`Al tavolo ora siete ${t-1} giocatori, i ruoli erano per ${ms.n}: torna al tavolo e cambia i ruoli`);$('#mk').click()}
function cala(){if(G.sala){SALA.iniziaNotte();mstep=0;st.set('mstep',0)}G.phase=G.sala?'carte':'night';G.night=0;G.step=0;G.act={};drawPass();draw();if(location.hash!=='#master')location.hash='#master'}
function telBox(){const o=[[0,'Ognuno sul suo telefono'],['sc','Alcuni senza telefono'],[1,'Un telefono solo per tutti']];
  const L=passList(),sel=G.passSel||[];
  return `<div class="box"><h2>Le carte</h2><div class="chips">${o.map(([k,t])=>`<button type="button" class="chip" data-ute="${k}" aria-pressed="${G.unTel===k}">${t}</button>`).join('')}</div>
  ${G.unTel==='sc'?`<p class="mut sm" style="margin-bottom:4px">Chi vede la carta su questo telefono? Tocca i nomi${G.sala?` (${ico('notel')} = aggiunto senza telefono)`:''}.</p><div class="chips">${G.role.map((_,j)=>`<button type="button" class="chip" data-psel="${j}" aria-pressed="${sel.includes(j)}">${pName(j)}${(G.sala?.noTel||[]).includes(j)?' '+ico('notel','senza telefono'):''}</button>`).join('')}</div>`:''}
  <p class="mut sm">${L.length?`Quando premi “${G.sala?'Dai le carte':'Inizia: cala la notte'}” compare “Passa il telefono a …” per ${L.length===G.role.length?'ogni giocatore, in ordine di posto':L.map(pName).join(', ')}. Ognuno guarda la sua carta, la copre e passa il telefono; alla fine torna a te.`:G.sala?'Ognuno vede la carta sul proprio telefono, nella scheda Serata.':'Ognuno apre il sito sul suo telefono e, nella scheda Serata, scrive il codice partita e il suo numero di posto.'}</p></div>`}
function log(){return G.log.length?`<details class="box"><summary><b>Diario</b></summary><ol class="log">${G.log.map(x=>`<li>${x}</li>`).join('')}</ol></details>`:''}

/* morti con animazione */
function kill(list,cause){for(const {i,why} of list){SER.morte(G,i,cause,why);G.alive[i]=false;G.log.push(`${cause}: ${nm(i)} (${RB[G.role[i]].n})${why?' — '+why:''}`)}
  return new Promise(res=>{if(!list.length)return res();fx(list.map(x=>x.i),cause,res)})}
/* schermata della morte: macchia di sangue a fumetto, carta in bianco e nero graffiata, gocce, timbro.
   La carta mostra il ruolo solo se “rivela il ruolo” è attivo; altrimenti la lapide (notte) o la forca (linciaggio). */
const SPLAT='M100 14C113 38 127 18 137 42C152 26 171 38 162 61C189 60 194 86 172 97C195 111 183 137 161 130C168 155 147 170 130 152C124 180 99 186 91 160C77 182 49 175 56 149C31 158 16 137 36 120C9 110 11 82 39 79C26 56 43 35 66 48C70 23 93 29 100 14Z';
const DROPS=[[22,30,7],[178,26,6],[186,160,8],[16,168,6],[104,192,5],[60,8,4]];
function deathCard(i,lynch){const r=RB[G.role[i]];
  if(G.reveal)return `<div class="dk rv">${art(r)}<span class="dn" style="background:${TC[r.f]}">${r.n}</span></div>`;
  const id=lynch?'linciato':'morte';
  return `<div class="dk"><img src="img/${id}.webp" alt="" decoding="async" onerror="this.remove()"><span class="dn">${lynch?'La forca':'La notte'}</span></div>`}
let fxOn=false; // animazione della morte aperta: ignora altri tocchi sulle azioni che uccidono
function fx(list,cause,done){const el=$('#fx');let k=0;fxOn=true;const lynch=cause.startsWith('Linciato');
  const one=()=>{if(k>=list.length){el.hidden=true;fxOn=false;return done()}const i=list[k++];
    el.querySelector('.dc').innerHTML=`<div class="dstage${lynch?' ly':''}">
      <svg class="splat" viewBox="0 0 200 200" aria-hidden="true"><path d="${SPLAT}"/>${DROPS.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>
      ${deathCard(i,lynch)}
      ${lynch?'':`<svg class="claw" viewBox="0 0 100 160" aria-hidden="true"><g class="ck"><path d="M30 6C42 60 40 110 24 154"/><path d="M52 2C62 58 60 112 46 158"/><path d="M74 8C82 62 80 108 68 150"/></g><g class="cr"><path d="M30 6C42 60 40 110 24 154"/><path d="M52 2C62 58 60 112 46 158"/><path d="M74 8C82 62 80 108 68 150"/></g></svg>`}
      <i class="drip" style="left:30%"></i><i class="drip" style="left:52%;animation-delay:.95s"></i><i class="drip" style="left:70%;animation-delay:1.15s"></i>
    </div><h3>${nm(i)}</h3><div class="stamp">${lynch?'LINCIATO':'MORTO'}</div><p>Tocca per continuare</p>`;
    el.hidden=false;for(const s of el.querySelectorAll('.dc,.dc *')){if(s.style){s.style.animation='none';void s.offsetWidth;s.style.animation=''}}
    el.onclick=one};one()}
function nextNight(){G.night++;G.phase='night';G.step=0;G.act={};G.forced=null;G.lynch=null;G.vote=null;clearInterval(clock.t);clock={left:0,run:false,t:null,end:0,secs:0};draw()}
async function endDay(lynched){G.winner=winCheck(G,lynched);if(G.winner){G.phase='end';return draw()}versoNotte()}

let toastT;function toast(m){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';document.body.append(t)}t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,m.length>60?4000:1500)}

$('#game').addEventListener('click',async ev=>{const b=ev.target.closest('button,input');if(!b||!G)return;
  if(fxOn&&['sun','lynch','direct','res','nores','tie'].includes(b.id))return; // doppio tocco durante l'animazione
  if(['sun','res','nores'].includes(b.id)){if(b.dataset.busy)return;b.dataset.busy=1} // un secondo tocco prima del ridisegno non riapplica l'alba o il Rosicone
  if(b.id==='tavolo'){SALA.allaLobby();G=null;st.set('game',null);draw();location.hash='#gioca';return}
  if(b.id==='quit'){if(G.phase!=='lobby'&&G.phase!=='end'&&!confirmQuit(b))return;if(G.sala){const torna=G.phase==='lobby'&&SALA.info()?.host;G=null;st.set('game',null);SALA.allaLobby();draw();if(!torna)location.hash='#gioca';return}G=null;st.set('game',null);return draw()} // in serata chiudere la partita riporta tutti al tavolo, senza uscire dalla serata; dalla Formazione l'host torna ai ruoli scelti
  if(b.dataset.ute!=null){const v=b.dataset.ute;G.unTel=v==='sc'?'sc':+v;return draw()}
  if(b.dataset.psel!=null){const j=+b.dataset.psel,L=G.passSel||(G.passSel=[]);G.passSel=L.includes(j)?L.filter(x=>x!==j):[...L,j];return draw()}
  if(b.dataset.ntcarta!=null){passStart([+b.dataset.ntcarta],null);return}
  if(b.id==='pcarta'){G.pass={list:[],k:0,stage:'scegli',poi:null};save();try{history.pushState({nlpass:1},'')}catch(e){}return drawPass()}
  if(b.id==='go'&&G.sala){if(passStart(passList(),'night'))return;return cala()}
  if(b.id==='go'){const miss=G.names.slice(0,G.n).filter(x=>!x?.trim()).length+Math.max(0,G.n-G.names.length);
    if(miss&&!b.dataset.sure){b.dataset.sure=1;b.textContent=miss===1?'Manca 1 nome: tocca ancora per iniziare':`Mancano ${miss} nomi: tocca ancora per iniziare`;return}
    if(passStart(passList(),'night'))return;return cala()}
  if(b.dataset.mv!=null){const ids=callOrder(G),k=+b.dataset.mv,j=k+ +b.dataset.d;[ids[k],ids[j]]=[ids[j],ids[k]];G.order=ids;return draw()}
  if(b.id==='ordreset'){G.order=null;return draw()}
  if(b.id==='nomayor'){G.mayor=null;G.log.push('Giorno 0: nessun sindaco');return versoNotte()}
  if(b.id==='mayorok'&&G.mayor!=null){G.log.push(`Giorno 0: eletto sindaco ${nm(G.mayor)}`);return versoNotte()}
  if(b.id==='rv'){G.reveal=b.checked;return save()}
  if(b.dataset.tmin){G.tmin=+b.dataset.tmin;return draw()}
  if(b.dataset.kmo){G.knowMode=b.dataset.kmo;G.know={};return draw()}
  if(b.id==='cd'){G.callDead=b.checked;return save()}
  if(b.dataset.pick!=null){const i=+b.dataset.pick;
    if(G.phase==='night')return pick(i);
    if(G.phase==='day'){if(!G.alive[i])return;const V=G.vote;
      if(V.stage==='nom'){V.cand=V.cand.includes(i)?V.cand.filter(x=>x!==i):[...V.cand,i];return draw()}
      if(V.stage==='ball'){if(!V.cand.includes(i))return toast('Non è al ballottaggio');G.lynch=G.lynch===i?null:i;return draw()}
      return}
    if(G.phase==='mayor'){if(!G.alive[i])return;G.mayor=G.mayor===i?null:i;return draw()}
    if(G.phase==='rosicone'){if(!G.alive[i]||i===G.rosLinciato)return;G.rosicone=G.rosicone===i?null:i;return draw()}
    if(G.phase==='dawn'){if(!G.alive[i])return;const k=G.pending.findIndex(p=>p.i===i);if(k>=0)G.pending.splice(k,1);else G.pending.push({i,why:'aggiunto dal narratore',on:true});return draw()}
    return}
  if(b.dataset.choice){const s=cur(),a=G.act[s.id]||(G.act[s.id]={});a.c=a.c===b.dataset.choice?null:b.dataset.choice;a.skip=false;if(AZ[s.id].once){if(a.c)G.used[s.id]=G.night;else delete G.used[s.id]}if(s.id==='piromane'&&a.c==='Accende tutti')a.t=[];return draw()}
  if(b.dataset.guess){const s=cur(),a=G.act[s.id]||(G.act[s.id]={});a.g=a.g===b.dataset.guess?null:b.dataset.guess;a.skip=false;if(AZ[s.id].once){if(a.g)G.used[s.id]=G.night;else if(!(a.t||[]).length)delete G.used[s.id]}return draw()}
  if(b.dataset.pd!=null){G.pending[+b.dataset.pd].on=b.checked;return save()}
  if(b.id==='skip'){const s=cur();G.act[s.id]={skip:true};delete G.used[s.id];if(s.id==='ammaestratore')G.forced=null;G.step++;return draw()}
  if(b.id==='back'){G.step=Math.max(0,G.step-1);return draw()}
  if(b.id==='tramok')return nextNight(); // dal tramonto: comincia la notte (e il buio sui telefoni)
  if(b.id==='carteok'){G.phase='night';G.step=0;return draw()} // tutti hanno visto la carta: comincia la notte 0 (e i suoni)
  if(b.id==='next'){G.step++;return draw()}
  if(b.id==='back2'){G.phase='night';G.step=Math.max(0,S().length-1);return draw()}
  if(b.id==='sun'){SER.notte(G);const D=dawn(G),list=G.pending.filter(p=>p.on);D.apply(G);if(D.revive!=null)SER.resurrezione(G,D.revive,'N'+G.night);G.notes=[];G.act={};G.forced=null;
    await kill(list,`Notte ${G.night}`);if(!list.length)G.log.push(`Notte ${G.night}: nessun morto`);G.winner=winCheck(G);G.phase=G.winner?'end':'day';G.lynch=null;G.vote={stage:'talk',cand:[],ties:0};clock={left:0,run:false,t:null,end:0,secs:0};return draw()}
  if(b.dataset.clk){const v=b.dataset.clk;if(v==='p'){if(clock.run){clock.run=false;clearInterval(clock.t)}else if(clock.left){clock.end=Date.now()+clock.left*1000;clock.run=true;clock.t=setInterval(tick,250)}}else if(v==='+60'){if(clock.run)clock.end+=60000;else clock.left+=60;clock.secs=clock.secs||clock.left}else clockStart(+v);return draw()}
  if(b.id==='tovote'){G.vote.stage='nom';G.vote.cand=[];return draw()}
  if(b.id==='toball'){if(!G.giro)G.giro=giro().slice();G.vote.edit=false;G.vlast=vDir('nom');G.vote.stage='ball';G.lynch=null;G.vote.v={};G.vote.qv=[];G.vote.sel=null;clock={left:0,run:false,t:null,end:0,secs:0};G.log.push(`Giorno ${G.night}: ballottaggio tra ${G.vote.cand.map(nm).join(', ')}`);SER.ballottaggio(G,G.vote.cand);return draw()}
  if(b.id==='backnom'){G.vote.stage='nom';G.lynch=null;G.vote.v={};G.vote.qv=[];G.vote.sel=null;return draw()}
  if(b.id==='direct'){G.lynch=G.vote.cand[0];b.id='lynch'}
  if(b.id==='tie'){const V=G.vote;G.vlast=vDir('ball');vSalva(V);V.v={};V.qv=[];V.sel=null;V.ties++;SER.parita(G);G.lynch=null;G.log.push(`Giorno ${G.night}: parità al ballottaggio (${V.ties} di 3)`);
    if(V.ties>=3){const cr=G.alive.findIndex((a,i)=>a&&G.role[i]==='criceto');
      G.winner=cr>=0?{id:'criceto',t:'Vince il Criceto Mannaro!',s:'Stallo: avrebbero vinto i Lupi, ma il Criceto è sopravvissuto e ruba la vittoria.',who:[cr]}:{id:'lupi',t:'Stallo: vincono i Lupi!',s:'Tre parità di fila al ballottaggio: il villaggio non riesce a decidere.',who:G.role.map((r,i)=>team(G,i)==='l'?i:-1).filter(i=>i>=0)};G.phase='end';return draw()}
    clock={left:0,run:false,t:null,end:0,secs:0};return draw()}
  if(b.dataset.vc!=null){const V=G.vote,i=+b.dataset.vc;if(V.v?.[i]!=null&&V.sel==null)return vSet(V,i,null);V.sel=V.sel===i?null:i;return draw()}
  if(b.dataset.vrest!=null){const V=G.vote,j=+b.dataset.vrest;const qv=V.qv||(V.qv=[]);for(const i of votanti(V))if(V.v[i]==null){V.v[i]=j;qv.push(i)}return vSet(V,-1,null)}
  if(b.dataset.gp!=null){const V=G.vote,i=+b.dataset.gp,L=giro().slice();if(V.gsel==null||V.gsel===i){V.gsel=V.gsel===i?null:i;return draw()}
    const from=L.indexOf(V.gsel),to=L.indexOf(i);L.splice(from,1);L.splice(to,0,V.gsel);G.giroBozza=L;if(G.giro)G.giro=L;V.gsel=null;return draw()}
  if(b.dataset.gok){G.giro=giro().slice();G.vote.edit=false;G.vote.gsel=null;G.log.push('Ordine del tavolo: '+G.giro.map(i=>G.names[i]?.trim()||'n. '+(i+1)).join(', '));return draw()}
  if(b.dataset.gedit){G.vote.edit=true;G.giroBozza=giro().slice();return draw()}
  if(b.id==='vskip'){G.vote.skipV=true;G.vote.v={};return draw()}
  if(b.id==='vclr'){G.vote.v={};G.vote.qv=[];G.vote.sel=null;G.lynch=null;return draw()}
  if(b.id==='nolynch'){if(G.vote){G.vlast=vDir(G.vote.stage==='ball'?'ball':'nom');if(!G.giro)G.giro=giro().slice()}G.log.push(`Giorno ${G.night}: nessun linciato`);return endDay(null)}
  if(b.id==='lynch'&&G.lynch!=null){const i=G.lynch;G.lynch=null;if(G.vote){G.vlast=vDir(G.vote.stage==='ball'?'ball':'nom');if(!G.giro)G.giro=giro().slice()}if(G.vote?.stage==='ball'){vSalva(G.vote);G.vote.v={}}
    // regola della casa: la prima volta che il Rosicone viene linciato non muore, sceglie chi muore al posto suo
    if(G.role[i]==='rosicone'&&!G.rosUsed){G.rosLinciato=i;G.phase='rosicone';G.rosicone=null;G.log.push(`Giorno ${G.night}: il villaggio lincia ${nm(i)}, ma è il Rosicone`);return draw()}
    await kill([{i}],`Linciato (giorno ${G.night})`);
    if(G.role[i]==='uncino'&&G.link!=null&&G.alive[G.link])G.linkDue=G.night+1;
    if(G.role[i]==='matto')return endDay(i);
    return endDay(i)}
  if(b.id==='nores'){const r=G.rosLinciato;G.rosUsed=true;G.phase='day';await kill([{i:r,why:'non ha scelto nessuno'}],`Linciato (giorno ${G.night})`);return endDay(r)}
  if(b.id==='res'&&G.rosicone!=null){const i=G.rosicone;G.rosUsed=true;G.phase='day';await kill([{i,why:'al posto del Rosicone'}],`Linciato (giorno ${G.night})`);
    if(G.role[i]==='uncino'&&G.link!=null&&G.alive[G.link])G.linkDue=G.night+1;return endDay(i)}
  if(b.id==='rigioca'){rigioca();return}
  if(b.id==='ser'&&G.sala){location.hash='#gioca';scrollTo(0,0);return}
  if(b.id==='ser'){const el=$('#serbox');if(el.innerHTML){el.innerHTML='';return}el.innerHTML=VAL.html();VAL.attach(el);el.scrollIntoView({behavior:'smooth'});return}
  if(b.id==='cont'){G.winner=null;return versoNotte()}
});
function confirmQuit(b){if(b.dataset.sure)return true;const t0=b.textContent;b.dataset.sure=1;b.textContent=G?.sala?'Chiudo per tutti?':'Sicuro? Tocca ancora';setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent=t0}},2500);return false}
$('#game').addEventListener('input',ev=>{const t=ev.target;if(t.dataset.nm!=null&&G){G.names[+t.dataset.nm]=t.value;const N=st.get('serataNomi',[]);N[+t.dataset.nm]=t.value;st.set('serataNomi',N);save()}});
$('#game').addEventListener('change',ev=>{const t=ev.target;if(t.dataset.know&&G){(G.know||(G.know={}))[t.dataset.know]=t.value;return save()}if(t.id==='succ'&&G&&t.value!==''){const v=+t.value;if(v<0){G.log.push('Il sindaco morto non nomina nessuno');G.mayor=null}else{G.log.push(`Il sindaco morto nomina ${nm(v)} nuovo sindaco`);G.mayor=v}draw()}});
/* resuscita a mano: pressione lunga su un morto (per correggere errori) */
let lp;$('#game').addEventListener('pointerdown',ev=>{const b=ev.target.closest('.pp.dead');if(!b||!G||G.phase==='night')return;lp=setTimeout(()=>{const i=+b.dataset.pick;G.alive[i]=true;SER.resurrezione(G,i);G.log.push(`Resuscitato a mano: ${nm(i)}`);draw()},800)});
for(const e of['pointerup','pointerleave','pointercancel'])$('#game').addEventListener(e,()=>clearTimeout(lp));

/* voti al ballottaggio: tocco sul riquadro, oppure trascina il votante sul riquadro */
$('#game').addEventListener('click',ev=>{if(ev.target.closest('button'))return;const x=ev.target.closest('[data-vb]');if(!x||!G?.vote||G.vote.sel==null)return;vSet(G.vote,G.vote.sel,+x.dataset.vb)});
let vdr=null;
$('#game').addEventListener('pointerdown',ev=>{const c=ev.target.closest('.vch');if(!c)return;vdr={c,i:+c.dataset.vc,x:ev.clientX,y:ev.clientY,g:null,id:ev.pointerId}});
addEventListener('pointermove',ev=>{if(!vdr)return;if(!vdr.g){if(Math.hypot(ev.clientX-vdr.x,ev.clientY-vdr.y)<8)return;vdr.g=vdr.c.cloneNode(true);vdr.g.classList.add('ghost');document.body.append(vdr.g);try{vdr.c.setPointerCapture(vdr.id)}catch(e){}}
  ev.preventDefault();vdr.g.style.left=ev.clientX+'px';vdr.g.style.top=ev.clientY+'px';const b=vUnder(ev);document.querySelectorAll('.vbox.hov').forEach(e=>e!==b&&e.classList.remove('hov'));b?.classList.add('hov')},{passive:false});
addEventListener('pointerup',ev=>{if(!vdr)return;const d=vdr;vdr=null;if(!d.g)return;const b=vUnder(ev);d.g.remove();document.querySelectorAll('.vbox.hov').forEach(e=>e.classList.remove('hov'));
  vClickStop=true;setTimeout(()=>vClickStop=false,0);if(b&&G?.vote)vSet(G.vote,d.i,+b.dataset.vb)});
addEventListener('pointercancel',()=>{if(vdr?.g)vdr.g.remove();vdr=null});
let vClickStop=false;addEventListener('click',ev=>{if(vClickStop&&ev.target.closest('.vch')){ev.stopPropagation();ev.preventDefault()}},true);
function vUnder(ev){const g=vdr?.g||document.querySelector('.ghost');if(g)g.style.display='none';const e=document.elementFromPoint(ev.clientX,ev.clientY);if(g)g.style.display='';return e?.closest('.vbox')}

/* trascina il gettone sul giocatore */
let drag=null;
$('#game').addEventListener('pointerdown',ev=>{const t=ev.target.closest('#tok');if(!t||t.classList.contains('still'))return;ev.preventDefault();
  const g=t.cloneNode(true);g.id='ghost';g.classList.add('ghost');document.body.append(g);
  drag={g,x:ev.clientX,y:ev.clientY,moved:false};moveGhost(ev);t.setPointerCapture?.(ev.pointerId)});
addEventListener('pointermove',ev=>{if(!drag)return;if(Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>6)drag.moved=true;moveGhost(ev);
  document.querySelectorAll('.pp.hov').forEach(e=>e.classList.remove('hov'));const p=under(ev);if(p)p.classList.add('hov')});
addEventListener('pointerup',ev=>{if(!drag)return;const p=under(ev);drag.g.remove();drag=null;document.querySelectorAll('.pp.hov').forEach(e=>e.classList.remove('hov'));if(p)p.click()});
addEventListener('pointercancel',()=>{if(drag){drag.g.remove();drag=null}});
function moveGhost(ev){drag.g.style.left=ev.clientX+'px';drag.g.style.top=ev.clientY+'px';
  const h=innerHeight;if(ev.clientY>h-60)scrollBy(0,14);else if(ev.clientY<60)scrollBy(0,-14)}
function under(ev){drag.g.style.display='none';const e=document.elementFromPoint(ev.clientX,ev.clientY);drag.g.style.display='';return e?.closest('.pp')}

/* ---------- regole ---------- */
let flt='t';const FF=[['t','Tutti'],['v','Villaggio'],['l','Lupi'],['s','Solitari e variabili']];
function drawR(){$('#ff').innerHTML=FF.map(([k,t])=>`<button type="button" class="chip" data-f="${k}" aria-pressed="${flt===k}">${t}</button>`).join('');
  const q=$('#q').value.trim().toLowerCase();
  const list=R.filter(r=>(flt==='t'||(flt==='s'?r.f==='s'||r.f==='x':r.f===flt))&&(r.n+' '+r.d).toLowerCase().includes(q));
  $('#rlist').classList.add('deck');
  $('#rlist').innerHTML=list.map(r=>cw(face(r,''))).join('')||'<p class="mut">Nessun ruolo trovato.</p>'}
$('#ff').addEventListener('click',ev=>{const b=ev.target.closest('[data-f]');if(b){flt=b.dataset.f;drawR()}});
$('#q').addEventListener('input',drawR);
/* regole in breve (20/12, bozza app/confronto/giro-ux-v2.html): tre righe per giocare, i ruoli di questa partita,
   il resto (regole complete, voto, tutti i ruoli) dentro "Approfondisci". Il testo vecchio e la lista dei ruoli si spostano, non si riscrivono. */
function regoleBreve(){const sec=$('#regole'),vecchio=sec.querySelector('.box.rules');if(!vecchio||$('#rbreve'))return;
  const b=document.createElement('div');b.id='rbreve';b.className='rb';
  b.innerHTML=`<h2 class="rb-t">Regole</h2>
  <p class="rb-lead">Lupi contro Villaggio. Nessuno sa chi è chi, tranne i Lupi tra loro.</p>
  <dl class="rb-def"><div><dt>Di notte</dt><dd>Occhi chiusi. I Lupi scelgono chi uccidere; gli altri ruoli agiscono quando il narratore li chiama.</dd></div>
  <div><dt>Di giorno</dt><dd>Si discute e si vota chi linciare.</dd></div>
  <div><dt>Si vince</dt><dd>Il Villaggio, se elimina tutti i Lupi e chi gioca da solo. I Lupi, se diventano tanti quanti gli altri vivi.</dd></div></dl>
  <div id="rbruoli"></div>
  <details class="rb-app" id="rbapp"><summary>Approfondisci</summary>
   <details class="rb-voce"><summary>Il voto e il ballottaggio</summary><p>Prima votazione: votano tutti, anche i morti, e si scelgono i due più votati. Poi il ballottaggio tra loro due: votano solo i vivi, il sindaco vale doppio. Tre parità di fila e vincono i Lupi.</p></details>
   <details class="rb-voce" id="rbcompl"><summary>Le regole complete</summary></details>
   <details class="rb-voce" id="rbtutti"><summary>Tutti i ${R.length} ruoli</summary></details>
  </details>`;
  sec.prepend(b);vecchio.querySelector('h2')?.remove();$('#rbcompl').append(vecchio);$('#rbtutti').append($('#q'),$('#ff'),$('#rlist'));
  $('#rbruoli').addEventListener('click',ev=>{const f=ev.target.closest('[data-rr]');if(!f)return;$('#q').value=f.dataset.rr;flt='t';drawR();$('#rbapp').open=true;$('#rbtutti').open=true;$('#rbtutti').scrollIntoView({behavior:'smooth'})})}
/* i ruoli in gioco adesso: dalla serata (codice della partita), dal narratore o dal codice inserito a mano */
function ruoliOra(){const p=SALA.info()?.p,c=p?.codice||(G&&G.phase!=='end'&&G.code)||st.get('mine',null)?.code,g=c&&dec(c);if(!g)return null;
  const n={};for(const r of deck(g))n[r.id]=(n[r.id]||0)+1;return Object.entries(n).sort((a,b)=>(RB[a[0]]?.f==='l'?0:1)-(RB[b[0]]?.f==='l'?0:1)||(a[0]==='villico')-(b[0]==='villico'))}
function drawRuoliOra(){const el=$('#rbruoli');if(!el)return;const L=ruoliOra();
  el.innerHTML=L?`<h3 class="rb-h">In questa partita <span>· tocca un ruolo</span></h3><div class="rb-ruoli">${L.map(([id,k])=>`<button type="button" class="rb-r" data-rr="${esc(RB[id]?.n||id)}"><img src="img/m/${id}.jpg" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span>${esc(RB[id]?.n||id)}${k>1?` <i>×${k}</i>`:''}</span></button>`).join('')}</div>`:''}
regoleBreve();

/* ---------- navigazione ---------- */
function route(){let h=location.hash.slice(1);
  if(h.startsWith('entra=')){const c=h.slice(6);if(dec(c)){$('#code').value=fmt(c);$('#seat').value='';$('#mine').innerHTML='';$('#jerr').textContent='';setTimeout(()=>{$('#seat').focus();$('#jhint').hidden=false},150)}history.replaceState(null,'','#gioca');h='gioca'}
  const v=['gioca','master','regole'].includes(h)?h:'gioca';
  for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==v;
  for(const a of document.querySelectorAll('nav a')){if(a.getAttribute('href')==='#'+v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')};sceneNow();if(v==='master'&&typeof G!=='undefined')salaMaster();if(v==='regole')drawRuoliOra()}
addEventListener('hashchange',route);route();drawM();drawR();
if(G&&(!G.role||!dec(G.code||'')))G=null;draw();passFix();
const mine=st.get('mine',null);if(mine&&dec(mine.code)){$('#code').value=fmt(mine.code);$('#seat').value=mine.seat;renderMine()}
/* serata condivisa: la carta del giocatore e la partita del narratore arrivano dalla rete */
/* schermata notte dei giocatori: se una scrittura di p/buio si è persa (rete caduta, ricarica), il narratore la rimette in linea con la sua fase */
let buioT=0;function buioGiusto(){const i=SALA.info();if(!G?.sala||!i?.narr||i.p?.stato!=='gioco'||i.p.k!==G.sala.k||i.codice!==G.sala.codice)return;const n=G.phase==='night';if((i.p.buio===true)!==n&&Date.now()-buioT>3000){buioT=Date.now();SALA.buio(n)}}
SALA.init({esc,toast,SER,VAL,loadQR,route,tappe,aggiorna:()=>{if(location.hash==='#master'){salaMaster();drawPresets()}if(location.hash==='#regole')drawRuoliOra();queueMicrotask(tastiSuono);queueMicrotask(buioGiusto);const ac=$('#accesi');if(ac)ac.innerHTML=accesiBox()},nomeRuolo:id=>RB[id]?.n||id,
  setMine(code,seat){if(!code){cartaGrande(false);st.set('mine',null);$('#mine').innerHTML='';return}const m=st.get('mine',null);if(m?.code===clean(code)&&m.seat===seat&&$('#mine').innerHTML)return;st.set('mine',{code:clean(code),seat});$('#code').value=fmt(code);$('#seat').value=seat;mineTab='ruoli';renderMine()},
  setLock(v){if(mineLock===v)return;const era=mineLock;mineLock=v;if(v)cartaGrande(false);if(!v&&st.get('mine',null)){mineTab='mia';if(era)cartaGrande(true)}if(st.get('mine',null))renderMine()}, // la carta arriva: si apre da sola sopra tutto
  avviaNarratore(code,names,sala){if(G?.sala&&G.sala.codice===sala.codice&&G.sala.k===sala.k)return;G=newState(deck(dec(code)).map(r=>r.id),names);G.code=code;G.sala=sala;G.phase='lobby';SER.prepara(G.base);save();draw();location.hash='#master'},
  annullata(){if(G?.sala){G=null;st.set('game',null);draw();if(location.hash==='#master')location.hash='#gioca'}}, // l'host ha annullato l'avvio o chiuso la partita: la schermata del narratore si chiude
  vaiAlTavolo(){if(G?.sala){G=null;st.set('game',null);draw()}if(location.hash!=='#gioca')location.hash='#gioca'},
  preparaRuoli(n,prova){ms.n=n;if(ms.l<1)ms.l=1; /* si riprende dal passo dov'eri: ruoli e suggerimenti restano finché la partita non comincia */if(!prova||G?.sala){G=null;st.set('game',null)}drawM();draw();location.hash='#master'},
  usaProposta(x){for(const k of Object.keys(ms.sp))delete ms.sp[k];Object.assign(ms.sp,x.sp||{});ms.l=x.l;ms.n=x.n;mstep=3;G=null;st.set('game',null);drawM();draw();location.hash='#master'},
  rigioca,titolo:(l,sp)=>formTitle(l,sp||{})});
window.__nl={get G(){return G},set G(v){G=v;draw()},draw,steps:()=>S()}; // per i test

if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
