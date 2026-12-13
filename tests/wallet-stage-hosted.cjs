(()=>{
const assert=require('node:assert/strict'),test=require('node:test'),{createHmac}=require('node:crypto');
const checkout=require('../api/wallet-stage-checkout'),webhook=require('../api/wallet-stage-webhook'),p=require('../lib/anbalakay-wallet-stage');
const O='aaaaaaaa-1111-4111-8111-111111111111',U='bbbbbbbb-1111-4111-8111-111111111111',R='ANBA-STAGE-cccccccc-1111-4111-8111-111111111111',T='17843268616389',host='https://tranzak.co/commerce/pay/fixture';
const reply=()=>({setHeader(){},status(n){this.code=n;return this},json(o){this.body=o;return this},end(){return this}});
test('hosted checkout: server price, no test key, order owner, both external pages and verified settlement',async()=>{
 const orig=global.fetch,env=process.env;
 process.env={...env,VERCEL_ENV:'preview',ANBA_STAGE_SUPABASE_URL:p.PROJECT,ANBA_STAGE_SUPABASE_PUBLISHABLE_KEY:'anon-fixture',ANBA_STAGE_SUPABASE_SERVICE_ROLE_KEY:'service-fixture',ANBA_STAGE_TRANZAK_KEY:'tk_test_fixture',ANBA_STAGE_TRANZAK_WEBHOOK_SECRET:'mock-only-secret',ANBA_STAGE_WALLET_ENABLED:'enabled'};
 let a=null,remote={},trace=[],owner=U;const obs=[];let verifications=0;
 global.fetch=async(url,o={})=>{
  trace.push(url);assert.equal(o.redirect,'error');
  if(url.endsWith('/auth/v1/user'))return Response.json({id:U,email_confirmed_at:'2026-12-12T00:00:00Z'});
  if(url.includes('/rest/v1/anbalakay_orders?'))return Response.json([{id:O,user_id:owner,payment_status:'non_paye',status:'a_confirmer',amount_htg:725}]);
  if(url.includes('/rest/v1/anbalakay_wallet_stage_attempts?'))return Response.json(a?[a]:[]);
  if(url.endsWith('/rpc/anbalakay_wallet_stage_reserve')){const v=JSON.parse(o.body);assert.equal(v.p_owner,U);return Response.json([a={order_id:O,reference:R,method:v.p_method,amount_htg:725}])}
  if(url.endsWith('/rpc/anbalakay_wallet_stage_observe')){const v=JSON.parse(o.body);obs.push(v);a.transaction_id=v.p_transaction;a.state=v.p_wallet_state;if(v.p_url)a.payment_url=v.p_url;return Response.json(true)}
  if(url.endsWith('/checkout-sessions')){
   const v=JSON.parse(o.body);assert.equal(v.amount,725);assert.equal(v.currency,'HTG');assert.equal(v.payment_method,a.method);assert.equal(o.headers['Idempotency-Key'],R);
   return Response.json({success:true,test_mode:true,transaction_id:T,reference:R,payment_method:a.method,currency:'HTG',amount:725,status:'pending',payment_url:host,...remote},{status:201});
  }
  if(url.endsWith('/payments/'+T+'/verify')){assert.equal(o.method,'POST');assert.equal(a.method,'moncash');verifications++;return Response.json({success:true,data:{transaction_id:T,status:'completed'}})}
  if(url.endsWith('/payments/'+T))return Response.json({success:true,data:{transaction_id:T,reference:R,payment_method:a.method,currency:'HTG',amount:'725.00',status:'completed',...remote}});
  throw Error(url);
 };
 async function checkoutRequest(method='moncash',operation='start',headers={authorization:'Bearer fixture'}){
   const r=reply();await checkout({method:'POST',headers,body:{order_id:O,operation,method,amount:1}},r);return r;
 }
 async function incoming(signature){
   const data=Buffer.from(JSON.stringify({event:'payment.success',data:{transaction_id:T,reference:R}}));
   const realSign=createHmac('sha256',process.env.ANBA_STAGE_TRANZAK_WEBHOOK_SECRET).update(data).digest('hex');
   const req={method:'POST',headers:{'x-tranzak-signature':signature||realSign},async *[Symbol.asyncIterator](){yield data}};
   const r=reply();await webhook(req,r);return r;
 }
 try{
  assert.equal((await checkoutRequest('moncash','start',{})).code,401);assert.equal(trace.length,0);
  process.env.VERCEL_ENV='production';assert.equal((await checkoutRequest()).code,503);assert.equal(trace.length,0);process.env.VERCEL_ENV='preview';
  process.env.ANBA_STAGE_TRANZAK_KEY='tk_live_fixture';assert.equal((await checkoutRequest()).code,503);assert.equal(trace.length,0);
  process.env.ANBA_STAGE_TRANZAK_KEY='tk_test_fixture';owner=O;assert.equal((await checkoutRequest()).code,404);owner=U;
  for(const m of ['moncash','natcash']){
   a=null;
   const r=await checkoutRequest(m);assert.equal(r.code,200);assert.equal(r.body.payment_url,host);assert.equal(r.body.method,m);assert.equal(a.state,'pending');
   assert.equal((await checkoutRequest(m==='moncash'?'natcash':'moncash')).code,409);
   assert.equal((await checkoutRequest(m,'verify')).body.status,'completed');
   assert.equal(a.state,'completed');
  }
  assert.equal(verifications,1);
  assert.equal((await incoming('0'.repeat(64))).code,403);
  assert.equal((await incoming()).code,200);assert.equal((await incoming()).code,200);
  remote={amount:'724.00'};assert.equal((await checkoutRequest('natcash','status')).code,502);assert.equal((await incoming()).code,502);
  a=null;remote={test_mode:false};assert.equal((await checkoutRequest()).code,502);
  a=null;remote={payment_url:'https://tranzak.co.invalid/'};assert.equal((await checkoutRequest()).code,502);
  assert.equal(p.hostedURL('http://tranzak.co/'),null);assert.equal(p.hostedURL('https://test:creds@tranzak.co/'),null);
  assert.ok(obs.some(v=>v.p_wallet_state==='completed'));
 }finally{global.fetch=orig;process.env=env}
});
})();
