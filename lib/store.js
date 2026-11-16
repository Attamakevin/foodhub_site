import {put,list} from '@vercel/blob';
import seed from './seed.js';
function migrate(s){const calc=k=>Math.max(+s.min||0,Math.ceil(((+s.base||0)+k*(+s.rate||0))/50)*50);s.areas=(s.areas||[]).map(a=>a.p!==undefined?a:{n:a.n,p:calc(+a.k||0)});return s}
function norm(m){
  if(!m||m.v!==2){const s={...seed.s};for(const k of ['wa','addr','hrs','rate','min','base','areas'])if(m&&m.s&&m.s[k]!==undefined)s[k]=m.s[k];return {...seed,s:migrate(s)}}
  migrate(m.s);m.discounts=m.discounts||[];m.reviews=m.reviews||[];m.team=m.team||[];m.s.teamTitle=m.s.teamTitle||seed.s.teamTitle;m.s.teamIntro=m.s.teamIntro||seed.s.teamIntro;m.s.packs=m.s.packs||seed.s.packs;m.s.story=m.s.story||seed.s.story;return m;
}
let menuUrl=null,noMenuUntil=0;
async function readMenu(fresh){
  if(!menuUrl){
    if(Date.now()<noMenuUntil)return null;
    const {blobs}=await list({prefix:'menu.json'});const b=blobs.find(x=>x.pathname==='menu.json');
    if(!b){noMenuUntil=Date.now()+60000;return null}
    menuUrl=b.url;
  }
  const r=await fetch(fresh?menuUrl+'?t='+Date.now():menuUrl);
  if(!r.ok){menuUrl=null;return null}
  return r.json();
}
export async function getMenu(){try{const m=await readMenu(false);if(m)return norm(m)}catch(e){}return norm(null)}
export async function getMenuFresh(){try{const m=await readMenu(true);if(m)return norm(m)}catch(e){}return norm(null)}
export async function saveMenu(d){const r=await put('menu.json',JSON.stringify(d),{access:'public',contentType:'application/json',addRandomSuffix:false,allowOverwrite:true,cacheControlMaxAge:60});menuUrl=r.url;noMenuUntil=0;return r}
export {put};