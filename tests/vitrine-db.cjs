const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');const path=require('node:path');
const db=new PGlite();
const A='11111111-1111-4111-8111-111111111111',C='22222222-2222-4222-8222-222222222222';
const P='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', H='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const F=A+'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png',F2=A+'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png';
const rows=async (sql,p=[])=>(await db.query(sql,p)).rows;
async function role(name,uid=''){await db.exec('reset role;set role '+name);await rows("select set_config('request.jwt.claim.sub',$1,false)",[uid]);}
(async()=>{try{
 await db.exec(
  "create role anon;create role authenticated;create role service_role bypassrls;"+
  "create schema auth;create schema storage;create schema private;"+
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;"+
  "grant usage on schema auth,storage to authenticated,anon;"+
  "create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);"+
  "create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);"+
  "create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;"+
  "grant select on storage.objects to anon,authenticated;grant insert on storage.objects to authenticated;"+
  "create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;"+
  "create table public.anbalakay_admins(user_id uuid primary key references auth.users);alter table anbalakay_admins enable row level security;"+
  "grant select on anbalakay_admins to authenticated;create policy admins_read_self on anbalakay_admins for select to authenticated using(user_id=auth.uid());"
 );
 for(const name of ['catalog','gestion','demandes','partenaires-medias','commandes','affectation','livraisons','prix-offres','refus-offres','secteurs','secteurs-mvp','vitrine']){
  try{await db.exec(await fs.readFile(path.join(__dirname,'..','supabase-'+name+'.sql'),'utf8'));}catch(e){throw Error(name+': '+e.message);}
 }
 await rows('insert into auth.users(id) values($1),($2)',[A,C]);await rows('insert into anbalakay_admins values($1)',[A]);
 await rows("insert into anbalakay_products(id,name,category,price_htg,artwork,is_published,is_example) values($1,'Real','À offrir',825,'mug',true,false)",[P]);
 await rows("insert into anbalakay_products(id,name,category,price_htg,artwork,is_published,is_example,service_type,media_path) values($1,'Food hidden','À offrir',900,'mug',true,false,'nourriture','unused')",[H]);
 await role('anon');
 assert.deepEqual(await rows('select slug from anbalakay_services'),[{slug:'impression'}]);
 assert.deepEqual(await rows('select banner_path,banner_alt from anbalakay_vitrine'),[{banner_path:null,banner_alt:null}]);
 await assert.rejects(rows("update anbalakay_vitrine set banner_alt='not admin'"));
 await role('authenticated',C);
 assert.deepEqual(await rows("update anbalakay_vitrine set banner_path=$1,banner_alt='invalide' returning id",[F]),[]);
 assert.deepEqual(await rows('update anbalakay_products set featured=true where id=$1 returning id',[P]),[]);
 await assert.rejects(rows("insert into anbalakay_services(slug,label,active) values('gravure','Gravure',true)"));
 await assert.rejects(rows("insert into storage.objects(bucket_id,name) values('anbalakay-banner',$1)",[F]));
 await role('authenticated',A);
 await rows("insert into anbalakay_services(slug,label,active) values('gravure','Gravure',false)");
 await rows('update anbalakay_products set featured=true where id in ($1,$2)',[P,H]);
 await assert.rejects(rows("update anbalakay_services set active=true where slug='nourriture'"));
 for (const file of [F,F2]) await rows("insert into storage.objects(bucket_id,name) values('anbalakay-banner',$1)",[file]);
 await assert.rejects(rows("insert into storage.objects(bucket_id,name) values('anbalakay-banner',$1)",[F.replace(A,C)]));
 await assert.rejects(rows("update anbalakay_vitrine set banner_path='https://evil.test/a.png',banner_alt='unsafe'"));
 await rows("update anbalakay_vitrine set banner_path=$1,banner_alt='Made in Haiti' where id=1",[F]);
 await role('anon');
 assert.deepEqual(await rows("select name from storage.objects where bucket_id='anbalakay-banner'"),[{name:F}]);
 assert.deepEqual(await rows('select id,featured from anbalakay_products where id in ($1,$2)',[P,H]),[{id:P,featured:true}]);
 assert.deepEqual(await rows("select slug from anbalakay_services where slug='gravure'"),[]);
 await role('authenticated',A);
 await rows("update anbalakay_services set active=true where slug='gravure'");
 await rows("update anbalakay_vitrine set banner_path=$1,banner_alt='New banner' where id=1",[F2]);
 await role('anon');
 assert.deepEqual(await rows("select slug from anbalakay_services where slug='gravure'"),[{slug:'gravure'}]);
 assert.deepEqual(await rows("select name from storage.objects where bucket_id='anbalakay-banner'"),[{name:F2}]);
 await role('authenticated',A);
 await rows('update anbalakay_vitrine set banner_path=null,banner_alt=null where id=1');
 await role('anon');
 assert.deepEqual(await rows("select name from storage.objects where bucket_id='anbalakay-banner'"),[]);
 console.log('PASS: Postgres migration; admin-only write + bucket path; public only current banner; active services/featured product visibility; replace/reset.');
}finally{await db.close()}})().catch(e=>{console.error(e.message);process.exitCode=1;});
