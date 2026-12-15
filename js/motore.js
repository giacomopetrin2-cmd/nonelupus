// Motore delle regole di NONè Lupus. Funzioni pure sullo stato S della partita: nessun accesso al DOM.
// Le interpretazioni dei punti non chiari del regolamento sono elencate in regolamento/DUBBI.md (D1…D24).
import {R,RB} from './ruoli.js?v=102';

/* Azioni notturne.
   n: quanti giocatori si indicano · self: può indicare se stesso · dead: indica un morto
   once: una volta a partita (può saltare) · opt: può non fare nulla · guess: deve dire un ruolo
   choice: deve scegliere un'opzione · info: il narratore deve dare una risposta
   say: cosa dice il narratore · verb: cosa fa sul bersaglio (per il diario) */
export const AZ={
  illusionista:{n:1,say:'indica chi bloccare stanotte',verb:'blocca'},
  spaccino:{n:1,say:'indica chi corrompere: il suo potere stanotte colpisce chi sta a destra del suo bersaglio',verb:'corrompe'},
  corriere:{n:2,say:'indica i due giocatori da scambiare',verb:'scambia'},
  trainer:{n:1,say:'indica chi allenare stanotte',verb:'potenzia'},
  cavaliere:{n:1,say:'indica chi proteggere (non se stesso)',verb:'protegge'},
  cangiante:{n:1,self:true,say:'indica chi proteggere: anche te stesso, ma non la stessa persona della notte scorsa',verb:'protegge'},
  cavnero:{n:1,say:'indica chi “proteggere”',verb:'“protegge”'},
  cavbassotto:{n:1,say:'indica chi “proteggere”',verb:'“protegge”',first:'Prima notte: indicagli chi è il Bassotto.'},
  prostituta:{n:1,say:'indica da chi passare la notte',verb:'passa la notte da'},
  massoni:{n:0,say:'guardatevi: siete i Massoni. Poi chiudete gli occhi',verb:''},
  avvochad:{n:1,say:'indica il tuo cliente',verb:'difende'},
  ammaestratore:{n:1,once:true,say:'vuoi usare il tuo potere? Se sì, indica chi i Lupi devono sbranare',verb:'ordina ai Lupi di sbranare'},
  lupo:{n:1,opt:true,say:'scegliete insieme chi sbranare',verb:'sbranano'},
  bassotto:{n:1,once:true,choice:['Uccide','Converte'],say:'vuoi agire stanotte? Se sì, indica chi e se uccidere o convertire',verb:''},
  wendigo:{n:1,guess:true,say:'indica un giocatore e dimmi che ruolo pensi che abbia',verb:'tenta di indovinare'},
  ape:{n:1,once:true,say:'vuoi pungere stanotte? Se sì, indica chi',verb:'punge'},
  piromane:{n:1,choice:['Cosparge','Accende tutti'],say:'indica chi cospargere di benzina, oppure fammi segno che accendi',verb:''},
  ludopatico:{n:1,say:'indica chi contagiare',verb:'contagia'},
  boia:{n:1,once:true,guess:true,say:'vuoi tentare stanotte? Se sì, indica un giocatore e dimmi il suo ruolo',verb:'tenta di indovinare'},
  giustiziere:{n:1,once:true,say:'vuoi sparare stanotte? Se sì, indica a chi',verb:'spara a'},
  vampiro:{n:1,say:'indica chi trasformare nel tuo compagno',verb:'morde'},
  uncino:{n:1,say:'indica a chi legarti',verb:'si lega a'},
  insinuo:{n:1,say:'indica chi ingannare: se il Veggente lo controlla, la risposta si inverte',verb:'insinua su'},
  mitomane:{n:1,say:'indica di chi copiare il ruolo',verb:'copia'},
  veggente:{n:1,info:true,say:'indica chi vuoi scoprire',verb:'scruta'},
  strega:{n:1,info:true,say:'indica chi vuoi scoprire',verb:'scruta'},
  investigatore:{n:1,info:true,say:'indica chi interrogare',verb:'interroga'},
  medium:{n:1,dead:true,info:true,say:'indica un morto da consultare',verb:'consulta'},
  playlover:{n:2,info:true,say:'indica due giocatori',verb:'confronta'},
  becchino:{n:0,info:true,guess:true,say:'dimmi il nome di un ruolo: ti dirò se è vivo o morto',verb:''},
  angelo:{n:1,once:true,dead:true,say:'vuoi resuscitare qualcuno? Se sì, indica un morto',verb:'resuscita'},
};

const SI='<img class="ico" src="img/icone/si.webp" alt="" width="20" height="20">',NO='<img class="ico" src="img/icone/no.webp" alt="" width="20" height="20">'; // risposte al narratore
const WOLFISH=new Set(['lupo']); // D1: nel conteggio della vittoria contano come Lupi solo i Lupi veri

export function newState(roles,names=[]){
  const n=roles.length;
  return {n,names:names.slice(0,n),base:roles.slice(),role:roles.slice(),alive:Array(n).fill(true),
    night:0,phase:'lobby',step:0,act:{},used:{},druido:{},gas:{},ludo:{},mate:{},client:null,link:null,linkDue:null,
    apeDie:null,log:[],reveal:false,callDead:true,winner:null,pending:[],notes:[],lynch:null,rosicone:null,mayor:null,order:null};
}
const team0=id=>RB[id].f;
/** squadra attuale del giocatore i: l, v, oppure l'id del solitario */
export function team(S,i){
  const vt=S.night===1&&S.act?.vampiro?.t?.[0];
  if(S.mate[i]||(vt===i&&holders(S,'vampiro').some(h=>S.alive[h])))return 'l';
  const id=S.role[i],f=team0(id);
  if(id==='avvochad'){const c=S.client!=null?S.client:S.act?.avvochad?.t?.[0];return c!=null&&c!==i?team(S,c):'x'}
  if(id==='cavbassotto'||id==='bassotto')return 'bassotto';
  if(id==='trainer')return 'v'; // regola della casa: il regolamento non lo dice
  if(f==='s')return id;
  return f; // l, v, x
}
export const holders=(S,id)=>S.role.map((r,i)=>r===id?i:-1).filter(i=>i>=0);
export const aliveHolders=(S,id)=>holders(S,id).filter(i=>S.alive[i]);
const right=(S,i)=>{for(let k=1;k<=S.n;k++){const j=(i+k)%S.n;if(S.alive[j])return j}return i};

