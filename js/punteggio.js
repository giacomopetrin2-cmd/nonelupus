// Punteggio "Bravura" dei giocatori (scelto da Giacomo il 16/12). Metodo, pesi e prove: regolamento/PUNTEGGIO.md.
// Funzioni pure, senza DOM: lavorano sui referti (serata.js → referto) e sulle partite simulate con lo stesso schema (sim.js con p.voti).
// Il laboratorio (statistica/punteggio-core.mjs) importa da qui: c'è una sola copia del calcolo.
// Idea: per ogni OCCASIONE avuta (notte o giorno da vivo) si confronta quello che è successo con quello che succede
// in media a quel ruolo in quella situazione, in partite simulate con giocatori tutti uguali (i "tassi").
import {newState,team} from './motore.js?v=119';
/** versione del calcolo: va nel referto; i tassi di un referto si usano solo se calcolati con la stessa versione */
export const VERSIONE=11; // 11: Criceto come al Cerbero (motore v78): giocata del Veggente che lo guarda, Criceto nemico del villaggio nei voti
// lato di un giocatore per la vittoria: villaggio / lupi / bassotto / il proprio ruolo (solitari)
const LATI=new Map();
export function lati(ruoli){const k=ruoli.join();let v=LATI.get(k);if(!v){const S=newState(ruoli);S.night=2; // night=2: il Vampiro non conta (ruolo raro)
    v=ruoli.map((r,i)=>{const t=team(S,i);return t==='v'?'villaggio':t==='l'?'lupi':t==='bassotto'?'bassotto':r});if(LATI.size>200)LATI.clear();LATI.set(k,v)}return v}
export const lato=(ruoli,i)=>lati(ruoli)[i];

/* ---------- ricostruzione della partita dagli eventi ---------- */
// fasi in ordine: N1, G1, N2, G2, …  Ogni fase ha gli eventi registrati in quella fase, nell'ordine di registrazione.
const ordFase=t=>{const n=+t.slice(1);return 2*n+(t[0]==='G'?1:0)};
export function fasi(g){const m=new Map();for(const e of g.eventi||[]){if(!e.t)continue;(m.get(e.t)||m.set(e.t,[]).get(e.t)).push(e)}
  return [...m.entries()].sort((a,b)=>ordFase(a[0])-ordFase(b[0]))}

// attore di una morte, dalla causa registrata
export const ATTORE={veggente:'veggente',giustiziere:'giustiziere',wendigo:'wendigo',boia:'boia','boia-errore':'boia',piromane:'piromane',appestato:'appestato',
  uncino:'uncino',cavnero:'cavnero',ape:'ape','ape-muore':'ape',rosicone:'rosicone',bassotto:'bassotto',prostituta:'prostituta'};

/* =====================================================================================
   VERSIONE "BRAVURA": osservato − atteso per ogni OCCASIONE avuta (giorni e notti da vivo).
   Chi muore presto non guadagna e non perde niente sulle occasioni che non ha avuto.
   Non serve la tabella del valore: le giocate valgono punti fissi (PUNTI), stimati una volta per tutte.
   ===================================================================================== */
// giocate individuali ricavate dal referto (eventi + azioni notturne)
export function giocate(g){
  const L=lati(g.ruoli),idx=ro=>{const k=g.ruoli.indexOf(ro);return k>=0?k:null},out=[];
  const add=(t,attore,cosa,bersaglio)=>{if(attore==null||bersaglio==null)return;out.push({t,attore,cosa,bersaglio,buono:L[bersaglio]==='villaggio'})};
  const vivi=Array(g.ruoli.length).fill(true);
  for(const [t,E] of fasi(g)){
    for(const e of E){
      if(e.k==='indagine'&&g.ruoli[e.i]==='veggente'){if(e.lupo&&e.vero)add(t,e.i,'trova',e.j);else if(e.lupo&&!e.vero)add(t,idx('insinuo'),'inganna',e.i)}
      else if(e.k==='resurrezione'){add(t,idx('angelo'),'resuscita',e.i);vivi[e.i]=true}
      else if(e.k==='morte'){vivi[e.i]=false;const ro=ATTORE[e.c];if(ro&&e.c!=='prostituta')add(t,idx(ro),e.c,e.i)}}
    if(t[0]==='N'&&g.hist){const h=g.hist.find(x=>'N'+x.night===t),a=h?.act||{},lt=a.lupo?.t?.[0];
      for(const ro of ['cavaliere','cangiante']){const p=a[ro]?.t?.[0],c=idx(ro);
        if(lt!=null&&p===lt&&c!=null&&vivi[lt]&&L[lt]==='villaggio'&&!E.some(e=>e.k==='morte'&&e.i===lt))add(t,c,'salva',lt)}}}
  return out}
