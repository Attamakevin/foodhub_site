import {recordOrder,isOrderTx} from '../lib/orders.js';
export const config={api:{bodyParser:false}};
async function bodyOf(req){
  if(req.body&&typeof req.body==='object'&&!Buffer.isBuffer(req.body))return req.body;
  const chunks=[];for await(const c of req)chunks.push(c);
  const raw=Buffer.concat(chunks).toString();return raw?JSON.parse(raw):{};
}
export default async function handler(req,res){
  if(req.method!=='POST')return res.status(405).end();
  let e;try{e=await bodyOf(req)}catch(err){console.error('webhook: unreadable body');return res.status(400).end()}
  const ref=e&&e.data&&e.data.reference;
  if(e.event!=='charge.success'||!ref)return res.status(200).json({ok:true,ignored:true});
  try{
    // The webhook only tells us which payment to look at. Paystack itself confirms it, so a fake call cannot create an order.
    const r=await fetch('https://api.paystack.co/transaction/verify/'+encodeURIComponent(ref),{headers:{Authorization:'Bearer '+process.env.PAYSTACK_SECRET_KEY}});
    const j=await r.json().catch(()=>({}));
    if(!j.status||!j.data){console.error('webhook: Paystack could not confirm',ref,j.message);return res.status(500).json({error:'retry'})}
    if(isOrderTx(j.data))await recordOrder(j.data);
    else console.error('webhook: not a website order or payment incomplete',ref,j.data.status,j.data.amount);
    res.status(200).json({ok:true});
  }catch(err){console.error('webhook failed',ref,err&&err.message);res.status(500).json({error:'retry'})}
}