/* Gerarchia della notte: fasce in ordine di chiamata. Dentro ogni fascia vale l'ordine_notte di ruoli.json. */
export const TIERS=[
  [0,1.4,'Prima di tutto: chi blocca i poteri'],
  [1.5,2.9,'I Lupi (e chi comanda o caccia con loro)'],
  [3,4.9,'Chi devia o potenzia'],
  [5,9.9,'Chi protegge o sceglie un alleato'],
  [10,20.9,'Chi uccide, marchia o si lega da solo'],
  [21,22.9,'Chi inganna o copia'],
  [23,28.9,'Chi indaga'],
  [29,99,'Per ultimo: chi resuscita'],
];
export const tierOf=o=>TIERS.findIndex(([a,b])=>o>=a&&o<=b);
/** ordine di chiamata dei ruoli presenti in partita (con eventuale ordine personalizzato S.order) */
export function callOrder(S){
  const ids=[...new Set(S.role.concat(S.base))].filter(id=>RB[id].o>0&&id!=='massoni');
  const def=ids.sort((a,b)=>RB[a].o-RB[b].o);
  if(!S.order)return def;
  return S.order.filter(id=>def.includes(id)).concat(def.filter(id=>!S.order.includes(id)));
}
/** I passi della notte corrente, in ordine. fake = il ruolo è tutto morto: il narratore lo chiama lo stesso per non dare indizi.
    Notte 0 = presentazione: ogni ruolo speciale apre gli occhi e si fa riconoscere, nessuno agisce. */
export function steps(S){
  const n=S.night,out=[];
  if(n===0){
    const ids=[...new Set(S.role)].filter(id=>id!=='villico');
    const o=id=>RB[id].o||(id==='massoni'?9:50);
    for(const id of ids.sort((a,b)=>o(a)-o(b)))out.push({id,intro:true});
    return out;
  }
  for(const id of callOrder(S)){const r=RB[id];
    if(r.w==='Prima notte'&&n!==1&&!(r.id==='avvochad'&&S.client==null))continue;
    if(r.w==='Seconda notte'&&n!==2)continue;
    const live=aliveHolders(S,r.id);
    // chi ha già usato il suo potere unico si chiama lo stesso a vuoto: se smettesse di essere chiamato, il tavolo capirebbe che l'ha usato
    const usato=r.w==='Una volta'&&S.used[r.id]!=null&&S.used[r.id]!==n;
    if(!live.length&&!S.callDead)continue;
    if(usato&&!S.callDead)continue;
    out.push({id:r.id,fake:!live.length||usato,usato:usato&&!!live.length});
  }
  return out;
}

/* --- effetti della notte, calcolati dalle scelte già fatte (S.act) --- */
const A=(S,id)=>S.act[id]||{};
const T=(S,id)=>A(S,id).t||[];
const did=(S,id)=>{const a=A(S,id);return !a.skip&&(a.t?.length||a.c||a.g)};
function blockedSet(S){const b=new Set();const i=T(S,'illusionista')[0];if(i!=null&&aliveHolders(S,'illusionista').length)b.add(i);return b}
/** il potere di questo ruolo stanotte è bloccato? (i Lupi solo se tutti i Lupi vivi sono bloccati) */
export function isBlocked(S,id){
  if(id==='illusionista')return false;
  const b=blockedSet(S),h=aliveHolders(S,id);
  return h.length>0&&h.every(i=>b.has(i));
}
function corrupted(S,id){
  const c=T(S,'spaccino')[0];if(c==null||!aliveHolders(S,'spaccino').length||isBlocked(S,'spaccino'))return false;
  return aliveHolders(S,id).includes(c);
}
function swapPair(S){const t=T(S,'corriere');if(t.length===2&&aliveHolders(S,'corriere').length&&!isBlocked(S,'corriere'))return t;return null}
/** bersaglio effettivo di un'azione, dopo Spaccino (scivola a destra) e Corriere (scambio) */
export function eff(S,id,raw){
  if(raw==null)return raw;
  let t=raw;
  if(id!=='spaccino'&&id!=='corriere'&&id!=='veggente'&&corrupted(S,id))t=right(S,t); // sul Veggente lo Spaccino non sposta: gli dà la risposta sbagliata (answer)
  const sw=swapPair(S);
  if(sw&&id!=='corriere'&&id!=='illusionista'&&id!=='spaccino'){if(t===sw[0])t=sw[1];else if(t===sw[1])t=sw[0]}
  return t;
}
function boosted(S){const t=T(S,'trainer')[0];if(t==null||!aliveHolders(S,'trainer').length||isBlocked(S,'trainer'))return null;return S.role[t]}

