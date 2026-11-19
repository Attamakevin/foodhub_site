import {isAdmin} from '../lib/auth.js';
import {recordMissing} from '../lib/orders.js';
export default async function handler(req,res){
  if(!isAdmin(req))return res.status(401).json({error:'Unauthorised'});
  if(req.method!=='POST')return res.status(405).end();
  res.setHeader('Cache-Control','no-store');
  try{
    const days=Math.min(60,Math.max(1,+(req.body&&req.body.days)||7)),from=new Date(Date.now()-days*864e5).toISOString(),txs=[];
    for(let page=1;page<=10;page++){
      const r=await fetch(`https://api.paystack.co/transaction?status=success&perPage=100&page=${page}&from=${encodeURIComponent(from)}`,{headers:{Authorization:'Bearer '+process.env.PAYSTACK_SECRET_KEY}});
      const j=await r.json().catch(()=>({}));
      if(!j.status)return res.status(502).json({error:'Paystack: '+(j.message||'no response')});
      txs.push(...(j.data||[]));if(!j.data||j.data.length<100)break;
    }
    const out=await recordMissing(txs);
    res.status(200).json({checked:txs.length,added:out.added,notOrders:out.skipped});
  }catch(e){console.error('sync failed',e&&e.message);res.status(500).json({error:String(e&&e.message||e).slice(0,200)})}
}