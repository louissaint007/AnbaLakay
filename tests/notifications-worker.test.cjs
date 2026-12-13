const {test}=require('node:test');const assert=require('node:assert/strict');
const {makeHandler}=require('../api/pilot-order-notifications.js');
const ID='44ba077e-d9a6-4d6c-8a98-e513355c7b90',TOKEN='88ba077e-d9a6-4d6c-8a98-e513355c7b90';
const env={VERCEL_ENV:'preview',ANBA_ORDER_NOTIFY_ENABLED:'1',ANBA_ORDER_NOTIFY_CRON_SECRET:'fake-test-secret-not-for-production-xxxxx',ANBA_ORDER_NOTIFY_DB_URL:'https://exampletest.supabase.co',ANBA_ORDER_NOTIFY_DB_KEY:'fake-sql',ANBA_ORDER_NOTIFY_RESEND_KEY:'fake-resend',ANBA_ORDER_NOTIFY_TO:'admin@example.invalid',ANBA_ORDER_NOTIFY_FROM:'service@example.invalid',ANBA_ORDER_NOTIFY_SITE_ORIGIN:'https://anba.example.invalid'};
const ok=(json)=>({ok:true,json:async()=>json});
function res(){return {setHeader(k,v){assert.equal(k,'Cache-Control');assert.equal(v,'no-store');},status(n){this.code=n;return this},end(){},json(v){this.payload=v;}}}
function build({e=env,mailStatus=200,empty=false,badFinish=false}={}){
 const calls=[];
 const request=async(url,options)=>{
  calls.push({url,options,body:JSON.parse(options.body)});
  if(url.endsWith('/anbalakay_claim_pilot_email'))return ok(empty?[]:[{order_id:ID,claim_token:TOKEN,secret_data:'IGNORED'}]);
  if(url.endsWith('/anbalakay_finish_pilot_email'))return ok(!badFinish);
  if(url==='https://api.resend.com/emails'){
   if(mailStatus===0)throw Error('simulated failure');
   return mailStatus<400?ok({id:'fake-accepted-123'}):{ok:false,status:mailStatus};
  }
  assert.fail('Unexpected request');
 };
 const handler=makeHandler({env:e,request});
 return {calls,async run(overrides={}){const out=res();await handler({method:'POST',headers:{authorization:'Bearer '+env.ANBA_ORDER_NOTIFY_CRON_SECRET},body:{to:'attacker@example.invalid'},...overrides},out);return out;}};
}
test('disabled, bad credentials, bad method and incomplete config make zero calls',async()=>{
 for(const [opt,over,status] of [[{e:{...env,VERCEL_ENV:'production'}},{},503],[{e:{...env,ANBA_ORDER_NOTIFY_ENABLED:'0'}},{},503],[{}, {headers:{}},401],[{}, {method:'GET'},405],[{e:{...env,ANBA_ORDER_NOTIFY_TO:''}},{},503]]) {
  const h=build(opt);assert.equal((await h.run(over)).code,status);assert.strictEqual(h.calls.length,0);
 }
});
test('empty work returns no content and no email',async()=>{
 const h=build({empty:true});assert.equal((await h.run()).code,204);assert.equal(h.calls.length,1);
});
test('only fixed server recipient, minimal text, scoped credentials and deterministic idempotency',async()=>{
 const h=build();assert.deepEqual((await h.run()).payload,{result:'accepted'});
 const c=h.calls[1];assert.deepEqual(c.body.to,['admin@example.invalid']);
 assert.equal(c.body.from,'service@example.invalid');assert.match(c.body.text,new RegExp(ID));
 assert.match(c.body.text,/confirmé le règlement/);assert.doesNotMatch(c.body.text,/IGNORED|attacker|fake-resend|fake-sql/);
 assert.equal(c.options.headers['Idempotency-Key'],'anbalakay/pilot-payment-confirmed/v1/'+ID);
 assert.equal(c.options.headers.Authorization,'Bearer fake-resend');
 assert.equal(h.calls[0].options.headers.Authorization,'Bearer fake-sql');
 assert.deepEqual(h.calls[2].body,{p_order_id:ID,p_token:TOKEN,p_outcome:'accepted',p_provider_id:'fake-accepted-123'});
});
test('ambiguous errors retain retry, definite failures request attention',async()=>{
 for(const [mailStatus,expected] of [[0,'retry'],[408,'retry'],[429,'retry'],[502,'retry'],[403,'attention']]){
  const h=build({mailStatus}); assert.equal((await h.run()).payload.result,expected);
  assert.equal(h.calls[2].body.p_provider_id,null);
 }
});
test('failed settlement is not reported as success',async()=>{
 const h=build({badFinish:true});assert.equal((await h.run()).code,502);
});

