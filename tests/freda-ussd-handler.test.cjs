const {test}=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../lib/freda-live-ussd-archived.cjs');
test('handler refuses a wrong buyer and dispatches a 50 G invite exactly once',async(t)=>{
 const order='00000001-0100-4000-8000-000000000001', buyer='00000002-0100-4000-8000-000000000001';
 const other='00000003-0100-4000-8000-000000000001', reference='ANBA-USSD-FREDA-'+order;
 const env={VERCEL_ENV:'production',ANBA_FREDA_USSD_LIVE:'enabled',ANBA_FREDA_LIVE_KEY:'sk_live_fixture_123',ANBA_FREDA_USSD_ORDER:order,
 ANBA_FREDA_USSD_BUYER:buyer,SUPABASE_PUBLISHABLE_KEY:'anon-fixture',SUPABASE_SERVICE_ROLE_KEY:'service-fixture'};
 const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 let state='reserved',paymentId=null,count=0, verified=false;
 t.mock.method(globalThis,'fetch',async(input,opts)=>{
   const url=new URL(input);
   if(url.pathname==='/auth/v1/user')return Response.json({id:opts.headers.authorization==='Bearer buyer'?buyer:other,email_confirmed_at:'yes'});
   if(url.pathname.endsWith('/anbalakay_claim_freda_ussd')){
     if(state!=='reserved')return Response.json(false);
     state='dispatching';return Response.json(true);
   }
   if(url.pathname.endsWith('/anbalakay_freda_live_a4')){
     const p=JSON.parse(opts.body);
     if(p.p_id){paymentId=p.p_id;state=p.p_state;}
     return Response.json({order_id:order,amount:50,state,payment_id:paymentId,fee:state==='succeeded'?13:null,net:state==='succeeded'?37:null});
   }
   assert.equal(url.host,'api.fredapay.com');
   if(opts.method==='POST'){
     count++;
     assert.deepEqual(JSON.parse(opts.body),{amount:50,currency:'HTG',method:'moncash_ussd',reference,phone:'50900000000'});
     assert.equal(state,'dispatching');
   }else assert.equal(url.pathname,'/v1/payments/pay_new');
   return Response.json({id:'pay_new',status:verified?'succeeded':'pending',amount:50,currency:'HTG',method:'moncash_ussd',reference,checkout_url:null,fee:verified?13:null,net_amount:verified?37:null});
 });
 const call=async(payload={},as='buyer')=>{
   const req={method:'POST',headers:{host:'anbalakay.futurhaiti.com',authorization:'Bearer '+as},body:{order,...payload}};
   const res={setHeader(){},status(code){this.code=code;return this;},json(body){return {code:this.code,body};}};
   return handler(req,res);
 };
 assert.equal((await call({operation:'start',confirm:true,phone:'50900000000'},'other')).code,403);
 assert.equal((await call({operation:'start',phone:'50900000000'})).code,400);
 assert.equal((await call({operation:'status'})).body.state,'reserved');
 assert.equal(count,0);
 const start={operation:'start',confirm:true,phone:'50900000000'};
 const parallel=await Promise.all([call(start),call(start)]);
 assert.ok(parallel.every(x=>x.code===200&&!('checkout_url' in x.body)));
 assert.equal(count,1);
 await call(start);
 assert.equal(count,1);
 verified=true;
 assert.deepEqual((await call({operation:'status'})).body,{state:'succeeded',amount:50,fee:13,net:37});
 assert.equal(count,1);
});
