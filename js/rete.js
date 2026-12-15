// Rete della serata: uno stato condiviso per codice serata, letto e scritto da tutti i telefoni.
// Con Firebase Realtime Database usa solo l'API REST (niente SDK): lettura in streaming (EventSource) e scritture con fetch.
// Senza indirizzo del database usa una versione finta su localStorage, che funziona solo tra schede dello stesso browser (per le prove).
export const DB_URL='https://nonelupus-default-rtdb.europe-west1.firebasedatabase.app'; // progetto Firebase "nonelupus" (Realtime Database, Belgio). Regole: solo serate/<6 caratteri> leggibile e scrivibile // es. 'https://nonelupus-default-rtdb.europe-west1.firebasedatabase.app' (dal firebaseConfig: databaseURL)
const dbUrl=()=>{try{return localStorage.getItem('nl_db')||DB_URL}catch(e){return DB_URL}};
export const online=()=>!!dbUrl();

const parts=p=>String(p||'').split('/').filter(Boolean);
function setIn(obj,path,val){const k=parts(path);if(!k.length)return val??null;obj=obj&&typeof obj==='object'?obj:{};let o=obj;
  for(let i=0;i<k.length-1;i++){if(!o[k[i]]||typeof o[k[i]]!=='object')o[k[i]]={};o=o[k[i]]}
  if(val==null)delete o[k.at(-1)];else o[k.at(-1)]=val;return obj}
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));

/** apre la serata `code` e chiama cb(stato) a ogni cambiamento. Restituisce {get, set(path,val), patch(path,obj), close, stato()} */
export function apri(code,cb){
  let S=null,closed=false,ok=false,es=null,retry=null;const fire=()=>{if(closed)return;try{cb(clone(S),{ok})}catch(e){console.error('serata:',e)}}; // un errore nel disegno non deve mai bloccare l'invio al server
  const base=dbUrl();
  if(!base){ // ---- finta: localStorage + evento storage
    const K='nl_net_'+code,read=()=>{try{return JSON.parse(localStorage.getItem(K))}catch(e){return null}};
    const wr=v=>{localStorage.setItem(K,JSON.stringify(v));S=v;fire()};
    const on=e=>{if(e.key===K){S=read();fire()}};addEventListener('storage',on);S=read();ok=true;setTimeout(fire);
    return {get:()=>clone(S),set:async(p,v)=>wr(setIn(read(),p,clone(v))),
      patch:async(p,o)=>{let t=read();for(const[k,v]of Object.entries(o))t=setIn(t,(p?p+'/':'')+k,clone(v));wr(t)},
      close(){closed=true;removeEventListener('storage',on)},stato:()=>({ok:true,finta:true})};
  }
  const url=p=>`${base.replace(/\/$/,'')}/serate/${code}${p?'/'+parts(p).join('/'):''}.json`;
  const connect=()=>{if(closed)return;es=new EventSource(url(''));
    es.addEventListener('put',e=>{const d=JSON.parse(e.data);S=d.path==='/'?d.data:setIn(S,d.path,d.data);ok=true;fire()});
    es.addEventListener('patch',e=>{const d=JSON.parse(e.data);for(const[k,v]of Object.entries(d.data||{}))S=setIn(S,(d.path==='/'?'':d.path)+'/'+k,v);fire()});
    es.onerror=()=>{ok=false;fire();if(es.readyState===2){es.close();retry=setTimeout(connect,2000)}}};
  connect();
  const send=async(method,p,body)=>{for(let k=0;k<3;k++){try{const r=await fetch(url(p),{method,body:JSON.stringify(body)});if(r.ok)return true}catch(e){}await new Promise(r=>setTimeout(r,600*(k+1)))}return false};
  return {get:()=>clone(S),
    set:(p,v)=>{S=setIn(S,p,clone(v));fire();return send(v==null?'DELETE':'PUT',p,v)},   // aggiornamento ottimistico, poi conferma dal server
    patch:(p,o)=>{for(const[k,v]of Object.entries(o))S=setIn(S,(p?p+'/':'')+k,clone(v));fire();return send('PATCH',p,o)},
    close(){closed=true;clearTimeout(retry);es?.close()},stato:()=>({ok,finta:false})};
}

/** legge una volta (per controllare che un codice esista) */
export async function leggi(code){const base=dbUrl();
  if(!base){try{return JSON.parse(localStorage.getItem('nl_net_'+code))}catch(e){return null}}
  try{const r=await fetch(`${base.replace(/\/$/,'')}/serate/${code}.json`);return r.ok?await r.json():null}catch(e){return undefined}}