/** Risposta da dare (o effetto da annunciare) per il passo id, se c'è. */
/* Come risultano al Veggente (e al Medium): domanda «è cattivo?», SÌ/NO. Fonte: regolamento/COME-GIOCA-IL-CERBERO.md §4 */
export const EVIL=new Set(['lupo','wendigo','piromane','illusionista','boia','bassotto','strega','spaccino','ludopatico']);
export function answer(S,id){
  const a=A(S,id),t=a.t||[];
  if(isBlocked(S,id))return {txt:'Bloccato dall’Illusionista: nessun effetto. Fai segno di niente.',blocked:true};
  const nm=i=>`n. ${i+1}${S.names[i]?' '+S.names[i]:''}`;
  const lie=corrupted(S,id)&&id==='veggente';
  if(id==='veggente'&&t.length){const x=eff(S,id,t[0]),r=S.role[x];
    if(boosted(S)==='veggente')return {txt:`${nm(t[0])}: è ${RB[r].n}`,sub:`Potenziato dal Personal Trainer: digli il ruolo esatto.${r==='criceto'?' Il Criceto muore all’alba (guardato dal Veggente).':''}`};
    let wolf=EVIL.has(r);                       // risulta “cattivo” (come al Cerbero), non solo i Lupi
    if(aliveHolders(S,'insinuo').length&&eff(S,'insinuo',T(S,'insinuo')[0])===x&&!isBlocked(S,'insinuo'))wolf=!wolf; // l'Insinuo INVERTE il risultato
    if(lie)wolf=!wolf;
    return {evil:wolf,txt:`${nm(t[0])}: ${wolf?SI+' SÌ, è cattivo':NO+' NO, è buono'}`,sub:`${r==='criceto'?'È il Criceto Mannaro: muore all’alba (guardato dal Veggente). ':''}Ruolo vero: ${RB[r].n}${lie?' · risposta falsata dallo Spaccino':''}${x!==t[0]?' · deviato su n. '+(x+1):''}`}}
  if(id==='strega'&&t.length){const x=eff(S,id,t[0]),r=S.role[x];return {txt:`${nm(t[0])}: ${r==='veggente'?'SÌ, è il Veggente':r==='cavaliere'||r==='cangiante'?'SÌ, è il '+RB[r].n:'NO, né Veggente né Cavaliere'}`,sub:`Ruolo vero: ${RB[r].n}`}}
  if(id==='investigatore'&&t.length){const x=eff(S,id,t[0]),r=S.role[x];return {txt:`${nm(t[0])}: ${r==='villico'||r==='lupo'?NO+' NO, nessun ruolo speciale':SI+' SÌ, ha un ruolo speciale'}`,sub:`Ruolo vero: ${RB[r].n}`}}
  if(id==='medium'&&t.length){const r=S.role[t[0]];return {evil:EVIL.has(r),txt:`${nm(t[0])}: ${EVIL.has(r)?SI+' SÌ, era cattivo':NO+' NO, era buono'}`,sub:`Ruolo: ${RB[r].n}`}}
  if(id==='playlover'&&t.length===2){const x=eff(S,id,t[0]),y=eff(S,id,t[1]);const fa=team(S,x),fb=team(S,y);return {txt:fa===fb&&fa!=='x'?SI+' SÌ, stessa fazione':NO+' NO, fazioni diverse',sub:`${RB[S.role[x]].n} e ${RB[S.role[y]].n}`}}
  if(id==='becchino'&&a.g){const h=[...new Set([...S.base.map((r,i)=>r===a.g?i:-1),...holders(S,a.g)])].filter(i=>i>=0).filter(i=>S.base[i]===a.g||S.role[i]===a.g);const vivo=i=>S.alive[i]&&S.role[i]===a.g;return {txt:!h.length?`${RB[a.g].n}: non è in gioco`:h.some(vivo)?`${RB[a.g].n}: è VIVO`:`${RB[a.g].n}: è MORTO`}}
  if((id==='wendigo'||id==='boia')&&t.length&&a.g){const x=eff(S,id,t[0]),ok=S.role[x]===a.g;
    return {txt:ok?`Ha indovinato: ${nm(x)} è ${RB[a.g].n}`:`Sbagliato: ${nm(x)} non è ${RB[a.g].n}`,sub:id==='boia'?(ok?'Il bersaglio morirà all’alba.':'Il Boia morirà all’alba.'):(ok?'Il bersaglio morirà all’alba.':'Non succede niente.')}}
  if(id==='mitomane'&&t.length){const x=eff(S,id,t[0]);return {txt:`Copia il ruolo di ${nm(x)}: ${RB[S.role[x]].n}`,sub:'Mostragli la sua nuova carta o diglielo all’orecchio.'}}
  if(id==='lupo'&&S.forced!=null)return {txt:`L’Ammaestratore obbliga i Lupi a sbranare ${nm(S.forced)}`,sub:'Indica tu la vittima ai Lupi.'};
  return null;
}

