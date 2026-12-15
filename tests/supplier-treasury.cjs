const assert=require('node:assert/strict');
const {createTreasuryAdapter,transferPlan}=require('../lib/supplier-treasury.js');
const row={status:'ready_for_review',order_id:'abcd0000-0000-4000-8000-000000000001',recipient_phone:'+50937001234',supplier_minor:90000,provider_fee_minor:5175,gross_minor:115000};
const plan=transferPlan(row);
const quote={amount:900,currency:'HTG',receiver:'50937001234',network:'moncash',reference:plan.reference,fee:31.5,total_debited:931.5};
const payout={...quote,payout_id:'PAY_FIXTURE',status:'processing'};
const authorization={...quote,authorization_token:'ptk_testonly',expires_at:new Date(Date.now()+240000).toISOString()};
let next,calls=[];
const adapter=createTreasuryAdapter({apiKey:'fixture',fetchImpl:async(url,req)=>{
 calls.push({url,method:req.method,payload:req.body?JSON.parse(req.body):null});
 if(next instanceof Error)throw next;
 return {status:next.http,json:async()=>next.body};
}});
(async()=>{
 for(const change of [{supplier_minor:2250},{supplier_minor:90001},{recipient_phone:'bad'},{status:'needs_review'},{provider_fee_minor:null}])
 assert.throws(()=>transferPlan({...row,...change}),/ineligible/);
 next={http:201,body:{success:true,authorization:{...authorization,receiver:'50937000000'}}};
 await assert.rejects(adapter.authorize(plan),/mismatch/);
 next={http:201,body:{success:true,authorization:{...authorization,total_debited:945}}};
 await assert.rejects(adapter.authorize(plan),/mismatch/);
 next={http:201,body:{success:true,authorization}};
 const auth=await adapter.authorize(plan);assert.equal(auth.fee_minor,3150);
 next=new Error('network timeout');
 assert.deepEqual(await adapter.submit(plan,auth),{state:'unknown'});
 assert.equal(calls.at(-1).payload.authorization_token,auth.token);
 next={http:200,body:{success:true,payout:{...payout,status:'pending'}}};
 assert.equal((await adapter.reconcile(plan)).state,'pending');
 assert.equal(calls.at(-1).method,'GET');
 assert.equal((await adapter.submit(plan,{...auth,expires_at:0})).state,'unknown');
 assert.equal(calls.at(-1).method,'GET');
 next={http:200,body:{success:true,payout:{...payout,status:'completed'}}};
 assert.equal((await adapter.reconcile(plan)).state,'completed');
 next={http:200,body:{success:true,payout:{...payout,status:'failed',refund_status:'refunded',refunded_to:'wallet_moncash',total_refunded:931.50}}};
 assert.equal((await adapter.reconcile(plan)).refund_verified,true);
 next.body.payout.total_refunded=900;
 assert.equal((await adapter.reconcile(plan)).refund_verified,false);
 console.log('Treasury : validation de la contrepartie, frais exacts, ambiguïté, rapprochement et remboursement (transport simulé).');
})().catch(e=>{console.error(e);process.exitCode=1;});
