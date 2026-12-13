const project='https://pyehdtxtzsfapsgxurkn.supabase.co';
const provider='https://api.tranzak.co/api/gateway/v1';
const refs=/^ANBA-PILOT-LIVE-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const transactions=/^[0-9]{4,32}$/;
const statuses=new Set(['pending','processing','completed','failed']);
const methods=new Set(['moncash','natcash']);
const ok=()=>Response.json({received:true},{headers:{'Cache-Control':'no-store'}});
const fail=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
const fetchSafe=(url:string,init:RequestInit)=>fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(6500)});
const cents=(x:unknown)=>{if(typeof x!=='string'&&typeof x!=='number')return null;const v=String(x);return /^[0-9]{1,10}(?:\.[0-9]{1,2})?$/.test(v)?Math.round(Number(v)*100):null};
async function raw(req:Request){
 const reader=req.body?.getReader();if(!reader)return new Uint8Array();
 const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const result=await reader.read();if(result.done)break;size+=result.value.byteLength;if(size>65536){await reader.cancel();return null}chunks.push(result.value)}}
 finally{reader.releaseLock()}
 const body=new Uint8Array(size);let offset=0;for(const bytes of chunks){body.set(bytes,offset);offset+=bytes.byteLength}return body;
}
Deno.serve(async req=>{
 if(req.method!=='POST')return fail(405);
 const sig=req.headers.get('x-tranzak-signature');
 if(!sig||!(/^[a-f0-9]{64}$/i.test(sig)))return fail(403);
 const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const key=Deno.env.get('ANBA_PILOT_TRANZAK_KEY'),secret=Deno.env.get('ANBA_PILOT_TRANZAK_WEBHOOK_SECRET');
 const enabled=Deno.env.get('ANBA_PILOT_LIVE_CALLBACK'), order=Deno.env.get('ANBA_PILOT_ORDER_ID'),owner=Deno.env.get('ANBA_PILOT_CUSTOMER_ID'),method=Deno.env.get('ANBA_PILOT_METHOD');
 const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
 if(enabled!=='enabled'||!order||!uuid.test(order)||!owner||!uuid.test(owner)||!method||!methods.has(method)||url!==project||!service||!key||!/^tk_live_[A-Za-z0-9_-]+$/.test(key)||!secret)return fail(503);
 try{
  const body=await raw(req);if(!body)return fail(413);
  const supplied=Uint8Array.from(sig.match(/../g)!,h=>parseInt(h,16));
  const signer=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('HMAC',signer,supplied,body))return fail(403);
  let event;try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body))}catch{return fail(400)}
  const ref=event?.data?.reference,id=String(event?.data?.transaction_id??'');
  if(!['payment.success','payment.failed'].includes(event?.event)||typeof ref!=='string'||!refs.test(ref)||!transactions.test(id))return ok();
  const databaseHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
  const ledger=await fetchSafe(project+'/rest/v1/anbalakay_wallet_live_pilot?select=order_id,owner_id,reference,method,transaction_id,opened_at&reference=eq.'+encodeURIComponent(ref)+'&limit=1',{headers:databaseHeaders});
  if(!ledger.ok)return fail(502);
  const [attempt]=await ledger.json();
  if(!attempt||attempt.order_id!==order||attempt.owner_id!==owner||attempt.method!==method||!attempt.opened_at)return ok();
  if(attempt.transaction_id&&attempt.transaction_id!==id)return fail(400);
  const authority=await fetchSafe(provider+'/payments/'+id,{headers:{'X-Api-Key':key}});
  if(!authority.ok)return fail(502);
  const observed=await authority.json(),payment=observed?.data,amount=2500;
  if(observed?.success!==true||observed.test_mode===true||!payment||payment.test_mode===true||
    String(payment.transaction_id??'')!==id||payment.reference!==ref||!methods.has(attempt.method)||
    payment.payment_method!==attempt.method||payment.currency!=='HTG'||amount===null||cents(payment.amount)!==amount||
    !statuses.has(payment.status))return fail(502);
  const update=await fetchSafe(project+'/rest/v1/rpc/anbalakay_pilot_observe',{method:'POST',headers:databaseHeaders,
    body:JSON.stringify({p_order:order,p_owner:owner,p_reference:ref,p_transaction:id,p_method:attempt.method,p_amount:25,p_state:payment.status,p_url:null})});
  return update.ok&&await update.json()===true?ok():fail(502);
 }catch{return fail(502)}
});