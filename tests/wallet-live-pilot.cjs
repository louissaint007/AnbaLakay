const assert=require('node:assert/strict'),test=require('node:test'),p=require('../lib/anbalakay-live-pilot'),handler=require('../api/wallet-live-pilot');
const owner='aaaaaaaa-1111-4111-8111-111111111111',order='bbbbbbbb-1111-4111-8111-111111111111',ref='ANBA-PILOT-LIVE-cccccccc-1111-4111-8111-111111111111',id='17843268616389',host='pilot.preview.example';
const opts={VERCEL_ENV:'preview',ANBA_PILOT_MODE:'dry-run',ANBA_PILOT_HOST:host,ANBA_PILOT_SUPABASE_URL:p.STAGE,ANBA_PILOT_SUPABASE_PUBLISHABLE_KEY:'public-fixture',ANBA_PILOT_CUSTOMER_ID:owner,ANBA_PILOT_ORDER_ID:order,ANBA_PILOT_METHOD:'moncash'};
test('exact 25 HTG, selected owner and order, dry run without provider, one live POST then server proof',async()=>{
const oldEnv=process.env,old=global.fetch;
let uid=owner,method='moncash',quoted=25,remote='pending',authenticated=true,errorMode='',calls=[],attempt={owner_id:owner,order_id:order,method,reference:ref,state:'ready'},canonical='non_paye';
const providerEvidence=(patch={})=>({transaction_id:id,reference:ref,amount:'25.00',currency:'HTG',payment_method:method,status:remote,...patch});
global.fetch=async(url,o)=>{
 calls.push([url,o.method||'GET']);
 if(url.endsWith('/auth/v1/user'))return authenticated?Response.json({id:uid,email_confirmed_at:'confirm-fixture'}):new Response('',{status:401});
 if(url.includes('anbalakay_orders?'))return Response.json([{id:order,user_id:owner,amount_htg:quoted,status:'a_confirmer',payment_status:canonical,product_name:'TEST'}]);
 if(url.includes('anbalakay_wallet_live_pilot?'))return Response.json([attempt]);
 if(url.endsWith('/rpc/anbalakay_pilot_reserve')){if(attempt.state!=='ready')return Response.json([]);attempt.state='creating';return Response.json([attempt])}
 if(url.endsWith('/rpc/anbalakay_pilot_observe')){const d=JSON.parse(o.body);assert.equal(d.p_transaction,id);assert.equal(d.p_amount,25);attempt={...attempt,state:d.p_state,transaction_id:d.p_transaction,payment_url:d.p_url||attempt.payment_url};if(d.p_state==='completed')canonical='paye';return Response.json(true)}
 if(url.endsWith('/checkout-sessions')){assert.equal(o.headers['Idempotency-Key'],ref);assert.equal(JSON.parse(o.body).amount,25);assert.equal(JSON.parse(o.body).payment_method,method);if(errorMode==='timeout')throw Error('timeout');return Response.json({success:true,test_mode:false,payment_url:'https://tranzak.co/commerce/pay/test',...providerEvidence()})}
 if(url.endsWith('/payments/'+id)||url.endsWith('/reference/'+ref))return Response.json({success:true,data:providerEvidence(errorMode==='amount'?{amount:'24.99'}:{})});
 throw Error(url);
};
const run=async(operation='status',confirm=true,headers={host,authorization:'Bearer fixture'})=>{
const response={setHeader(){},status(n){this.code=n;return this},json(x){this.body=x;return this}};
await handler({method:'POST',headers,body:{operation,confirm,amount:1}},response);return response;};
try{
 process.env={...opts,VERCEL_ENV:'production'};assert.equal((await run()).code,503);
 process.env={...opts,ANBA_PILOT_TRANZAK_KEY:'tk_live_fixture'};assert.equal((await run()).code,503);
 process.env={...opts};
 assert.equal((await run('start',false)).code,400);assert.equal((await run('status',true,{host:'untrusted.preview.example',authorization:'Bearer x'})).code,503);
 uid=order;assert.equal((await run()).code,403);uid=owner;quoted=24.99;assert.equal((await run()).code,403);quoted=25;
 assert.equal((await run('start')).body.state,'dry_run_passed');assert(calls.every(([u])=>u.startsWith(p.STAGE)));
 process.env={...opts,ANBA_PILOT_MODE:'live',ANBA_PILOT_SUPABASE_URL:p.LIVE,ANBA_PILOT_SUPABASE_SERVICE_ROLE_KEY:'stage-only-fixture',ANBA_PILOT_TRANZAK_KEY:'tk_test_fixture'};
 assert.equal((await run('start')).code,503);process.env.ANBA_PILOT_TRANZAK_KEY='tk_live_fixture';
 assert.equal((await run('start')).body.payment_url,'https://tranzak.co/commerce/pay/test');
 assert.equal((await run('start')).body.payment_url,'https://tranzak.co/commerce/pay/test');
 errorMode='amount';assert.equal((await run()).code,502);assert.equal(canonical,'non_paye');errorMode='';
 remote='completed';assert.equal((await run()).body.state,'completed');assert.equal(canonical,'paye');assert.equal((await run()).body.state,'completed');
 assert.equal(calls.filter(([u])=>u.endsWith('/checkout-sessions')).length,1);
 attempt={owner_id:owner,order_id:order,method,reference:ref,state:'ready'};canonical='non_paye';errorMode='timeout';
 assert.equal((await run('start')).code,502);assert.equal((await run('start')).code,409);
 errorMode='';assert.equal((await run()).body.state,'completed');assert.equal(canonical,'paye');
 assert.equal(calls.filter(([u])=>u.endsWith('/checkout-sessions')).length,2);
}finally{process.env=oldEnv;global.fetch=old}
});