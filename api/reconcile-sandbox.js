// Vérification d'une tentative sandbox existante, sans créer de second paiement.
const PROJECT='https://pyehdtxtzsfapsgxurkn.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''),id=String(req.body?.order_id||'');
 if(!token)return res.status(401).json({error:'authentication_required'});
 if(!UUID.test(id))return res.status(400).json({error:'invalid_order'});
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY,key=process.env.TRANZAK_TEST_KEY||'';
 if(url!==PROJECT||!anon||!service||!key.startsWith('tk_test_'))return res.status(503).json({error:'sandbox_checkout_not_configured'});
 const uh={apikey:anon,Authorization:'Bearer '+token},sh={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const fs=(u,o={})=>fetch(u,{...o,signal:AbortSignal.timeout(12000)});
 try{
  const auth=await fs(url+'/auth/v1/user',{headers:uh});if(!auth.ok)return res.status(401).json({error:'invalid_session'});const user=await auth.json();
  const read=await fs(url+'/rest/v1/anbalakay_checkout_tests?select=id,order_id,user_id,reference,amount_htg,transaction_id,status&order_id=eq.'+encodeURIComponent(id),{headers:uh});
  if(!read.ok)return res.status(502).json({error:'lookup_failed'});const a=(await read.json())[0];if(!a||a.user_id!==user.id)return res.status(404).json({error:'attempt_unavailable'});
  if(['completed','failed'].includes(a.status))return res.status(200).json({test_mode:true,status:a.status});
  let transaction=a.transaction_id;
  if(!transaction){const byRef=await fs('https://api.tranzak.co/api/gateway/v1/payments/reference/'+encodeURIComponent(a.reference),{headers:{'X-Api-Key':key}});if(!byRef.ok)return res.status(202).json({test_mode:true,status:'unknown'});const found=(await byRef.json()).data;transaction=String(found?.transaction_id||'');}
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(transaction))return res.status(202).json({test_mode:true,status:'unknown'});
  const verify=await fs('https://api.tranzak.co/api/gateway/v1/payments/'+encodeURIComponent(transaction)+'/verify',{method:'POST',headers:{'X-Api-Key':key}});if(!verify.ok)return res.status(202).json({test_mode:true,status:'processing'});const stateBody=await verify.json(),state=stateBody.data?.status||stateBody.status;
  const response=await fs('https://api.tranzak.co/api/gateway/v1/payments/'+encodeURIComponent(transaction),{headers:{'X-Api-Key':key}});if(!response.ok)return res.status(202).json({test_mode:true,status:'processing'});const d=(await response.json()).data;
  if(!d||String(d.transaction_id)!==transaction||d.reference!==a.reference||d.currency!=='HTG'||Math.round(Number(d.amount)*100)!==Math.round(Number(a.amount_htg)*100)||d.status!==state||!['completed','failed','pending','processing'].includes(state))return res.status(502).json({error:'verification_mismatch'});
  const status=state==='pending'?'processing':state;
  const saved=await fs(url+'/rest/v1/anbalakay_checkout_tests?id=eq.'+encodeURIComponent(a.id)+'&status=in.(creating,processing,unknown)',{method:'PATCH',headers:sh,body:JSON.stringify({transaction_id:transaction,status,updated_at:new Date().toISOString()})});
  if(!saved.ok)return res.status(502).json({error:'attempt_save_failed'});
  return res.status(200).json({test_mode:true,status});
 }catch{return res.status(502).json({error:'sandbox_unavailable'})}
};
