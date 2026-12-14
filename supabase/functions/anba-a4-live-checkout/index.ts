// @ts-nocheck
const LIVE='https://pyehdtxtzsfapsgxurkn.supabase.co';
const STAGE='https://yleljcpiebcwuxbwgoit.supabase.co';
const GATEWAY='https://api.tranzak.co/api/gateway/v1';
const ids=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i,tx=/^[0-9]{4,32}$/,methods=new Set(['moncash','natcash']);
const states=new Set(['pending','processing','completed','failed']);
const read=(url,o={})=>fetch(url,{...o,redirect:'error',signal:AbortSignal.timeout(7000)});
const is25=value=>(typeof value==='string'||typeof value==='number')&&/^25(?:\.00?)?$/.test(String(value));
const gatewayHeaders=f=>({'X-Api-Key':f.key,'Content-Type':'application/json'});
const databaseHeaders=f=>({apikey:f.service,Authorization:'Bearer '+f.service,'Content-Type':'application/json'});
const db=(f,path)=>read(f.url+'/rest/v1/'+path,{headers:databaseHeaders(f)});
const mutate=(f,name,body)=>read(f.url+'/rest/v1/rpc/'+name,{method:'POST',headers:databaseHeaders(f),body:JSON.stringify(body)});
function safePaymentUrl(value,method){
 if(typeof value!=='string'||value.length>4096)return null;
 try{const url=new URL(value);if(url.protocol!=='https:'||url.port||url.username||url.password)return null;
 const official=new Set(['tranzak.co','www.tranzak.co','api.tranzak.co','dashboard.tranzak.co']);
 if(method==='moncash')official.add('moncashbutton.digicelgroup.com');
 return official.has(url.hostname)?url.href:null;}catch{return null}
}
function evidence(d,a,id){return d&&d.test_mode!==true&&tx.test(id)&&String(d.transaction_id??'')===id&&d.reference===a.reference&&d.payment_method===a.method&&d.currency==='HTG'&&is25(d.amount)&&states.has(d.status)}
async function observe(f,a,id,state,url=null){
 const r=await mutate(f,'anbalakay_pilot_observe',{p_order:f.order,p_owner:f.owner,p_reference:a.reference,p_transaction:id,p_method:f.method,p_amount:25,p_state:state,p_url:url});
 if(!r.ok||await r.json()!==true)throw Error('ledger_rejected');
}
async function refresh(f,a){
 if(!tx.test(a.transaction_id||''))return 'creating';
 const r=await read(GATEWAY+'/payments/'+a.transaction_id,{headers:gatewayHeaders(f)});
 if(!r.ok)throw Error('verification_failed');
 const body=await r.json();
 if(body.success!==true||body.test_mode===true||!evidence(body.data,a,a.transaction_id))throw Error('evidence_mismatch');
 await observe(f,a,a.transaction_id,body.data.status);
 return body.data.status;
}
async function recover(f,a){
 const r=await read(GATEWAY+'/payments/reference/'+encodeURIComponent(a.reference),{headers:gatewayHeaders(f)});
 if(r.status===404)return 'creating';
 if(!r.ok)throw Error('recovery_failed');
 const body=await r.json(),d=body.data,id=String(d?.transaction_id??'');
 if(body.success!==true||body.test_mode===true||!evidence(d,a,id))throw Error('evidence_mismatch');
 await observe(f,a,id,d.status);
 return d.status;
}


const p={recover,LIVE,GATEWAY,ids,tx,states,read,is25,gatewayHeaders,db,mutate,safePaymentUrl,evidence,observe,refresh};

async function handle(req,res,f){
 res.setHeader('Cache-Control','no-store');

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

function json(body,status){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})}
Deno.serve(async req=>{
 if(!['GET','POST'].includes(req.method))return json({error:'method_not_allowed'},405);
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),key=Deno.env.get('ANBA_A4_TRANZAK_LIVE_KEY');
 if(url!==LIVE||!anon||!service||!/^tk_live_[A-Za-z0-9_-]+$/.test(key||''))return json({error:'pilot_disabled'},503);
 const f={url,anon,service,key,mode:'live'};
 try{
  if(req.method==='GET'){
    return json({mode:'live',project:url,publishable:anon},200);
  }
  const authorization=req.headers.get('Authorization')||'';
  if(!/^Bearer \S{1,8192}$/i.test(authorization))return json({error:'sign_in'},401);
  const contentLength=Number(req.headers.get('content-length')||0);
  if(contentLength>1024)return json({error:'invalid_request'},400);
  let body;
  try{const raw=await req.text();if(raw.length>1024)throw Error();body=JSON.parse(raw)}catch{return json({error:'invalid_request'},400)}
  const checkUser=await read(url+'/auth/v1/user',{headers:{apikey:anon,Authorization:authorization}});
  if(!checkUser.ok)return json({error:'sign_in'},401);
  const user=await checkUser.json();
  if(!ids.test(user.id||'')||(!user.email_confirmed_at&&!user.phone_confirmed_at))return json({error:'not_allowed'},403);
  const ledger=await db(f,'anbalakay_wallet_live_pilot?select=order_id,owner_id,method&owner_id=eq.'+user.id+'&limit=2');
  if(!ledger.ok)return json({error:'order_state_unavailable'},503);
  const rows=await ledger.json();
  if(rows.length!==1||!ids.test(rows[0].order_id)||rows[0].owner_id!==user.id||!methods.has(rows[0].method))return json({error:'not_allowed'},403);
  const {order_id:order,owner_id:owner,method}=rows[0];
  return await handle({method:req.method,headers:{authorization},body},{setHeader(){},status(code){return {json(data){return json(data,code)}}}},{...f,order,owner,method});
 }catch{return json({error:'verification_unavailable'},502)}
});
