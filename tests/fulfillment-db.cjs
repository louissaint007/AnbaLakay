// Exact fulfillment migrations in an in-memory PostgreSQL with test identities only.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const C='11111111-1111-4111-8111-111111111111',A='22222222-2222-4222-8222-222222222222',P='33333333-3333-4333-8333-333333333333',X='44444444-4444-4444-8444-444444444444';
const PARTNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',PRODUCT='cccccccc-cccc-4ccc-8ccc-cccccccccccc',QUOTE='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
(async()=>{
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon; create role authenticated;
   create schema auth; create schema private;
   create function auth.uid() returns uuid language sql stable as
     $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to authenticated,anon;
   create table auth.users(id uuid primary key);
   create table public.anbalakay_admins(user_id uuid primary key references auth.users(id));
   alter table public.anbalakay_admins enable row level security;
   grant select on public.anbalakay_admins to authenticated;
   create policy admins_read_self on public.anbalakay_admins for select to authenticated using(user_id=auth.uid());
  `);
  const apply=async name=>db.exec(await fs.readFile(path.resolve(__dirname,'..','supabase-'+name+'.sql'),'utf8'));
  await apply('catalog');
  await apply('gestion');
  await db.exec(`create table public.anbalakay_partner_members(user_id uuid primary key references auth.users(id),partner_id uuid references public.anbalakay_partners(id))`);
  for(const migration of ['demandes','commandes','affectation','livraisons']){
   await apply(migration);
  }
  await db.exec(`
   insert into auth.users (id) values ('${C}'),('${A}'),('${P}'),('${X}');
   insert into public.anbalakay_admins values ('${A}');
   insert into public.anbalakay_partners(id,name,zone,active)
    values ('${PARTNER}','Imprimerie fictive','Lalue',true),('${OTHER}','Autre imprimerie','Delmas',true);
   insert into public.anbalakay_partner_members values ('${P}','${PARTNER}'),('${X}','${OTHER}');
   insert into public.anbalakay_products(id,name,category,price_htg,artwork,is_published,is_example)
    values ('${PRODUCT}','Tasse test','À offrir',650,'mug',true,false);
   insert into public.anbalakay_quotes(id,user_id,product_id,quantity,zone,details,status,quoted_price)
    values ('${QUOTE}','${C}','${PRODUCT}',1,'Lalue','Visuel fictif','devis_envoye',650);
  `);
  const rows=async(sql,params=[])=> (await db.query(sql,params)).rows;
  const set=async(id)=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])};
  const call=async(fn,...params)=> (await rows('select public.'+fn+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as ok',params))[0].ok;
  await set(X);
  assert.equal(await call('accept_anbalakay_quote',QUOTE),false);
  await set(C);
  assert.equal(await call('accept_anbalakay_quote',QUOTE),true);
  assert.equal(await call('accept_anbalakay_quote',QUOTE),false);
  let [order]=await rows('select id,partner_id,status,payment_status from public.anbalakay_orders');
  assert.equal(order.status,'a_confirmer');
  assert.equal(order.payment_status,'non_paye');
  assert.equal(order.partner_id,null);
  await set(P);
  assert.equal((await rows('select * from public.anbalakay_partner_orders()')).length,0);
  assert.equal(await call('anbalakay_order_status',order.id,'pret'),false);
  await set(A);
  assert.equal(await call('anbalakay_assign_order',order.id,PARTNER),true);
  await set(X);
  assert.equal((await rows('select * from public.anbalakay_partner_orders()')).length,0);
  assert.equal((await rows('select * from public.anbalakay_orders')).length,0);
  await set(P);
  assert.equal((await rows('select * from public.anbalakay_partner_orders()'))[0].product_name,'Tasse test');
  assert.equal(await call('anbalakay_assign_order',order.id,OTHER),false);
  for(const state of ['en_preparation','pret','remis']){
   await set(A);
   assert.equal(await call('anbalakay_order_status',order.id,state),true);
   await set(P);
   assert.equal((await rows('select * from public.anbalakay_partner_orders()'))[0].status,state);
  }
  await set(A);
  assert.equal(await call('anbalakay_assign_order',order.id,OTHER),false);
  assert.equal(await call('anbalakay_save_delivery',order.id,'Point de retrait fictif','','remise'),true);
  await set(C);
  assert.deepEqual(await rows('select status,payment_status from public.anbalakay_orders'),[{status:'remis',payment_status:'non_paye'}]);
  assert.deepEqual(await rows('select destination,status from public.anbalakay_deliveries'),[{destination:'Point de retrait fictif',status:'remise'}]);
  console.log('PASS: real fulfillment SQL and RLS in temporary PostgreSQL, including partner isolation and admin-only status updates');
 }finally{await db.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
