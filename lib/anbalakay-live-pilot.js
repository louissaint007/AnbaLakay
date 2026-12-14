const LIVE='https://pyehdtxtzsfapsgxurkn.supabase.co';
const STAGE='https://yleljcpiebcwuxbwgoit.supabase.co';
const GATEWAY='https://api.tranzak.co/api/gateway/v1';
const ids=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i,tx=/^[0-9]{4,32}$/,methods=new Set(['moncash','natcash']);
const states=new Set(['pending','processing','completed','failed']);
const read=(url,o={})=>fetch(url,{...o,redirect:'error',signal:AbortSignal.timeout(7000)});
function config(host,env=process.env){
 const {VERCEL_ENV,ANBA_PILOT_MODE:mode,ANBA_PILOT_HOST:expected,ANBA_PILOT_SUPABASE_URL:url,ANBA_PILOT_SUPABASE_PUBLISHABLE_KEY:anon,ANBA_PILOT_SUPABASE_SERVICE_ROLE_KEY:service,ANBA_PILOT_TRANZAK_KEY:key,ANBA_PILOT_CUSTOMER_ID:owner,ANBA_PILOT_ORDER_ID:order,ANBA_PILOT_METHOD:method}=env;
 if(VERCEL_ENV!=='preview'||!expected||host!==expected||!/^[a-z0-9.-]+$/.test(expected)||!ids.test(owner||'')||!ids.test(order||'')||!methods.has(method)||!anon)return null;
 if(mode==='dry-run'&&url===STAGE&&!key&&!service)return {mode,url,anon,owner,order,method};
 if(mode==='live'&&url===LIVE&&service&&/^tk_live_[A-Za-z0-9_-]+$/.test(key||''))return {mode,url,anon,service,key,owner,order,method};
 return null;
}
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
module.exports={recover,LIVE,STAGE,GATEWAY,ids,tx,states,read,config,is25,gatewayHeaders,db,mutate,safePaymentUrl,evidence,observe,refresh};
