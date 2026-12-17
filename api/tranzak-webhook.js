const crypto=require('node:crypto');
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const secret=process.env.TRANZAK_WEBHOOK_SECRET||'';
 if(!secret)return res.status(503).end();
 let chunks=[],size=0;
 try{for await(const chunk of req){size+=chunk.length;if(size>65536)return res.status(413).end();chunks.push(chunk)}}catch{return res.status(400).end()}
 const raw=Buffer.concat(chunks),signature=req.headers['x-tranzak-signature']||'';
 const expected=crypto.createHmac('sha256',secret).update(raw).digest('hex');
 if(!/^[0-9a-f]{64}$/i.test(signature)||!crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(signature.toLowerCase())))return res.status(403).end();
 let evt;
 try{evt=JSON.parse(raw.toString('utf8'));}catch{return res.status(400).end();}
 const d=evt?.data, ref=typeof d?.reference==='string'?d.reference:'';
 const m=ref.match(/^ANBA-A4-([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})(?:-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}[0-9a-f]{12})?$/i);
 if(!m||!['payment.success','payment.failed'].includes(evt.event)||!['moncash','natcash'].includes(d.payment_method)||d.currency!=='HTG')
  return res.status(200).json({received:true});
 const id=String(d.transaction_id??'');
 if(!/^[0-9]{4,32}$/.test(id))return res.status(400).end();
 const credential=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!credential||process.env.VERCEL_ENV!=='production')return res.status(503).end();
 try{
  const r=await fetch('https://pyehdtxtzsfapsgxurkn.supabase.co/functions/v1/anba-a4-prepay',{method:'POST',
   headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},redirect:'error',
   signal:AbortSignal.timeout(11000),body:JSON.stringify({operation:'webhook_status',order_id:m[1],transaction_id:id,method:d.payment_method})});
  if(!r.ok)return res.status(503).end();
  return res.status(200).json({received:true});
 }catch{return res.status(503).end();}
};
module.exports.config={api:{bodyParser:false}};
