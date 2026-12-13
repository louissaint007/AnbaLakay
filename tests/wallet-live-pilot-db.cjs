const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const d=new PGlite(),owner='aaaaaaaa-1111-4111-8111-111111111111',order='bbbbbbbb-1111-4111-8111-111111111111',other='cccccccc-1111-4111-8111-111111111111';
 try{
 await d.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create table public.anbalakay_orders(id uuid primary key,user_id uuid not null,status text not null,payment_status text not null,amount_htg numeric not null);insert into auth.users values ('"+owner+"'),('"+other+"');insert into public.anbalakay_orders values ('"+order+"','"+owner+"','a_confirmer','non_paye',25),('"+other+"','"+owner+"','a_confirmer','non_paye',25);");
 await d.exec(fs.readFileSync('supabase-wallet-live-pilot.sql','utf8'));
 const rows=async(s,p=[]) => (await d.query(s,p)).rows;
 await rows("insert into public.anbalakay_wallet_live_pilot(order_id,owner_id,method) values($1,$2,'natcash')",[order,owner]);await assert.rejects(rows("insert into public.anbalakay_wallet_live_pilot(order_id,owner_id,method) values($1,$2,'natcash')",[other,owner]),/duplicate key/);
 const res=async(id=order,user=owner)=>rows("select * from public.anbalakay_pilot_reserve($1,$2,'natcash')",[id,user]);
 assert.equal((await res(other)).length,0);assert.equal((await res(order,other)).length,0);
 await d.exec('set role authenticated');await assert.rejects(res(),/permission denied/);await assert.rejects(rows("select * from public.anbalakay_wallet_live_pilot"),/permission denied/);await d.exec('reset role');
 const [a]=await res();assert.match(a.reference,/ANBA-PILOT-LIVE-/);assert.equal((await res()).length,0);
 await assert.rejects(rows("update public.anbalakay_orders set amount_htg=26 where id=$1",[order]),/paiement pilote/);
 const obs=async(state,amt=25,txn='17843268616389')=>(await rows("select public.anbalakay_pilot_observe($1,$2,$3,$4,'natcash',$5,$6) as result",[order,owner,a.reference,txn,amt,state]))[0].result;
 assert.equal(await obs('pending'),true);assert.equal(await obs('completed',25,'18888888888'),false);assert.equal(await obs('completed',24.99),false);
 assert.equal((await rows('select payment_status from public.anbalakay_orders where id=$1',[order]))[0].payment_status,'non_paye');
 assert.equal(await obs('completed'),true);const [first]=await rows("select completed_at from public.anbalakay_wallet_live_pilot");
 assert.equal(await obs('completed'),true);assert.equal(await obs('failed'),true);const [second]=await rows("select completed_at from public.anbalakay_wallet_live_pilot");assert.equal(first.completed_at.getTime(),second.completed_at.getTime());
 assert.equal((await rows('select payment_status from public.anbalakay_orders where id=$1',[order]))[0].payment_status,'paye');
 assert.equal((await rows('select payment_status from public.anbalakay_orders where id=$1',[other]))[0].payment_status,'non_paye');console.log('PASS SQL exact permit, one reservation, tampering rejected, paid once and other order unchanged');
 }finally{await d.close()}
})().catch(e=>{console.error(e);process.exitCode=1});