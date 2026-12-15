'use strict';
const ROOT='https://api.tranzak.co/api/treasury/v1';
const STATES=new Set(['processing','pending','completed','failed']);
const minor=n=>typeof n==='number' && Number.isFinite(n) && n>=0 && Number.isSafeInteger(Math.round(n*100)) &&
 Math.abs(n*100-Math.round(n*100))<0.000001 ? Math.round(n*100) : null;
function transferPlan(row){
 if(row?.status!=='ready_for_review'|| !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(row.order_id)||
 !/^\+509\d{8}$/.test(row.recipient_phone)||!Number.isSafeInteger(row.supplier_minor)||row.supplier_minor<2500||row.supplier_minor%100||
 !Number.isSafeInteger(row.provider_fee_minor)||row.provider_fee_minor<0||!Number.isSafeInteger(row.gross_minor)||
 row.supplier_minor+row.provider_fee_minor>=row.gross_minor)throw Error('ineligible_supplier_payout');
 return Object.freeze({network:'moncash',receiver:row.recipient_phone.slice(1),amount:row.supplier_minor/100,
  reference:'ANB-SUP-'+row.order_id,max_total_minor:row.gross_minor-row.provider_fee_minor});
}
function checkFields(data,p){
 const fee=minor(data?.fee),total=minor(data?.total_debited);
 if(data?.currency!=='HTG'||data.network!==p.network||data.reference!==p.reference||
   String(data.receiver??'').replace(/^\+/,'')!==p.receiver||
   data.amount!==p.amount||fee===null||total!==100*p.amount+fee||total>p.max_total_minor)throw Error('payout_fields_mismatch');
 return {fee_minor:fee,total_minor:total};
}
// No route or scheduler calls this adapter yet. Inject a transport to test without moving funds.
// For real mode a caller must persist and lock the exact plan and authorization before using submit.
function createTreasuryAdapter({fetchImpl,apiKey,origin=ROOT}){
 if(typeof fetchImpl!=='function'||typeof apiKey!=='string'||!apiKey.length||origin!==ROOT)throw Error('payout_configuration_required');
 async function call(path,method,body){
  try{
   const r=await fetchImpl(ROOT+path,{method,headers:{'X-API-Key':apiKey,'Content-Type':'application/json'},
    ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(8000)});
   const j=await r.json();return {http:r.status,body:j};
  }catch{return {http:0,body:null};}
 }
 function readResult(response,plan){
  if(response.body?.success!==true) return {state:'unknown'};
  const p=response.body.payout;
  if(!/^PAY_[A-Za-z0-9_-]{1,100}$/.test(p?.payout_id??'')||!STATES.has(p.status))return {state:'unknown'};
  try{
   const verified=checkFields(p,plan);
   return {state:p.status,payout_id:p.payout_id,...verified,refund_verified:p.status==='failed'&&
       p.refund_status==='refunded'&&p.refunded_to==='wallet_moncash'&&minor(p.total_refunded)===verified.total_minor};
  }catch{return {state:'unknown'};}
 }
 return {
  async authorize(plan){
   const {amount,network,receiver,reference}=plan;
   const reply=await call('/payouts/authorize','POST',{amount,network,receiver,reference});
   if(reply.http!==201||reply.body?.success!==true)throw Error('authorization_not_confirmed');
   const a=reply.body.authorization;
   const expiry=Date.parse(a?.expires_at);
   if(typeof a?.authorization_token!=='string'||!/^ptk_\S{4,500}$/.test(a.authorization_token)||
     !Number.isFinite(expiry)||expiry<=Date.now()||expiry>Date.now()+305000)throw Error('invalid_authorization');
   const details=checkFields(a,plan);
   return {token:a.authorization_token,expires_at:expiry,...details};
  },
  async submit(plan,durableAuthorization){
   if(!(durableAuthorization?.expires_at>Date.now())||typeof durableAuthorization?.token!=='string'||
      !/^ptk_\S{4,500}$/.test(durableAuthorization.token))return {state:'unknown'};
   return readResult(await call('/payouts','POST',{authorization_token:durableAuthorization.token}),plan);
  },
  async reconcile(plan){return readResult(await call('/payouts/reference/'+encodeURIComponent(plan.reference),'GET'),plan);}
 };
}
module.exports={createTreasuryAdapter,transferPlan};
