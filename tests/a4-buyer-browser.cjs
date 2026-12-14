const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='http://localhost:26084',fileRoot=path.resolve(__dirname,'..');
const product='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',order='33333333-3333-4333-8333-333333333333';
const info=pilot=>({enabled:true,pilot,product:{id:product,name:'Imprimer en A4',unit_price_minor:2500,currency:'HTG',minimum_minor:pilot?2500:75000}});
const sdk=`export function createClient(){return {auth:{getUser:async()=>({data:{user:sessionStorage.fixtureAuth?{id:'${owner}'}:null}}),getSession:async()=>({data:{session:{access_token:'fixture'}}}),onAuthStateChange(){},signInWithPassword:async()=>{sessionStorage.fixtureAuth='yes';return {data:{}}}},rpc:async(n,v)=>window.fixtureRpc(n,v||{}),storage:{from:n=>({upload:async(p,b,o)=>window.fixtureUpload(n,p,b.type,o),remove:async()=>{throw Error('should not remove assets')}})}}}`;
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
for(const cfg of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
 const p=await b.newPage(cfg);let pilot=false,enabled=true,sw='awaiting_partner',pay=false,requests=[],uploads=[],current=null,submitFailed=false;const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const saved=()=>({order_id:order,total_minor:current?current.p_quantity*2500:2500,currency:'HTG',state:sw,wallet_enabled:pay,created_at:'2026-12-14T12:00:00Z'});
 await p.exposeFunction('fixtureRpc',async(n,v)=>{
  if(n==='anbalakay_a4_checkout_info')return {data:enabled?info(pilot):{enabled:false}};
  if(n==='anbalakay_a4_place_order'){requests.push(v);current=v;if(!submitFailed){submitFailed=true;return {error:{message:'response lost after saved'}}}return {data:saved()}}
  if(n==='anbalakay_a4_order_status')return {data:saved()};
  if(n==='anbalakay_a4_my_orders')return {data:current?[saved()]:[]};
  return {error:{message:'unexpected '+n}};
 });
 await p.exposeFunction('fixtureUpload',async(...a)=>{uploads.push(a);return {data:{path:a[1]}}});
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:sdk});
  if(u.hostname.endsWith('.supabase.co')){
   const data=u.pathname.endsWith('anbalakay_services')?[{slug:'impression',label:'Impression',active:true}]:u.pathname.endsWith('anbalakay_products')?[{id:product,name:'Ancien devis A4',artwork:'mug',price_htg:25,is_example:false,service_type:'impression',customization_type:'none'},{id:'44444444-4444-4444-8444-444444444444',name:'Autre produit',artwork:'shirt',price_htg:700,is_example:false,service_type:'impression',customization_type:'none'}]:[];
   return r.fulfill({json:data,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  }
  if(u.origin===origin&&u.pathname==='/api/wallet-live-pilot')return r.fulfill({json:{order_id:order,mode:'live',method:'moncash',amount:25,currency:'HTG',state:'ready'}});
  if(u.origin!==origin||r.request().method()!=='GET')return r.abort();
  const loc=path.join(fileRoot,u.pathname==='/'?'index.html':u.pathname);
  if(!fs.existsSync(loc))return r.fulfill({status:404,body:''});return r.fulfill({path:loc});
 });
 await p.goto(origin+'/#collections');
 const cta=p.getByRole('link',{name:/Commander ou suivre une impression A4/});await cta.waitFor();
 await p.getByText('Autre produit',{exact:true}).waitFor();assert.equal(await p.getByText('Ancien devis A4',{exact:true}).count(),0);
 await cta.click();await p.locator('#a4-login').waitFor();await p.locator('#a4-login [name=email]').fill('fixture@example.invalid');await p.locator('#a4-login [name=password]').fill('test-not-real');await p.locator('#a4-login button').click();await p.locator('#a4-order-form').waitFor();
 assert.equal(await p.locator('[name=quantity]').inputValue(),'30');await p.locator('[name=quantity]').fill('29');assert(await p.locator('#a4-submit').isDisabled());
 await p.locator('[name=quantity]').fill('30');await p.locator('[name=zone]').selectOption('Lalue');await p.locator('[name=instructions]').fill('TEST orientation portrait');
 const png=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=50;c.height=60;c.getContext('2d').fillRect(0,0,50,60);return c.toDataURL().split(',')[1]});
 await p.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await p.locator('#a4-submit').click();await p.getByText(/l’envoi de la commande n’a pas été confirmé/i).waitFor();
 await p.reload();await p.getByRole('button',{name:'Vérifier et reprendre l’envoi'}).click();
 await p.getByText(/Commande reçue/).first().waitFor();assert.deepEqual(requests[0],requests[1]);assert.equal(uploads.length,1);assert.equal(uploads[0][0],'anbalakay-quote-artwork');assert.equal(uploads[0][2],'image/png');assert.equal(requests[1].p_zone,'Lalue');
 assert.equal(await p.locator('#a4-wallet').isVisible(),false);sw='ready_to_pay';pay=false;await p.getByRole('button',{name:'Vérifier le statut'}).click();
 await p.getByText(/paiement en ligne n’est pas disponible/).waitFor();assert.equal(await p.locator('#a4-wallet').isVisible(),false);
 await p.reload();await p.getByText('Mes impressions A4',{exact:true}).waitFor();
 sw='paid';await p.getByRole('button',{name:'Vérifier le statut'}).click();await p.getByText('Paiement confirmé par AnbaLakay.',{exact:true}).first().waitFor();
 await p.evaluate(()=>sessionStorage.removeItem('anba-a4-current-order')); current=null; pilot=true; sw='awaiting_partner';pay=false;await p.reload();await p.locator('#a4-submit').waitFor();assert.equal(await p.locator('[name=quantity]').inputValue(),'1');
 await p.locator('[name=zone]').selectOption('Delmas');await p.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await p.locator('#a4-submit').click();await p.getByText(/Commande reçue/).first().waitFor();
 sw='ready_to_pay';pay=true;await p.getByRole('button',{name:'Vérifier le statut'}).click();await p.locator('#a4-wallet').waitFor();assert.match(await p.locator('#a4-wallet').textContent(),/MonCash/);assert.equal(p.url(),origin+'/impression-a4.html');
 await p.goto(origin+'/#collections');enabled=false;await p.reload();await p.getByText('Autre produit',{exact:true}).waitFor();assert.equal(await p.getByRole('link',{name:/Commander ou suivre une impression A4/}).isVisible(),false);assert.equal(await p.getByText('Ancien devis A4',{exact:true}).count(),1);assert.deepEqual(errors,[]);
 console.log(cfg.viewport.width+' px : boutique A4, connexion, minimum public/pilote, PNG privé, reprise sans doublon, historique, état serveur et consentement de paiement séparé');
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});