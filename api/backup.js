import {isAdmin} from '../lib/auth.js';
import {getMenuFresh} from '../lib/store.js';
import {listOrders} from '../lib/orders.js';
import * as sb from '../lib/sb.js';
export default async function handler(req,res){
  if(!isAdmin(req))return res.status(401).json({error:'Unauthorised'});
  res.setHeader('Cache-Control','no-store');
  try{
    const menu=await getMenuFresh(),orders=await listOrders(5000);
    res.status(200).json({exportedAt:new Date().toISOString(),storage:sb.enabled()?'supabase':'vercel-blob',orderCount:orders.length,menu,orders});
  }catch(e){res.status(500).json({error:String(e&&e.message||e).slice(0,200)})}
}