// Suoni della notte: durante la notte tutti i telefoni della serata suonano insieme.
// - la musica della notte è la stessa su tutti, partita nello stesso istante (ora del server Firebase);
// - gli ululati saltano a caso da un telefono all'altro (a volte due insieme), con un suono diverso ogni volta.
// Tutti i telefoni calcolano la stessa sequenza dallo stesso seme, quindi non servono altri messaggi.
// iPhone a schermo spento ferma il codice ma non l'audio già partito: per questo la notte di ogni telefono
// è preparata come UNA traccia sola (musica + i suoi ululati) e suonata con un normale <audio>.
// Lo schermo resta acceso (Wake Lock) finché i suoni sono attivi, così l'inizio della notte arriva sempre.
import {DB_URL} from './rete.js?v=81';

const LUPI=['lontano-1','lontano-2','lontano-3','lontano-4','vicino-1','vicino-2','vicino-3','vicino-4'].map(n=>`audio/lupo-${n}.mp3`);
const MUSICA='audio/notte.mp3',SR=24000,GIRI=6;
let api=null,me=null,on=false,el=null,lock=null,offset=0,buf=null,notteOra=null,silenzio=null,btn=null,prep=0;
const dbUrl=()=>{try{return localStorage.getItem('nl_db')||DB_URL}catch(e){return DB_URL}};
const W=v=>{try{localStorage.setItem('nl2_suono',v?'1':'')}catch(e){}};

function wav(d,sr){const n=d.length,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,d[i]))*32767,true);return URL.createObjectURL(new Blob([b],{type:'audio/wav'}))}
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/** la sequenza degli ululati di una notte: uguale su tutti i telefoni (dipende solo dal seme e da quanti telefoni suonano) */
export function sequenza(seme,k,durata){const r=rng(seme),out=[];let t=4,ult=-1;
  while(t<durata-10){const a=Math.floor(r()*k),due=r()<.25,b=Math.floor(r()*k);let f=Math.floor(r()*LUPI.length);if(f===ult)f=(f+1)%LUPI.length;ult=f;
    const vol=.55+.45*r();out.push({t,chi:due&&b!==a?[a,b]:[a],f,vol});t+=6+r()*9}
  return out}

async function carica(){if(buf)return buf;const c=new OfflineAudioContext(1,1,SR),get=async u=>c.decodeAudioData(await (await fetch(u)).arrayBuffer());
  buf={musica:await get(MUSICA),lupi:await Promise.all(LUPI.map(get))};
  // volumi pareggiati: la musica a un livello costante, ogni ululato con lo stesso picco
  const rms=b=>{const d=b.getChannelData(0);let x=0;for(let i=0;i<d.length;i+=4)x+=d[i]*d[i];return Math.sqrt(x/(d.length/4))||1};
  const picco=b=>{const d=b.getChannelData(0);let m=0;for(let i=0;i<d.length;i++)m=Math.max(m,Math.abs(d[i]));return m||1};
  buf.gm=Math.min(30,.07/rms(buf.musica));buf.gl=buf.lupi.map(b=>.9/picco(b));return buf}

async function traccia(notte,devs){const B=await carica(),giro=B.musica.duration,L=giro*GIRI,c=new OfflineAudioContext(1,Math.ceil(SR*L),SR);
  const m=c.createBufferSource();m.buffer=B.musica;m.loop=true;const mg=c.createGain();mg.gain.setValueAtTime(0,0);mg.gain.linearRampToValueAtTime(B.gm,3);
  m.connect(mg).connect(c.destination);m.start(0);
  const io=devs.indexOf(me);
  for(const e of sequenza(notte.seme,Math.max(1,devs.length),L))if(io<0?false:e.chi.includes(io)){const s=c.createBufferSource();s.buffer=B.lupi[e.f];const g=c.createGain();g.gain.value=e.vol*B.gl[e.f];s.connect(g).connect(c.destination);s.start(e.t)}
  return {url:wav((await c.startRendering()).getChannelData(0),SR),L}}

