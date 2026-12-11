const assert=require('node:assert/strict');
const {getSandboxConfig}=require('./sandbox-config.cjs');
const checkout=require('./api/checkout-sandbox'), configApi=require('./api/staging-config'), hook=require('./api/tranzak-webhook');
const env={
 VERCEL_ENV:'preview',ANBALAKAY_SANDBOX_DB_URL:'https://abcdefghijklmnopqrst.supabase.co',
 ANBALAKAY_SANDBOX_DB_PUBLISHABLE_KEY:'sb_publishable_fixture',
 ANBALAKAY_SANDBOX_DB_SERVICE_ROLE_KEY:'synthetic_server_fixture',
 ANBALAKAY_TRANZAK_TEST_KEY:'tk_test_dedicated_fixture', ANBALAKAY_SANDBOX_GOOGLE:'1'
};
assert.equal(getSandboxConfig(env).ready,true);
assert.equal(getSandboxConfig({...env,VERCEL_ENV:'production'}).ready,false);
assert.equal(getSandboxConfig({...env,ANBALAKAY_SANDBOX_DB_URL:'https://pyehdtxtzsfapsgxurkn.supabase.co'}).ready,false);
assert.equal(getSandboxConfig({...env,ANBALAKAY_TRANZAK_TEST_KEY:'tk_live_must_not_be_used'}).ready,false);
assert.equal(getSandboxConfig({...env,ANBALAKAY_TRANZAK_TEST_KEY:'',TRANZAK_TEST_KEY:'tk_test_wrong_merchant'}).ready,false);
assert.equal(getSandboxConfig({...env,ANBALAKAY_SANDBOX_DB_URL:'https://abcdefghijklmnopqrst.supabase.co.attacker.test'}).ready,false);
assert.equal(getSandboxConfig({...env,ANBALAKAY_SANDBOX_DB_PUBLISHABLE_KEY:'sb_secret_disallowed'}).ready,false);
function response(){return {setHeader(){},status(n){this.code=n;return this},end(x){this.body=x;return this},json(x){this.body=x;return this}}}
(async()=>{
 let traffic=0;
 global.fetch=async()=>{traffic++;throw Error('no external network in this test')};
 Object.assign(process.env,env);
 const config=response();configApi({method:'GET'},config);
 assert.equal(config.code,200);
 assert.match(config.body,/sb_publishable_fixture/);
 assert.match(config.body,/ANBALAKAY_STAGING_GOOGLE=true/);
 assert.doesNotMatch(config.body,/synthetic_server_fixture|tk_test_dedicated_fixture/);
 process.env.VERCEL_ENV='production';
 const p=response();configApi({method:'GET'},p);
 assert.match(p.body,/unconfigured.invalid/);assert.doesNotMatch(p.body,/sb_publishable_fixture/);
 const pay=response();
 await checkout({method:'POST',headers:{authorization:'Bearer fixture'},body:{order_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}},pay);
 assert.equal(pay.code,503);
 const webhook=response();await hook({method:'POST',headers:{}},webhook);
 assert.equal(webhook.code,503);
 assert.equal(traffic,0);
 console.log('PASS: dedicated preview DB/key, no generic key, live gate, no secret leakage, raw webhook and no provider traffic in production');
})().catch(e=>{console.error(e);process.exitCode=1});