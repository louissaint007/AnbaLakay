const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require(process.env.ANBA_TEST_PGLITE_PATH||'@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [buyer,outsider,seller,seller2,admin,shop,shop2,o1,o2,o3,notpaid]=[1,2,3,4,5,6,7,8,9,10,11].map(id);
(async()=>{
 const db=new PGlite();const query=(sql,args=[])=>db.query(sql,args).then(r=>r.rows);
 const run=(action,payload={})=>query('select public.anba_pickup_run($1,$2) r',[action,payload]).then(r=>r[0].r);
 const role=async (n,u='')=>{await db.exec('reset role; set role '+n);await query("select set_config('request.jwt.claim.sub',$1,false)",[u]);};
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema private;create schema auth;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.anbalakay_admins(user_id uuid);
    create table public.anbalakay_partners(id uuid primary key,name text,active boolean);
    create table public.anbalakay_partner_members(partner_id uuid,user_id uuid);
    create table public.anbalakay_quotes(id uuid,fulfilment text);
    create table public.anbalakay_orders(id uuid primary key,user_id uuid,partner_id uuid,quote_id uuid,product_name text,quantity integer,payment_status text,status text,is_direct_a4 boolean,created_at timestamptz default now());
    insert into auth.users values ('${buyer}','{"full_name":"Acheteur Test"}'),('${outsider}','{}'),('${seller}','{}'),('${seller2}','{}'),('${admin}','{}');
    insert into public.anbalakay_admins values ('${admin}');
    insert into public.anbalakay_partners values ('${shop}','Atelier 1',true),('${shop2}','Atelier 2',true);
    insert into public.anbalakay_partner_members values ('${shop}','${seller}'),('${shop2}','${seller2}');
    insert into public.anbalakay_orders(id,user_id,partner_id,product_name,quantity,payment_status,status,is_direct_a4)
     values ('${o1}','${buyer}','${shop}','A4',13,'paye','a_confirmer',true),
      ('${o2}','${buyer}','${shop}','A4',14,'paye','a_confirmer',true),
      ('${o3}','${buyer}','${shop}','A4',15,'paye','a_confirmer',true),
      ('${notpaid}','${buyer}','${shop}','A4',10,'non_paye','a_confirmer',true);
  `);
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261215180000_anbalakay_pickup_handoff.sql'),'utf8'));
  await role('anon');await assert.rejects(run('list',{role:'buyer'}),/permission denied/);
  await assert.rejects(query("select public.anba_pickup_nav_count('buyer')"),/permission denied/);
  await role('authenticated',seller);
  await assert.rejects(run('register_point',{shop,label:'Sans adresse'}),/check constraint/);
  const pt=await run('register_point',{shop,label:'Comptoir',address:'Rue fictive',latitude:18.5,longitude:-72.3});
  assert.match(pt.code,/^[A-F0-9]{8}$/);
  await assert.rejects(run('register_point',{shop:shop2,label:'Autre'}),/privilege/);
  await assert.rejects(run('ready',{order_id:notpaid,point_id:pt.id}),/privilege/);
  for(const order_id of [o1,o2,o3])assert.ok((await run('ready',{order_id,point_id:pt.id,instructions:'Matin'})).ok);
  await assert.rejects(run('handoff',{order_id:o1}),/privilege/);
  await role('authenticated',seller2);assert.equal((await run('list',{role:'seller'})).orders.length,0);
  await assert.rejects(run('handoff',{order_id:o1}),/privilege/);
  await role('authenticated',outsider);assert.equal((await run('list',{role:'buyer',code:pt.code})).orders.length,0);
  assert.equal((await query("select public.anba_pickup_nav_count('buyer') x"))[0].x,0);
  await assert.rejects(run('arrive',{order_id:o1,code:pt.code}),/privilege/);
  await assert.rejects(run('list',{role:'admin'}),/privilege/);
  await assert.rejects(run('configure',{timeout_minutes:5}),/privilege/);
  await role('authenticated',buyer);
  assert.equal((await run('list',{role:'buyer',code:pt.code})).orders.length,3);
  assert.equal((await query("select public.anba_pickup_nav_count('buyer') x"))[0].x,3);
  await assert.rejects(run('arrive',{order_id:o1,code:'00000000'}),/privilege/);
  await assert.rejects(run('received',{order_id:o1}),/privilege/);
  for(const order_id of [o1,o2,o3])await run('arrive',{order_id,code:pt.code});
  const one=(data)=>data.orders.find(o=>o.order_id===o1);
  let list=await run('list',{role:'buyer'});assert.equal(one(list).confirmed,false);assert.equal(one(list).buyer_name,null);
  await role('authenticated',seller);
  list=await run('list',{role:'seller'});assert.equal(one(list).buyer_name,'Acheteur Test');
  for(const order_id of [o1,o2,o3])await run('handoff',{order_id});
  assert.equal(one(await run('list',{role:'seller'})).confirmed,false);
  await role('authenticated',buyer);
  await run('received',{order_id:o1});assert.equal(one(await run('list',{role:'buyer'})).confirmed,true);
  await run('rate',{order_id:o1,stars:5,comment:'Super'});await run('rate',{order_id:o1,stars:1});
  await run('report',{order_id:o2,kind:'quality',reason:'Papier abîmé'});
  await run('report',{order_id:o3,kind:'not_received',reason:'Aucune remise reçue'});
  await db.exec("reset role; update private.anba_pickups set seller_at=now()-interval '30 minutes'");
  await role('service_role');assert.equal((await query('select public.anba_pickup_tick() x'))[0].x,0);
  await role('authenticated',admin);await run('configure',{timeout_minutes:5});
  await role('service_role');assert.equal((await query('select public.anba_pickup_tick() x'))[0].x,1);
  await role('authenticated',admin);list=await run('list',{role:'admin'});
  assert.equal(list.orders.find(o=>o.order_id===o2).automatic,true);assert.equal(list.orders.find(o=>o.order_id===o3).automatic,false);
  assert.equal(list.orders.find(o=>o.order_id===o2).reports[0].kind,'quality');assert.equal(list.orders.find(o=>o.order_id===o3).reports[0].kind,'not_received');
  await db.exec('reset role');
  await assert.rejects(query("update public.anbalakay_orders set status='remis' where id=$1",[o3]),/Retrait en cours/);
  await role('anon');const rating=(await query('select public.anba_pickup_shop_rating($1) x',[shop]))[0].x;
  assert.deepEqual(rating,{count:1,average:5});
  console.log('PASS: scoped ready/arrival, seller signal, dual confirmations, role isolation, timeout off/on, quality vs. non-receipt, ratings privacy, legacy bypass guard.');
 } finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
