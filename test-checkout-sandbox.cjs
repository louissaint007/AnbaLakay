process.env.ANBALAKAY_LOCAL_SANDBOX='1';process.env.ANBALAKAY_SANDBOX_DB_SERVICE_ROLE_KEY='fixture_server_only';
const assert=require('node:assert/strict');
const handler=require('./api/checkout-sandbox');
const order='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
process.env.ANBALAKAY_SANDBOX_DB_URL='https://abcdefghijklmnopqrst.supabase.co';process.env.ANBALAKAY_SANDBOX_DB_PUBLISHABLE_KEY='sb_publishable_fixture';process.env.ANBALAKAY_SANDBOX_DB_SERVICE_ROLE_KEY='local_secret';process.env.ANBALAKAY_TRANZAK_TEST_KEY='tk_test_local';
const reply=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});
function response(){return {setHeader(){},status(n){this.code=n;return this},json(v){this.body=v;return this}}}
async function test(kind){let reference,updates=[];global.fetch=async(url,opts={})=>{
 if(url.endsWith('/auth/v1/user'))return reply(200,{id:'owner'});
 if(url.includes('/anbalakay_orders?'))return reply(200,[{id:order,user_id:kind==='other'?'someone-else':'owner',amount_htg:'1250.00',status:'a_confirmer',payment_status:'non_paye'}]);
 if(url.endsWith('/anbalakay_checkout_tests')){if(kind==='duplicate')return reply(409,{});reference=JSON.parse(opts.body).reference;return reply(201,[{id:'11111111-1111-4111-8111-111111111111'}])}
 if(url.includes('/anbalakay_checkout_tests?id=')){updates.push(JSON.parse(opts.body));return reply(200,[{id:'11111111-1111-4111-8111-111111111111'}])}
 if(url.endsWith('/payments')){assert.equal(JSON.parse(opts.body).amount,1250);if(kind==='provider_failure')return reply(400,{});return reply(201,{test_mode:true,transaction_id:'123'})}
 if(url.endsWith('/verify'))return reply(200,{data:{status:'completed'}});
 if(url.endsWith('/payments/123'))return reply(200,{data:{transaction_id:'123',reference,currency:'HTG',amount:kind==='bad_amount'?'1249.00':'1250.00',status:'completed'}});
 throw Error('unexpected call '+url);
 };const out=response();await handler({method:'POST',headers:{authorization:'Bearer token'},body:{order_id:order}},out);
 const expected={success:200,other:404,duplicate:409,provider_failure:502,bad_amount:502};assert.equal(out.code,expected[kind]);
 if(kind==='success'){assert.equal(out.body.test_mode,true);assert.equal(out.body.status,'completed');assert.equal(updates.at(-1).status,'completed')}
 if(kind==='other'||kind==='duplicate')assert.equal(updates.length,0);
 if(kind==='provider_failure')assert.equal(updates.at(-1).status,'failed');
 if(kind==='bad_amount')assert.equal(updates.at(-1).status,'processing');
 console.log(kind+': '+out.code);
}
(async()=>{for(const t of ['success','other','duplicate','provider_failure','bad_amount'])await test(t);delete process.env.ANBALAKAY_SANDBOX_DB_SERVICE_ROLE_KEY;const out=response();await handler({method:'POST',headers:{authorization:'Bearer token'},body:{order_id:order}},out);assert.equal(out.code,503);console.log('missing server key: 503')})().catch(e=>{console.error(e);process.exit(1)});