/** Calcola i morti e gli effetti dell'alba. Non modifica S: restituisce {deaths:[{i,why}],notes:[],apply(S)} */
export function dawn(S){
  const deaths=new Map(),notes=[],ops=[];
  const add=(i,why)=>{if(i==null||!S.alive[i])return;deaths.set(i,(deaths.has(i)?deaths.get(i)+' · ':'')+why)};
  const nm=i=>`n. ${i+1}${S.names[i]?' '+S.names[i]:''}`;
  const boost=boosted(S);
  const ok=id=>aliveHolders(S,id).length>0&&!isBlocked(S,id)&&did(S,id);
  const pid=['cavaliere','cangiante'].find(ok),cav=pid?eff(S,pid,T(S,pid)[0]):null;
  ops.push(s=>s.lastProt=ok('cangiante')?T(S,'cangiante')[0]:null);
  const prost=aliveHolders(S,'prostituta')[0];
  const host=prost!=null&&ok('prostituta')?eff(S,'prostituta',T(S,'prostituta')[0]):null;
  const druido={...S.druido};
  // un attacco: protezioni e vite extra
  const attack=(i,why,{wolves=false,pierce=false}={})=>{
    if(i==null||!S.alive[i])return;
    if(wolves){
      if(S.role[i]==='wendigo'){notes.push(`I Lupi hanno attaccato ${nm(i)}, ma il Wendigo non può essere sbranato.`);return}
      if(S.role[i]==='piromane'){notes.push(`I Lupi hanno attaccato ${nm(i)}, ma il Piromane non può essere sbranato.`);return}
      if(S.role[i]==='criceto'){notes.push(`I Lupi hanno attaccato ${nm(i)}, ma il Criceto Mannaro non può essere sbranato.`);return} // regola del Cerbero
      if(i===cav&&boost!=='lupo'){notes.push(`Il ${RB[pid].n} ha salvato ${nm(i)} dai Lupi.`);return}
      if(i===prost&&host!=null&&team(S,host)==='v'){notes.push(`I Lupi hanno cercato la Prostituta, ma era al sicuro da ${nm(host)}.`);return}
    }else if(i===cav&&(boost==='cavaliere'||boost==='cangiante')){notes.push(`Il ${RB[pid].n} potenziato ha salvato ${nm(i)} (${why}).`);return}
    if(S.role[i]==='druido'&&!druido[i]&&!pierce){druido[i]=1;notes.push(`${nm(i)} (Druido) ha perso la prima vita: ${why}.`);ops.push(s=>s.druido[i]=1);return}
    add(i,why);
  };
  // Ape che muore la notte dopo aver punto
  if(S.apeDie&&S.apeDie.night===S.night)add(S.apeDie.i,'l’Ape muore dopo aver punto');
  // Capitano Uncino linciato ieri: muore il legato
  if(S.linkDue===S.night&&S.link!=null)add(S.link,'legato al Capitano Uncino linciato');
  // Cavalieri neri sulla stessa persona del Cavaliere
  for(const id of ['cavnero','cavbassotto'])if(ok(id)&&cav!=null&&eff(S,id,T(S,id)[0])===cav)add(cav,`protetto sia dal Cavaliere sia dal ${RB[id].n}`);
  // Lupi
  if(aliveHolders(S,'lupo').length&&!isBlocked(S,'lupo')){
    const fo=S.forced!=null&&!isBlocked(S,'ammaestratore')?S.forced:null; // l'ordine non vale se l'Illusionista blocca l'Ammaestratore
    const raw=fo!=null?fo:T(S,'lupo')[0];
    if(raw!=null&&(fo!=null||!A(S,'lupo').skip))attack(eff(S,'lupo',raw),'sbranato dai Lupi',{wolves:true});
  }
  // Criceto Mannaro (regola del Cerbero): muore se il Veggente lo guarda, la notte stessa. Vale per chiunque abbia ora il ruolo di Veggente.
  if(ok('veggente')){const x=eff(S,'veggente',T(S,'veggente')[0]);if(x!=null&&S.role[x]==='criceto')add(x,'guardato dal Veggente')}
  if(ok('giustiziere')&&S.used.giustiziere===S.night)attack(eff(S,'giustiziere',T(S,'giustiziere')[0]),'colpito dal Giustiziere');
  if(ok('ape')&&S.used.ape===S.night){attack(eff(S,'ape',T(S,'ape')[0]),'punto dall’Ape');const ap=aliveHolders(S,'ape')[0];ops.push(s=>s.apeDie={i:ap,night:S.night+1})}
  if(ok('bassotto')&&S.used.bassotto===S.night){const x=eff(S,'bassotto',T(S,'bassotto')[0]);
    if(A(S,'bassotto').c==='Converte'){if(['wendigo','piromane'].includes(S.role[x]))notes.push(`${nm(x)} non può essere convertito: il potere del Bassotto va a vuoto.`);else if(x===cav)notes.push(`Il ${RB[pid].n} ha protetto ${nm(x)} dalla conversione.`);else{ops.push(s=>{if(s.alive[x]){s.role[x]='bassotto';s.log.push(`${nm(x)} è stato convertito in Bassotto`)}});notes.push(`${nm(x)} viene convertito in Bassotto: diglielo all’orecchio o mostragli la carta.`)}}
    else attack(x,'attaccato dal Bassotto')}
  if(ok('wendigo')&&A(S,'wendigo').g){const x=eff(S,'wendigo',T(S,'wendigo')[0]);if(S.role[x]===A(S,'wendigo').g)attack(x,'indovinato dal Wendigo')}
  if(ok('boia')&&S.used.boia===S.night&&A(S,'boia').g){const x=eff(S,'boia',T(S,'boia')[0]);if(S.role[x]===A(S,'boia').g)attack(x,'indovinato dal Boia',{pierce:true});else add(aliveHolders(S,'boia')[0],'il Boia ha sbagliato ruolo')}
  if(ok('piromane')){const c=A(S,'piromane').c;
    if(c==='Accende tutti'){for(const k of Object.keys(S.gas))attack(+k,'bruciato dal Piromane',{pierce:true});ops.push(s=>s.gas={})}
    else{const x=eff(S,'piromane',T(S,'piromane')[0]);if(x!=null)ops.push(s=>s.gas[x]=1)}}
  if(ok('ludopatico')){const x=eff(S,'ludopatico',T(S,'ludopatico')[0]);if(x!=null)ops.push(s=>s.ludo[x]=1)}
  if(S.night===1&&ok('vampiro')){const x=eff(S,'vampiro',T(S,'vampiro')[0]);if(x!=null){ops.push(s=>s.mate[x]=1);notes.push(`${nm(x)} è ora il compagno del Vampiro: gioca con i Lupi (diglielo all’orecchio).`)}}
  if(ok('uncino')){const x=eff(S,'uncino',T(S,'uncino')[0]);if(x!=null)ops.push(s=>s.link=x)}
  if(S.client==null&&ok('avvochad')){const x=T(S,'avvochad')[0];if(x!=null)ops.push(s=>s.client=x)}
  if(S.night===2&&ok('mitomane')){const x=eff(S,'mitomane',T(S,'mitomane')[0]),m=aliveHolders(S,'mitomane')[0];if(x!=null)ops.push(s=>{s.role[m]=s.role[x];s.log.push(`${nm(m)} (Mitomane) copia il ruolo ${RB[s.role[x]].n}`)})}
  // Prostituta: muore con il padrone di casa o se è un Lupo
  if(host!=null&&(S.role[host]==='lupo'||S.role[host]==='wendigo'||deaths.has(host)))add(prost,S.role[host]==='lupo'?'ha passato la notte con un Lupo':S.role[host]==='wendigo'?'ha passato la notte con il Wendigo':'ha passato la notte con la vittima');
  // Appestato: muore anche il primo Lupo in senso orario
  for(const [i] of [...deaths])if(S.role[i]==='appestato'){for(let k=1;k<S.n;k++){const j=(i+k)%S.n;if(S.alive[j]&&S.role[j]==='lupo'){add(j,'contagiato dall’Appestato');break}}}
  // Angelo
  let revive=null;
  if(ok('angelo')&&S.used.angelo===S.night){const x=T(S,'angelo')[0];if(x!=null&&!S.alive[x]){revive=x;notes.push(`L’Angelo resuscita ${nm(x)}.`)}}
  return {deaths:[...deaths].map(([i,why])=>({i,why})),notes,revive,apply(s){for(const f of ops)f(s);if(revive!=null){s.alive[revive]=true;s.log.push(`Notte ${s.night}: l’Angelo resuscita ${nm(revive)}`)}}};
}

