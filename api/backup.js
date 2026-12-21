import {list} from '@vercel/blob';
import {isAdmin} from '../lib/auth.js';
import {getMenu} from '../lib/store.js';
import * as sb from '../lib/sb.js';

async function all(prefix){
  const out=[];let cursor;
  do{const r=await list({prefix,limit:1000,cursor});out.push(...r.blobs);cursor=r.hasMore?r.cursor:undefined}while(cursor);
  return out;
}
// Fail loudly: a backup with missing data is worse than no backup.
async function read(b){
  const r=await fetch(b.url+'?t='+Date.now());
  if(!r.ok)throw new Error('could not read '+b.pathname+' ('+r.status+')');
  return r.json();
}
async function fromBlob(){
  const saved=(await all('menu.json')).find(b=>b.pathname==='menu.json');
  const menu=saved?await read(saved):await getMenu();
  const files=await all('orders/'),list_=[];
  for(let i=0;i<files.length;i+=25)list_.push(...await Promise.all(files.slice(i,i+25).map(read)));
  const seen=new Set(),orders=list_.filter(o=>!seen.has(o.ref)&&seen.add(o.ref)).sort((a,b)=>new Date(b.at)-new Date(a.at));
  return {menu,orders,photos:(await all('photos/')).map(b=>b.url)};
}
async function fromSupabase(){
  // Read the saved menu directly, so a failed read can never be replaced by the starter menu.
  const menu=await sb.getSite('menu');
  if(!menu)throw new Error('No menu found in Supabase');
  const orders=await sb.listOrders(Infinity);
  const photos=[...new Set(JSON.stringify(menu).match(/https?:\/\/[^"]+\/photos\/[^"]+/g)||[])];
  return {menu,orders,photos};
}
export default async function handler(req,res){
  if(!isAdmin(req))return res.status(401).json({error:'Unauthorised'});
  if(req.method!=='GET')return res.status(405).end();
  res.setHeader('Cache-Control','no-store');
  try{
    const {menu,orders,photos}=sb.enabled()?await fromSupabase():await fromBlob();
    res.status(200).json({createdAt:new Date().toISOString(),menu,orders,photos});
  }catch(e){console.error('backup failed',e&&e.message);res.status(500).json({error:String(e&&e.message||e).slice(0,200)})}
}