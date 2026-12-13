const {stripTypeScriptTypes}=require('node:module'),{createHmac}=require('node:crypto'),assert=require('node:assert/strict');const fs=require('node:fs');
let serve, fetches=[],calls=0;
const ref='ANBA-PILOT-LIVE-cccccccc-1111-4111-8111-111111111111',id='17843268616389',secret='example-webhook-fixture-secret',project='https://pyehdtxtzsfapsgxurkn.supabase.co';
const owner='aaaaaaaa-1111-4111-8111-111111111111',order='bbbbbbbb-1111-4111-8111-111111111111';
const env={ANBA_PILOT_LIVE_CALLBACK:'enabled',ANBA_PILOT_CUSTOMER_ID:owner,ANBA_PILOT_ORDER_ID:order,ANBA_PILOT_METHOD:'natcash',SUPABASE_URL:project,SUPABASE_SERVICE_ROLE_KEY:'fixture',ANBA_PILOT_TRANZAK_KEY:'tk_live_fixture',ANBA_PILOT_TRANZAK_WEBHOOK_SECRET:secret};
global.Deno={env:{get:n=>env[n]},serve:f=>serve=f};eval(stripTypeScriptTypes(fs.readFileSync('supabase/functions/anba-wallet-live-pilot-hook/index.ts','utf8')));
let amount='25.00',status='processing',method='natcash',flag;
global.fetch=async (url,o)=>{fetches.push(url);assert.equal(o.redirect,'error');
 if(url.includes('/rest/v1/anbalakay_wallet_live_pilot'))return Response.json([{order_id:order,owner_id:owner,reference:ref,method,transaction_id:id,opened_at:'fixture'}]);
 if(url.endsWith('/payments/'+id))return Response.json({success:true,data:{transaction_id:id,reference:ref,payment_method:method,currency:'HTG',amount,status,test_mode:flag}});
 const a=JSON.parse(o.body);assert.equal(a.p_state,status);calls++;return Response.json(true);
};
function req({signature,body}={}){body??=JSON.stringify({event:'payment.success',data:{reference:ref,transaction_id:id}});const h=signature??createHmac('sha256',secret).update(body).digest('hex');return new Request(project+'/',{method:'POST',body,headers:{'x-tranzak-signature':h}})}
(async()=>{
 assert.equal((await serve(new Request(project+'/'))).status,405);assert.equal((await serve(req({signature:'garbage'}))).status,403);
 env.ANBA_PILOT_TRANZAK_KEY='tk_test_fixture';assert.equal((await serve(req())).status,503);env.ANBA_PILOT_TRANZAK_KEY='tk_live_fixture';
 assert.equal((await serve(req({signature:'0'.repeat(64)}))).status,403);
 assert.equal((await serve(req({body:'x'.repeat(65537)}))).status,413);
 assert.equal(fetches.length,0);
 for(const m of ['moncash','natcash']){method=m;env.ANBA_PILOT_METHOD=m;for(const s of ['pending','processing','completed']){status=s;assert.equal((await serve(req())).status,200)}}
 assert.equal(calls,6);
 amount='24.99';assert.equal((await serve(req())).status,502);amount='725.00';
 flag=true;assert.equal((await serve(req())).status,502);assert.equal(calls,6);
 console.log('PASS Edge webhook: real WebCrypto raw HMAC, refuses unsigned/tampered/test-key/oversize/wrong amount/explicit test result, verifies both wallet methods and pending-to-completed through server');
})().catch(e=>{console.error(e);process.exitCode=1});