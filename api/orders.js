import {isAdmin} from '../lib/auth.js';
import {listOrders,setStatus,setReceived,orderCount} from '../lib/orders.js';
export default async function handler(req,res){
  if(!isAdmin(req))return res.status(401).json({error:'Unauthorised'});
  res.setHeader('Cache-Control','no-store');
  try{
    if(req.method==='GET'){
      if(req.query&&req.query.peek)return res.status(200).json({count:await orderCount()});
      return res.status(200).json({orders:await listOrders()});
    }
    if(req.method==='POST'){
      const b=req.body||{};
      if(!/^[A-Za-z0-9_.=-]{6,100}$/.test(String(b.ref||'')))return res.status(400).json({error:'Invalid order'});
      if(b.action==='received'){const r=await setReceived(b.ref);return res.status(200).json({ok:!!r,receivedAt:r?r.receivedAt:undefined})}
      const r=await setStatus(b.ref,b.status);return res.status(200).json({ok:!!r,doneAt:r?r.doneAt:undefined,receivedAt:r?r.receivedAt:undefined});
    }
    res.status(405).end();
  }catch(e){res.status(500).json({error:String(e&&e.message||e).slice(0,200)})}
}