import {isAdmin} from '../lib/auth.js';
import {list} from '@vercel/blob';
import * as sb from '../lib/sb.js';
async function allBlobs(prefix){const out=[];let cursor;do{const r=await list({prefix,limit:1000,cursor});out.push(...r.blobs);cursor=r.hasMore?r.cursor:undefined}while(cursor);return out}
const isBlobUrl=u=>typeof u==='string'&&/blob\.vercel-storage\.com\//.test(u);
const nameOf=u=>new URL(u).pathname.replace(/^\/+/,'').replace(/^photos\//,'');
const refOf=p=>p.replace(/^orders\//,'').replace(/-[a-z0-9]+\.json$/i,'');
async function blobMenu(){const b=(await allBlobs('menu.json')).find(x=>x.pathname==='menu.json');if(!b)return null;const r=await fetch(b.url+'?t='+Date.now());if(!r.ok)throw new Error('Could not read the menu from Vercel Blob (HTTP '+r.status+')');return r.json()}
function fieldsOf(m){const f=[];(m.items||[]).forEach(i=>f.push([i,'img']));(m.reviews||[]).forEach(r=>f.push([r,'img']));(m.team||[]).forEach(t=>f.push([t,'img']));['bh','bm','bt','sp'].forEach(k=>{if(m.s)f.push([m.s,k])});return f}
const urlsWhere=(m,pred)=>[...new Set(fieldsOf(m).map(([o,k])=>o[k]).filter(u=>typeof u==='string'&&pred(u)))].sort();
function rewrite(m){const c=JSON.parse(JSON.stringify(m));fieldsOf(c).forEach(([o,k])=>{if(isBlobUrl(o[k]))o[k]=sb.photoUrl(nameOf(o[k]))});return c}
export default async function handler(req,res){
  if(!isAdmin(req))return res.status(401).json({error:'Unauthorised'});
  if(req.method!=='POST')return res.status(405).end();
  res.setHeader('Cache-Control','no-store');
  const b=req.body||{},a=b.action,off=Math.max(0,+b.offset||0);
  if(!sb.configured())return res.status(400).json({error:'Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel, then redeploy.'});
  try{
    if(a==='status'){
      const m=await blobMenu(),blobs=await allBlobs('orders/'),sm=await sb.getSite('menu');
      return res.status(200).json({lines:[
        'Site is currently using: '+(sb.enabled()?'Supabase':'Vercel Blob'),
        'Vercel Blob: menu '+(m?'found ('+m.items.length+' products, '+urlsWhere(m,isBlobUrl).length+' photos)':'NOT found')+', '+blobs.length+' order file'+(blobs.length==1?'':'s'),
        'Supabase: menu '+(sm?'present ('+sm.items.length+' products)':'not copied yet')+', '+(await sb.countOrders())+' order(s)',
        'Supabase connection works.']});
    }
    if(a==='photos'){
      const m=await blobMenu();if(!m)return res.status(404).json({error:'No menu found in Vercel Blob.'});
      const urls=urlsWhere(m,isBlobUrl),batch=urls.slice(off,off+4),failed=[];
      for(const u of batch){try{const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);await sb.uploadPhoto(nameOf(u),Buffer.from(await r.arrayBuffer()),r.headers.get('content-type')||'image/jpeg')}catch(e){failed.push(nameOf(u)+' ('+(e&&e.message||e)+')')}}
      const next=off+batch.length,done=next>=urls.length;
      return res.status(200).json({done,next,lines:['Photos copied: '+next+' of '+urls.length].concat(failed.map(f=>'FAILED: '+f)).concat(done&&!urls.length?['There are no photos to copy.']:[])});
    }
    if(a==='menu'){
      const m=await blobMenu();if(!m)return res.status(404).json({error:'No menu found in Vercel Blob.'});
      const have=await sb.getSite('menu');
      if(have&&!b.force)return res.status(200).json({lines:['Supabase already has a menu, so it was NOT overwritten (this protects edits made after switching). Use "Overwrite menu in Supabase" only if you really want to replace it.']});
      await sb.setSite('menu',rewrite(m));
      return res.status(200).json({lines:['Menu copied: '+m.items.length+' products, '+(m.reviews||[]).length+' reviews, '+(m.team||[]).length+' team members, '+(m.discounts||[]).length+' discounts. Photo links now point to Supabase.']});
    }
    if(a==='orders'){
      const blobs=(await allBlobs('orders/')).sort((x,y)=>x.pathname<y.pathname?-1:1),batch=blobs.slice(off,off+20);let inserted=0;const failed=[];
      for(const x of batch){try{const r=await fetch(x.url+'?t='+Date.now());if(!r.ok)throw new Error('HTTP '+r.status);const o=await r.json();if(await sb.insertOrder(o))inserted++}catch(e){failed.push(refOf(x.pathname))}}
      const next=off+batch.length,done=next>=blobs.length;
      return res.status(200).json({done,next,inserted,lines:['Orders checked: '+next+' of '+blobs.length+' ('+inserted+' new in this step)'].concat(failed.map(f=>'FAILED: '+f))});
    }
    if(a==='verify'){
      const m=await blobMenu(),sm=await sb.getSite('menu'),blobRefs=new Set((await allBlobs('orders/')).map(x=>refOf(x.pathname))),sbRefs=await sb.orderRefs();
      const missing=[...blobRefs].filter(r=>!sbRefs.has(r));
      const left=sm?(JSON.stringify(sm).match(/blob\.vercel-storage\.com/g)||[]).length:0;
      const mine=sm?urlsWhere(sm,u=>u.startsWith(sb.photoUrl(''))):[];let broken=0;
      for(let i=0;i<mine.length;i+=20)await Promise.all(mine.slice(i,i+20).map(async u=>{try{const r=await fetch(u,{method:'HEAD'});if(!r.ok)broken++}catch(e){broken++}}));
      const lines=[];let ok=true;const chk=(good,t)=>{if(!good)ok=false;lines.push((good?'OK: ':'PROBLEM: ')+t)};
      chk(!!sm,'menu is in Supabase'+(sm&&m?' ('+sm.items.length+' products there, '+m.items.length+' in Blob)':''));
      chk(!!m,'menu can be read from Vercel Blob for comparison');
      if(sm&&m){const ids=new Set(sm.items.map(i=>i.id)),gone=m.items.filter(i=>!ids.has(i.id));chk(!gone.length,'no products missing'+(gone.length?': '+gone.slice(0,10).map(i=>i.name).join(', '):''))}
      chk(!missing.length,'every Blob order is in Supabase ('+sbRefs.size+' there, '+blobRefs.size+' in Blob)'+(missing.length?'; missing: '+missing.slice(0,10).join(', '):''));
      chk(left===0,'no photo links still point to Vercel Blob'+(left?' ('+left+' left; run Copy photos, then Overwrite menu)':''));
      chk(broken===0,mine.length+' photo link'+(mine.length==1?'':'s')+' checked'+(broken?', '+broken+' not reachable':', all reachable'));
      lines.push(ok?'All checks passed. It is safe to switch (set STORAGE=supabase in Vercel and redeploy).':'Fix the problems above, then press Verify again.');
      return res.status(200).json({ok,lines});
    }
    res.status(400).json({error:'Unknown step'});
  }catch(e){console.error('migrate failed',e&&e.message);res.status(500).json({error:String(e&&e.message||e).slice(0,300)})}
}