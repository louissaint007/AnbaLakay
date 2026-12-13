const {createHmac,timingSafeEqual}=require('node:crypto');
const p=require('../lib/anbalakay-wallet-stage');
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const f=p.config();if(!f)return res.status(503).end();
 const sig=req.headers['x-tranzak-signature'];
 if(typeof sig!=='string'||!(/^[0-9a-f]{64}$/i).test(sig))return res.status(403).end();
 try{
  const chunks=[];let size=0;
  for await(const raw of req){const chunk=Buffer.from(raw);size+=chunk.length;if(size>65536)return res.status(413).end();chunks.push(chunk)}
  const body=Buffer.concat(chunks);
  if(!timingSafeEqual(createHmac('sha256',f.secret).update(body).digest(),Buffer.from(sig,'hex')))return res.status(403).end();
  let event;try{event=JSON.parse(body.toString('utf8'))}catch{return res.status(400).end()}
  const proof=event?.data,id=String(proof?.transaction_id??'');
  if(!['payment.success','payment.failed'].includes(event?.event)||!p.tx.test(id)||typeof proof?.reference!=='string'||!p.ref.test(proof.reference))return res.status(200).json({received:true});
  const a=await p.attempt(f,'reference',proof.reference);
  if(!a)return res.status(200).json({received:true});
  if(a.transaction_id&&a.transaction_id!==id)return res.status(400).end();
  await p.refresh(f,a,id);
  return res.status(200).json({received:true});
 }catch{return res.status(502).end()}
};
module.exports.config={api:{bodyParser:false}};