export const chiaveGioc=(g,x)=>`${g.ruoli[x.attore]}:${x.cosa}:${x.buono?'b':'c'}`;
// punti fissi di ogni giocata: probabilità di vittoria aggiunta alla propria squadra, in media (1 = 10%), su 5.000 partite
// simulate per ciascuna delle partite pronte dell'app (statistica/punteggio-lab.mjs, sezione tabella_punti), arrotondata.
// Chiave: ruolo:giocata:bersaglio (b = del villaggio, c = cattivo o solitario). Giocate non in tabella: 0.
export const PUNTI_BASE={
  'giustiziere:giustiziere:c':1.5,'giustiziere:giustiziere:b':-1.3,
  'veggente:trova:c':1.1,
  'cavaliere:salva:b':1.3,'cangiante:salva:b':1.4,
  'insinuo:inganna:b':0.8,
  'wendigo:wendigo:b':0.7,'wendigo:wendigo:c':0.2,
  'boia:boia:b':1.0,'boia:boia-errore:c':-0.4,
  'rosicone:rosicone:c':2.5,'rosicone:rosicone:b':-1.4,
  'angelo:resuscita:b':1.1,'angelo:resuscita:c':-1.7,
  'cavnero:cavnero:b':1.0,
  'veggente:veggente:c':2.5}; // il Veggente guarda il Criceto e lo fa morire (v78): +25% di vittoria al villaggio a 15 giocatori, +32% a 10 (statistica/punteggio-criceto.mjs)
export let PUNTI=PUNTI_BASE;
export const usaPunti=P=>{PUNTI=P};
const VUOLE_LINCIAGGIO=new Set(['matto']);
// opzioni di prova: duello = il ballottaggio non conta se lo vinci contro uno dell'altra parte (il linciato è un avversario)
export const OPZ={duello:true};

/** occasioni di un referto: [{i,tipo,key,obs}] — tipo: lin, bal (giorni), az (notti e giorni), vb, vn (voti) */
export function occasioni(g,P=PUNTI){
  const n=g.ruoli.length,L=lati(g.ruoli),alive=Array(n).fill(true),fatte=Array(n).fill(0),o=[];
  const G=giocate(g),pt=x=>P[chiaveGioc(g,x)]??0;
  const buono=i=>L[i]==='villaggio',lupo=i=>L[i]==='lupi';
  const bersaglio=j=>parteBersaglio(g,L,j),VB=votiBallottaggio(g);
  for(const [t,E] of fasi(g)){
    const vivi=[...Array(n).keys()].filter(i=>alive[i]),nA=vivi.length,k=Math.min(+t.slice(1),4);
    if(t[0]==='N'){for(const i of vivi){const mie=G.filter(x=>x.t===t&&x.attore===i);
        o.push({i,tipo:'az',key:`${g.ruoli[i]}|N${k}|${fatte[i]?1:0}`,obs:mie.reduce((a,x)=>a+pt(x),0)});fatte[i]+=mie.length}}
    else{const cand=new Set(E.filter(e=>e.k==='ballottaggio').at(-1)?.cand||[]); // l'ultimo ballottaggio del giorno (il narratore può tornare indietro)
      for(const i of vivi){const ro=g.ruoli[i],kk=`${ro}|${Math.min(nA,12)}`;
        o.push({i,tipo:'lin',key:kk,obs:E.some(e=>e.k==='morte'&&e.i===i&&e.c==='linciaggio')?1:0});
        const linc=E.find(e=>e.k==='morte'&&e.c==='linciaggio'),vinto=OPZ.duello&&cand.has(i)&&linc&&linc.i!==i&&L[linc.i]!==L[i]; // duello vinto contro un avversario
        o.push({i,tipo:'bal',key:kk,obs:cand.has(i)&&!vinto?1:0});
        const mie=G.filter(x=>x.t===t&&x.attore===i);if(mie.length||ro==='rosicone')o.push({i,tipo:'az',key:`${ro}|G`,obs:mie.reduce((a,x)=>a+pt(x),0)})}
      for(const x of VB.filter(x=>x.t===t&&x.conta))o.push({i:x.i,tipo:'vb',key:`${g.ruoli[x.i]}|${Math.min(nA,12)}`,obs:x.rel});
      // prima votazione (versione E, oggi non usata: peso 0): stesse regole, solo i vivi del villaggio
      for(const e of E){if(e.k!=='voto'||e.fase!=='nom'||!alive[e.i]||!buono(e.i))continue;const cj=bersaglio(e.j);
        if(cj!==0)o.push({i:e.i,tipo:'vn',key:`${g.ruoli[e.i]}|${Math.min(nA,12)}`,obs:cj>0?1:0})}}
    for(const e of E){if(e.k==='morte')alive[e.i]=false;if(e.k==='resurrezione')alive[e.i]=true}}
  return o}
