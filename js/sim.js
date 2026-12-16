// Simulatore "con comportamento" di NONè Lupus.
// Usa le regole vere dell'app (app/js/motore.js: steps, dawn, winCheck, answer) e sostituisce solo le SCELTE dei giocatori.
// Ogni partita simulata produce un "referto" con lo stesso schema che l'app dovrebbe salvare (vedi regolamento/STATISTICA.md §6),
// così classifica e analisi funzionano allo stesso modo su partite simulate e partite vere.
// Usato dall'app (schermata Serata) e dagli script in statistica/ (jsc -m statistica/<script>.mjs).
import {AZ,newState,steps,dawn,winCheck,answer,aliveHolders,holders,team,mulberry,eff} from './motore.js?v=112';

/* Parametri del comportamento. Quelli marcati [calibrato] si stimano sulle partite del Cerbero (calibra.mjs);
   gli altri sono ipotesi dichiarate, con analisi di sensibilità. */
export const P0={
  d:0.7,         // [calibrato su 250 partite del Cerbero: 0,7, IC 95% 0,7-0,7 con vincitori e linciati; 0,5-0,7 con i soli vincitori] "lettura": ogni giorno di discussione chi non è del villaggio lascia un indizio di forza d (d' della teoria del segnale)
  beta:1.0,      // quanto il voto segue i sospetti (temperatura della scelta); fisso: d e beta non sono identificabili insieme
  pClaim:0.9,    // il Veggente si dichiara il giorno dopo aver trovato un Lupo  [tarato sulle dinamiche del Cerbero, §3]
  pClaimRisk:0.95,// il Veggente si dichiara se è tra i 2 più sospettati  [tarato]
  trust:2.5,     // quanto pesa una dichiarazione del Veggente (log-odds) se nessuno la contesta
  pCounter:0.3,  // un cattivo fa la contro-dichiarazione da finto Veggente  [tarato]
  pProtSeer:0.5, // il Cavaliere protegge il Veggente dichiarato (i Lupi spesso lo indovinano comunque)  [tarato]
  pKillSeer:1,   // i Lupi sbranano il Veggente dichiarato  [tarato]
  qW:0.5,        // Wendigo: probabilità di tirare "Villico" a caso (altrimenti "Lupo" sul più sospettato)
  deadVote:true, // regola di casa: alla prima votazione votano anche i morti
  deadInformed:false, // i morti sanno i ruoli? (al tavolo di solito sì; il Cerbero li fa votare "a occhi chiusi")
  maxNights:15,
  regole:'app',  // 'app' = le nostre regole (motore.js); 'cerbero' = regole di casa del Cerbero, solo per calibrare sulle loro partite:
                 // il Veggente vede "Lupo" anche Wendigo, Boia, Illusionista, Spaccino e Uncino; il Giustiziere ha un colpo in una notte qualsiasi
  pSparo1:0.15,  // Cerbero: probabilità che il Giustiziere spari la notte 1 (dati: 11 colpi su 40 la notte 1, 16 la 2, 12 la 3)
  pSparo:0.5,    // ... e in ciascuna notte successiva
  convergi:2,    // dopo ogni parità al ballottaggio i voti si polarizzano (×(1+convergi·parità)): al Cerbero lo stallo è raro (≈1%)   // Cerbero: probabilità che il Giustiziere usi il colpo in una data notte (al Cerbero: notte 1 in 8 casi su 20, notte 2 in 8, poi 4)
};
const VISTI_LUPO_CERBERO=new Set(['wendigo','boia','illusionista','spaccino','uncino']);

const alive=S=>S.alive.map((a,i)=>a?i:-1).filter(i=>i>=0);
const dead=S=>S.alive.map((a,i)=>a?-1:i).filter(i=>i>=0);
const isWolf=(S,i)=>S.role[i]==='lupo';
const pick=(a,r)=>a.length?a[Math.floor(r()*a.length)]:null;
/* Matematica identica su ogni telefono. Math.exp, Math.log e Math.cos possono differire nell'ultima cifra tra Safari e Chrome
   (e perfino sullo stesso motore quando il codice viene ottimizzato): con un solo flusso casuale per migliaia di partite
   una differenza minima cambia tutte le partite successive, e le attese non coincidono tra telefoni. Qui si usano solo
   + − × ÷ e Math.sqrt, che IEEE 754 arrotonda in modo esatto ovunque. */