/** Vittoria? lynched = indice del linciato appena ucciso (per il Matto). Restituisce null oppure {id,t,s,who:[indici]} */
export function winCheck(S,lynched=null){
  const al=S.alive.map((a,i)=>a?i:-1).filter(i=>i>=0),N=al.length;
  const of=pred=>S.role.map((r,i)=>pred(i)?i:-1).filter(i=>i>=0);
  const res=(id,t,s,who)=>{
    const cr=al.find(i=>S.role[i]==='criceto');
    if(cr!=null&&id!=='matto')return {id:'criceto',t:'Vince il Criceto Mannaro!',s:`${t.replace('!','')}, ma il Criceto è sopravvissuto e ruba la vittoria.`,who:[cr]};
    return {id,t,s,who};
  };
  if(lynched!=null&&S.role[lynched]==='matto')return {id:'matto',t:'Vince il Matto!',s:'Si è fatto linciare: ha vinto lui.',who:[lynched]};
  if(!N)return {id:'nessuno',t:'Non è rimasto nessuno',s:'Il villaggio è deserto.',who:[]};
  const w=al.find(i=>S.role[i]==='wendigo');if(w!=null&&N<=2)return res('wendigo','Vince il Wendigo!','È rimasto solo con un altro giocatore.',[w]);
  const p=al.find(i=>S.role[i]==='piromane');if(p!=null&&N<=2)return res('piromane','Vince il Piromane!','È rimasto solo con un altro giocatore.',[p]);
  const lu=al.find(i=>S.role[i]==='ludopatico');if(lu!=null){const inf=al.filter(i=>S.ludo[i]||i===lu).length;if(inf*2>N)return res('ludopatico','Vince il Ludopatico!','La maggioranza dei vivi è Ludopatica.',[lu])}
  const B=al.filter(i=>team(S,i)==='bassotto').length;if(B&&B>=N-B&&!al.some(i=>S.role[i]==='lupo'))return res('bassotto','Vincono i Bassotti!','I Bassotti sono in maggioranza.',of(i=>team(S,i)==='bassotto'));
  const W=al.filter(i=>WOLFISH.has(S.role[i])).length;
  // il villaggio vince solo quando non resta più nessuno che può vincere al posto suo (Lupi, Wendigo, Piromane, Ludopatico, Bassotti)
  const solo=al.filter(i=>['wendigo','piromane','ludopatico'].includes(S.role[i])||team(S,i)==='bassotto');
  if(W===0&&solo.length)return null;
  if(W===0)return res('villaggio','Vince il Villaggio!',S.base.some(r=>['wendigo','piromane','ludopatico','bassotto'].includes(r))?'Sono morti i Lupi e anche chi giocava da solo.':'Tutti i Lupi sono stati eliminati.',of(i=>team(S,i)==='v'));
  if(W>=N-W)return res('lupi','Vincono i Lupi!','I Lupi sono tanti quanti gli altri giocatori vivi.',of(i=>team(S,i)==='l'));
  return null;
}

/* --- setup consigliato in base al numero di giocatori --- */
export function suggest(n){
  const pick=n<=11?'Classica':'Tavolata grande';
  if(n>=8&&n<=14&&typeof PRESETS!=='undefined'){const P=PRESETS.find(x=>x.n===(n<=8?'Piccola e veloce':pick));if(P)return {l:P.l,sp:{...P.r}}}
  const l=n<=7?1:n<=11?2:n<=15?3:4; // UW e Lupus in Tabula: 2 lupi da 8 a 11, poi 3 (o 2 + un ruolo cattivo)
  const base=['veggente','cavaliere'];
  const extra=[['medium'],['indemoniato'],...(n>=15?[['criceto']]:[]),['massoni','massoni'],['strega'],['angelo'],['matto'],['investigatore'],['rosicone'],['prostituta'],['illusionista'],['druido']];
  const sp=[...base];let room=n-l-Math.ceil((n-l)*0.4); // circa il 40% resta Villico semplice
  for(const e of extra){if(sp.length+e.length>room)break;sp.push(...e)}
  const c={};for(const id of sp)c[id]=(c[id]||0)+1;
  return {l,sp:c};
}

/* --- partite preimpostate e bilanciamento --- */
// peso indicativo di ogni ruolo per il Villaggio (positivo) o contro (negativo)
// valori del sistema a punti di Ultimate Werewolf dove esiste un equivalente (fonti in regolamento/BILANCIAMENTO.md); gli altri sono stime nostre (*)
export const PESO={lupo:-6,villico:1,veggente:7,cavaliere:3,cangiante:4/*stima: si protegge*/,medium:3/*stima*/,massoni:2,giustiziere:3,investigatore:3,angelo:4,appestato:3,prostituta:2/*stima*/,ammaestratore:2/*stima*/,rosicone:3,ape:3,playlover:6,becchino:2/*stima*/,druido:3,
  indemoniato:-6,strega:-3,insinuo:-3/*stima*/,cavnero:-3/*stima*/,boia:-3/*stima*/,illusionista:-4/*stima: da noi gioca coi Lupi*/,uncino:-3/*stima*/,spaccino:-4/*stima*/,vampiro:-7,corriere:-4/*stima*/,
  criceto:-2/*stima*/,matto:-1/*UW in conflitto: -2 o +1*/,wendigo:-3/*stima*/,ludopatico:1,piromane:-4/*stima*/,bassotto:-5,cavbassotto:-2/*stima*/,mitomane:-2,trainer:0/*stima*/,avvochad:0/*stima*/};
