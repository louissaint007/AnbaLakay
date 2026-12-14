const PILOT_EDGE='https://pyehdtxtzsfapsgxurkn.supabase.co/functions/v1/anba-a4-live-checkout';
async function productionPilot(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'method_not_allowed'});
 const headers={};
 let body;
 if(req.method==='POST'){
  const authorization=req.headers.authorization;
  if(typeof authorization!=='string'||!/^Bearer \S{1,8192}$/i.test(authorization))return res.status(401).json({error:'sign_in'});
  if(!['status','start'].includes(req.body?.operation))return res.status(400).json({error:'invalid_request'});
  body=JSON.stringify({operation:req.body.operation,confirm:req.body.confirm===true});
  headers.Authorization=authorization;headers['Content-Type']='application/json';
 }
 try{
  const reply=await fetch(PILOT_EDGE,{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(18000)});
  return res.status(reply.status).json(await reply.json());
 }catch{return res.status(502).json({error:'verification_unavailable'})}
}
const p=require('../lib/anbalakay-live-pilot');
module.exports=async(req,res)=>{
 if(req.headers.host==='anbalakay.vercel.app'&&process.env.VERCEL_ENV==='production')return productionPilot(req,res);
 res.setHeader('Cache-Control','no-store');
 const f=p.config(req.headers.host);if(!f)return res.status(503).json({error:'pilot_disabled'});
 if(req.method==='GET')return res.status(200).json({mode:f.mode,project:f.url,publishable:f.anon});
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const token=typeof req.headers.authorization==='string'?req.headers.authorization.match(/^Bearer (\S{1,8192})$/i)?.[1]:null;
 if(!token)return res.status(401).json({error:'sign_in'});
 const action=req.body?.operation;if(!['status','start'].includes(action))return res.status(400).json({error:'invalid_request'});
 if(action==='start'&&req.body?.confirm!==true)return res.status(400).json({error:'confirmation_required'});
 try{
  const headers={apikey:f.anon,Authorization:'Bearer '+token};
  const u=await p.read(f.url+'/auth/v1/user',{headers});if(!u.ok)return res.status(401).json({error:'sign_in'});
  const user=await u.json();if(user.id!==f.owner||(!user.email_confirmed_at&&!user.phone_confirmed_at))return res.status(403).json({error:'not_allowed'});
  const o=await p.read(f.url+'/rest/v1/anbalakay_orders?select=id,user_id,product_name,status,payment_status,amount_htg&id=eq.'+f.order,{headers});
  if(!o.ok)throw Error('orders_unavailable');
  const order=(await o.json())[0];
  if(order?.id!==f.order||order.user_id!==f.owner||!p.is25(order.amount_htg)||!['a_confirmer','en_preparation'].includes(order.status))
   return res.status(403).json({error:'not_allowed'});
  if(f.mode==='live'){
   const current=await p.read(f.url+'/rest/v1/rpc/anbalakay_a4_order_status',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_order_id:f.order})});
   if(!current.ok)return res.status(403).json({error:'order_state_unavailable'});
   const direct=await current.json();
   if(direct?.order_id!==f.order||direct.total_minor!==2500||!(direct.state==='paid'||(direct.state==='ready_to_pay'&&direct.wallet_enabled===true)))return res.status(403).json({error:'not_ready'});
  }
  const summary={order_id:f.order,mode:f.mode,method:f.method,amount:25,currency:'HTG',product:order.product_name};
  if(f.mode==='dry-run')return res.status(200).json({...summary,state:action==='start'?'dry_run_passed':'ready'});
  const a0=await p.db(f,'anbalakay_wallet_live_pilot?select=order_id,owner_id,method,reference,state,transaction_id,payment_url&order_id=eq.'+f.order);
  if(!a0.ok)throw Error('ledger_unavailable');let [attempt]=await a0.json();
  if(!attempt||attempt.owner_id!==f.owner||attempt.method!==f.method)return res.status(403).json({error:'not_allowed'});
  if(order.payment_status==='paye'){
   if(attempt.state!=='completed')return res.status(409).json({error:'manual_review'});
   return res.status(200).json({...summary,state:'completed'});
  }
  if(order.payment_status!=='non_paye')return res.status(409).json({error:'manual_review'});
  if(action==='status')return res.status(200).json({...summary,state:attempt.transaction_id?await p.refresh(f,attempt):attempt.state==='creating'?await p.recover(f,attempt):attempt.state});
  if(attempt.transaction_id){
   const state=await p.refresh(f,attempt),url=p.safePaymentUrl(attempt.payment_url,f.method);
   return res.status(200).json({...summary,state,...(state==='pending'||state==='processing'?{payment_url:url}: {})});
  }
  if(attempt.state!=='ready')return res.status(409).json({error:'check_status'});
  const reserved=await p.mutate(f,'anbalakay_pilot_reserve',{p_order:f.order,p_owner:f.owner,p_method:f.method});
  if(!reserved.ok)throw Error('reserve_failed');
  [attempt]=await reserved.json();if(!attempt)return res.status(409).json({error:'manual_review'});
  if(attempt.transaction_id)return res.status(409).json({error:'check_status'});
  const response=await p.read(p.GATEWAY+'/checkout-sessions',{method:'POST',headers:{...p.gatewayHeaders(f),'Idempotency-Key':attempt.reference},
   body:JSON.stringify({amount:25,currency:'HTG',payment_method:f.method,customer_name:'Client pilote AnbaLakay',reference:attempt.reference})});
  if(response.status===409)return res.status(409).json({error:'check_status'});
  if(!response.ok)throw Error('provider_unavailable');
  const data=await response.json(),id=String(data.transaction_id??'');
  if(data.success!==true||data.test_mode!==false||!p.evidence(data,attempt,id))throw Error('evidence_mismatch');
  // Even a terminal creation response is not proof: fetch authoritative details.
  if(data.status==='completed'||data.status==='failed'){
   const state=await p.refresh(f,{...attempt,transaction_id:id});return res.status(200).json({...summary,state});
  }
  const url=p.safePaymentUrl(data.payment_url,f.method);if(!url)throw Error('invalid_provider_url');
  await p.observe(f,attempt,id,data.status,url);
  return res.status(200).json({...summary,state:data.status,payment_url:url});
 }catch{return res.status(502).json({error:'verification_unavailable'})}
};
