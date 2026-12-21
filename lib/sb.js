// Supabase access using plain HTTP (no extra packages). Used only when STORAGE=supabase, and by the one-time migration.
const base=()=>String(process.env.SUPABASE_URL||'').replace(/\/+$/,'');
const key=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||'';
export const enabled=()=>process.env.STORAGE==='supabase';
export const configured=()=>!!base()&&!!key();
const H=(extra={})=>{const k=key(),h={apikey:k,...extra};if(k.startsWith('eyJ'))h.Authorization='Bearer '+k;return h};
async function rest(path,{method='GET',body,prefer}={}){
  const r=await fetch(base()+'/rest/v1/'+path,{method,headers:H({'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})}),body:body===undefined?undefined:JSON.stringify(body)});
  if(!r.ok){const t=await r.text().catch(()=>'');throw new Error('Supabase '+r.status+': '+t.slice(0,160))}
  return r;
}
const enc=encodeURIComponent;
export async function getSite(k){const a=await (await rest('site?key=eq.'+enc(k)+'&select=value')).json();return a[0]?a[0].value:null}
export async function setSite(k,v){await rest('site?on_conflict=key',{method:'POST',body:{key:k,value:v,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'})}
export async function insertOrder(o){const a=await (await rest('orders?on_conflict=ref',{method:'POST',body:{ref:o.ref,at:o.at,data:o},prefer:'resolution=ignore-duplicates,return=representation'})).json();return a.length>0}
export async function getOrder(ref){const a=await (await rest('orders?ref=eq.'+enc(ref)+'&select=data')).json();return a[0]?a[0].data:null}
export async function updateOrder(ref,o){await rest('orders?ref=eq.'+enc(ref),{method:'PATCH',body:{data:o},prefer:'return=minimal'})}
export async function listOrders(max=500){const out=[];while(out.length<max){const n=Math.min(1000,max-out.length);const a=await (await rest('orders?select=data&order=at.desc&limit='+n+'&offset='+out.length)).json();out.push(...a.map(x=>x.data));if(a.length<n)break}return out}
export async function orderRefs(){const s=new Set();for(let off=0;;off+=1000){const a=await (await rest('orders?select=ref&order=ref.asc&limit=1000&offset='+off)).json();a.forEach(x=>s.add(x.ref));if(a.length<1000)break}return s}
export async function countOrders(){const r=await rest('orders?select=ref&limit=1',{prefer:'count=exact'});return +((r.headers.get('content-range')||'').split('/')[1])||0}
export const photoUrl=name=>base()+'/storage/v1/object/public/photos/'+name;
export async function uploadPhoto(name,buf,type){
  const r=await fetch(base()+'/storage/v1/object/photos/'+name,{method:'POST',headers:H({'Content-Type':type||'image/jpeg','x-upsert':'true'}),body:buf});
  if(!r.ok)throw new Error('Supabase storage '+r.status+': '+(await r.text().catch(()=>'')).slice(0,160));
  return photoUrl(name);
}