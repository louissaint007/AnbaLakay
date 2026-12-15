const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const host='https://anba.fixture.test';
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{for(const cfg of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
 const p=await b.newPage(cfg);p.setDefaultTimeout(8000);let img=null,role='buyer';const storage=[];
 await p.exposeFunction('avatarFixture',async(op,bucket,key,bytes,options)=>{
  if(bucket!=='anbalakay-profile-photos')return null;
  assert.equal(key,'fixture-user/avatar.png');storage.push([op,key,options]);
  if(op==='upload')img=bytes;if(op==='remove')img=null;return img;
 });
 p.on('pageerror', e=>console.log(e.message)); await p.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:`export const createClient=()=>{const role='${role}',user={id:'fixture-user',email:'alice@invalid.test',user_metadata:{full_name:'Alice'}};return {
 auth:{getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{user}}}),onAuthStateChange(fn){fn('INITIAL_SESSION',{user})}},
 from(table){const q={select(){return this},eq(){return this},order(){return this},limit(){return this},gt(){return this},then(resolve){return Promise.resolve({data:[]}).then(resolve)},maybeSingle:async()=>({data:table==='anbalakay_admins'&&role==='admin'?{user_id:user.id}:table==='anbalakay_partner_members'&&role==='seller'?{partner_id:'faux-magasin'}:null})};return q;},
 rpc:async name=>({data:name==='anbalakay_get_birth_name'?{birth_name:'Alice',can_edit:true}:[]}),storage:{from(bucket){return {
 async download(key,_options,init){const bytes=await window.avatarFixture('download',bucket,key,null,init);return bytes?{data:new Blob([new Uint8Array(bytes)],{type:'image/png'})}:{error:{status:404}};},
 async upload(key,blob,options){await window.avatarFixture('upload',bucket,key,[...new Uint8Array(await blob.arrayBuffer())],options);return {data:{path:key}};},
 async remove(keys){await window.avatarFixture('remove',bucket,keys[0],null);return {data:[]};}
 }}},
 }};`});
 if(u.origin!==host)return r.abort();const f=path.resolve('.'+u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''});
 });
 await p.goto(host+'/client.html#account-settings');await p.getByLabel('Choisir une photo',{exact:false}).waitFor();
 assert.equal(await p.locator('header .account-avatar').textContent(),'A');
 const photo=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=500;c.height=360;const x=c.getContext('2d');x.fillStyle='#25a678';x.fillRect(0,0,500,360);return c.toDataURL('image/jpeg').split(',')[1]});
 await p.locator('#profile-photo').setInputFiles({name:'faux.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo,'base64')});
 await p.getByRole('button',{name:'Enregistrer la photo'}).click();await p.getByText('Photo de profil enregistrée.').waitFor();
 const loaded=(selector='header .account-avatar img')=>p.waitForFunction(s=>document.querySelector(s)?.naturalWidth===320,selector);
 await loaded();await loaded('.anba-photo-heading img');await p.reload();await loaded();
 role='seller';await p.goto(host+'/partner.html');await loaded();
 role='admin';await p.goto(host+'/espaces.html');await loaded();await p.goto(host+'/gestion.html');await loaded();
 role='buyer';await p.goto(host+'/index.html');await loaded('#store-account [data-profile-avatar] img');
 await p.goto(host+'/messages-commande.html');await loaded('#chat-back img');
 await p.goto(host+'/retrait.html');await loaded('#pickup-back img');
 await p.goto(host+'/impression-a4.html');await loaded('#a4-profile img');
 await p.goto(host+'/espaces.html');await p.getByRole('heading',{name:'Accès réservé'}).waitFor();
 await p.goto(host+'/client.html#account-settings');await loaded();
 await p.getByRole('button',{name:'Retirer la photo'}).click();await p.getByText('Photo de profil retirée.').waitFor();
 assert.equal(await p.locator('header .account-avatar').textContent(),'A');
 await p.reload();await p.getByLabel('Choisir une photo',{exact:false}).waitFor();assert.equal(await p.locator('header .account-avatar img').count(),0);
 assert.equal(storage.filter(x=>x[0]==='upload').length,1);
 assert.ok(storage.filter(x=>x[0]==='download').every(x=>x[2].cache==='no-store'));
 console.log(cfg.viewport.width+'px: profile upload and removal, reload persistence, seller/admin/store reuse, denied admin page visible');await p.close();
 }}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
