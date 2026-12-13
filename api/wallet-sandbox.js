const {createHash}=require('node:crypto');
const PROJECT='https://pyehdtxtzsfapsgxurkn.supabase.co',GATEWAY='https://api.tranzak.co/api/gateway/v1';
const methods=['moncash','natcash'];
const sandboxHosts=new Set(['tranzak.co','www.tranzak.co','api.tranzak.co','dashboard.tranzak.co','sandbox.tranzak.co','sandbox.moncashbutton.digicelgroup.com']);
const prices=Object.freeze({shirt:1050,cap:850,mug:650,cup:750,frame:1500});
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const token=typeof req.headers.authorization==='string'?req.headers.authorization.match(/^Bearer (\S{1,8192})$/i)?.[1]:null;
 if(!token)return res.status(401).json({error:'sign_in'});
 const {method,items}=req.body||{};
 if(!methods.includes(method)||!Array.isArray(items)||items.length<1||items.length>25||items.some(x=>!x||!Object.hasOwn(prices,x.type)||!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>100))
 return res.status(400).json({error:'invalid_cart'});
 const key=process.env.TRANZAK_TEST_KEY,anon=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!anon||process.env.SUPABASE_URL!==PROJECT||!/^tk_test_[a-zA-Z0-9_-]+$/.test(key||''))return res.status(503).json({error:'sandbox_unavailable'});
 const timeout=()=>({redirect:'error',signal:AbortSignal.timeout(8000)});
 try{
  const u=await fetch(PROJECT+'/auth/v1/user',{...timeout(),headers:{apikey:anon,Authorization:'Bearer '+token}});
  if(!u.ok)return res.status(401).json({error:'sign_in'});
  const user=await u.json();
  if(!uuid.test(user.id||'')||(!user.email_confirmed_at&&!user.phone_confirmed_at))return res.status(403).json({error:'confirmed_account_required'});
  const count=Object.create(null);for(const x of items)count[x.type]=(count[x.type]||0)+x.quantity;
  const total=Object.keys(prices).reduce((sum,type)=>sum+(count[type]||0)*prices[type],0);
  if(total>50000)return res.status(400).json({error:'invalid_cart'});
  const fingerprint=Object.keys(prices).map(type=>count[type]||0).join(',');
  const reference='ANBA-PANIER-TEST-'+createHash('sha256').update(user.id+'|'+new Date().toISOString().slice(0,10)+'|'+method+'|'+fingerprint).digest('hex').slice(0,24);
  const r=await fetch(GATEWAY+'/checkout-sessions',{...timeout(),method:'POST',headers:{'Content-Type':'application/json','X-Api-Key':key,'Idempotency-Key':reference},body:JSON.stringify({amount:total,currency:'HTG',payment_method:method,customer_name:'Test AnbaLakay',reference})});
  if(r.status===409)return res.status(409).json({error:'sandbox_pending'});
  if(!r.ok)return res.status(502).json({error:'sandbox_provider_error'});
  const d=await r.json();
  if(d.success!==true||d.test_mode!==true||d.reference!==reference||d.currency!=='HTG'||d.payment_method!==method||Number(d.amount)!==total)return res.status(502).json({error:'sandbox_provider_error'});
  let url;try{url=new URL(d.payment_url)}catch{return res.status(422).json({error:'sandbox_page_unavailable'})}
  if(url.protocol!=='https:'||url.port||url.username||url.password||!sandboxHosts.has(url.hostname))return res.status(422).json({error:'sandbox_page_unavailable'});
  return res.status(200).json({test_mode:true,payment_url:url.href});
 }catch{return res.status(502).json({error:'sandbox_provider_error'})}
};

