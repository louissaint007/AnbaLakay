// Runs the same SQL files as the application in a disposable PostgreSQL.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const A='11111111-1111-4111-8111-111111111111',C='22222222-2222-4222-8222-222222222222';
const P='33333333-3333-4333-8333-333333333333',P2='44444444-4444-4444-8444-444444444444';
const PRINT_USER='55555555-5555-4555-8555-555555555555',OTHER_PRINT_USER='66666666-6666-4666-8666-666666666666';
const PRODUCT='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',FOOD='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const Q='cccccccc-cccc-4ccc-8ccc-cccccccccccc',PICKUP='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const db=new PGlite();
const rows=async(sql,p=[])=>(await db.query(sql,p)).rows;
async function role(name,uid=''){await db.exec('reset role; set role '+name);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid])}
const fn=async(name,...params)=>(await rows('select public.'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as ok',params))[0].ok;
(async()=>{
 try{
  await db.exec(`
   create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create schema storage; create schema private;
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to authenticated,anon;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
   create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
   create table public.anbalakay_admins(user_id uuid primary key references auth.users);
   alter table public.anbalakay_admins enable row level security;
   grant select on public.anbalakay_admins to authenticated;
   create policy admins_read_self on public.anbalakay_admins for select to authenticated using(user_id=auth.uid());
  `);
  for(const name of ['catalog','gestion','demandes','partenaires-medias','commandes','affectation','livraisons','prix-offres','refus-offres','secteurs','visuels-devis','tarifs-livraison','paiements-test','paiement-client-sandbox','secteurs-mvp','commandes-mvp','retrait-pilote'])
   try{await db.exec(await fs.readFile(path.join(__dirname,'..','supabase-'+name+'.sql'),'utf8'))}catch(error){throw Error(name+': '+error.message)}
  await db.exec(`
   insert into auth.users(id) values ('${A}'),('${C}'),('${PRINT_USER}'),('${OTHER_PRINT_USER}');
   insert into public.anbalakay_admins values ('${A}');
   insert into public.anbalakay_partners(id,name,zone,active) values ('${P}','Atelier test','Pétion-Ville',true),('${P2}','Atelier bis','Delmas',true);
   insert into public.anbalakay_products(id,name,category,artwork,price_htg,is_published,is_example,service_type,media_path,partner_id) values
   ('${PRODUCT}','Tasse test','À offrir','mug',600,true,false,'impression',null,'${P}'),
   ('${FOOD}','Plat désactivé','À offrir','mug',500,true,false,'nourriture','unused/image.png','${P}');
   insert into public.anbalakay_partner_members(user_id,partner_id) values ('${PRINT_USER}','${P}'),('${OTHER_PRINT_USER}','${P2}');
  `);
  await role('anon');
  assert.deepEqual(await rows('select slug from public.anbalakay_services'),[{slug:'impression'}]);
  assert.deepEqual(await rows('select id from public.anbalakay_products where id=$1',[FOOD]),[]);
  await role('authenticated',C);
  await assert.rejects(rows("insert into public.anbalakay_services(slug,label,active) values('hidden','Non autorisé',true)"));
  await assert.rejects(rows("insert into public.anbalakay_quotes(user_id,product_id,quantity,zone,details) values($1,$2,1,'Lalue','Visuel test')",[C,FOOD]),/Offre indisponible/);
  await role('authenticated',A);
  assert.equal((await rows('select slug from public.anbalakay_services')).length,3);
  await assert.rejects(rows("update public.anbalakay_services set active=true where slug='nourriture'"));
  await rows("insert into public.anbalakay_services(slug,label,active) values('gravure','Gravure',false)");
  await role('anon');
  assert.equal((await rows("select slug from public.anbalakay_services where slug='gravure'")).length,0);
  await role('authenticated',A);
  await rows("update public.anbalakay_services set active=true where slug='gravure'");
  await role('anon');
  assert.deepEqual(await rows("select slug from public.anbalakay_services where slug='gravure'"),[{slug:'gravure'}]);
  await db.exec('reset role');
  await rows("insert into public.anbalakay_quotes(id,user_id,product_id,quantity,zone,details,fulfilment) values($1,$2,$3,1,'Lalue','Visuel test','delivery'),($4,$2,$3,1,'Lalue','Visuel test','pickup')",[Q,C,PRODUCT,PICKUP]);
  await role('authenticated',A);
  assert.equal(await fn('anbalakay_price_quote',Q,600),false,'No route, no quote');
  await rows("insert into public.anbalakay_delivery_rates(origin_zone,destination_zone,percent) values('Pétion-Ville','Lalue',10)");
  assert.equal(await fn('anbalakay_price_quote',Q,600),true);
  const revision=async id=>(await rows('select quote_revision from public.anbalakay_quotes where id=$1',[id]))[0].quote_revision;
  const old=await revision(Q);
  await rows('update public.anbalakay_products set partner_id=$1 where id=$2',[P2,PRODUCT]);
  await role('authenticated',C);
  assert.equal(await fn('anbalakay_accept_quote_v2',Q,old),false,'A switched supplier requires a new quote');
  await role('authenticated',A);
  await rows('update public.anbalakay_products set partner_id=$1 where id=$2',[P,PRODUCT]);
  assert.equal(await fn('anbalakay_price_quote',Q,700),true);
  const rev=await revision(Q);
  assert.notEqual(rev,old);
  assert.equal(await fn('anbalakay_price_quote',PICKUP,700),true);
  const pickRev=await revision(PICKUP);
  await role('authenticated',C);
  assert.equal(await fn('anbalakay_accept_quote_v2',Q,old),false,'Stale acceptance rejected');
  assert.equal(await fn('anbalakay_accept_quote_v2',Q,rev),true);
  assert.equal(await fn('anbalakay_accept_quote_v2',Q,rev),false);
  assert.equal(await fn('anbalakay_accept_quote_v2',PICKUP,pickRev),true);
  const [pickup]=await rows("select id from public.anbalakay_orders where quote_id=$1",[PICKUP]);
  await assert.rejects(rows('update public.anbalakay_orders set pickup_address=$1 where id=$2',['Adresse non autorisée',pickup.id]),/permission denied/);
  assert.equal(await fn('anbalakay_save_pickup',pickup.id,'Adresse non autorisée'),false);
  await role('authenticated',A);
  assert.equal(await fn('anbalakay_save_pickup',pickup.id,'   '),false);
  assert.equal(await fn('anbalakay_order_status',pickup.id,'remis'),false);
  assert.equal(await fn('anbalakay_save_pickup',pickup.id,'Un ancien point de retrait'),true);
  assert.equal(await fn('anbalakay_assign_order',pickup.id,P2),true);
  assert.equal((await rows('select pickup_address from public.anbalakay_orders where id=$1',[pickup.id]))[0].pickup_address,null);
  assert.equal(await fn('anbalakay_assign_order',pickup.id,P),true);
  await role('authenticated',PRINT_USER);
  assert.ok((await rows('select id from public.anbalakay_partner_orders()')).some(x=>x.id===pickup.id));
  assert.equal(await fn('anbalakay_order_status',pickup.id,'en_preparation'),false);
  await role('authenticated',OTHER_PRINT_USER);
  assert.deepEqual(await rows('select id from public.anbalakay_partner_orders()'),[]);
  assert.deepEqual(await rows('select pickup_address from public.anbalakay_orders where id=$1',[pickup.id]),[]);
  await role('authenticated',A);
  assert.equal(await fn('anbalakay_order_status',pickup.id,'en_preparation'),true);
  assert.equal(await fn('anbalakay_order_status',pickup.id,'pret'),false);
  assert.equal(await fn('anbalakay_save_pickup',pickup.id,' Atelier test, Lalue '),true);
  assert.equal(await fn('anbalakay_order_status',pickup.id,'pret'),true);
  assert.equal(await fn('anbalakay_order_status',pickup.id,'remis'),true);
  assert.equal(await fn('anbalakay_order_status',pickup.id,'pret'),false);
  assert.equal(await fn('anbalakay_save_pickup',pickup.id,'Adresse après remise'),false);
  await role('authenticated',C);
  assert.deepEqual(await rows('select pickup_address,status,payment_status from public.anbalakay_orders where id=$1',[pickup.id]),
    [{pickup_address:'Atelier test, Lalue',status:'remis',payment_status:'non_paye'}]);
  const [order]=await rows('select id,accepted_delivery_amount_minor,amount_htg,payment_status from public.anbalakay_orders where quote_id=$1',[Q]);
  assert.equal(Number(order.accepted_delivery_amount_minor),7000);assert.equal(Number(order.amount_htg),770);assert.equal(order.payment_status,'non_paye');
  await assert.rejects(fn('anbalakay_queue_dispatch',order.id),/permission denied/);
  await role('authenticated',A);
  assert.equal(await fn('anbalakay_assign_order',order.id,P2),false);
  await rows("update public.anbalakay_delivery_rates set percent=99 where destination_zone='Lalue'");
  await role('service_role');
  assert.equal(await fn('anbalakay_queue_dispatch',order.id),false);
  await db.exec('reset role');
  await rows("update public.anbalakay_orders set payment_status='paye',status='pret' where id in ($1,$2)",[order.id,pickup.id]);
  await role('service_role');
  assert.equal(await fn('anbalakay_queue_dispatch',pickup.id),false);
  assert.equal(await fn('anbalakay_queue_dispatch',order.id),true);
  assert.equal(await fn('anbalakay_queue_dispatch',order.id),true);
  const events=await rows('select payload from private.anbalakay_dispatch_outbox');
  assert.equal(events.length,1);assert.equal(events[0].payload.delivery_amount_minor,7000);
  assert.deepEqual(events[0].payload,{
   schema_version:1,source_app:'anbalakay',source_order_id:order.id,event_type:'delivery.requested',fulfilment:'platform_standard',currency:'HTG',delivery_amount_minor:7000,pickup_zone:'Pétion-Ville',destination_zone:'Lalue',quote_revision:rev
  });
  console.log('PASS: app schema, sectors/admin RLS, no route, supplier change/repricing, immutable totals, service-only paid-ready dispatch, idempotency and pickup address/state/access');
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
