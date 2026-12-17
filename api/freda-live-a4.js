const {config,api,PROJECT}=require('../lib/freda-live-pilot.cjs');
module.exports=async function(req,res) {
 res.setHeader('Cache-Control','no-store');
 const f=config(req.headers.host,process.env);
 if(!f)return res.status(404).json({error:'unavailable'});
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const authorization=req.headers.authorization;
 if(typeof authorization!=='string'||!/^Bearer \S{1,8192}$/.test(authorization))return res.status(401).json({error:'sign_in'});
 const {operation,order,confirm}=req.body||{};
 if(order!==f.order||!['start','status'].includes(operation)||(operation==='start'&&confirm!==true))
   return res.status(400).json({error:'invalid_request'});
 try {
   const auth=await fetch(PROJECT+'/auth/v1/user',{headers:{authorization,apikey:f.anon},redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!auth.ok)return res.status(401).json({error:'sign_in'});
   const user=await auth.json();
   if(user.id!==f.buyer||!user.email_confirmed_at)return res.status(403).json({error:'not_allowed'});
   async function ledger(p={}) {
     const r=await fetch(PROJECT+'/rest/v1/rpc/anbalakay_freda_live_a4',{method:'POST',
       headers:{apikey:f.service,Authorization:'Bearer '+f.service,'Content-Type':'application/json'},
       redirect:'error',signal:AbortSignal.timeout(5000),body:JSON.stringify({p_buyer:user.id,p_order:f.order,...p})});
     if(!r.ok)throw Error('ledger');
     const t=await r.json();
     if(t!==null&&(t.order_id!==f.order||![25,75].includes(t.amount)))throw Error('mismatch');
     return t;
   }
   let t=await ledger();
   if(!t)return res.status(409).json({error:'order_not_ready'});
   let url;
   const remote=api(f);
   if(t.state!=='succeeded'&&!(t.state==='failed'&&!t.payment_id)) {
     let observed=t.payment_id?await remote.status(t.amount,t.payment_id):null;
     if(operation==='start'&&t.state!=='failed'&&(!observed||observed.status==='pending')){
       const created=await remote.create(t.amount,t.payment_id||undefined);
       observed=await remote.status(t.amount,created.id);
       if(observed.status==='pending')url=created.checkout_url;
     }
     if(observed)t=await ledger({p_id:observed.id,p_state:observed.status,p_fee:observed.status==='succeeded'?observed.fee:null,
       p_net:observed.status==='succeeded'?observed.net_amount:null});
   }
   if(!t)return res.status(409).json({error:'order_not_ready'});
   return res.status(200).json({state:t.state,amount:t.amount,fee:t.fee,net:t.net,
     ...(t.state==='pending'&&url?{checkout_url:url}:{})});
 } catch {return res.status(502).json({error:'verification_unavailable'});}
};