export const TIPI=['lin','bal','az','vb','vn'];
// per chi vota dal villaggio: +1 = linciarlo aiuta (Lupi e alleati, solitari che il villaggio deve eliminare), −1 = innocente o Matto (linciato vince), 0 = non si sa (ruoli variabili: Mitomane, Trainer, Avvochad, Pengwin)
const NEMICI_SOLI=new Set(['wendigo','piromane','ludopatico','bassotto','cavbassotto','criceto']); // il Criceto vivo a fine partita ruba la vittoria a tutti
const parteBersaglio=(g,L,j)=>L[j]==='lupi'||NEMICI_SOLI.has(g.ruoli[j])?1:L[j]==='villaggio'||g.ruoli[j]==='matto'?-1:0;
/** voti al ballottaggio di un referto, con il motivo quando non contano (16/12).
 * Contano solo i voti dei vivi del villaggio nell'ultimo ballottaggio del giorno (il narratore può tornare indietro),
 * e solo se il duello è tra un nemico del villaggio e un innocente (o il Matto). obs: +1 giusto, −1 sbagliato.
 * Voto RELATIVO (scelta di Giacomo, 16/12): rel = obs − media degli obs dei voti che contano nello stesso giro.
 *   Se votate tutti uguale nessuno prende niente: conta aver visto giusto quando altri sbagliavano (e viceversa).
 * Ordine di voto (se il narratore lo segna, campo ord del voto): chi vota quando il risultato del giro è già deciso
 *   non conta ("il risultato era già deciso"); il voto che lo chiude ha chiude:true.
 * [{t,giro,i,j,altro,conta,motivo,obs,rel,ord,chiude}] */
const peso=(g,i)=>i===g.sindaco?2:1;
export function votiBallottaggio(g){
  const n=g.ruoli.length,L=lati(g.ruoli),alive=Array(n).fill(true),out=[];
  for(const [t,E] of fasi(g)){
    if(t[0]==='G'){const ib=E.map(e=>e.k).lastIndexOf('ballottaggio'),cand=ib>=0?E[ib].cand:null,giorno=[];
      if(cand?.length===2)for(const e of E.slice(ib+1)){if(e.k!=='voto'||e.fase!=='ball'||!cand.includes(e.j))continue;
        const i=e.i,altro=cand[0]===e.j?cand[1]:cand[0],cj=parteBersaglio(g,L,e.j),ca=parteBersaglio(g,L,altro);let motivo=null;
        if(!alive[i])motivo='eri morto';
        else if(cand.includes(i))motivo='eri al ballottaggio';
        else if(L[i]==='lupi')motivo='sei della squadra dei Lupi';
        else if(L[i]!=='villaggio')motivo='hai un obiettivo tuo';
        else if(cj===0||ca===0)motivo='un candidato ha una parte incerta';
        else if(cj===ca)motivo='candidati della stessa parte';
        giorno.push({t,giro:e.giro??0,i,j:e.j,altro,conta:!motivo,motivo,obs:motivo?0:cj>0?1:-1,rel:0,...(Number.isFinite(e.ord)?{ord:e.ord}:{})})}
      const giri={};for(const x of giorno)(giri[x.giro]||(giri[x.giro]=[])).push(x);
      for(const G of Object.values(giri)){
        if(G.every(x=>Number.isFinite(x.ord))){const S=G.slice().sort((a,b)=>a.ord-b.ord),c={};let resto=S.reduce((a,x)=>a+peso(g,x.i),0),chiuso=false;
          for(const x of S){if(chiuso){if(x.conta){x.conta=false;x.motivo='il risultato era già deciso';x.obs=0}continue}
            c[x.j]=(c[x.j]||0)+peso(g,x.i);resto-=peso(g,x.i);const [a,b]=cand.map(k=>c[k]||0);if(Math.abs(a-b)>resto){chiuso=true;x.chiude=true}}}
        const V=G.filter(x=>x.conta),m=V.length?V.reduce((a,x)=>a+x.obs,0)/V.length:0;for(const x of V)x.rel=x.obs-m}
      out.push(...giorno)}
    for(const e of E){if(e.k==='morte')alive[e.i]=false;if(e.k==='resurrezione')alive[e.i]=true}}
  return out}
