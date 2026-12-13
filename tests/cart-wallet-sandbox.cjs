(()=>{
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{chromium,devices}=require('playwright'),path=require('node:path');
const handler=require('../api/wallet-sandbox'),root=path.resolve(__dirname,'..'),origin='http://anba-wallet.test';
const api='https://api.tranzak.co/api/gateway/v1/checkout-sessions',sb='https://pyehdtxtzsfapsgxurkn.supabase.co',id='99999999-1111-4111-8111-111111111111';
const reply=()=>({setHeader(){},status(n){this.code=n;return this},json(v){this.body=v;return this}});
(async()=>{
process.env.SUPABASE_URL=sb;process.env.SUPABASE_PUBLISHABLE_KEY='public-fixture';process.env.TRANZAK_TEST_KEY='tk_test_fixture';
const original=global.fetch;let paymentMethod,fingerprint;
global.fetch=async(u,op)=>{
 if(u===sb+'/auth/v1/user')return Response.json({id,email_confirmed_at:'2026-12-12T00:00:00Z'});
 assert.equal(u,api);const b=JSON.parse(op.body);assert.equal(op.headers['X-Api-Key'],'tk_test_fixture');assert.equal(b.amount,750);assert.equal(b.currency,'HTG');
 assert.equal(b.payment_method,paymentMethod);assert.equal(op.headers['Idempotency-Key'],b.reference);
 fingerprint=b.reference;
 return Response.json({success:true,test_mode:true,reference:b.reference,amount:750,currency:'HTG',payment_method:b.payment_method,payment_url:'https://tranzak.co/commerce/pay/'+paymentMethod},{status:201});
};
const checkout=async method=>{const r=reply();paymentMethod=method;await handler({method:'POST',headers:{authorization:'Bearer test'},body:{method,items:[{type:'cup',quantity:1}],amount:1}},r);return r};
try{
 for(const method of ['moncash','natcash'])assert.equal((await checkout(method)).code,200);
 const ref=fingerprint;assert.equal((await checkout('natcash')).code,200);assert.equal(ref,fingerprint);
 process.env.TRANZAK_TEST_KEY='tk_live_fixture';assert.equal((await checkout('natcash')).code,503);process.env.TRANZAK_TEST_KEY='tk_test_fixture';
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const device of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
  const p=await browser.newPage(device);let sends=0;
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:"export const createClient=()=>({auth:{getUser:async()=>({data:{}}),getSession:async()=>({data:{session:{access_token:'test'}}})}})"});
   if(u.hostname==='tranzak.co')return r.fulfill({contentType:'text/html',body:'<h1>Page de test prestataire</h1>'});
   if(u.origin!==origin)return r.abort();
   if(u.pathname==='/api/wallet-sandbox'){sends++;const data=r.request().postDataJSON();assert.deepEqual(data.items,[{type:'cup',quantity:1}]);const h=await checkout(data.method);return r.fulfill({status:h.code,json:h.body})}
   const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(!fs.existsSync(file))return r.fulfill({status:404,body:''});
   return r.fulfill({path:file});
  });
  await p.goto(origin+'/#collections');await p.locator('[data-product="cup"]').click();await p.locator('.designer-add').click();
  for(const name of ['MonCash','NatCash']){
   if(name==='NatCash'){await p.goto(origin+'/');await p.locator('#open-cart').click()}
   await p.getByRole('button',{name:'Passer au paiement'}).click();await p.getByRole('heading',{name:'Moyen de paiement'}).waitFor();
   const before=sends;
   const pick=p.getByRole('button',{name,exact:true});await pick.click();
   await p.getByRole('heading',{name:'Payer avec '+name,exact:true}).waitFor();
   assert.match(await p.locator('#wallet-review').textContent(),/750 HTG/);
   assert.equal(await p.locator('#wallet-review input').count(),0);
   assert.equal(await p.locator('#wallet-review').getAttribute('data-method'),name.toLowerCase());
   assert.equal(await p.locator('#wallet-review').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   assert.equal(sends,before);
   await p.getByRole('button',{name:/Changer de moyen/}).click();assert.equal(await pick.evaluate(e=>e===document.activeElement),true);
   await pick.click();await p.getByRole('button',{name:'Continuer vers '+name}).click();
   await p.waitForURL('https://tranzak.co/commerce/pay/'+name.toLowerCase());assert.equal(sends,before+1);
  }
  console.log(device.viewport.width+' px : choix dans le panier puis redirection du prestataire, aucun résultat simulé dans AnbaLakay.');
  await p.close();
 }}finally{await browser.close()}
}finally{global.fetch=original}
})().catch(e=>{console.error(e);process.exitCode=1});
})();