async function sincronizza(){if(!api?.codice)return;const u=`${dbUrl().replace(/\/$/,'')}/serate/${api.codice}/ora/${me}.json`;let best=1e9;
  for(let k=0;k<3;k++){try{const a=Date.now(),r=await fetch(u,{method:'PUT',body:'{".sv":"timestamp"}'}),s=await r.json(),b=Date.now();if(typeof s==='number'&&b-a<best){best=b-a;offset=s-(a+b)/2}}catch(e){}}
  fetch(u,{method:'DELETE'}).catch(()=>{})}

function silenziosa(){if(!silenzio)silenzio=wav(new Float32Array(SR),SR);return silenzio}
async function svegliaSchermo(){try{if(on&&navigator.wakeLock&&!lock){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null)}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){svegliaSchermo();if(on&&el?.paused)el.play().catch(()=>{})}});

async function avviaNotte(notte,devs){const id=++prep;let T;try{T=await traccia(notte,devs)}catch(e){console.error('suono:',e);return}
  if(id!==prep||!on)return;const inizio=notte.t+1500-offset;el.loop=true;el.src=T.url;el.volume=1;
  const vai=()=>{if(id!==prep)return;const pos=Math.max(0,(Date.now()-inizio)/1000)%T.L;try{el.currentTime=pos}catch(e){}el.play().catch(()=>{})};
  const att=inizio-Date.now();if(att>0)setTimeout(vai,att);else vai();
  el.addEventListener('loadedmetadata',()=>{if(id===prep&&!el.paused){const pos=Math.max(0,(Date.now()-inizio)/1000)%T.L;if(Math.abs(el.currentTime-pos)>.3)el.currentTime=pos}},{once:true})}
function alba(){prep++;if(!el)return;let v=1;const f=setInterval(()=>{v-=.1;if(v>0){try{el.volume=v}catch(e){}return}clearInterval(f);el.src=silenziosa();el.loop=true;el.volume=1;el.play().catch(()=>{})},150)}

/** il pulsante: va toccato una volta, perché il telefono permetta di suonare */
async function accendi(){on=true;W(true);try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
  el=el||new Audio();el.loop=false;el.src=LUPI[Math.floor(Math.random()*LUPI.length)];el.play().catch(()=>{});
  el.onended=()=>{if(on&&!notteOra){el.src=silenziosa();el.loop=true;el.play().catch(()=>{})}};
  disegna();svegliaSchermo();api?.set(`suono/${me}`,true);sincronizza();carica().catch(()=>{});api?.toast?.('Suoni della notte attivi: lascia questa pagina aperta, telefono a faccia in giù');
  if(notteOra)avviaNotte(notteOra,api.devs())}
function spegni(){on=false;W(false);prep++;el?.pause();lock?.release?.();lock=null;api?.set(`suono/${me}`,null);disegna()}

function disegna(){if(!btn){btn=document.createElement('button');btn.type='button';btn.id='suonoBtn';btn.onclick=()=>on?spegni():accendi();document.body.appendChild(btn)}
  btn.hidden=!api?.codice;btn.className=on?'on':'';btn.textContent=on?'🔊':'🔇 Suoni della notte';btn.setAttribute('aria-label',on?'Spegni i suoni della notte':'Attiva i suoni della notte')}

/** chiamato da sala.js a ogni cambiamento della serata */
export function aggiorna(a,S){api=a;me=a.cid;disegna();if(!a.codice){if(on)spegni();return}
  let n=S?.p?.stato==='gioco'?S.p.notte||null:null;if(n&&typeof n.t!=='number')return;/* aspetto l'ora del server */const k=n?`${n.n}|${n.seme}`:null,prima=notteOra?`${notteOra.n}|${notteOra.seme}`:null;
  if(k===prima)return;notteOra=n;if(!on)return;if(n)avviaNotte(n,a.devs());else alba()}
export const attivo=()=>on;
window.nlSuono={stato:()=>({on,notte:notteOra,src:el?.src,t:el?.currentTime,paused:el?.paused,offset,devs:api?.devs?.(),lock:!!lock}),sequenza};
