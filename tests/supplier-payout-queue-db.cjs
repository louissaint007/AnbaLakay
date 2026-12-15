const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const a='a0000000-0000-4000-8000-000000000001', b='a0000000-0000-4000-8000-000000000002',
 s='a0000000-0000-4000-8000-000000000003', t='a0000000-0000-4000-8000-000000000004',
 admin='a0000000-0000-4000-8000-000000000005', p='b0000000-0000-4000-8000-000000000001',
 q='b0000000-0000-4000-8000-000000000002', offer='29af911d-cc63-4dbe-a09a-83c98e62e88d';
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role; create schema private; create schema auth; create schema storage;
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
 await db.exec(readFileSync('supabase/migrations/20261214180000_anbalakay_a4_no_legacy_quote.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261215140000_anbalakay_supplier_payout_queue.sql','utf8'));
 const file=(owner,i)=>owner+'/f0000000-0000-4000-8000-'+String(i).padStart(12,'0')+'.png';
 const id=(i)=>'aa000000-0000-4000-8000-'+String(i).padStart(12,'0');
 for(const [u,i] of [[a,1],[a,2],[a,3],[b,2],[b,3],[b,4]]) await db.query("insert into storage.objects(bucket_id,name,metadata) values('anbalakay-quote-artwork',$1,'{\"size\": 150, \"mimetype\": \"image/png\"}')",[file(u,i)]);
 const login=async u=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[u??'']); if(u!==undefined) await db.exec(u?'set role authenticated':'set role anon');};
 const rpc=async(name,args=[])=> (await db.query('select public.anbalakay_a4_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data',args)).rows[0].data;
 const place=(u,qty,i,path=file(u,i))=>rpc('place_order',[qty,'Sans rognage',path,id(i),'Delmas']);
 await login(null); assert.equal((await rpc('checkout_info')).enabled,false); await assert.rejects(()=>place(a,1,1),/permission denied/);
 await login(); await db.exec(`update private.anbalakay_a4_configuration set enabled=true,pilot_only=false,pilot_user='${a}';
 insert into private.anbalakay_a4_routes values('Delmas','${q}',1)`);
 await assert.rejects(()=>db.query("insert into public.anbalakay_quotes(product_id,quantity) values($1,1)",[offer]),/commande directe/);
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
 await login(); await db.exec("update private.anbalakay_a4_configuration set pilot_only=true");
 await login(b); assert.equal((await rpc('checkout_info')).enabled,false);
 await assert.rejects(()=>place(b,30,4),/indisponible/);
 await login(a); assert.equal((await rpc('checkout_info')).enabled,true);
 const payout=(fn,args=[])=>db.query('select public.anbalakay_supplier_'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data',args).then(r=>r.rows[0].data);
 await login(a);
 await assert.rejects(()=>payout('payout_setting'),/Compte partenaire/);
 await assert.rejects(()=>payout('set_terms',[order.order_id,2000]),/Gestion/);
 await login(t);
 await assert.rejects(()=>payout('payout_setting',['123',true]),/invalide/);
 assert.deepEqual(await payout('payout_setting',['+509 0000 1111',true]),{configured:true,last4:'1111',verified:false});
 await assert.rejects(()=>db.query('select * from private.anbalakay_partner_moncash'),/permission denied/);
 await assert.rejects(()=>payout('verify_moncash',[q,1,'00001111']),/Gestion/);
 await login(admin);
 assert.equal(await payout('verify_moncash',[q,2,'00001111']),false);
 assert.equal(await payout('verify_moncash',[q,1,'00001112']),false);
 assert.equal(await payout('verify_moncash',[q,1,'00001111']),true);
 assert.equal(await payout('set_terms',[order.order_id,2000]),true);
 await login();
 assert.equal((await db.query('select * from private.anbalakay_supplier_payouts')).rows.length,0);
 await db.query("insert into public.anbalakay_wallet_live_pilot values($1,$2,'completed','fixture-first')",[order.order_id,a]);
 await db.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[order.order_id]);
 let snapshot=(await db.query('select * from private.anbalakay_supplier_payouts')).rows[0];
 assert.equal(snapshot.recipient_phone,'+50900001111');assert.equal(Number(snapshot.recipient_version),1);assert.equal(Number(snapshot.gross_minor),2500);assert.equal(Number(snapshot.supplier_minor),2000);assert.equal(snapshot.status,'ready_for_review');assert.equal(snapshot.provider_fee_minor,null);
 await login(t);assert.equal((await payout('payout_setting',['00001111',true])).verified,true);
 assert.equal((await payout('payout_setting',['00002222',true])).verified,false);
 await login(admin);await assert.rejects(()=>payout('set_terms',[order.order_id,1900]),/non modifiable/);
 await login();
 await db.query('select private.anbalakay_queue_supplier_payout($1)',[order.order_id]);
 assert.deepEqual((await db.query('select * from private.anbalakay_supplier_payouts')).rows,[snapshot]);
 await login(a);const other=await place(a,1,2);
 await login(s);await rpc('decide',[other.order_id,true,null]);
 await login();
 await db.query("insert into public.anbalakay_wallet_live_pilot values($1,$2,'completed','fixture-second')",[other.order_id,a]);
 await db.query("update public.anbalakay_orders set payment_status='paye' where id=$1",[other.order_id]);
 const blocked=(await db.query('select * from private.anbalakay_supplier_payouts where order_id=$1',[other.order_id])).rows[0];
 assert.equal(blocked.status,'needs_review');assert.equal(blocked.recipient_phone,null);assert.equal(blocked.supplier_minor,null);
 console.log('PASS supplier queue: partner authorization, masking and revision verification, accepted+provider paid, dedupe, snapshot, missing terms/phone held.');
 if(process.argv.includes('--browser'))await browserJourney(db,login,rpc);
 await db.close();
 console.log('PASS A4 direct SQL: anonymous rules, file ownership, 25/750, idempotency, access, decline, nearby fallback, acceptance, no fake paid, exhaustion.');
})().catch(e=>{console.error(e);process.exit(1)});


