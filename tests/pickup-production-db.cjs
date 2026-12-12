const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const db=new PGlite(),A='11111111-1111-4111-8111-111111111111',C='22222222-2222-4222-8222-222222222222',P='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',T='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',X='cccccccc-cccc-4ccc-8ccc-cccccccccccc',Q='dddddddd-dddd-4ddd-8ddd-dddddddddddd',D='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const rows=async(sql,p=[])=>(await db.query(sql,p)).rows;
async function as(role,id=''){await db.exec('reset role; set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])}
const fn=async(name,...params)=>(await rows('select public.'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as ok',params))[0].ok;
const apply=n=>db.exec(fs.readFileSync(path.join(__dirname,'..','supabase-'+n+'.sql'),'utf8'));
(async()=>{try{
 await db.exec(`create role anon;create role authenticated;create schema private;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create table auth.users(id uuid primary key);
 create table public.anbalakay_admins(user_id uuid primary key references auth.users);
 alter table public.anbalakay_admins enable row level security;
 grant select on public.anbalakay_admins to authenticated;
 create policy own_admin on public.anbalakay_admins for select to authenticated using(user_id=auth.uid());`);
 for(const n of ['catalog','gestion','demandes'])await apply(n);
 await db.exec(`create table public.anbalakay_partner_members(user_id uuid primary key,partner_id uuid);
 create function private.anbalakay_submit_artwork_quote(uuid,integer,text,text,text,text,text) returns uuid language sql as $$select null::uuid$$;`);
 for(const n of ['commandes','affectation','livraisons','tarifs-livraison'])await apply(n);
 await db.exec(`insert into auth.users values('${A}'),('${C}'),('${X}');insert into public.anbalakay_admins values('${A}');
 insert into public.anbalakay_partners(id,name,zone,active) values('${P}','Imprimeur 1','Lalue',true),('${T}','Imprimeur 2','Pétion-Ville',true);
 insert into public.anbalakay_products(id,name,category,artwork,price_htg,is_published,is_example) values('${X}','Tasse','À offrir','mug',650,true,false);
 insert into public.anbalakay_quotes(id,user_id,product_id,quantity,zone,details,status,quoted_price,fulfilment)
 values('${Q}','${C}','${X}',1,'Lalue','Test colis','devis_envoye',650,'pickup'),('${D}','${C}','${X}',1,'Lalue','Test livraison','devis_envoye',650,'delivery');`);
 await as('authenticated',C);
 assert.equal(await fn('accept_anbalakay_quote',D),true);
 const [delivery]=await rows('select id from public.anbalakay_orders where quote_id=$1',[D]);
 await db.exec('reset role;begin');await apply('retrait-production');await db.exec('commit');
 await as('authenticated',C);
 assert.equal(await fn('accept_anbalakay_quote',Q),true); // old customer frontend on enriched schema
 const [pickup]=await rows('select id,pickup_address from public.anbalakay_orders where quote_id=$1',[Q]);
 assert.equal(pickup.pickup_address,null);
 assert.equal(await fn('anbalakay_save_pickup',pickup.id,'Adresse privée 1'),false);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'en_preparation'),false);
 await as('authenticated',A);
 assert.equal(await fn('anbalakay_order_status',delivery.id,'remis'),true); // legacy delivery unchanged after migration
 assert.equal(await fn('anbalakay_save_pickup',delivery.id,'Ne pas modifier'),false);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'en_preparation'),false); // no partner
 assert.equal(await fn('anbalakay_assign_order',pickup.id,P),true);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'remis'),false);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'en_preparation'),true);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'pret'),false); // no address
 assert.equal(await fn('anbalakay_save_pickup',pickup.id,'Adresse privée 1'),true);
 assert.equal(await fn('anbalakay_assign_order',pickup.id,T),true);
 assert.equal((await rows('select pickup_address from public.anbalakay_orders where id=$1',[pickup.id]))[0].pickup_address,null);
 assert.equal(await fn('anbalakay_save_pickup',pickup.id,'Adresse privée 2'),true);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'pret'),true);
 assert.equal(await fn('anbalakay_pickup_status',pickup.id,'remis'),true);
 await as('authenticated',C);
 assert.deepEqual(await rows('select status,payment_status,pickup_address from public.anbalakay_orders where id=$1',[pickup.id]),[{status:'remis',payment_status:'non_paye',pickup_address:'Adresse privée 2'}]);
 await as('authenticated',X);assert.deepEqual(await rows('select pickup_address from public.anbalakay_orders'),[]);
 console.log('PASS: additive migration, legacy acceptance and existing delivery, isolated pickup address, reassign clears address, ordered lifecycle and payment untouched');
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
