(()=>{
const assert=require('node:assert/strict'),test=require('node:test');
const handler=require('../api/moncash-sandbox'),uid='99999999-1111-4111-8111-111111111111',id='10000000-1111-4111-8111-111111111111';
const project='https://pyehdtxtzsfapsgxurkn.supabase.co',gateway='https://api.tranzak.co/api/gateway/v1',tx='17843268616389';
const real=global.fetch;
function response(){
 const r={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}};
 return r;
}
async function exercise(opts={}){
 process.env.SUPABASE_URL=opts.url??project;process.env.SUPABASE_PUBLISHABLE_KEY='public-fixture';process.env.TRANZAK_TEST_KEY=opts.key??'tk_test_fixture';
 const trace=[];let ref,amount;
 global.fetch=async(url,config)=>{
  trace.push([url,config.method||'GET']);assert.equal(config.redirect,'error');
  if(url===project+'/auth/v1/user')return Response.json({id:uid,email_confirmed_at:opts.unconfirmed?null:'2026-12-01T00:00:00Z'},{status:opts.invalidAuth?401:200});
  if(url.startsWith(project+'/rest/v1/anbalakay_admins?'))return Response.json(opts.client?[]:[{user_id:uid}]);
  assert.ok(url.startsWith(gateway));assert.equal(config.headers['X-Api-Key'],'tk_test_fixture');
  if(url===gateway+'/checkout-sessions'){
   const body=JSON.parse(config.body);ref=body.reference;amount=body.amount;
   assert.equal(config.headers['Idempotency-Key'],ref);assert.equal(body.customer_name,'Test AnbaLakay');
   assert.equal(amount,opts.scenario==='refusal'?1:500);assert.equal(body.currency,'HTG');assert.equal(body.payment_method,'moncash');
   if(opts.inProgress)return Response.json({error:'idempotency_in_progress'},{status:409});
   if(opts.scenario==='refusal')return Response.json({success:false,error:'payment_processing_failed'},{status:400});
   return Response.json({success:true,test_mode:!opts.providerLive,transaction_id:tx,reference:ref,payment_method:'moncash',currency:'HTG',amount,status:'pending'},{status:201});
  }
  if(url===gateway+'/payments/'+tx+'/verify')return Response.json({success:true},{status:opts.pending?503:200});
  if(url===gateway+'/payments/'+tx)return Response.json({success:true,data:{transaction_id:tx,reference:opts.mismatch?'different':ref,payment_method:'moncash',currency:'HTG',amount:String(amount),status:'completed'}});
  throw Error(url);
 };
 try{
  const r=response();
  await handler({method:opts.method||'POST',headers:{authorization:opts.noToken?'':'Bearer fixture'},body:{attempt_id:opts.id??id,scenario:opts.scenario||'success',amount:0.01}},r);
  assert.equal(r.headers['Cache-Control'],'no-store');return {...r,trace};
 }finally{global.fetch=real;}
}
test('sandbox MonCash : résultat du prestataire, refus, attente et sécurité',async()=>{
 const ok=await exercise();assert.equal(ok.code,200);assert.equal(ok.body.status,'completed');assert.equal(ok.trace.length,4);assert.equal(ok.body.transaction_id,tx);
 assert.equal(ok.body.reference,(await exercise({id:'aaaaaaaa-1111-4111-8111-111111111111'})).body.reference);
 assert.deepEqual(ok.trace.filter(x=>x[0].startsWith(project)).map(x=>x[1]),['GET']);
 const ko=await exercise({scenario:'refusal'});assert.equal(ko.code,200);assert.equal(ko.body.status,'failed');assert.equal(ko.trace.length,2);
 const pending=await exercise({pending:true});assert.equal(pending.code,202);assert.equal(pending.body.status,'processing');
 assert.equal((await exercise({inProgress:true})).code,409);
 assert.equal((await exercise({mismatch:true})).code,502);
 const live=await exercise({providerLive:true});assert.equal(live.code,502);assert.equal(live.trace.length,2);
 for(const [opt,status,count] of [[{noToken:true},401,0],[{key:'tk_live_fixture'},503,0],[{url:'https://example.test'},503,0],[{unconfirmed:true},403,1],[{invalidAuth:true},401,1],[{method:'GET'},405,0],[{id:'forged'},400,0]]){
  const r=await exercise(opt);assert.equal(r.code,status);assert.equal(r.trace.length,count);
 }
});
})();