export function balance(n,l,sp){let p=l*PESO.lupo;let k=0;for(const [id,c] of Object.entries(sp)){p+=PESO[id]*c;k+=c}p+=(n-l-k)*PESO.villico;return p}
export const balanceLabel=p=>p<-5?['Favorevole ai Lupi','l']:p>5?['Favorevole al Villaggio','v']:['Equilibrata','ok']; // UW: vicino a 0; ~+5 per principianti, ~-5 per esperti
// formazioni prese dalle partite vere del Cerbero (regolamento/FORMAZIONI-CERBERO.md, sezione 4)
// formazioni prese dalle partite vere del Cerbero (regolamento/FORMAZIONI-CERBERO.md). diff: 1 facile · 2 media · 3 difficile. st: com'è andata al Cerbero
export const PRESETS=[
  {n:'Piccola e veloce',min:7,max:9,l:2,diff:1,d:'Per pochi giocatori. I Lupi hanno un alleato che confonde il Veggente; il Cavaliere può proteggere anche se stesso. Si muore in fretta: ogni voto conta.',r:{insinuo:1,veggente:1,cangiante:1,giustiziere:1}},
  {n:'Senza traditori',min:6,max:9,l:2,diff:1,d:'Solo Lupi contro villaggio, nessun alleato nascosto. Il villaggio ha un Angelo che riporta in vita un morto e un Druido che sopravvive al primo attacco: partite lunghe, ideali per chi impara.',r:{veggente:1,cavaliere:1,angelo:1,druido:1}},
  {n:'Classica',min:9,max:11,l:2,diff:2,d:'Il villaggio ha chi scopre i Lupi (Veggente), chi protegge (Cavaliere) e chi uccide una volta (Giustiziere). I Lupi hanno un alleato che fa sembrare Lupo un innocente agli occhi del Veggente.',r:{insinuo:1,veggente:1,cavaliere:1,giustiziere:1}},
  {n:'Il Boia tira a indovinare',min:9,max:11,l:2,diff:2,d:'Villaggio con Veggente, Cavaliere e Giustiziere. L’alleato dei Lupi è il Boia: una notte prova a indovinare il ruolo di qualcuno. Se indovina lo uccide, se sbaglia muore lui.',r:{boia:1,veggente:1,cavaliere:1,giustiziere:1}},
  {n:'Notti bloccate',min:9,max:11,l:2,diff:3,d:'Villaggio con Veggente, Cavaliere e Giustiziere. L’alleato dei Lupi blocca ogni notte il potere di un giocatore: protezioni e controlli possono andare a vuoto. Difficile per chi gioca la prima volta.',r:{illusionista:1,veggente:1,cavaliere:1,giustiziere:1}},
  {n:'Protezioni pericolose',min:9,max:11,l:2,diff:2,d:'Villaggio con Veggente, Cavaliere e Giustiziere. L’alleato dei Lupi finge di proteggere: se sceglie la stessa persona del Cavaliere, quella muore. Il Cavaliere deve pensarci due volte.',r:{cavnero:1,veggente:1,cavaliere:1,giustiziere:1}},
  {n:'Traditore silenzioso',min:9,max:11,l:2,diff:1,d:'L’alleato dei Lupi non ha poteri: sembra un Villico e li aiuta solo parlando. Il villaggio ha una Medium che ogni notte scopre se un morto era un Lupo. Partita lenta e ragionata.',r:{indemoniato:1,veggente:1,cavaliere:1,medium:1}},
  {n:'Più ruoli per tutti',min:10,max:12,l:2,diff:2,d:'Villaggio con Veggente, Cavaliere e Giustiziere, più due ruoli al posto di due Villici: chi passa la notte a casa di altri (rischiando) e chi, se viene linciato, fa morire un altro al posto suo.',r:{insinuo:1,veggente:1,cavaliere:1,giustiziere:1,prostituta:1,rosicone:1}},
  {n:'Veggente debole',min:9,max:11,l:2,diff:3,d:'Niente Veggente: l’Investigatore scopre solo se uno ha un ruolo speciale, non se è un Lupo. L’alleato dei Lupi è il Boia. Il villaggio deve ragionare molto di più.',r:{boia:1,investigatore:1,cavaliere:1,giustiziere:1}},
  {n:'Terzo incomodo',min:10,max:12,l:2,diff:2,d:'Oltre ai Lupi c’è il Wendigo, che gioca da solo: ogni notte prova a indovinare il ruolo di qualcuno e, se indovina, lo uccide. Vince se resta l’ultimo. Nessun alleato dei Lupi.',r:{wendigo:1,veggente:1,cavaliere:1,giustiziere:1}},
  {n:'Tre fazioni',min:10,max:12,l:2,diff:3,d:'Lupi con un alleato, più il Wendigo che gioca da solo. Tanti nemici per il villaggio: meglio con un gruppo che ha già giocato.',r:{insinuo:1,wendigo:1,veggente:1,cavaliere:1,giustiziere:1}},
  {n:'Tavolata grande',min:12,max:14,l:3,diff:2,d:'Per tanti giocatori: tre Lupi più un alleato che blocca ogni notte il potere di qualcuno. Quattro cattivi contro otto.',r:{illusionista:1,veggente:1,cavaliere:1,giustiziere:1,medium:1}},
  {n:'Tavolata grande col Wendigo',min:11,max:13,l:2,diff:3,d:'Per tanti giocatori: due Lupi con un alleato, il Wendigo che gioca da solo e un villaggio con più ruoli. Partita lunga e caotica.',r:{insinuo:1,wendigo:1,veggente:1,cavaliere:1,giustiziere:1,prostituta:1}},
];
export const presetWolves=(P,n)=>P.l||suggest(n).l;
export function presetFor(P,n){const r={...P.r};if(P.big&&n>=9)Object.assign(r,P.big);return r}

