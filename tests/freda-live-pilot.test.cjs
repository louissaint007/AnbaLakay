const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {config,evidence,walletUrl,api}=require('../lib/freda-live-pilot.cjs');
const f={order:'00000001-0100-4000-8000-000000000001',buyer:'00000002-0100-4000-8000-000000000001',key:'sk_live_fixture_123'};
const host='anbalakay.futurhaiti.com';
const ref='ANBA-LIVE-FREDA-'+f.order;
const p={id:'pay_fixture',status:'pending',method:'moncash',amount:75,currency:'HTG',reference:ref,checkout_url:'https://issuing.fredapay.com/checkout'};
test('the pilot is closed by default and never active on Preview or a test key',()=>{
 const env={VERCEL_ENV:'production',ANBA_FREDA_LIVE:'enabled',ANBA_FREDA_LIVE_KEY:f.key,ANBA_FREDA_LIVE_ORDER:f.order,
 ANBA_FREDA_LIVE_BUYER:f.buyer,SUPABASE_PUBLISHABLE_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture'};
 assert.ok(config(host,env));assert.equal(config(host,{}),null);
 assert.equal(config(host,{...env,VERCEL_ENV:'preview'}),null);
 assert.equal(config(host,{...env,ANBA_FREDA_LIVE_KEY:'sk_test_fixture_123'}),null);
 assert.equal(config('preview.example',env),null);
});
test('creates only exact HTG amount on a fixed idempotent reference',async()=>{
 const a=api(f,async (url,r)=>{assert.equal(url,'https://api.fredapay.com/v1/payments');
 assert.deepEqual(JSON.parse(r.body),{amount:75,currency:'HTG',method:'moncash',reference:ref});return Response.json(p);});
 assert.equal((await a.create(75)).id,p.id);
});
test('matches order reference, payment id, currency, method, amount and live mode',()=>{
 for(const bad of [{reference:'other'},{id:'pay_other'},{method:'natcash'},{currency:'USD'},{amount:25},{mode:'sandbox'},{test_mode:true}])
 assert.throws(()=>evidence({...p,...bad},ref,75,p.id),/payment_mismatch/);
});
test('succeeded must reconcile fee and net exactly',()=>{
 assert.equal(evidence({...p,status:'succeeded',fee:14.5,net_amount:60.5},ref,75).status,'succeeded');
 for(const fee of [null,14.501,1,-1])assert.throws(()=>evidence({...p,status:'succeeded',fee,net_amount:60.5},ref,75),/settlement/);
});
test('restricts checkout host and HTTPS',()=>{
 assert.ok(walletUrl(p.checkout_url));assert.ok(walletUrl('https://moncashbutton.digicelgroup.com/'));
 for(const u of ['http://issuing.fredapay.com/','https://fredapay.com.evil.test','https://u@fredapay.com/'])assert.throws(()=>walletUrl(u),/redirect_host/);
});
test('database proof is private, scoped, atomic, and preserves Tranzak',async()=>{
 const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
 const d=new PGlite();
 const old='00000003-0100-4000-8000-000000000001';
 const unsanctioned='00000004-0100-4000-8000-000000000001';
 const partner='00000005-0100-4000-8000-000000000001';
 try {
  await d.exec(`create role anon; create role authenticated; create role service_role;
  create schema auth; create schema private; create table auth.users(id uuid primary key);
  create table public.anbalakay_orders(id uuid primary key, user_id uuid, partner_id uuid, quote_id uuid, quantity integer, amount_htg numeric, is_direct_a4 boolean, status text, payment_status text);
  create table public.anbalakay_wallet_live_pilot(order_id uuid,owner_id uuid,state text,transaction_id text);
  create table private.anbalakay_a4_orders(order_id uuid,buyer uuid,shop uuid,phase text);
  insert into auth.users values ('${f.buyer}');
  insert into public.anbalakay_orders(id,user_id,partner_id,quantity,amount_htg,is_direct_a4,status,payment_status)
    values ('${f.order}','${f.buyer}','${partner}',3,75,true,'a_confirmer','non_paye'),
    ('${old}','${f.buyer}','${partner}',1,25,true,'a_confirmer','non_paye'),
    ('${unsanctioned}','${f.buyer}','${partner}',3,75,true,'a_confirmer','non_paye');
  insert into private.anbalakay_a4_orders select id,user_id,partner_id,'ready_to_pay' from public.anbalakay_orders;
  insert into public.anbalakay_wallet_live_pilot values ('${old}','${f.buyer}','completed','tranzak-old');`);
  await d.exec(readFileSync('supabase/migrations/20261217021000_freda_live_a4_pilot.sql','utf8'));
  await d.exec(`create trigger guard before update on public.anbalakay_orders for each row execute function private.anbalakay_a4_order_guard();
  insert into private.anbalakay_freda_live_a4_pilot(order_id,buyer,amount_htg) values ('${f.order}','${f.buyer}',75);`);
  await d.exec('set role authenticated');
  await assert.rejects(d.query('select public.anbalakay_freda_live_a4($1,$2)',[f.buyer,f.order]),/permission denied/);
  await d.exec('reset role');
  await assert.rejects(d.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[f.order]),/Vérifiez/);
  await assert.rejects(d.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[unsanctioned]),/Vérifiez/);
  await d.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[old]);
  await d.exec('set role service_role');
  const op=(...params)=>d.query('select public.anbalakay_freda_live_a4('+params.map((_,i)=>'$'+(i+1)).join(',')+') as result',params);
  assert.equal((await op(f.buyer,old)).rows[0].result,null);
  assert.equal((await op(f.buyer,f.order,p.id,'pending')).rows[0].result.state,'pending');
  await assert.rejects(op(f.buyer,f.order,'pay_other','succeeded',14.5,60.5),/preuve/);
  await assert.rejects(op(f.buyer,f.order,p.id,'succeeded',2,60.5),/rapprochement/);
  assert.equal((await op(f.buyer,f.order,p.id,'succeeded',14.5,60.5)).rows[0].result.state,'succeeded');
  assert.equal((await op(f.buyer,f.order,p.id,'pending')).rows[0].result.state,'succeeded');
  await d.exec('reset role');
  const states=await d.query('select id,payment_status from public.anbalakay_orders');
  assert.equal(states.rows.find(r=>r.id===f.order).payment_status,'paye');
  assert.equal(states.rows.find(r=>r.id===old).payment_status,'paye');
  assert.equal(states.rows.find(r=>r.id===unsanctioned).payment_status,'non_paye');
 } finally {await d.close();}
});

