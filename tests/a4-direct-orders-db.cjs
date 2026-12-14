const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const a='a0000000-0000-4000-8000-000000000001', b='a0000000-0000-4000-8000-000000000002',
 s='a0000000-0000-4000-8000-000000000003', t='a0000000-0000-4000-8000-000000000004',
 admin='a0000000-0000-4000-8000-000000000005', p='b0000000-0000-4000-8000-000000000001',
 q='b0000000-0000-4000-8000-000000000002', offer='29af911d-cc63-4dbe-a09a-83c98e62e88d';
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema private; create schema auth; create schema storage;
 grant usage on schema private to authenticated;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table auth.users(id uuid primary key);
 create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, metadata jsonb);
 create table public.anbalakay_products(id uuid primary key,partner_id uuid, name text,price_htg numeric(12,2),is_published bool,is_example bool,service_type text,min_quantity integer);
 create table public.anbalakay_admins(user_id uuid);
 create table public.anbalakay_partner_members(user_id uuid,partner_id uuid);
 create table public.anbalakay_partners(id uuid primary key,name text,active bool);
 create table public.anbalakay_services(slug text,active bool);
 create table public.anbalakay_quotes(id uuid primary key default gen_random_uuid(),user_id uuid,product_id uuid,quantity int check(quantity between 1 and 100000),
 zone text,details text,status text,quoted_price numeric,quoted_product_price numeric,quoted_delivery_fee numeric,fulfilment text);
 create table public.anbalakay_quote_artworks(quote_id uuid primary key references public.anbalakay_quotes(id),user_id uuid,storage_path text unique);
 create table public.anbalakay_orders(id uuid primary key default gen_random_uuid(),quote_id uuid references public.anbalakay_quotes(id),user_id uuid,partner_id uuid,product_name text,
 quantity int,details text,zone text,amount_htg numeric(12,2),status text default 'a_confirmer',payment_status text default 'non_paye',created_at timestamptz default now());
 create table public.anbalakay_wallet_live_pilot(order_id uuid,owner_id uuid,state text,transaction_id text);
 insert into auth.users values('${a}'),('${b}'),('${s}'),('${t}'),('${admin}');
 insert into public.anbalakay_admins values('${admin}');
 insert into public.anbalakay_partners values('${p}','First shop',true),('${q}','Backup shop',true);
 insert into public.anbalakay_partner_members values('${s}','${p}'),('${t}','${q}');
 insert into public.anbalakay_services values('impression',true);
 insert into public.anbalakay_products values('${offer}','${p}','Copie A4',25,true,false,'impression',1);`);
 await db.exec(readFileSync('supabase/migrations/20261214175500_anbalakay_a4_direct_orders.sql','utf8'));
 const file=(owner,i)=>owner+'/f0000000-0000-4000-8000-'+String(i).padStart(12,'0')+'.png';
 const id=(i)=>'aa000000-0000-4000-8000-'+String(i).padStart(12,'0');
 for(const [u,i] of [[a,1],[a,2],[a,3],[b,2],[b,3],[b,4]]) await db.query("insert into storage.objects(bucket_id,name,metadata) values('anbalakay-quote-artwork',$1,'{\"size\": 150, \"mimetype\": \"image/png\"}')",[file(u,i)]);
 const login=async u=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[u??'']); if(u!==undefined) await db.exec(u?'set role authenticated':'set role anon');};
 const rpc=async(name,args=[])=> (await db.query('select public.anbalakay_a4_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data',args)).rows[0].data;
 const place=(u,qty,i,path=file(u,i))=>rpc('place_order',[qty,'Sans rognage',path,id(i),'Delmas']);
 await login(null); assert.equal((await rpc('checkout_info')).enabled,false); await assert.rejects(()=>place(a,1,1),/permission denied/);
 await login(); await db.exec(`update private.anbalakay_a4_configuration set enabled=true,pilot_user='${a}';
 insert into private.anbalakay_a4_routes values('Delmas','${q}',1)`);
 await login(null); assert.equal((await rpc('checkout_info')).product.minimum_minor,75000);
 await login(a); assert.equal((await rpc('checkout_info')).product.minimum_minor,2500);
 await assert.rejects(()=>place(a,1,1,file(b,2)),/PNG/);
 const order=await place(a,1,1); assert.equal(order.total_minor,2500); assert.equal(order.state,'awaiting_partner'); assert.equal(order.wallet_enabled,false);
 assert.equal((await place(a,4,1)).order_id,order.order_id); assert.equal((await rpc('my_orders')).length,1);
 await assert.rejects(()=>rpc('decide',[order.order_id,true,null]),/indisponible/);
 await login(b); assert.equal(await rpc('order_status',[order.order_id]),null);
 await assert.rejects(()=>place(b,29,2),/750/);
 const publicOrder=await place(b,30,3); assert.equal(publicOrder.total_minor,75000);
 await login(t); assert.deepEqual(await rpc('seller_orders'),[]);
 await login(s); let list=await rpc('seller_orders'); assert.equal(list.length,2); assert.equal(list.find(x=>x.order_id===order.order_id).storage_path,file(a,1));
 await assert.rejects(()=>rpc('decide',[order.order_id,false,'  ']),/motif/);
 assert.equal((await rpc('decide',[order.order_id,false,'Imprimante indisponible'])).state,'awaiting_partner');
 await assert.rejects(()=>rpc('decide',[order.order_id,true,null]),/indisponible/);
 await login(t); assert.equal((await rpc('seller_orders')).length,1);
 assert.equal((await rpc('decide',[order.order_id,true,null])).state,'ready_to_pay');
 await assert.rejects(()=>rpc('decide',[order.order_id,true,null]),/traitée/);
 await login(); await assert.rejects(()=>db.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[order.order_id]),/paiement/);
 await assert.rejects(()=>db.query("update public.anbalakay_orders set amount_htg=1 where id=$1",[order.order_id]),/modifiée/);
 await login(admin); assert.equal((await rpc('seller_orders')).length,2);
 assert.equal((await rpc('decide',[publicOrder.order_id,false,'Stock épuisé'])).state,'awaiting_partner');
 await login(t); assert.equal((await rpc('decide',[publicOrder.order_id,false,'Machine en panne'])).state,'unavailable');
 await login(b); assert.equal((await rpc('order_status',[publicOrder.order_id])).state,'unavailable');
 await db.close();
 console.log('PASS A4 direct SQL: anonymous rules, file ownership, 25/750, idempotency, access, decline, nearby fallback, acceptance, no fake paid, exhaustion.');
})().catch(e=>{console.error(e);process.exit(1)});
