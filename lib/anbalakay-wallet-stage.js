const PROJECT='https://yleljcpiebcwuxbwgoit.supabase.co';
const PROVIDER='https://api.tranzak.co/api/gateway/v1';
const methods=['moncash','natcash'], states=['pending','processing','completed','failed'];
const tx=/^[0-9]{4,32}$/, ref=/^ANBA-STAGE-[0-9a-f-]{36}$/;
const orderPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const request=(url,options={})=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(6500)});
function config(){
 const {VERCEL_ENV,ANBA_STAGE_WALLET_ENABLED:enabled,ANBA_STAGE_SUPABASE_URL:u,ANBA_STAGE_SUPABASE_PUBLISHABLE_KEY:anon,ANBA_STAGE_SUPABASE_SERVICE_ROLE_KEY:service,ANBA_STAGE_TRANZAK_KEY:key,ANBA_STAGE_TRANZAK_WEBHOOK_SECRET:secret}=process.env;
 return VERCEL_ENV==='preview'&&enabled==='enabled'&&u===PROJECT&&anon&&service&&/^tk_test_[A-Za-z0-9_-]+$/.test(key||'')&&secret?{anon,service,key,secret}:null;
}
const providerHeaders=f=>({'X-Api-Key':f.key,'Content-Type':'application/json'});
const dbHeaders=f=>({apikey:f.service,Authorization:'Bearer '+f.service,'Content-Type':'application/json'});
const rpc=(f,name,body)=>request(PROJECT+'/rest/v1/rpc/'+name,{method:'POST',headers:dbHeaders(f),body:JSON.stringify(body)});
async function attempt(f,filter,value){
 const r=await request(PROJECT+'/rest/v1/anbalakay_wallet_stage_attempts?'+filter+'=eq.'+encodeURIComponent(value)+'&limit=1',{headers:dbHeaders(f)});
 if(!r.ok)throw Error('ledger_unavailable');return (await r.json())[0];
}
function hostedURL(value){
 if(typeof value!=='string'||value.length>4096)return null;
 try {
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  if(['tranzak.co','api.tranzak.co','dashboard.tranzak.co','sandbox.tranzak.co','sandbox.moncashbutton.digicelgroup.com'].includes(u.hostname))return u.href;
 } catch{}
 return null;
}
function same(d,a,id){
 return d&&d.test_mode!==false&&String(d.transaction_id??'')===id&&d.reference===a.reference&&d.payment_method===a.method&&d.currency==='HTG'&&Number(d.amount)===Number(a.amount_htg)&&states.includes(d.status);
}
async function observe(f,a,id,state,url=null){
 const r=await rpc(f,'anbalakay_wallet_stage_observe',{p_reference:a.reference,p_transaction:id,p_method:a.method,p_amount:a.amount_htg,p_wallet_state:state,p_url:url});
 if(!r.ok||await r.json()!==true)throw Error('payment_save_failed');
}
async function refresh(f,a,id=a.transaction_id){
 if(!tx.test(id||''))return a.state;
 const r=await request(PROVIDER+'/payments/'+id,{headers:providerHeaders(f)});
 if(!r.ok)throw Error('provider_unavailable');
 const body=await r.json(),d=body.data;
 if(body.success!==true||body.test_mode===false||!same(d,a,id))throw Error('provider_mismatch');
 await observe(f,a,id,d.status);
 return d.status;
}
module.exports={PROJECT,PROVIDER,methods,tx,ref,orderPattern,request,config,providerHeaders,rpc,attempt,hostedURL,same,observe,refresh};

