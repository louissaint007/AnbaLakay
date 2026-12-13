(()=>{
const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const d=new PGlite();
const order='aaaaaaaa-1111-4111-8111-111111111111',owner='bbbbbbbb-1111-4111-8111-111111111111',other='cccccccc-1111-4111-8111-111111111111';
await d.exec("create role anon; create role authenticated; create role service_role; create schema private; create table public.anbalakay_orders(id uuid primary key,user_id uuid not null,status text not null,payment_status text not null,amount_htg numeric(12,2) not null); insert into public.anbalakay_orders values ('"+order+"','"+owner+"','a_confirmer','non_paye',725);");
await d.exec(fs.readFileSync('supabase-wallet-stage.sql','utf8').replace(/^\\uFEFF/,''));
const q=async (s,v=[]) => (await d.query(s,v)).rows;
try{
 await d.exec('set role authenticated');await assert.rejects(q("select * from public.anbalakay_wallet_stage_attempts"),/permission denied/);await assert.rejects(q("select public.anbalakay_wallet_stage_reserve($1,$2,'moncash')",[order,owner]),/permission denied/);await d.exec('reset role');
 const reserve=uid=>q("select * from public.anbalakay_wallet_stage_reserve($1,$2,'moncash')",[order,uid]);assert.equal((await reserve(other)).length,0);
 const [a]=await reserve(owner);assert.match(a.reference,/^ANBA-STAGE-/);
 const again=await q("select * from public.anbalakay_wallet_stage_reserve($1,$2,'natcash')",[order,owner]);assert.equal(again[0].method,'moncash');assert.equal(again[0].reference,a.reference);
 const apply=(state,amount=725,tx='17843268616389')=>q("select public.anbalakay_wallet_stage_observe($1,$2,'moncash',$3,$4) as applied",[a.reference,tx,amount,state]);
 assert.equal((await apply('completed',724))[0].applied,false);assert.equal((await apply('pending'))[0].applied,true);assert.equal((await apply('completed',725,'17843268616380'))[0].applied,false);
 assert.equal((await apply('completed'))[0].applied,true);assert.equal((await apply('failed'))[0].applied,true);assert.equal((await q("select payment_status from public.anbalakay_orders"))[0].payment_status,'non_paye');assert.equal((await q("select state from public.anbalakay_wallet_stage_attempts"))[0].state,'completed');
 assert.equal((await reserve(owner)).length,1);
 console.log('PASS registre Postgres : droits, exclusivité, montant, confirmation et notifications répétées');
}finally{await d.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
})();
