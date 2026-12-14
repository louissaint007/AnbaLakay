
const {chromium,devices}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const id='29af911d-cc63-4dbe-a09a-83c98e62e88d',uid='229af911-cc63-4dbe-a09a-83c98e62e881',oid='329af911-cc63-4dbe-a09a-83c98e62e881';
const origin='http://localhost:26095', product={id,currency:'HTG',unit_price_minor:2500,minimum_minor:2500,minimum_quantity:1,name:'Copie A4'};
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});
try {for(const opts of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
const page=await browser.newPage(opts); let eligible=true,state='ready',starts=0;const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const sdk=`export function createClient(){return {auth:{getUser:async()=>({data:{user:{id:'${uid}'}}}),getSession:async()=>({data:{session:{access_token:'isolated-fixture'}}}),onAuthStateChange(){}},rpc:(name)=>window.fakeRpc(name)}}`;
await page.exposeFunction('fakeRpc',name=>{
 const order={order_id:oid,total_minor:2500,currency:'HTG',state:state==='completed'?'paid':'ready_to_pay',wallet_enabled:eligible,created_at:'2026-12-14T18:20:00Z'};
 if(name.endsWith('checkout_info'))return {data:{enabled:eligible,pilot:eligible,direct_mode:true,product}};
 if(name.endsWith('my_orders'))return {data:eligible?[order]:[]};
 return {data:order};
});
await page.route('**/*',async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return route.fulfill({contentType:'text/javascript',body:sdk});
 if(u.hostname.endsWith('.supabase.co'))return route.fulfill({json:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
 if(u.origin!==origin)return route.abort();
 if(u.pathname==='/api/wallet-live-pilot'){
   const o=r.postDataJSON();
   if(o.operation==='start'){assert.equal(o.confirm,true);starts++;state='pending';}
   return route.fulfill({json:{order_id:oid,method:'moncash',mode:'live',amount:25,currency:'HTG',state,...(o.operation==='start'?{payment_url:'https://moncashbutton.digicelgroup.com/fixture'}:{})}});
 }
 let local=path.join(process.cwd(),u.pathname==='/'?'index.html':u.pathname);
 return fs.existsSync(local)?route.fulfill({path:local}):route.fulfill({status:404,body:''});
});
await page.goto(origin+'/#collections');await page.getByRole('link',{name:/Commander ou suivre/}).click();
const pay=page.getByRole('button',{name:/Payer 25 HTG avec MonCash/});await pay.waitFor();assert.equal(starts,0);
await pay.click();const p=page.getByRole('link',{name:'Continuer sur MonCash'}); await p.waitFor();assert.equal(await p.getAttribute('target'),'_blank');assert.equal(starts,1);
state='completed';await page.getByRole('button',{name:'Vérifier le statut'}).click();await page.locator('#a4-order-state').getByText(/Paiement confirmé/).waitFor();assert.equal(await p.isVisible(),false);assert.equal(starts,1);
eligible=false;await page.reload();await page.getByRole('button',{name:'Changer de compte'}).waitFor();assert.equal(await pay.isVisible(),false);assert.deepEqual(errors,[]);
console.log(opts.viewport.width+'px: catalogue normal, commande existante, un clic explicite, lien officiel, statut et compte non autorisé.');await page.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
