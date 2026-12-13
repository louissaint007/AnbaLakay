const p=require('../lib/anbalakay-wallet-stage');
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET')return res.status(200).json({enabled:!!p.config()});
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const token=typeof req.headers.authorization==='string'?req.headers.authorization.match(/^Bearer (\S{1,8192})$/i)?.[1]:null;
 if(!token)return res.status(401).json({error:'session_required'});
 const f=p.config();if(!f)return res.status(503).json({error:'wallet_disabled'});
 const {order_id:orderId,operation,method}=req.body||{};
 if(typeof orderId!=='string'||!p.orderPattern.test(orderId)||!['start','status','verify'].includes(operation)||(operation==='start'&&!p.methods.includes(method)))return res.status(400).json({error:'invalid_request'});
 try{
  const headers={apikey:f.anon,Authorization:'Bearer '+token};
  const u=await p.request(p.PROJECT+'/auth/v1/user',{headers});if(!u.ok)return res.status(401).json({error:'session_required'});
  const user=await u.json();if(!p.orderPattern.test(user.id||'')||(!user.email_confirmed_at&&!user.phone_confirmed_at))return res.status(401).json({error:'session_required'});
  const o=await p.request(p.PROJECT+'/rest/v1/anbalakay_orders?select=id,user_id,payment_status,status,amount_htg&id=eq.'+orderId,{headers});
  if(!o.ok)throw Error('order_lookup_failed');
  const order=(await o.json())[0];
  if(!order||order.user_id!==user.id)return res.status(404).json({error:'order_unavailable'});
  let a=await p.attempt(f,'order_id',orderId);
  if(operation==='status'||operation==='verify'){
   
   if(!a)return res.status(200).json({status:'not_started'});
   if(operation==='verify'&&a.method==='moncash'&&p.tx.test(a.transaction_id||'')&&['pending','processing'].includes(a.state)){
    // Sandbox only: the provider needs explicit verification; the POST's output is not settlement proof.
    const v=await p.request(p.PROVIDER+'/payments/'+a.transaction_id+'/verify',{method:'POST',headers:p.providerHeaders(f)}).catch(()=>null);
    const status=await p.refresh(f,a);
    return res.status(200).json({status,method:a.method,verify_unavailable:!v?.ok});
   }
   return res.status(200).json({status:await p.refresh(f,a),method:a.method});
  }
  if(order.payment_status==='paye')return res.status(409).json({error:'already_paid'});
  if(!['a_confirmer','en_preparation'].includes(order.status))return res.status(409).json({error:'order_unavailable'});
  if(method==='natcash'&&Number(order.amount_htg)<20)return res.status(400).json({error:'natcash_minimum'});
  if(!a){
   const r=await p.rpc(f,'anbalakay_wallet_stage_reserve',{p_order:orderId,p_owner:user.id,p_method:method});
   if(!r.ok)throw Error('reservation_failed');a=(await r.json())[0];
   if(!a)return res.status(409).json({error:'order_unavailable'});
  }
  if(a.method!==method)return res.status(409).json({error:'other_wallet_pending',method:a.method});
  if(a.transaction_id){
   const state=await p.refresh(f,a);
   const url=p.hostedURL(a.payment_url);
   if(!['pending','processing'].includes(state)||!url)return res.status(200).json({status:state,method:a.method});
   return res.status(200).json({status:state,method:a.method,payment_url:url});
  }
  const r=await p.request(p.PROVIDER+'/checkout-sessions',{method:'POST',headers:{...p.providerHeaders(f),'Idempotency-Key':a.reference},
   body:JSON.stringify({amount:Number(a.amount_htg),currency:'HTG',payment_method:a.method,customer_name:'Test AnbaLakay',reference:a.reference})});
  if(r.status===409)return res.status(409).json({error:'provider_pending'});
  if(!r.ok)return res.status(502).json({error:'provider_unavailable'});
  const d=await r.json(),id=String(d.transaction_id??''),url=p.hostedURL(d.payment_url);
  if(d.success!==true||d.test_mode!==true||!p.tx.test(id)||!p.same(d,a,id))throw Error('provider_mismatch');
  if(d.status==='completed'||d.status==='failed'){
    const state=await p.refresh(f,a,id);
    return res.status(200).json({status:state,method:a.method});
  }
  if(!url)throw Error('provider_url_untrusted');
  await p.observe(f,a,id,d.status,url);
  return res.status(200).json({status:d.status,method:a.method,payment_url:url});
 }catch{return res.status(502).json({error:'wallet_verification_failed'})}
};

