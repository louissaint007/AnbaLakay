// @ts-nocheck
const LIVE='https://pyehdtxtzsfapsgxurkn.supabase.co';
const GATEWAY='https://api.tranzak.co/api/gateway/v1';
const ids=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i, tx=/^[0-9]{4,32}$/;
const states=['pending','processing','completed','failed'];
const hosts=['tranzak.co','www.tranzak.co','api.tranzak.co','dashboard.tranzak.co','moncashbutton.digicelgroup.com'];
function safeUrl(input){
 try{
  if(typeof input!=='string'||input.length>4096)return null;
  const u=new URL(input);
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&hosts.includes(u.hostname)?u.href:null;
 }catch{return null;}
}
function minor(n){
 if(typeof n!=='string'&&typeof n!=='number')return -1;
 const x=Number(n);
 return Number.isFinite(x)&&x>=25&&Math.abs(x*100-Math.round(x*100))<1e-7?Math.round(x*100):-1;
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Cache-Control':'no-store','Content-Type':'application/json'}});
async function handle(req,env,network=fetch){
 if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const url=env.get('SUPABASE_URL'),anon=env.get('SUPABASE_ANON_KEY'),service=env.get('SUPABASE_SERVICE_ROLE_KEY'),key=env.get('ANBA_A4_TRANZAK_LIVE_KEY');
 if(url!==LIVE||!anon||!service||!/^tk_live_[A-Za-z0-9_-]+$/.test(key||''))return json({error:'payment_unavailable'},503);
 const authorization=req.headers.get('Authorization');
 if(typeof authorization!=='string'||!/^Bearer \S{1,8192}$/i.test(authorization))return json({error:'sign_in'},401);
 let body;
 try{
  const raw=await req.text();if(raw.length>1024)throw Error();
  body=JSON.parse(raw);
 }catch{return json({error:'invalid_request'},400);}
 const webhook=body?.operation==='webhook_status';
 if(webhook&&(authorization!=='Bearer '+service||!tx.test(body.transaction_id||'')))return json({error:'not_allowed'},403);
 if(!ids.test(body?.order_id||'')||!['status','start','webhook_status'].includes(body?.operation)
   ||(body.operation==='start'&&body.confirm!==true))return json({error:'invalid_request'},400);
 const order=body.order_id;
 const read=(endpoint,options={})=>network(endpoint,{...options,redirect:'error',signal:AbortSignal.timeout(6500)});
 try{
  let buyer;
  if(webhook){
   const r=await read(url+'/rest/v1/rpc/anbalakay_a4_prepay_owner',{method:'POST',
     headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_order:order})});
   if(!r.ok)throw Error('ledger');
   buyer=await r.json();if(!buyer)return json({ignored:true});
  }else{
   const auth=await read(url+'/auth/v1/user',{headers:{authorization,apikey:anon}});
   if(!auth.ok)return json({error:'sign_in'},401);
   const user=await auth.json();
   if(!ids.test(user.id||'')||(!user.email_confirmed_at&&!user.phone_confirmed_at))return json({error:'not_allowed'},403);
   buyer=user.id;
  }
  async function ledger(op,extra={}){
   const r=await read(url+'/rest/v1/rpc/anbalakay_a4_prepay_session',{method:'POST',
     headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
     body:JSON.stringify({p_buyer:buyer,p_order:order,p_operation:op,...extra})});
   if(!r.ok)throw Error('ledger');
   const l=await r.json();
   if(l&&(l.order_id!==order||l.reference!=='ANBA-A4-'+order||minor(l.amount)<2500))throw Error('ledger_mismatch');
   return l;
  }
  let l=await ledger(body.operation==='start'?'claim':'status');
  if(!l)return json({error:'not_allowed'},404);
  const h={'X-Api-Key':key,'Content-Type':'application/json'};
  function evidence(d,id){
   const ref=String(d?.transaction_id??'');
   if(!tx.test(ref)||(id&&ref!==id)||d.reference!==l.reference||d.payment_method!=='moncash'||
      d.currency!=='HTG'||minor(d.amount)!==minor(l.amount)||d.test_mode===true||!states.includes(d.status))throw Error('payment_mismatch');
   return {ref,data:d};
  }
  async function provider(path,id,missingAllowed=false){
   const r=await read(GATEWAY+path,{headers:h});
   if(r.status===404&&missingAllowed)return null;
   if(!r.ok)throw Error('provider_status');
   const p=await r.json();
   if(p.success!==true||p.test_mode===true)throw Error('provider_mode');
   return evidence(p.data,id);
  }
  async function observe(p,acceptedUrl){
   l=await ledger('observe',{p_id:p.ref,p_state:p.data.status,p_amount:Number(p.data.amount),p_reference:p.data.reference,
     p_url:safeUrl(acceptedUrl||p.data.payment_url)});
   if(!l)throw Error('ledger_missing');
  }
  if(webhook){
   if(l.state==='ready'||(l.transaction_id&&l.transaction_id!==body.transaction_id))return json({error:'not_allowed'},409);
   if(['creating','pending','processing'].includes(l.state))
    await observe(await provider('/payments/'+body.transaction_id,body.transaction_id));
   return json({received:true});
  }
  if(l.claimed){
   const r=await read(GATEWAY+'/checkout-sessions',{method:'POST',
    headers:{...h,'Idempotency-Key':l.reference},
    body:JSON.stringify({amount:minor(l.amount)/100,currency:'HTG',payment_method:'moncash',customer_name:'Client AnbaLakay',reference:l.reference})});
   if(r.ok){
    const p=await r.json();
    if(p.success!==true||p.test_mode!==false)throw Error('provider_mode');
    const created=evidence(p);
    if(['completed','failed'].includes(created.data.status))await observe(await provider('/payments/'+created.ref,created.ref));
    else await observe(created,created.data.payment_url);
   }else if(r.status===409){
    const p=await provider('/payments/reference/'+encodeURIComponent(l.reference),null,true);
    if(p)await observe(p);
   }else throw Error('provider_create');
  }else if(l.state==='creating'){
   const p=await provider('/payments/reference/'+encodeURIComponent(l.reference),null,true);
   if(p)await observe(p);
  }else if(['pending','processing'].includes(l.state)&&tx.test(l.transaction_id||'')){
   await observe(await provider('/payments/'+l.transaction_id,l.transaction_id));
  }
  const payment=body.operation==='start'&&['pending','processing'].includes(l.state)?safeUrl(l.payment_url):null;
  return json({order_id:l.order_id,amount:minor(l.amount)/100,mode:'live',method:'moncash',currency:'HTG',state:l.state,...(payment?{payment_url:payment}:{})});
 }catch{return json({error:'verification_unavailable'},502);}
}
Deno.serve(req=>handle(req,Deno.env));