const LN2H=6.93147180369123816490e-01,LN2L=1.90821492927058770002e-10,INVLN2=1.44269504088896338700e+00;
const POW2=(()=>{const a=new Float64Array(2099);let v=1;for(let k=0;k<=1023;k++){a[k+1075]=v;v*=2}v=1;for(let k=0;k>=-1075;k--){a[k+1075]=v;v/=2}return a})();
export function dexp(x){if(x!==x)return NaN;if(x>709)return Infinity;if(x<-745)return 0;
  const k=Math.round(x*INVLN2),r=(x-k*LN2H)-k*LN2L;let t=1,s=1;for(let i=1;i<=14;i++){t=t*r/i;s+=t}return s*POW2[k+1075]}
export function dlog(x){if(!(x>0))return x===0?-Infinity:NaN;let e=0;while(x>=2){x/=2;e++}while(x<1){x*=2;e--}if(x>1.4142135623730951){x/=2;e++}
  const z=(x-1)/(x+1),z2=z*z;let t=z,s=z;for(let i=3;i<=41;i+=2){t*=z2;s+=t/i}return 2*s+e*LN2H+e*LN2L}
export function dcos2pi(v){let w=v-Math.round(v);if(w<0)w=-w;let sg=1;if(w>0.25){w=0.5-w;sg=-1}
  const a=2*Math.PI*w,a2=a*a;let t=1,s=1;for(let i=2;i<=22;i+=2){t=-t*a2/((i-1)*i);s+=t}return sg*s}
export const gauss=r=>{let u=0,v=0;while(!u)u=r();v=r();return Math.sqrt(-2*dlog(u))*dcos2pi(v)};
export function softPick(cands,score,r){ // sceglie con probabilità ∝ exp(score)
  if(!cands.length)return null;const m=Math.max(...cands.map(score));const w=cands.map(c=>dexp(score(c)-m));
  let t=r()*w.reduce((a,b)=>a+b,0);for(let k=0;k<cands.length;k++){t-=w[k];if(t<=0)return cands[k]}return cands.at(-1)}
// cause di morte dell'app (testo di dawn) → codice
export function causa(why){
  const W=[['Lupi','lupi'],['Giustiziere','giustiziere'],['Wendigo','wendigo'],['Boia ha sbagliato','boia-errore'],['Boia','boia'],['Ape muore','ape-muore'],['Ape','ape'],
    ['Bassotto','bassotto'],['Piromane','piromane'],['Uncino','uncino'],['protetto sia','cavnero'],['Lupo','prostituta'],['vittima','prostituta'],['Appestato','appestato'],['guardato dal Veggente','veggente']];
  for(const [k,c] of W)if(why.includes(k))return c;return 'altro'}

