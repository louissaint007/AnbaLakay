const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const origin='http://localhost:26096',owner='a0000000-0000-4000-8000-000000000001',order='b0000000-0000-4000-8000-000000000002';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850}});
  let placed=false,confirmed=false,releaseStart;const starts=[],errors=[];
  const heldStart=new Promise(resolve=>{releaseStart=resolve});
  await page.emulateMedia({reducedMotion:width===390?'reduce':'no-preference'});
  page.on('pageerror',e=>errors.push(e.message));
  const tx=()=>({order_id:order,total_minor:5000,currency:'HTG',state:confirmed?'paid_awaiting_partner':'awaiting_payment',prepay_enabled:!confirmed});
  await page.exposeFunction('payRpc',async n=>{
   if(n==='anbalakay_a4_checkout_info')return {data:{enabled:true,prepay_available:true,product:{name:'Impression A4',unit_price_minor:2500,minimum_minor:2500,currency:'HTG'}}};
   if(n==='anbalakay_a4_place_order'){placed=true;return {data:tx()}}
   if(n==='anbalakay_a4_order_status')return {data:placed?tx():null};
   return {data:placed?[tx()]:[]};
  });
  const sdk=`export function createClient(){return {auth:{getUser:async()=>({data:{user:{id:'${owner}'}}}),getSession:async()=>({data:{session:{access_token:'fixture'}}})},rpc:n=>window.payRpc(n),storage:{from:()=>({upload:async()=>({})})}}}`;
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:sdk});
   if(u.origin!==origin)return r.abort();
   if(u.pathname==='/api/a4-prepay'){
    const a=r.request().postDataJSON();
    assert.equal(a.order_id,order);
    if(a.operation==='start'){assert.equal(a.confirm,true);starts.push(a);await heldStart;}
    return r.fulfill({json:{order_id:order,amount:50,currency:'HTG',method:'moncash',mode:'live',
     state:confirmed?'completed':starts.length?'pending':'ready',...(a.operation==='start'?{payment_url:'https://moncashbutton.digicelgroup.com/test'}:{})}});
   }
   const local=path.join(process.cwd(),u.pathname);
   return fs.existsSync(local)?r.fulfill({path:local}):r.fulfill({status:404,body:''});
  });
  await page.goto(origin+'/impression-a4.html');
  await page.getByRole('button',{name:'Continuer vers le paiement'}).waitFor();
  await page.locator('[name=zone]').selectOption('Delmas');
  await page.locator('[name=quantity]').fill('2');
  const img=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
  await page.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')});
  await page.locator('#a4-submit').click();
  await page.locator('#a4-wallet').getByText('Payer 50 HTG avec MonCash').waitFor();
  assert.equal(starts.length,0);await page.locator('#a4-wallet').click();
  const busy=page.locator('#a4-wallet[aria-busy=true]');
  await busy.waitFor();assert.equal(await busy.isDisabled(),true);
  assert.match(await busy.textContent(),/Ouverture de MonCash/);
  assert.match(await page.locator('#a4-wallet-note').textContent(),/Préparation du paiement/);
  assert.equal(await busy.evaluate(el=>getComputedStyle(el,'::before').animationName),width===390?'none':'a4-wallet-spin');
  await busy.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
  releaseStart();
  await page.locator('#a4-provider-link').waitFor();assert.equal(starts.length,1);
  assert.equal(await page.locator('#a4-wallet').getAttribute('aria-busy'),null);
  confirmed=true;await page.locator('#a4-check').click();
  await page.locator('#a4-order-state').getByText(/Paiement reçu.*imprimerie/).waitFor();
  assert.equal(await page.getByText('À rembourser',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);console.log(width+' px : paiement immédiat par commande, clic explicite et attente imprimerie.');
  await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
