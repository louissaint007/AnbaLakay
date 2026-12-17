const {ussdConfig,ussdApi,PROJECT}=require('../lib/freda-live-pilot.cjs');
module.exports=async function (req,res) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const f=ussdConfig(req.headers.host,process.env);
 if(!f)return res.status(404).json({error:'unavailable'});
 const authorization=req.headers.authorization;
 if(typeof authorization!=='string'||!/^Bearer \S{1,8192}$/.test(authorization))return res.status(401).json({error:'sign_in'});
 const {operation,order,confirm,phone}=req.body||{};
 if(order!==f.order||!['start','status'].includes(operation)||
      (operation==='start'&&(confirm!==true||typeof phone!=='string'||!/^509[0-9]{8}$/.test(phone))))return res.status(400).json({error:'invalid_request'});
 try {
   const auth=await fetch(PROJECT+'/auth/v1/user',{headers:{authorization,apikey:f.anon},redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!auth.ok)return res.status(401).json({error:'sign_in'});
   const user=await auth.json();
   if(user.id!==f.buyer||!user.email_confirmed_at)return res.status(403).json({error:'not_allowed'});
   async function rpc(name,extra={}) {
     const r=await fetch(PROJECT+'/rest/v1/rpc/'+name,{method:'POST',
       headers:{apikey:f.service,Authorization:'Bearer '+f.service,'Content-Type':'application/json'},
       redirect:'error',signal:AbortSignal.timeout(5000),
       body:JSON.stringify({p_buyer:user.id,p_order:f.order,...extra})});
     if(!r.ok)throw Error('ledger');
     return r.json();
   }
   async function ledger(extra={}) {
     const t=await rpc('anbalakay_freda_live_a4',extra);
     if(t!==null&&(t.order_id!==f.order||t.amount!==50))throw Error('mismatch');
     return t;
   }
   let t=await ledger();
   if(!t)return res.status(409).json({error:'order_not_ready'});
   const remote=ussdApi(f);
   const record=async p=>ledger({p_id:p.id,p_state:p.status,p_fee:p.status==='succeeded'?p.fee:null,p_net:p.status==='succeeded'?p.net_amount:null});
   if(operation==='start'&&t.state==='reserved') {
     if(await rpc('anbalakay_claim_freda_ussd')===true) t=await record(await remote.create(phone));
     else t=await ledger();
   } else if(t.state==='pending'&&t.payment_id) t=await record(await remote.status(t.payment_id));
   if(!t)return res.status(409).json({error:'order_not_ready'});
   return res.status(200).json({state:t.state,amount:t.amount,fee:t.fee,net:t.net});
 } catch {return res.status(502).json({error:'verification_unavailable'});}
};