/* --- abbinamenti: cosa serve a un ruolo per avere senso, e con cosa è più divertente --- */
// NEED: almeno uno di questi deve essere in partita
export const NEED={cavnero:['cavaliere','cangiante'],cavbassotto:['bassotto'],insinuo:['veggente'],strega:['veggente','cavaliere','cangiante'],trainer:['veggente','cavaliere','cangiante'],
  medium:['veggente','investigatore','playlover'],spaccino:['veggente','cavaliere','cangiante','investigatore'],corriere:['veggente','cavaliere','cangiante','investigatore','playlover'],illusionista:['veggente','cavaliere','investigatore','giustiziere']};
// MIX: [ruolo, perché]
export const MIX={
  veggente:[['insinuo','gli fa vedere Lupi dove non ci sono'],['strega','la cerca per farla sbranare'],['indemoniato','lo inganna sembrando innocente']],
  cangiante:[['cavnero','se proteggono la stessa persona, muore'],['trainer','potenziato protegge da tutto']],
  cavaliere:[['cavnero','se proteggono la stessa persona, muore'],['trainer','potenziato protegge da tutto'],['prostituta','due modi di salvarsi la notte']],
  lupo:[['appestato','sbranarlo costa un Lupo'],['ammaestratore','gli impone la vittima'],['druido','il primo morso non basta']],
  medium:[['angelo','scopre chi vale la pena resuscitare']],
  bassotto:[['cavbassotto','il suo alleato segreto (serve)']],
  matto:[['rosicone','due ruoli che giocano col linciaggio']],
  mitomane:[['veggente','da copiare'],['wendigo','copiarlo cambia tutto']],
  playlover:[['avvochad','scopre per chi tifa davvero'],['vampiro','il compagno cambia squadra']],
  becchino:[['veggente','smaschera i falsi Veggenti']],
  uncino:[['rosicone','linciaggi che si pagano cari']],
  corriere:[['veggente','devia le sue indagini'],['cavaliere','sposta la sua protezione']],
  illusionista:[['veggente','lo acceca per una notte'],['giustiziere','gli toglie il colpo']],
  wendigo:[['investigatore','ruoli speciali da indovinare']],
  piromane:[['cavaliere','il fuoco passa sopra le protezioni']],
  ludopatico:[['massoni','gruppi grandi da contagiare']],
  strega:[['cavaliere','lo trova e lo fa fuori']],
  angelo:[['giustiziere','rimedia a un colpo sbagliato']],
};
/** consigli per la selezione corrente: {warn:[testo], mix:[{id,why,from}]} */
export function advice(sp,n=10,l=2){
  const has=id=>(sp[id]||0)>0||id==='lupo'||id==='villico';
  const warn=[],mix=[];
  for(const id of Object.keys(sp)){const need=NEED[id];if(need&&!need.some(has))warn.push(`${RB[id].n} ha senso solo con ${need.map(x=>RB[x].n).join(' o ')}.`)}
  if((sp.massoni||0)===1)warn.push('I Massoni devono essere almeno 2.');
  const prot=['cavaliere','cangiante','angelo'].filter(has);
  if(has('cavaliere')&&has('cangiante'))warn.push('Cavaliere e Cavaliere Cangiante insieme: scegline uno solo.');
  if(has('veggente')&&prot.length>=2)warn.push(`Veggente con ${prot.length} protettori (${prot.map(x=>RB[x].n).join(', ')}): rischia di essere troppo forte. Ultimate Werewolf consiglia al massimo 1 protettore.`);
  if(has('medium')&&!['indemoniato','strega','insinuo','cavnero','boia','illusionista','uncino','spaccino','vampiro','corriere'].some(has))warn.push('Il Medium rende di più se c’è almeno un cattivo speciale (Indemoniato, Strega…): altrimenti trova solo Villici.');
  const seen=new Set();
  for(const id of ['lupo',...Object.keys(sp)])for(const [m,why] of MIX[id]||[])if(!has(m)&&!seen.has(m)){seen.add(m);mix.push({id:m,why,from:id})}
  const k=Object.values(sp).reduce((a,b)=>a+b,0),vill=n-l-k;
  if(n<15&&k>vill+2)warn.push(`Tanti speciali (${k}) e pochi Villici (${vill}): sotto i 15 giocatori si consiglia circa 1 speciale per ogni Villico.`);
  if(n<15&&has('criceto'))warn.push('Criceto Mannaro: al Cerbero lo mettono da 15 giocatori in su.');
  if(n<9)for(const id of ['wendigo','piromane','bassotto','vampiro','ludopatico'])if(has(id))warn.push(`${RB[id].n} in meno di 9 giocatori può sbilanciare tutta la partita.`);
  return {warn,mix:mix.slice(0,6)};
}

/* --- simulatore: tante partite giocate a caso con le regole vere, per stimare chi vince con una formazione ---
   Giocatori ingenui: di notte scelgono a caso (i poteri “una volta” li usano con probabilità 35% per notte);
   il Veggente ricorda le risposte; di giorno il villaggio lincia chi il Veggente ha scoperto (55%), altrimenti
   uno a caso, con i Lupi un po' più sospettati (FIUTO). Numeri indicativi: servono a confrontare formazioni. */