/** una partita. roles: ruoli già mescolati (uno per posto). Restituisce il referto. */
export function playGame(roles,p=P0,r=Math.random){ // p.bias[i]: bravura del giocatore al posto i (solo per i test della classifica)
  const S=newState(roles);S.callDead=false;const n=S.n;
  const z=Array(n).fill(0);            // sospetto pubblico (log-odds rispetto a "è cattivo")
  const tell=roles.map((x,i)=>(team(S,i)==='v'?p.d*0:p.d)+p.d*(p.bias?.[i]||0)); // media dell'indizio quotidiano; bias = bravura del giocatore (negativo = sembra più innocente)
  const seerKnow={};                   // risposte avute dal Veggente
  let claim=null,counter=null;         // Veggente dichiarato, finto Veggente
  const strega={};                     // ruoli scoperti dalla Strega, passati ai Lupi
  const ev=[],hist=p.voti?[]:null;let w=null,night=1,stalls=0,giustUsato=false; // p.voti: registra anche azioni notturne (hist) e voti al ballottaggio, per il punteggio (punteggio.js); nessuna estrazione in più
  const mayor=pick(alive(S),r);S.mayor=mayor;
  const wolfSide=i=>S.role[i]==='lupo'||(team(S,i)==='l'&&S.role[i]!=='lupo'); // i Lupi vedono l'alleato (regola Cerbero)
  const say=(i,j,ok,K=p.trust)=>{z[j]+=(ok?1:-1)*K};

  for(;night<=p.maxNights&&!w;night++){
    S.night=night;S.act={};S.forced=null;
    for(const st of steps(S)){if(st.fake)continue;act(S,st.id)}
    if(hist)hist.push({night,act:JSON.parse(JSON.stringify(S.act))});
    const D=dawn(S);D.apply(S);
    if(p.regole==='cerbero'&&!giustUsato){const g=aliveHolders(S,'giustiziere')[0];
      if(g!=null&&r()<(S.night===1?p.pSparo1:p.pSparo)){giustUsato=true;const t=softPick(alive(S).filter(j=>j!==g&&!D.deaths.some(d=>d.i===j)),j=>p.beta*z[j],r);
        if(t!=null)D.deaths.push({i:t,why:'colpito dal Giustiziere'})}} // il colpo vale anche sul protetto (C1708)
    for(const d of D.deaths){S.alive[d.i]=false;ev.push({t:'N'+night,k:'morte',i:d.i,c:causa(d.why)})}
    if(D.revive!=null)ev.push({t:'N'+night,k:'resurrezione',i:D.revive});
    w=winCheck(S);if(w)break;
    // --- giorno ---
    const al=alive(S);
    for(const i of al)z[i]+=p.d*(tell[i]+gauss(r))-p.d*p.d/2; // indizi della discussione (verosimiglianza gaussiana)
    const seer=aliveHolders(S,'veggente')[0];
    if(seer!=null&&claim==null){const found=Object.entries(seerKnow).some(([j,v])=>v&&S.alive[+j]);
      const top2=[...al].sort((a,b)=>z[b]-z[a]).slice(0,2);
      if((found&&r()<p.pClaim)||(top2.includes(seer)&&r()<p.pClaimRisk)){claim=seer;ev.push({t:'G'+night,k:'dichiara',i:seer,ruolo:'veggente'});
        const bad=al.filter(i=>i!==seer&&team(S,i)!=='v');
        if(bad.length&&r()<p.pCounter){counter=pick(bad,r);ev.push({t:'G'+night,k:'dichiara',i:counter,ruolo:'veggente',falso:true});z[seer]+=1;z[counter]+=1}
        const K=counter!=null?p.trust/2:p.trust;
        for(const [j,v] of Object.entries(seerKnow))say(seer,+j,v,K);
        if(counter!=null){const fake=pick(al.filter(i=>i!==counter&&!wolfSide(i)),r);if(fake!=null)say(counter,fake,true,K)}}}
    else if(claim!=null&&S.alive[claim]){const K=counter!=null?p.trust/2:p.trust;const last=S.lastSeer;if(last!=null)say(claim,last.j,last.v,K)}
    S.lastSeer=null;
    const L=vote(S,al);
    if(L==='stallo'){const cr=alive(S).find(i=>S.role[i]==='criceto'); // come app.js (v=48): con il Criceto vivo lo stallo lo vince lui
      w=cr!=null?{id:'criceto',t:'Stallo',who:[cr]}:{id:'lupi',t:'Stallo',who:S.role.map((x,i)=>team(S,i)==='l'?i:-1).filter(i=>i>=0)};ev.push({t:'G'+night,k:'stallo'});break}
    if(L!=null){S.alive[L]=false;ev.push({t:'G'+night,k:'morte',i:L,c:'linciaggio'});
      if(S.role[L]==='uncino'&&S.link!=null&&S.alive[S.link])S.linkDue=night+1;
      if(S.role[L]==='rosicone'&&!S.rosUsed){S.rosUsed=true;S.alive[L]=true;ev.pop();const t=softPick(alive(S).filter(j=>j!==L),j=>p.beta*z[j],r);if(t!=null){S.alive[t]=false;ev.push({t:'G'+night,k:'morte',i:t,c:'rosicone'})}}
      w=winCheck(S,L)}
  }
  if(!w)w={id:'nessuno',who:[]};
  return {n,ruoli:S.base.slice(),sindaco:mayor,vincitore:w.id,vincenti:w.who||[],notti:Math.min(night,p.maxNights),eventi:ev,...(hist?{hist}:{})};

  function vote(S,al){
    const voters1=p.deadVote?al.concat(dead(S)):al;
    const tally=Array(n).fill(0);
    const wolfTarget=softPick(al.filter(j=>!wolfSide(j)),j=>3*p.beta*z[j],r); // i Lupi votano compatti
    for(const v of voters1){const t=chooseTarget(v,al,!S.alive[v]);if(t!=null)tally[t]+=1}
    function chooseTarget(v,al,isDead){
      if(isWolf(S,v))return wolfTarget;
      const c=al.filter(j=>j!==v);
      return softPick(c,j=>p.beta*z[j]+priv(v,j,isDead),r)}
    const kk=al.map(()=>r()); // spareggio casuale con chiavi estratte prima: il sort non consuma estrazioni (dipenderebbe dal browser)
    const ord=al.map((x,q)=>[x,kk[q]]).sort((a,b)=>tally[b[0]]-tally[a[0]]||a[1]-b[1]).map(x=>x[0]);
    if(!tally[ord[0]])return null;
    const cand=ord.slice(0,2);if(cand.length<2)return cand[0];
    ev.push({t:'G'+S.night,k:'ballottaggio',cand:cand.slice()});
    for(let k=0;k<3;k++){
      const s=[0,0];
      for(const v of al){const wgt=v===mayor?2:1;let c;
        if(cand.includes(v))c=cand[0]===v?1:0;
        else if(isWolf(S,v)){const a=wolfSide(cand[0]),b=wolfSide(cand[1]);c=a&&!b?1:b&&!a?0:(z[cand[0]]>z[cand[1]]?0:1)}
        else{const x=(1+p.convergi*k)*(p.beta*(z[cand[0]]-z[cand[1]])+priv(v,cand[0],false)-priv(v,cand[1],false));c=r()<1/(1+dexp(-x))?0:1}
        s[c]+=wgt;if(p.voti&&!cand.includes(v))ev.push({t:'G'+S.night,k:'voto',fase:'ball',giro:k,i:v,j:cand[c]})}
      if(s[0]!==s[1])return cand[s[0]>s[1]?0:1];
      ev.push({t:'G'+S.night,k:'parità'})}
    return 'stallo';
  }
  function priv(v,j,isDead){ // conoscenza privata di chi vota
    if(isDead&&p.deadInformed)return team(S,j)==='v'?-4:4;
    if(S.role[v]==='veggente'&&j in seerKnow)return seerKnow[j]?4:-4;
    if(S.role[v]==='massoni'&&S.role[j]==='massoni')return -4;
    return 0}
  function act(S,id){
    const az=AZ[id],h=aliveHolders(S,id);if(!az||!h.length)return;
    const me=h[0],a={};S.act[id]=a;
    if(az.once&&S.used[id]!=null&&S.used[id]!==S.night)return;
    const al=alive(S),others=al.filter(i=>!h.includes(i));
    const T=t=>{a.t=[t];if(az.once)S.used[id]=S.night};
    switch(id){
      case 'lupo':{const c=others.filter(j=>!wolfSide(j));
        const known=Object.entries(strega).find(([j,x])=>x&&S.alive[+j]&&!wolfSide(+j));
        if(claim!=null&&S.alive[claim]&&r()<p.pKillSeer)return T(claim);
        if(known&&r()<.7)return T(+known[0]);
        const t=softPick(c,j=>-p.beta*z[j],r);if(t==null){a.skip=true;return}return T(t)}
      case 'veggente':{const c=others.filter(j=>!(j in seerKnow));const pool=c.length?c:others;
        const t=r()<.5?softPick(pool,j=>p.beta*z[j],r):pick(pool,r);T(t);
        const an=answer(S,'veggente');if(an&&!an.blocked){const x=S.role[eff(S,'veggente',t)];const v=!!an.evil;seerKnow[t]=v;S.lastSeer={j:t,v};ev.push({t:'N'+S.night,k:'indagine',i:me,j:t,lupo:v,vero:team(S,t)!=='v'})}
        return}
      case 'cavaliere':case 'cangiante':{let c=id==='cangiante'?al.filter(j=>j!==S.lastProt):others;
        if(claim!=null&&S.alive[claim]&&claim!==me&&c.includes(claim)&&r()<p.pProtSeer)return T(claim);
        if(id==='cangiante'&&c.includes(me)&&r()<.3)return T(me);
        return T(softPick(c.filter(j=>j!==me),j=>-p.beta*z[j],r)??pick(c,r))}
      case 'giustiziere':if(p.regole==='cerbero'){a.skip=true;return} // al Cerbero spara quando vuole: gestito dopo l'alba
        // regola della casa: un solo colpo, nella notte che sceglie (motore: once, l'alba spara se S.used.giustiziere===S.night)
        if(r()<(S.night===1?p.pSparo1:p.pSparo))return T(softPick(others,j=>p.beta*z[j],r));
        a.skip=true;return;
      case 'wendigo':{
        if(claim!=null&&S.alive[claim]&&claim!==me){a.g='veggente';return T(counter!=null&&S.alive[counter]&&r()<.5?counter:claim)}
        if(r()<p.qW){a.g='villico';return T(pick(others,r))}
        a.g='lupo';return T(softPick(others,j=>2*p.beta*z[j],r))}
      case 'boia':{const c=others.filter(j=>!wolfSide(j));
        if(claim!=null&&S.alive[claim]&&!wolfSide(claim)){a.g='veggente';return T(claim)}
        if(S.night>=2&&r()<.25){a.g='villico';return T(pick(c,r))}
        a.skip=true;return}
      case 'illusionista':case 'spaccino':{const c=others.filter(j=>!wolfSide(j));
        return T(claim!=null&&S.alive[claim]&&c.includes(claim)?claim:pick(c,r))}
      case 'strega':{const t=pick(others.filter(j=>!(j in strega)),r);if(t==null)return;T(t);
        const x=S.role[t];strega[t]=x==='veggente'||x==='cavaliere'||x==='cangiante';return}
      case 'insinuo':case 'cavnero':case 'cavbassotto':case 'uncino':case 'vampiro':return T(pick(others.filter(j=>!wolfSide(j)),r));
      case 'angelo':{const d=dead(S);if(!d.length){a.skip=true;return}
        if(claim!=null&&!S.alive[claim]&&r()<.8)return T(claim);
        if(r()<.35)return T(softPick(d,j=>-p.beta*z[j],r));a.skip=true;return}
      case 'ape':{if(r()<.3)return T(softPick(others,j=>2*p.beta*z[j],r));a.skip=true;return}
      default:{ // ruoli non modellati in dettaglio: scelte a caso, come nel simulatore dell'app
        if(az.once&&r()>.35){a.skip=true;return}
        let pool=(az.dead?dead(S):al).filter(i=>!h.includes(i)||az.self);if(!pool.length){a.skip=true;return}
        if(az.choice)a.c=id==='piromane'?(Object.keys(S.gas).length>=2&&r()<.4?'Accende tutti':'Cosparge'):az.choice[0];
        if(az.guess)a.g=pick([...new Set(S.base)].filter(x=>!h.some(i=>S.role[i]===x)),r);
        if(az.n&&!(id==='piromane'&&a.c==='Accende tutti')){a.t=[pick(pool,r)];if(az.n===2){const q=pool.filter(i=>i!==a.t[0]);if(q.length)a.t.push(pick(q,r))}}
        if(az.once)S.used[id]=S.night;
        if(id==='ammaestratore'&&a.t)S.forced=S.role[a.t[0]]!=='lupo'?a.t[0]:null}
    }
  }
}

export const shuffle=(a,r)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
/** fazione vincente in forma breve */
export const winKey=v=>v==='villaggio'||v==='lupi'?v:v;
/** Monte Carlo: probabilità di vittoria per fazione, con errore standard. */
export function simulate(roles,runs=2000,p=P0,seed=1){
  const r=mulberry(seed),cnt={},len=[];
  for(let k=0;k<runs;k++){const g=playGame(shuffle(roles,r),p,r);cnt[g.vincitore]=(cnt[g.vincitore]||0)+1;len.push(g.notti)}
  const out={};for(const [k,v] of Object.entries(cnt))out[k]={p:v/runs,se:Math.sqrt(v/runs*(1-v/runs)/runs)};
  return {runs,vince:out,notti:len.reduce((a,b)=>a+b,0)/runs};
}
export const rolesOf=(n,l,sp)=>{const a=[...Array(l).fill('lupo')];for(const [id,c] of Object.entries(sp))for(let k=0;k<c;k++)a.push(id);while(a.length<n)a.push('villico');return a};