const {ussdConfig,ussdApi}=require('../lib/freda-live-pilot.cjs');
test('USSD sends exactly 50 HTG to the chosen phone, without a checkout URL',async()=>{
 const env={VERCEL_ENV:'production',ANBA_FREDA_USSD_LIVE:'enabled',ANBA_FREDA_LIVE_KEY:f.key,ANBA_FREDA_USSD_ORDER:f.order,
 ANBA_FREDA_USSD_BUYER:f.buyer,SUPABASE_PUBLISHABLE_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture'};
 assert.equal(ussdConfig(host,{...env,ANBA_FREDA_USSD_LIVE:'off'}),null);
 assert.equal(ussdConfig(host,{...env,ANBA_FREDA_LIVE_ORDER:f.order}),null);
 assert.ok(ussdConfig(host,env));
 const expected={amount:50,currency:'HTG',method:'moncash_ussd',reference:'ANBA-USSD-FREDA-'+f.order,phone:'50900000000'};
 const reply={...p,...expected,id:'pay_ussd',checkout_url:null};
 let sent=0;
 const a=ussdApi(f,async (url,r)=>{
  sent++;
  if(r.method==='POST'){assert.deepEqual(JSON.parse(r.body),expected);assert.equal(url,'https://api.fredapay.com/v1/payments');}
  else assert.equal(url,'https://api.fredapay.com/v1/payments/pay_ussd');
  return Response.json(reply);
 });
 assert.throws(()=>a.create('bad'),/phone/);
 assert.equal(sent,0);
 assert.equal((await a.create(expected.phone)).checkout_url,null);
 assert.equal((await a.status(reply.id)).amount,50);
 assert.equal(sent,2);
 await assert.rejects(ussdApi(f,async()=>Response.json({...reply,amount:75})).create(expected.phone),/payment_mismatch/);
});
test('USSD upgrade preserves the pending web row and claims the separate pilot once',async()=>{
 const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
 const d=new PGlite();
 const ussdOrder='00000006-0100-4000-8000-000000000001';
 const old='00000003-0100-4000-8000-000000000001';
 const unsanctioned='00000004-0100-4000-8000-000000000001';
 const partner='00000005-0100-4000-8000-000000000001';
 try {
  await d.exec(`create role anon; create role authenticated; create role service_role;
  create schema auth; create schema private; create table auth.users(id uuid primary key);
  create table public.anbalakay_orders(id uuid primary key, user_id uuid, partner_id uuid, quote_id uuid, quantity integer, amount_htg numeric, is_direct_a4 boolean, status text, payment_status text);
  create table public.anbalakay_wallet_live_pilot(order_id uuid,owner_id uuid,state text,transaction_id text);
  create table private.anbalakay_a4_orders(order_id uuid,buyer uuid,shop uuid,phase text);
  insert into auth.users values ('${f.buyer}');
  insert into public.anbalakay_orders(id,user_id,partner_id,quantity,amount_htg,is_direct_a4,status,payment_status)
    values ('${f.order}','${f.buyer}','${partner}',3,75,true,'a_confirmer','non_paye'),
    ('${ussdOrder}','${f.buyer}','${partner}',2,50,true,'a_confirmer','non_paye'),
    ('${old}','${f.buyer}','${partner}',1,25,true,'a_confirmer','non_paye'),
    ('${unsanctioned}','${f.buyer}','${partner}',3,75,true,'a_confirmer','non_paye');
  insert into private.anbalakay_a4_orders select id,user_id,partner_id,'ready_to_pay' from public.anbalakay_orders;
  insert into public.anbalakay_wallet_live_pilot values ('${old}','${f.buyer}','completed','tranzak-old');`);
  await d.exec(readFileSync('supabase/migrations/20261217021000_freda_live_a4_pilot.sql','utf8'));
  await d.exec(`create trigger guard before update on public.anbalakay_orders for each row execute function private.anbalakay_a4_order_guard();
  insert into private.anbalakay_freda_live_a4_pilot(order_id,buyer,amount_htg) values ('${f.order}','${f.buyer}',75);`);
  await d.exec('set role authenticated');
  await assert.rejects(d.query('select public.anbalakay_freda_live_a4($1,$2)',[f.buyer,f.order]),/permission denied/);
  await d.exec('reset role');
  await assert.rejects(d.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[f.order]),/Vérifiez/);
  await assert.rejects(d.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[unsanctioned]),/Vérifiez/);
  await d.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[old]);
  await d.exec('set role service_role');
  const op=(...params)=>d.query('select public.anbalakay_freda_live_a4('+params.map((_,i)=>'$'+(i+1)).join(',')+') as result',params);
  assert.equal((await op(f.buyer,old)).rows[0].result,null);
  assert.equal((await op(f.buyer,f.order,p.id,'pending')).rows[0].result.state,'pending');
  await d.exec('reset role');
  await d.exec(readFileSync('supabase/migrations/20261217034400_freda_ussd_pilot.sql','utf8'));
  const existing=await d.query('select order_id,state from private.anbalakay_freda_live_a4_pilot');
  assert.deepEqual(existing.rows,[{order_id:f.order,state:'pending'}]);
  await d.query("insert into private.anbalakay_freda_live_a4_pilot(order_id,buyer,amount_htg,mode) values ($1,$2,50,'ussd')",[ussdOrder,f.buyer]);
  await d.exec('set role authenticated');
  const claim=(buyer,order)=>d.query('select public.anbalakay_claim_freda_ussd($1,$2) as claimed',[buyer,order]);
  await assert.rejects(claim(f.buyer,ussdOrder),/permission denied/);
  await d.exec('set role service_role');
  assert.equal((await claim(old,ussdOrder)).rows[0].claimed,false);
  assert.equal((await claim(f.buyer,f.order)).rows[0].claimed,false);
  await assert.rejects(op(f.buyer,ussdOrder,'pay_ussd','succeeded',13,37),/preuve/);
  const claims=await Promise.all([claim(f.buyer,ussdOrder),claim(f.buyer,ussdOrder)]);
  assert.equal(claims.filter(c=>c.rows[0].claimed).length,1);
  assert.equal((await op(f.buyer,ussdOrder)).rows[0].result.state,'dispatching');
  assert.equal((await op(f.buyer,ussdOrder,'pay_ussd','pending')).rows[0].result.state,'pending');
  assert.equal((await op(f.buyer,ussdOrder,'pay_ussd','succeeded',13,37)).rows[0].result.state,'succeeded');
  assert.equal((await op(f.buyer,f.order)).rows[0].result.state,'pending');
  await assert.rejects(op(f.buyer,f.order,'pay_other','succeeded',14.5,60.5),/preuve/);
  await assert.rejects(op(f.buyer,f.order,p.id,'succeeded',2,60.5),/rapprochement/);
  assert.equal((await op(f.buyer,f.order,p.id,'succeeded',14.5,60.5)).rows[0].result.state,'succeeded');
  assert.equal((await op(f.buyer,f.order,p.id,'pending')).rows[0].result.state,'succeeded');
  await d.exec('reset role');
  const states=await d.query('select id,payment_status from public.anbalakay_orders');
  assert.equal(states.rows.find(r=>r.id===ussdOrder).payment_status,'paye');
  assert.equal(states.rows.find(r=>r.id===f.order).payment_status,'paye');
  assert.equal(states.rows.find(r=>r.id===old).payment_status,'paye');
  assert.equal(states.rows.find(r=>r.id===unsanctioned).payment_status,'non_paye');
 } finally {await d.close();}
});
