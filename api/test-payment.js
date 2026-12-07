// Sandbox only. Never use this route for real customer orders.
module.exports = async function (req, res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST') return res.status(405).json({error:'method_not_allowed'});
  const key=process.env.TRANZAK_TEST_KEY || '';
  if(!key.startsWith('tk_test_')) return res.status(503).json({error:'sandbox_not_configured'});
  const token=(req.headers.authorization || '').replace(/^Bearer\s+/i,'');
  if(!token) return res.status(401).json({error:'authentication_required'});
  const apiKey=process.env.SUPABASE_PUBLISHABLE_KEY;
  const url=process.env.SUPABASE_URL;
  if(!apiKey || !url || url!=='https://pyehdtxtzsfapsgxurkn.supabase.co') return res.status(503).json({error:'authentication_not_configured'});
  try {
    const auth=await fetch(url+'/auth/v1/user',{headers:{apikey:apiKey,Authorization:'Bearer '+token}});
    if(!auth.ok) return res.status(401).json({error:'invalid_session'});
    const user=await auth.json();
    const roles=await fetch(url+'/rest/v1/anbalakay_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id),{headers:{apikey:apiKey,Authorization:'Bearer '+token}});
    if(!roles.ok || !(await roles.json()).length) return res.status(403).json({error:'admin_required'});
    let amount=500;
    if(req.body?.order_id){
      const orderId=String(req.body.order_id);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) return res.status(400).json({error:'invalid_order'});
      const orderResponse=await fetch(url+'/rest/v1/anbalakay_orders?select=id,amount_htg,payment_status&id=eq.'+encodeURIComponent(orderId),{headers:{apikey:apiKey,Authorization:'Bearer '+token}});
      if(!orderResponse.ok) return res.status(502).json({error:'order_lookup_failed'});
      const orders=await orderResponse.json(),order=orders[0];
      if(!order || order.payment_status!=='non_paye') return res.status(404).json({error:'order_unavailable'});
      amount=Number(order.amount_htg);
      if(!Number.isFinite(amount)||amount<1||amount>10000000) return res.status(400).json({error:'invalid_amount'});
    }
    const reference='ANBA-TEST-'+crypto.randomUUID();
    const failure=req.body?.scenario==='failure';
    const provider=await fetch('https://api.tranzak.co/api/gateway/v1/payments',{method:'POST',headers:{'X-Api-Key':key,'Content-Type':'application/json'},body:JSON.stringify({amount:failure?1:amount,currency:'HTG',payment_method:'moncash',customer_name:'Test Anbalakay',reference})});
    const data=await provider.json();
    if(!provider.ok) {
      if(failure && provider.status===400 && data.error==='payment_processing_failed') return res.status(200).json({test_mode:true,status:'expected_failure'});
      if(failure && provider.status===400 && data.error==='amount_too_low') return res.status(200).json({test_mode:true,status:'amount_rejected'});
      return res.status(502).json({error:'sandbox_provider_error',provider_http:provider.status,provider_code:typeof data.error==='string'&&/^[a-z0-9_]{1,80}$/.test(data.error)?data.error:'unknown'});
    }
    if(failure) return res.status(502).json({error:'sandbox_expected_failure_missing'});
    if(data.test_mode!==true || !data.transaction_id) return res.status(502).json({error:'sandbox_confirmation_missing'});
    const id=String(data.transaction_id);
    if(!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return res.status(502).json({error:'sandbox_invalid_reference'});
    const check=await fetch('https://api.tranzak.co/api/gateway/v1/payments/'+encodeURIComponent(id)+'/verify',{method:'POST',headers:{'X-Api-Key':key,'Content-Type':'application/json'}});
    const verified=await check.json();
    if(!check.ok) return res.status(502).json({error:'sandbox_verification_failed'});
    const status=verified.status || verified.data?.status || 'unknown';
    if(req.body?.order_id){
      if(!['completed','processing','pending','failed'].includes(status)) return res.status(502).json({error:'sandbox_status_unknown'});
      const retrieved=await fetch('https://api.tranzak.co/api/gateway/v1/payments/'+encodeURIComponent(id),{headers:{'X-Api-Key':key}});
      const detail=(await retrieved.json()).data;
      if(!retrieved.ok||!detail||String(detail.transaction_id)!==id||detail.reference!==reference||detail.currency!=='HTG'||Math.round(Number(detail.amount)*100)!==Math.round(amount*100)||detail.status!==status) return res.status(502).json({error:'sandbox_details_mismatch'});
      const saved=await fetch(url+'/rest/v1/rpc/anbalakay_record_test_payment',{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_order:req.body.order_id,p_transaction:id,p_reference:reference,p_amount:amount,p_status:status})});
      if(!saved.ok || await saved.json()!==true) return res.status(502).json({error:'sandbox_result_not_recorded'});
    }
    return res.status(200).json({test_mode:true,reference,transaction_id:id,status});
  } catch { return res.status(502).json({error:'sandbox_unavailable'}); }
};