async function browserJourney(db,login,rpc) {
 const {chromium,devices}=require('playwright'),fs=require('node:fs'),path=require('node:path');
 const origin='http://localhost:26092',root=process.cwd();
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const calls={checkout_info:[],my_orders:[],seller_orders:[],order_status:['p_order_id'],place_order:['p_quantity','p_instructions','p_storage_path','p_request_id','p_zone'],decide:['p_order_id','p_accept','p_reason']};
 let serial=Promise.resolve();
 function queue(task){const p=serial.then(task);serial=p.catch(()=>{});return p;}
 async function setup(actor,seller=false){
  const page=await browser.newPage(seller?{viewport:{width:1280,height:850}}:devices['Pixel 5']);
  const mock=`export function createClient(){return {
    auth:{getUser:async()=>({data:{user:{id:'${actor}',email:'example@localhost'}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange(){}},
    rpc:(n,x)=>window.sqlRpc(n,x||{}),storage:{from:()=>({upload:(k,b)=>window.sqlUpload(k,b.type,b.size),createSignedUrl:k=>window.sqlSign(k)})},
    from(table){return {select(){return this},eq(){return this},order(){return this},limit(){return this},maybeSingle:async()=>({data:{partner_id:'${p}'}}),then(resolve){return Promise.resolve({data:[]}).then(resolve)}}}
  }}`;
  await page.exposeFunction('sqlRpc',(name,values)=>queue(async()=>{
   const key=name.replace('anbalakay_a4_','');
   if(!(key in calls))return {data:[]};
   try{await login(actor);return {data:await rpc(key,calls[key].map(k=>values[k]))}}catch(e){return {error:{message:e.message}};}
  }));
  await page.exposeFunction('sqlUpload',(key,mime,size)=>queue(async()=>{
   assert(key.startsWith(actor+'/'));await login();await db.query("insert into storage.objects(bucket_id,name,metadata) values('anbalakay-quote-artwork',$1,$2)",[key,{mimetype:mime,size}]);return {data:{path:key}};
  }));
  await page.exposeFunction('sqlSign', key=>queue(async()=>{
   await login(actor);const orders=await rpc('seller_orders');assert(orders.some(x=>x.storage_path===key));
   return {data:{signedUrl:'https://fixture.invalid/private-a4-image'}};
  }));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:mock});
   if(u.hostname.endsWith('.supabase.co'))return r.fulfill({json:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
   if(u.origin!==origin||r.request().method()!=='GET')return r.abort();
   const loc=path.join(root,u.pathname==='/'?'index.html':u.pathname);
   return fs.existsSync(loc)?r.fulfill({path:loc}):r.fulfill({status:404,body:''});
  });
  return page;
 }
 try {
   const buyer=await setup(a),shop=await setup(s,true),unassigned=await setup(t,true);
   await buyer.goto(origin+'/#collections'); await buyer.getByRole('link',{name:/Commander ou suivre une impression A4/}).click();
   await buyer.locator('#a4-order-form').waitFor(); await buyer.locator('[name=zone]').selectOption('Lalue');
   await buyer.locator('[name=instructions]').fill('Contrôle de bout en bout');
   const png=await buyer.evaluate(()=>{const c=document.createElement('canvas');c.width=48;c.height=48;c.getContext('2d').fillRect(0,0,48,48);return c.toDataURL().split(',')[1]});
   await buyer.locator('input[type=file]').setInputFiles({name:'synthetique.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
   await buyer.locator('#a4-file-preview').waitFor();
   await buyer.locator('#a4-submit').click(); await buyer.locator('#a4-order-state').getByText(/Commande reçue/).waitFor();
   await unassigned.goto(origin+'/partner.html');await unassigned.locator('#seller-direct-orders [role=status]').getByText(/commande\(s\) directe/).waitFor(); assert.equal(await unassigned.getByText('Contrôle de bout en bout',{exact:true}).count(),0);
   await shop.goto(origin+'/partner.html'); const row=shop.locator('#seller-direct-orders .row').filter({hasText:'Contrôle de bout en bout'});await row.getByRole('button',{name:'Ouvrir le fichier'}).click();await row.getByRole('link',{name:'Télécharger le fichier'}).waitFor();await row.getByRole('button',{name:'Accepter la commande'}).click();
   await row.getByText('Acceptée, en attente du paiement',{exact:true}).waitFor();
   await buyer.getByRole('button',{name:'Vérifier le statut'}).click(); await buyer.locator('#a4-order-state').getByText(/a accepté/).waitFor();
   assert.equal(await buyer.locator('#a4-wallet').isVisible(),false);
   console.log('PASS integrated Chromium mobile buyer → real migration on isolated Postgres → assigned shop desktop opens file and accepts → same buyer sees acceptance (no charge).');
 } finally {await browser.close();}
}
