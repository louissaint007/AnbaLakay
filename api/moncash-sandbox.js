// Essai administrateur, sans commandes ni écritures Supabase.
const {createHash}=require('node:crypto');
const PROJECT='https://pyehdtxtzsfapsgxurkn.supabase.co';
const GATEWAY='https://api.tranzak.co/api/gateway/v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TX=/^[0-9]{4,32}$/;
const STATES=new Set(['pending','processing','completed','failed']);
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const token=typeof req.headers.authorization==='string'?req.headers.authorization.match(/^Bearer (\S{1,8192})$/i)?.[1]:null;
 if(!token)return res.status(401).json({error:'authentication_required'});
 const {attempt_id:attempt,scenario}=req.body||{};
 if(typeof attempt!=='string'||!UUID.test(attempt)||!['success','refusal'].includes(scenario))return res.status(400).json({error:'invalid_attempt'});
 const anon=process.env.SUPABASE_PUBLISHABLE_KEY,url=process.env.SUPABASE_URL,key=process.env.TRANZAK_TEST_KEY||'';
 if(url!==PROJECT||!anon||!/^tk_test_[A-Za-z0-9_-]+$/.test(key))return res.status(503).json({error:'sandbox_not_configured'});
 const request=(url,options)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(7000)});
 const auth={apikey:anon,Authorization:'Bearer '+token};
 const provider={'X-Api-Key':key,'Content-Type':'application/json'};
 try{
  const userResp=await request(PROJECT+'/auth/v1/user',{headers:auth});
  if(!userResp.ok)return res.status(401).json({error:'invalid_session'});
  const user=await userResp.json();
  if(typeof user.id!=='string'||!UUID.test(user.id))return res.status(401).json({error:'invalid_session'});
  const roles=await request(PROJECT+'/rest/v1/anbalakay_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id),{headers:auth});
  if(!roles.ok)return res.status(502).json({error:'tester_check_unavailable'});
  const allowed=await roles.json();
  if(!Array.isArray(allowed)||!allowed.some(row=>row.user_id===user.id))return res.status(403).json({error:'tester_required'});
  // Montants de test définis côté serveur ; 1 HTG simule un refus officiel.
  const amount=scenario==='refusal'?1:500;
  const reference='ANBA-MC-TEST-'+createHash('sha256').update(user.id+':'+attempt+':'+scenario).digest('hex').slice(0,32);
  const make=await request(GATEWAY+'/checkout-sessions',{method:'POST',headers:{...provider,'Idempotency-Key':reference},body:JSON.stringify({amount,currency:'HTG',payment_method:'moncash',customer_name:'Test AnbaLakay',reference})});
  const session=await make.json();
  if(!make.ok){
   if(scenario==='refusal'&&make.status===400&&(session.error==='payment_processing_failed'||session.error?.code==='payment_processing_failed'))return res.status(200).json({test_mode:true,status:'failed',amount,reference});
   if(make.status===409)return res.status(409).json({error:'sandbox_in_progress'});
   return res.status(502).json({error:'sandbox_provider_error'});
  }
  const id=String(session.transaction_id??'');
  if(session.success!==true||session.test_mode!==true||!TX.test(id)||session.reference!==reference||session.payment_method!=='moncash'||session.currency!=='HTG'||Number(session.amount)!==amount)return res.status(502).json({error:'sandbox_session_mismatch'});
  const path=GATEWAY+'/payments/'+encodeURIComponent(id);
  if(!['completed','failed'].includes(session.status)){
   const confirm=await request(path+'/verify',{method:'POST',headers:provider});
   if(!confirm.ok)return res.status(202).json({test_mode:true,status:'processing',amount,reference});
  }
  const detailResponse=await request(path,{headers:provider});
  if(!detailResponse.ok)return res.status(202).json({test_mode:true,status:'processing',amount,reference});
  const packet=await detailResponse.json(),d=packet.data;
  if(packet.success!==true||!d||d.test_mode===false||String(d.transaction_id)!==id||d.reference!==reference||d.payment_method!=='moncash'||d.currency!=='HTG'||Number(d.amount)!==amount||!STATES.has(d.status))return res.status(502).json({error:'sandbox_verification_mismatch'});
  return res.status(200).json({test_mode:true,status:d.status,amount,reference,transaction_id:id});
 }catch{return res.status(502).json({error:'sandbox_unavailable'})}
};