/** punti di ogni voto al ballottaggio che conta: 10·peso·(voto relativo − atteso per il ruolo in quella situazione) */
export function puntiVoti(g,A,W=PESI_BRAVURA){
  const nA={};{const n=g.ruoli.length,alive=Array(n).fill(true);for(const [t,E] of fasi(g)){nA[t]=alive.filter(Boolean).length;for(const e of E){if(e.k==='morte')alive[e.i]=false;if(e.k==='resurrezione')alive[e.i]=true}}}
  return votiBallottaggio(g).map(x=>x.conta?{...x,punti:10*W.vb*(x.rel-tasso(A,{tipo:'vb',key:`${g.ruoli[x.i]}|${Math.min(nA[x.t],12)}`}))}:{...x,punti:0})}
/** tassi attesi per occasione, da partite simulate con giocatori uguali (per formazione) */
export function nuoviTassi(){return {k:{},r:{},vin:{}}}
export function imparaTassi(A,g,P=PUNTI){
  for(const x of occasioni(g,P)){const ro=x.key.split('|')[0];for(const [m,kk] of [[A.k,x.tipo+'|'+x.key],[A.r,x.tipo+'|'+ro]]){const a=m[kk]||(m[kk]=[0,0]);a[0]++;a[1]+=x.obs}}
  g.ruoli.forEach((ro,i)=>{const a=A.vin[ro]||(A.vin[ro]=[0,0]);a[0]++;a[1]+=(g.vincenti||[]).includes(i)?1:0})}
const MT=20;
function tasso(A,x){const ro=x.key.split('|')[0],r=A.r[x.tipo+'|'+ro],k=A.k[x.tipo+'|'+x.key];
  const base=r?r[1]/r[0]:0;return k?(k[1]+MT*base)/(k[0]+MT):base}
/** pesi in punti: vittoria (esito − attesa), linciato, ballottaggio, giocate (già in punti), voti al ballottaggio, voti alla prima votazione */
// Versione "equilibrata" (consigliata, PUNTEGGIO.md §3): giocate 1, linciato 0,5, ballottaggio 0,5 (non conta se vinci il duello),
// vittoria 0,1 (= 10 punti a vittoria inattesa, come la colonna Squadra di oggi). Voti (solo se registrati) 1 e 1.
// Versione "pura" (i pesi migliori per riconoscere la bravura nel simulatore): OPZ.duello=false, PESI_PURA.
// 16/12, scelta di Giacomo (§4.1): ballottaggio 0 (al tavolo il forte ci va per parlare), voto al ballottaggio 1 quando c'è, prima votazione 0.
export const PESI_BRAVURA={vin:0.1,lin:0.5,bal:0,az:1,vb:1,vn:0};
export const PESI_D_15DIC={vin:0.1,lin:0.5,bal:0.5,az:1,vb:1,vn:1}; // la versione D della notte del 15/12, per confronto
export const PESI_PURA={vin:0,lin:0.5,bal:1,az:1,vb:1,vn:1};
/** componenti centrate per giocatore: {vin,lin,bal,az,vb,vn} (lin e bal col segno: positivo = meglio delle attese) */
export function componentiB(g,A,P=PUNTI){
  const n=g.ruoli.length,c=[...Array(n)].map(()=>({vin:0,lin:0,bal:0,az:0,vb:0,vn:0}));
  for(const x of occasioni(g,P)){const d=x.obs-tasso(A,x),seg=(x.tipo==='lin'||x.tipo==='bal')&&!VUOLE_LINCIAGGIO.has(g.ruoli[x.i])?-1:1;c[x.i][x.tipo]+=seg*d}
  g.ruoli.forEach((ro,i)=>{const a=A.vin[ro];c[i].vin=((g.vincenti||[]).includes(i)?1:0)-(a?a[1]/a[0]:0)});
  return c}
export function puntiBravura(g,A,W=PESI_BRAVURA,P=PUNTI){
  return componentiB(g,A,P).map((c,i)=>{const sq=100*W.vin*c.vin,tu=10*(W.lin*c.lin+W.bal*c.bal+W.az*c.az+W.vb*c.vb+W.vn*c.vn); // in punti: ×10
    return {i,ruolo:g.ruoli[i],vinto:(g.vincenti||[]).includes(i)?1:0,squadra:sq,tu,tot:sq+tu,c}})}