// FIUTO: quanto il villaggio sospetta i Lupi più degli altri. Tarato sul Cerbero: con 1.2 la “Classica” a 10 dà il 47% al villaggio, come nelle loro 15 partite (7 vinte).
const FIUTO=1.2;
export function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pickR=(arr,r)=>arr.length?arr[Math.floor(r()*arr.length)]:null;
function simAct(S,id,known,r){
  const az=AZ[id],h=aliveHolders(S,id);if(!az||!h.length)return;
  const a={};S.act[id]=a;
  if(az.once&&S.used[id]!=null&&S.used[id]!==S.night)return;
  if(az.once&&r()>.35){a.skip=true;return}
  const alive=S.alive.map((x,i)=>x?i:-1).filter(i=>i>=0),dead=S.alive.map((x,i)=>x?-1:i).filter(i=>i>=0);
  let pool=(az.dead?dead:alive).filter(i=>!h.includes(i)||az.self);
  if(id==='lupo')pool=pool.filter(i=>S.role[i]!=='lupo');
  if(id==='cangiante')pool=pool.filter(i=>i!==S.lastProt);
  if(id==='veggente'){const un=pool.filter(i=>!(i in known));if(un.length)pool=un}
  if(az.choice){a.c=id==='piromane'?(Object.keys(S.gas).length>=2&&r()<.4?'Accende tutti':'Cosparge'):(r()<.7?az.choice[0]:az.choice[1])}
  if(az.guess){const ids=[...new Set(S.base)].filter(x=>!h.some(i=>S.role[i]===x));a.g=pickR(ids,r)}
  if(az.n&&!(id==='piromane'&&a.c==='Accende tutti')){if(!pool.length){a.skip=true;return}
    a.t=[pickR(pool,r)];if(az.n===2){const p2=pool.filter(i=>i!==a.t[0]);if(p2.length)a.t.push(pickR(p2,r))}}
  if(az.once)S.used[id]=S.night;
  if(id==='ammaestratore'&&a.t)S.forced=S.role[a.t[0]]!=='lupo'?a.t[0]:null;
  if(id==='veggente'&&a.t){const an=answer(S,'veggente');if(an&&!an.blocked)known[a.t[0]]=!!an.evil}
}
function simLynch(S,known,r){
  const al=S.alive.map((x,i)=>x?i:-1).filter(i=>i>=0);if(r()<.05)return null;
  const seer=aliveHolders(S,'veggente').length>0,found=al.filter(i=>known[i]);
  if(seer&&found.length&&r()<.55)return pickR(found,r);
  const w=al.map(i=>S.role[i]==='lupo'?FIUTO:known[i]===false?.3:S.role[i]==='matto'?1.3:1);
  let t=r()*w.reduce((a,b)=>a+b,0);for(let k=0;k<al.length;k++){t-=w[k];if(t<=0)return al[k]}return al.at(-1);
}
/** roles: array di id (uno per giocatore). Restituisce le percentuali di vittoria {villaggio,lupi,altri:{id:%},notti} */
export function simulate(roles,runs=300,seed=12345){
  const r=mulberry(seed),out={villaggio:0,lupi:0,altri:{},notti:0,n:runs};
  for(let k=0;k<runs;k++){
    const deckR=roles.slice();for(let i=deckR.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[deckR[i],deckR[j]]=[deckR[j],deckR[i]]}
    const S=newState(deckR);S.callDead=false;const known={};let w=null,night=1;
    for(;night<=15&&!w;night++){S.night=night;S.act={};S.forced=null;
      for(const st of steps(S))if(!st.fake)simAct(S,st.id,known,r);
      const D=dawn(S);D.apply(S);for(const d of D.deaths)S.alive[d.i]=false;
      w=winCheck(S);if(w)break;
      const i=simLynch(S,known,r);
      if(i!=null){S.alive[i]=false;if(S.role[i]==='uncino'&&S.link!=null&&S.alive[S.link])S.linkDue=night+1;
        if(S.role[i]==='rosicone'&&!S.rosUsed){S.rosUsed=true;S.alive[i]=true;const al=S.alive.map((x,j)=>x&&j!==i?j:-1).filter(j=>j>=0);const t=pickR(al,r);if(t!=null)S.alive[t]=false}
        w=winCheck(S,i)}}
    out.notti+=Math.min(night,15);
    if(!w)continue;
    if(w.id==='villaggio')out.villaggio++;else if(w.id==='lupi')out.lupi++;else out.altri[w.id]=(out.altri[w.id]||0)+1;
  }
  const pc=x=>Math.round(x*100/runs);
  const al=Object.fromEntries(Object.entries(out.altri).map(([k,v])=>[k,pc(v)])),vv=pc(out.villaggio);
  return {villaggio:vv,lupi:Math.max(0,100-vv-Object.values(al).reduce((a,b)=>a+b,0)),altri:al,notti:+(out.notti/runs).toFixed(1)};
}
/** dalla scelta della preparazione (n, lupi, speciali) all'elenco dei ruoli */
export const rolesOf=(n,l,sp)=>{const a=[...Array(l).fill('lupo')];for(const [id,c] of Object.entries(sp))for(let k=0;k<c;k++)a.push(id);while(a.length<n)a.push('villico');return a};
/** ritocchi consigliati: prova alcune modifiche e tiene quelle che avvicinano la partita al 50/50 tra villaggio e cattivi */
export function tweaks(n,l,sp,runs=200){
  const base=simulate(rolesOf(n,l,sp),runs),gap=s=>Math.abs(s.villaggio-50),out=[];
  const k=Object.values(sp).reduce((a,b)=>a+b,0),vill=n-l-k;
  // solo ritocchi nella direzione giusta: se il villaggio è sotto il 50% si aiuta il villaggio, altrimenti i cattivi
  const low=base.villaggio<50,good=id=>RB[id].f==='v';
  const dirOk=(l2,sp2)=>{const add=Object.keys(sp2).find(id=>!sp[id]),rem=Object.keys(sp).find(id=>!sp2[id]);
    if(l2!==l)return low?l2<l:l2>l;if(add)return low?good(add):!good(add);if(rem)return low?!good(rem):good(rem);return true};
  const tryT=(label,l2,sp2)=>{if(!dirOk(l2,sp2))return;if(l2<1||l2+Object.values(sp2).reduce((a,b)=>a+b,0)>n)return;const s=simulate(rolesOf(n,l2,sp2),runs);out.push({label,l:l2,sp:sp2,s,gain:gap(base)-gap(s)})};
  tryT('Un Lupo in più',l+1,sp);tryT('Un Lupo in meno',l-1,sp);
  for(const id of ['veggente','cavaliere','giustiziere','insinuo','wendigo','medium','indemoniato'])if(!sp[id]&&!(id==='cavaliere'&&sp.cangiante)&&vill>0)tryT(`Aggiungi ${RB[id].n}`,l,{...sp,[id]:1});
  for(const id of Object.keys(sp)){const s2={...sp};delete s2[id];tryT(`Togli ${RB[id].n}`,l,s2)}
  return {base,best:out.filter(t=>t.gain>=6).sort((a,b)=>b.gain-a.gain).slice(0,3)};
}
