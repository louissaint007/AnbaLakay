'use strict';
const { timingSafeEqual }=require('node:crypto');
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
function allowed(value,secret){
 const actual=Buffer.from(typeof value==='string'?value:'');
 const expected=Buffer.from('Bearer '+secret);
 return !!secret&&secret.length>=32&&actual.length===expected.length&&timingSafeEqual(actual,expected);
}
function makeHandler({env=process.env,request=global.fetch}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).end();
  if(env.VERCEL_ENV!=='preview'||env.ANBA_ORDER_NOTIFY_ENABLED!=='1')return res.status(503).end();
  if(!allowed(req.headers?.authorization,env.ANBA_ORDER_NOTIFY_CRON_SECRET))return res.status(401).end();
  const db=env.ANBA_ORDER_NOTIFY_DB_URL,key=env.ANBA_ORDER_NOTIFY_DB_KEY,
   mail=env.ANBA_ORDER_NOTIFY_RESEND_KEY,to=env.ANBA_ORDER_NOTIFY_TO,from=env.ANBA_ORDER_NOTIFY_FROM,
   site=env.ANBA_ORDER_NOTIFY_SITE_ORIGIN;
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(db??'')||!key||!mail||to?.length>254||from?.length>254||
     !EMAIL.test(to??'')||!EMAIL.test(from??'')||
     !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(site??''))return res.status(503).end();
  async function rpc(name,body){
   const result=await request(db+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',
    headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(4500)});
   if(!result.ok)throw new Error('Database unavailable');
   return result.json();
  }
  try{
   const claimed=await rpc('anbalakay_claim_pilot_email',{});
   if(!Array.isArray(claimed)||claimed.length>1)throw Error('Unexpected claim');
   if(!claimed.length)return res.status(204).end();
   const {order_id,claim_token}=claimed[0];
   if(!UUID.test(order_id)||!UUID.test(claim_token))throw Error('Invalid claim');
   let outcome='retry',providerId=null;
   try{
    const r=await request('https://api.resend.com/emails',{method:'POST',redirect:'error',
     headers:{Authorization:'Bearer '+mail,'Content-Type':'application/json','Idempotency-Key':'anbalakay/pilot-payment-confirmed/v1/'+order_id},
     body:JSON.stringify({from,to:[to],subject:'AnbaLakay | Paiement pilote confirmé',
      text:'Le serveur a confirmé le règlement du pilote de 25 HTG.\nRéférence : '+order_id+'\nConsultez le journal de la commande dans Gestion.\nOuvrir la gestion : '+site+'/gestion.html#admin-orders'}),
     signal:AbortSignal.timeout(8000)});
    const reply=r.ok?await r.json():null;
    if(r.ok&&typeof reply?.id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(reply.id)){outcome='accepted';providerId=reply.id;}
    else if(!r.ok&&r.status!==408&&r.status!==429&&r.status<500){outcome='attention';}
   }catch{}
   const completed=await rpc('anbalakay_finish_pilot_email',{p_order_id:order_id,p_token:claim_token,p_outcome:outcome,p_provider_id:providerId});
   if(completed!==true)throw Error('Claim no longer active');
   return res.status(200).json({result:outcome});
  }catch{
   return res.status(502).end();
  }
 };
}
module.exports=makeHandler();
module.exports.makeHandler=makeHandler;

