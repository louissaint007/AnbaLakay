const {test}=require('node:test'),assert=require('node:assert/strict'),{runInNewContext}=require('node:vm'),{readFileSync}=require('node:fs');
test('Tranzak checkout uses the exact order and amount, and requires authoritative success',async()=>{
 const U='a0000000-0000-4000-8000-000000000001', O='b0000000-0000-4000-8000-000000000001', second='b0000000-0000-4000-8000-000000000002';
 let handler, sends=[];
 const rows=new Map([O,second].map((id,i)=>[id,{order_id:id,reference:'ANBA-A4-'+id,amount:i?75:50,state:'ready',transaction_id:null}]));
 const payments=new Map();let confirmed=false;
 const config={SUPABASE_URL:'https://pyehdtxtzsfapsgxurkn.supabase.co',SUPABASE_ANON_KEY:'test-anon',SUPABASE_SERVICE_ROLE_KEY:'test-service',ANBA_A4_TRANZAK_LIVE_KEY:'tk_live_fixture_123'};
 const fake=async(input,opts)=>{
  const u=new URL(input);
  if(u.pathname==='/auth/v1/user')return Response.json({id:opts.headers.authorization==='Bearer owner'?U:second,email_confirmed_at:'now'});
  if(u.pathname.endsWith('/anbalakay_a4_prepay_session')){
   const a=JSON.parse(opts.body);
   if(a.p_buyer!==U||!rows.has(a.p_order))return Response.json(null);
   const r=rows.get(a.p_order),claimed=r.state==='ready'&&a.p_operation==='claim';
   if(claimed)r.state='creating';
   if(a.p_operation==='observe'){assert.equal(a.p_reference,r.reference);assert.equal(a.p_amount,r.amount);r.state=a.p_state;r.transaction_id=a.p_id;r.payment_url=a.p_url;}
   return Response.json({...r,claimed});
  }
  if(u.pathname.endsWith('/checkout-sessions')){
   const a=JSON.parse(opts.body);assert.equal(a.reference,opts.headers['Idempotency-Key']);
   const tx=String(123450+sends.length);sends.push(a);
   const data={success:true,test_mode:false,transaction_id:tx,amount:a.amount,reference:a.reference,payment_method:'moncash',currency:'HTG',status:'pending',payment_url:'https://moncashbutton.digicelgroup.com/demo'};
   payments.set(tx,data);return Response.json(data);
  }
  const tx=u.pathname.split('/').pop(), data=payments.get(tx);
  if(!data)return new Response('{}',{status:404});
  return Response.json({success:true,test_mode:false,data:{...data,status:confirmed?'completed':'pending'}});
 };
 const code=readFileSync('supabase/functions/anba-a4-prepay/index.ts','utf8');
 runInNewContext(code,{Deno:{env:{get:k=>config[k]},serve(fn){handler=fn;}},fetch:fake,Request,Response,URL,AbortSignal});
 const invoke=(id,operation,confirm,who='owner')=>handler(new Request('https://edge.example',{method:'POST',headers:{Authorization:'Bearer '+who},body:JSON.stringify({order_id:id,operation,confirm})}));
 assert.equal((await invoke(O,'start',true,'other')).status,404);
 assert.equal((await invoke(O,'start',false)).status,400);
 const first=await Promise.all([invoke(O,'start',true),invoke(O,'start',true)]);
 assert(first.every(x=>x.ok));assert.equal(sends.length,1);assert.equal(sends[0].amount,50);
 assert.equal(rows.get(O).state,'pending');
 assert.equal((await (await invoke(second,'start',true)).json()).amount,75);assert.equal(sends.length,2);
 assert.equal((await (await invoke(O,'status',false)).json()).state,'pending');
 confirmed=true;
 assert.equal((await (await invoke(O,'status',false)).json()).state,'completed');
 assert.equal(rows.get(second).state,'pending');
 assert.equal(sends.length,2);
});