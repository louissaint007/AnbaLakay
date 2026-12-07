// Sandbox exclusivement : jamais de paiement réel ni de mise à jour du statut payé.
const crypto=require('node:crypto');
const PROJECT='https://pyehdtxtzsfapsgxurkn.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''),orderId=String(req.body?.order_id||'');
 if(!token)return res.status(401).json({error:'authentication_required'});
 if(!UUID.test(orderId))return res.status(400).json({error:'invalid_order'});
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY,key=process.env.TRANZAK_TEST_KEY||'';
 if(url!==PROJECT||!anon||!service||!key.startsWith('tk_test_'))return res.status(503).json({error:'sandbox_checkout_not_configured'});
 const userHeaders={apikey:anon,Authorization:'Bearer '+token},adminHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const fetchSafe=(u,o={})=>fetch(u,{...o,signal:AbortSignal.timeout(12000)});
 let attempt=null;
 async function update(patch){const r=await fetchSafe(url+'/rest/v1/anbalakay_checkout_tests?id=eq.'+encodeURIComponent(attempt.id)+'&status=in.(creating,processing,unknown)',{method:'PATCH',headers:{...adminHeaders,Prefer:'return=representation'},body:JSON.stringify({...patch,updated_at:new Date().toISOString()})});return r.ok&&(await r.json()).length===1}
 try{
  const a=await fetchSafe(url+'/auth/v1/user',{headers:userHeaders});if(!a.ok)return res.status(401).json({error:'invalid_session'});const user=await a.json();
  const r=await fetchSafe(url+'/rest/v1/anbalakay_orders?select=id,user_id,amount_htg,status,payment_status&id=eq.'+encodeURIComponent(orderId),{headers:userHeaders});
  if(!r.ok)return res.status(502).json({error:'order_lookup_failed'});const order=(await r.json())[0];
  if(!order||order.user_id!==user.id||order.payment_status!=='non_paye'||order.status==='annule')return res.status(404).json({error:'order_unavailable'});
  const amount=Number(order.amount_htg);if(!Number.isFinite(amount)||amount<1||amount>10000000)return res.status(400).json({error:'invalid_amount'});
  const reference='ANBA-CHECKOUT-TEST-'+crypto.randomUUID();
  const reserve=await fetchSafe(url+'/rest/v1/anbalakay_checkout_tests',{method:'POST',headers:{...adminHeaders,Prefer:'return=representation'},body:JSON.stringify({order_id:order.id,user_id:user.id,reference,amount_htg:amount})});
  if(reserve.status===409)return res.status(409).json({error:'attempt_exists'});
  if(!reserve.ok)return res.status(502).json({error:'reservation_failed'});attempt=(await reserve.json())[0];if(!attempt?.id)return res.status(502).json({error:'reservation_failed'});
  const provider=await fetchSafe('https://api.tranzak.co/api/gateway/v1/payments',{method:'POST',headers:{'X-Api-Key':key,'Content-Type':'application/json'},body:JSON.stringify({amount,currency:'HTG',payment_method:'moncash',customer_name:'Client Anbalakay test',reference})});
  const created=await provider.json();
  if(!provider.ok){await update({status:'failed'});return res.status(502).json({error:'sandbox_provider_error'});}
  const id=String(created.transaction_id||'');
  if(created.test_mode!==true||!/^[A-Za-z0-9_-]{1,100}$/.test(id)){await update({status:'unknown'});return res.status(502).json({error:'sandbox_confirmation_missing'});}
  if(!await update({transaction_id:id,status:'processing'}))return res.status(502).json({error:'attempt_save_failed'});
  const verify=await fetchSafe('https://api.tranzak.co/api/gateway/v1/payments/'+encodeURIComponent(id)+'/verify',{method:'POST',headers:{'X-Api-Key':key}});
  if(!verify.ok)return res.status(502).json({error:'verification_pending'});
  const verification=await verify.json(),state=verification.data?.status||verification.status;
  const detailResponse=await fetchSafe('https://api.tranzak.co/api/gateway/v1/payments/'+encodeURIComponent(id),{headers:{'X-Api-Key':key}});
  if(!detailResponse.ok)return res.status(502).json({error:'verification_pending'});
  const detail=(await detailResponse.json()).data;
  if(!detail||String(detail.transaction_id)!==id||detail.reference!==reference||detail.currency!=='HTG'||Math.round(Number(detail.amount)*100)!==Math.round(amount*100)||detail.status!==state||!['completed','failed','pending','processing'].includes(state))return res.status(502).json({error:'verification_mismatch'});
  const status=state==='pending'?'processing':state;
  if(!await update({status}))return res.status(502).json({error:'attempt_save_failed'});
  return res.status(200).json({test_mode:true,status});
 }catch{
  if(attempt)try{await update({status:'unknown'})}catch{}
  return res.status(502).json({error:'sandbox_unavailable'});
 }
};