/* ---------- relazioni: chi ha aiutato o danneggiato chi (per il racconto e per "nemesi" e "angelo custode") ---------- */
// [{t,da,a,cosa,segno}] segno +1 = aiuto, −1 = danno, dal punto di vista di "a"
export function relazioni(g){
  const L=lati(g.ruoli),out=[],vivi=Array(g.ruoli.length).fill(true);
  for(const x of giocate(g)){const aiuto=x.cosa==='salva'||(x.cosa==='resuscita');out.push({t:x.t,da:x.attore,a:x.bersaglio,cosa:x.cosa,segno:aiuto?1:-1})}
  for(const [t,E] of fasi(g)){
    for(const e of E){if(e.k==='morte'&&e.c==='lupi')for(let w=0;w<g.ruoli.length;w++)if(vivi[w]&&g.ruoli[w]==='lupo')out.push({t,da:w,a:e.i,cosa:'sbranato',segno:-1});
      if(e.k==='morte'&&e.c==='linciaggio'){const b=E.filter(x=>x.k==='ballottaggio').at(-1);const o=b?.cand?.find(x=>x!==e.i);if(o!=null)out.push({t,da:o,a:e.i,cosa:'duello',segno:-1})}}
    for(const e of E){if(e.k==='morte')vivi[e.i]=false;if(e.k==='resurrezione')vivi[e.i]=true}}
  return out}
/** nemesi e angelo custode di una serata, per nome: {nome:{nemesi:{nome,volte},custode:{nome,volte}}} */
export function legami(referti){const D={},vis={},nm=(g,i)=>{const x=(g.nomi?.[i]||'').trim();if(x)vis[x.toLowerCase()]||=x;return x.toLowerCase()};
  for(const g of referti)for(const r of relazioni(g)){const a=nm(g,r.a),d=nm(g,r.da);if(!a||!d||a===d)continue;
    const x=D[a]||(D[a]={});const y=x[d]||(x[d]={danni:0,aiuti:0});if(r.segno<0)y.danni++;else y.aiuti++}
  const out={};for(const [a,x] of Object.entries(D)){const e=Object.entries(x);const ne=e.sort((p,q)=>q[1].danni-p[1].danni)[0],cu=e.slice().sort((p,q)=>q[1].aiuti-p[1].aiuti)[0];
    out[vis[a]]={nemesi:ne&&ne[1].danni>=2?{nome:vis[ne[0]],volte:ne[1].danni}:null,custode:cu&&cu[1].aiuti>=1?{nome:vis[cu[0]],volte:cu[1].aiuti}:null}}
  return out}

/** voti decisivi per un linciaggio di un nemico del villaggio, nell'ultimo giro del ballottaggio (il sindaco vale doppio).
    Con l'ordine di voto: il voto giusto che ha chiuso il risultato. Senza: i voti giusti senza i quali il linciaggio non
    sarebbe passato. PV = puntiVoti(g,…); restituisce gli elementi di PV. */
export function votiDecisivi(g,PV,giusti=true){const out=[],ok=x=>x.conta&&(giusti?x.obs>0:x.obs<0);
  for(const m of (g.eventi||[]).filter(e=>e.k==='morte'&&e.c==='linciaggio')){const del=PV.filter(x=>x.t===m.t);if(!del.length)continue;
    const giro=Math.max(...del.map(x=>x.giro)),ult=del.filter(x=>x.giro===giro),w=i=>peso(g,i);
    if(ult.some(x=>x.chiude)){for(const x of ult)if(x.chiude&&ok(x)&&x.j===m.i)out.push(x);continue}
    const pro=ult.filter(x=>x.j===m.i).reduce((a,x)=>a+w(x.i),0),contro=ult.filter(x=>x.j!==m.i).reduce((a,x)=>a+w(x.i),0);
    for(const x of ult)if(ok(x)&&x.j===m.i&&pro-w(x.i)<=contro)out.push(x)}
  return out}
/** voti fatali (errori gravi): come i decisivi, ma hanno mandato al rogo un innocente (o il Matto) al posto di un nemico del villaggio */
export const votiFatali=(g,PV)=>votiDecisivi(g,PV,false);
/** nomi delle giocate per lo schermo */
export const NOME_GIOCATA={veggente:'guarda il Criceto e lo fa morire',trova:'trova un cattivo',giustiziere:'colpo del Giustiziere',salva:'salva dai Lupi',inganna:'inganna il Veggente',wendigo:'il Wendigo indovina',
  boia:'il Boia indovina','boia-errore':'il Boia sbaglia',rosicone:'vendetta del Rosicone',resuscita:'resuscita',cavnero:'il Cavaliere Nero colpisce'};
