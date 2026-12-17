// @ts-nocheck
const LIVE='https://pyehdtxtzsfapsgxurkn.supabase.co';
const GATEWAY='https://api.tranzak.co/api/gateway/v1';
const ids=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i, tx=/^[0-9]{4,32}$/;
const states=['pending','processing','completed','failed'];
const hosts=['tranzak.co','www.tranzak.co','api.tranzak.co','dashboard.tranzak.co','moncashbutton.digicelgroup.com'];
const methods=['moncash','natcash'];
const natcashDomain=/^(?:[a-z0-9-]+\.)*(?:natcom|natcash)\.com\.ht$/;
function safeUrl(input,method){
 try{
  if(typeof input!=='string'||input.length>4096)return null;
  const u=new URL(input);
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&(method==='natcash'?(natcashDomain.test(u.hostname)||hosts.slice(0,4).includes(u.hostname)):hosts.includes(u.hostname))?u.href:null;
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
 const requested=body.method??null;
 if(requested!==null&&(!methods.includes(requested)||body.operation==='status'))return json({error:'invalid_request'},400);
 const read=(endpoint,options={},timeout=6500)=>network(endpoint,{...options,redirect:'error',signal:AbortSignal.timeout(timeout)});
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
   const r=await read(url+'/rest/v1/rpc/anbalakay_a4_prepay_session_wallet',{method:'POST',
     headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
     body:JSON.stringify({p_buyer:buyer,p_order:order,p_operation:op,...extra})});
   if(!r.ok)throw Error('ledger');
   const l=await r.json();
   if(l&&(l.order_id!==order||!new RegExp('^ANBA-A4-'+order+'(?:-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})?$','i').test(l.reference||'')||minor(l.amount)<2500||!methods.includes(l.method)))throw Error('ledger_mismatch');
   return l;
  }
  let l=await ledger('status');
  if(!l)return json({error:'not_allowed'},404);
  const h={'X-Api-Key':key,'Content-Type':'application/json'};
  async function offersNatcash(){
   if(l.natcash_pilot_enabled!==true)return false;
   try{
    const r=await read(GATEWAY+'/payment-methods',{headers:h});
    if(!r.ok)return false;
    const p=await r.json();
    if(p?.success!==true||p.test_mode===true)return false;
    const list=Array.isArray(p.data)?p.data:p.data?.methods??p.methods;
    const n=Array.isArray(list)?list.find(x=>(x?.payment_method??x?.method??x?.id)==='natcash'):null;
    const min=Number(n?.min_amount),max=n?.max_amount==null?Infinity:Number(n.max_amount);
    return n?.available===true&&Array.isArray(n.currencies)&&n.currencies.includes('HTG')&&Number.isFinite(min)&&min>0&&minor(l.amount)/100>=min&&minor(l.amount)/100<=max;
   }catch{return false}
  }
  async function retryClaim(method){
   const old=await provider('/payments/'+l.transaction_id,l.transaction_id);
   if(old.data.status==='completed'){await observe(old);return;}
   if(old.data.status!=='failed')throw Error('retry_uncertain');
   const r=await read(url+'/rest/v1/rpc/anbalakay_a4_claim_retry',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_buyer:buyer,p_order:order,p_id:old.ref,p_ref:l.reference,p_method:method})});
   if(!r.ok)throw Error('retry_claim');
   const replacement=await r.json();
   if(!replacement||replacement.claimed!==true||replacement.state!=='creating'||replacement.order_id!==order||replacement.reference===l.reference||replacement.method!==method||minor(replacement.amount)!==minor(l.amount))throw Error('retry_conflict');
   l=replacement;
  }
  if(body.operation==='start'){
   const method=requested??(l.state==='ready'?'moncash':l.method);
   if(['ready','failed'].includes(l.state)&&method==='natcash'&&!await offersNatcash())return json({error:'method_unavailable'},409);
   if(l.state==='ready')l=await ledger('claim',{p_method:method});
   else if(l.state==='failed')await retryClaim(method);
   if(!l)return json({error:'not_allowed'},404);
   if(l.state!=='completed'&&l.method!==method)return json({error:'other_method_in_progress'},409);
  }
  function evidence(d,id){
   const ref=String(d?.transaction_id??'');
   if(!tx.test(ref)||(id&&ref!==id)||d.reference!==l.reference||d.payment_method!==l.method||
      d.currency!=='HTG'||minor(d.amount)!==minor(l.amount)||d.test_mode===true||!states.includes(d.status))throw Error('payment_mismatch');
   return {ref,data:d};
  }
  async function provider(path,id,missingAllowed=false){
   const r=await read(GATEWAY+path,{headers:h});
   if(r.status===404&&missingAllowed)return null;
   if(!r.ok)throw Error('provider_status');
   const p=await r.json();
   if(p.success!==true||p.test_mode===true)throw Error('provider_mode');
   return evidence(p.data??(l.method==='natcash'?p:null),id);
  }
  async function observe(p,acceptedUrl){
   l=await ledger('observe',{p_id:p.ref,p_state:p.data.status,p_amount:Number(p.data.amount),p_reference:p.data.reference,
     p_url:safeUrl(acceptedUrl||p.data.payment_url,l.method),p_method:l.method});
   if(!l)throw Error('ledger_missing');
  }
  if(webhook){
   if((requested&&l.method!==requested)||l.state==='ready'||(l.transaction_id&&l.transaction_id!==body.transaction_id))return json({error:'not_allowed'},409);
   if(['creating','pending','processing','failed'].includes(l.state))
    await observe(await provider('/payments/'+body.transaction_id,body.transaction_id));
   return json({received:true});
  }
  const activeState=s=>['pending','processing'].includes(s);
  const createCheckout=(timeout)=>read(GATEWAY+'/checkout-sessions',{method:'POST',
    headers:{...h,'Idempotency-Key':l.reference},
    body:JSON.stringify({amount:minor(l.amount)/100,currency:'HTG',payment_method:l.method,customer_name:'Client AnbaLakay',reference:l.reference})},timeout);
  // A NatCash creation can finish at Tranzak after our first network deadline.
  // Only explicit resume may replay the same key, after proving the existing,
  // fresh transaction is still active. No replay from polling or webhooks.
  async function recoverNatcashLink(current){
   if(body.operation!=='start'||l.method!=='natcash'||!activeState(l.state)||l.transaction_id!==current.ref||safeUrl(l.payment_url,l.method))return;
   const age=Date.now()-Date.parse(current.data.created_at||'');
   if(!Number.isFinite(age)||age<0||age>=12*60*1000)return;
   try{
    const r=await createCheckout(8500);
    if(r.status!==200||r.headers.get('Idempotent-Replayed')!=='true')return;
    const p=await r.json();
    if(p.success!==true||p.test_mode!==false)return;
    const replay=evidence(p.data??p,current.ref);
    if(!activeState(replay.data.status))return;
    // Keep the current status from the live GET, not the cached creation status.
    const link=safeUrl(replay.data.payment_url,'natcash');
    if(link)await observe(current,link);
   }catch{/* Leave the existing payment untouched if the link cannot be recovered. */}
  }
  if(l.claimed){
   let r;
   try{r=await createCheckout(l.method==='natcash'?18000:6500);}
   catch(e){
    if(l.method!=='natcash')throw e;
    const existing=await provider('/payments/reference/'+encodeURIComponent(l.reference),null,true);
    if(existing)await observe(existing);
   }
   if(!r){/* Status read above may have recovered the link without a second POST. */}
   else if(r.ok){
    const p=await r.json();
    if(p.success!==true||p.test_mode!==false)throw Error('provider_mode');
    const created=evidence(l.method==='natcash'?(p.data??p):p);
    if(['completed','failed'].includes(created.data.status))await observe(await provider('/payments/'+created.ref,created.ref));
    else await observe(created,created.data.payment_url);
   }else if(r.status===409){
    const p=await provider('/payments/reference/'+encodeURIComponent(l.reference),null,true);
    if(p)await observe(p);
   }else throw Error('provider_create');
  }else if(l.state==='creating'){
   const p=await provider('/payments/reference/'+encodeURIComponent(l.reference),null,true);
   if(p){await observe(p);await recoverNatcashLink(p);}
  }else if(['pending','processing'].includes(l.state)&&tx.test(l.transaction_id||'')){
   const p=await provider('/payments/'+l.transaction_id,l.transaction_id);
   await observe(p);await recoverNatcashLink(p);
  }
  const payment=body.operation==='start'&&['pending','processing'].includes(l.state)?safeUrl(l.payment_url,l.method):null;
  return json({order_id:l.order_id,amount:minor(l.amount)/100,mode:'live',method:l.method,currency:'HTG',state:l.state,...(payment?{payment_url:payment}:{}),...(activeState(l.state)?{redirect_available:!!safeUrl(l.payment_url,l.method)}:{}),...(body.operation==='start'&&activeState(l.state)&&!payment?{redirect_unavailable:true}:{}),...(['ready','failed'].includes(l.state)?{available_methods:await offersNatcash()?methods:['moncash']}: {})});
 }catch(e){return ['retry_uncertain','retry_conflict'].includes(e?.message)?json({error:'retry_check_required'},409):json({error:'verification_unavailable'},502);}
}
Deno.serve(req=>handle(req,Deno.env));
