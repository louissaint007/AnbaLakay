const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const origin='http://localhost:26096',owner='a0000000-0000-4000-8000-000000000001',order='b0000000-0000-4000-8000-000000000002';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850}});
  let placed=false,confirmed=false,failedObserved=false,releaseStart;const starts=[],errors=[];
  const heldStart=new Promise(resolve=>{releaseStart=resolve});
  const providerHost=width===390?'checkout.natcom.com.ht':'moncashbutton.digicelgroup.com';
  const providerURL='https://'+providerHost+'/test';
  const providerVisits=[];
  await page.emulateMedia({reducedMotion:width===390?'reduce':'no-preference'});
  page.on('pageerror',e=>errors.push(e.message));
  const tx=()=>({order_id:order,total_minor:5000,currency:'HTG',state:confirmed?(width===390?(failedObserved?'payment_failed':'awaiting_payment'):'paid_awaiting_partner'):'awaiting_payment',prepay_enabled:!confirmed||(width===390&&!failedObserved)});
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
   if(u.href===providerURL&&r.request().isNavigationRequest()){
    providerVisits.push(u.href);
    return r.fulfill({contentType:'text/html; charset=utf-8',body:'<title>Portail officiel simulé</title><h1>Portail de paiement simulé</h1>'});
   }
   if(u.origin!==origin)return r.abort();
   if(u.pathname==='/api/a4-prepay'){
    const a=r.request().postDataJSON();
    assert.equal(a.order_id,order);
    if(a.operation==='start'){assert.equal(a.confirm,true);starts.push(a);await heldStart;}
    if(confirmed&&width===390)failedObserved=true;
    return r.fulfill({json:{order_id:order,amount:50,currency:'HTG',method:starts[0]?.method||'moncash',mode:'live',available_methods:['moncash','natcash'],
     state:confirmed?(width===390?'failed':'completed'):starts.length?'pending':'ready',...(a.operation==='start'?{payment_url:a.method==='natcash'?'https://checkout.natcom.com.ht/test':'https://moncashbutton.digicelgroup.com/test'}:{})}});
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
  await page.getByRole('button',{name:'Payer 50 HTG avec NatCash'}).waitFor();
  for(const [walletId,asset] of [['#a4-wallet','moncash'],['#a4-natcash','natcash']]){
   const brand=page.locator(walletId+' img');
   await brand.waitFor({state:'visible'});
   assert.equal(await brand.getAttribute('src'),'/assets/payments/'+asset+'-badge.png');
   assert.ok(await brand.evaluate(async im=>{await im.decode();return im.naturalWidth>0}));
  }
  const selected=width===390?'natcash':'moncash', name=width===390?'NatCash':'MonCash', control=width===390?'#a4-natcash':'#a4-wallet';
  assert.equal(starts.length,0);await page.locator(control).click();
  const busy=page.locator(control+'[aria-busy=true]');
  await busy.waitFor();assert.equal(await busy.isDisabled(),true);
  assert.match(await busy.textContent(),new RegExp('Ouverture de '+name));
  assert.match(await page.locator('#a4-wallet-note').textContent(),/Préparation du paiement/);
  assert.equal(await busy.evaluate(el=>getComputedStyle(el,'::before').animationName),width===390?'none':'a4-wallet-spin');
  await busy.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
  assert.equal(await page.locator('#a4-provider-link').count(),0);
  releaseStart();
  await page.waitForURL(providerURL);
  await page.getByRole('heading',{name:'Portail de paiement simulé'}).waitFor();
  assert.deepEqual(providerVisits,[providerURL]);assert.equal(starts.length,1);
  await page.goBack();
  await page.locator('#a4-order-state').getByText('Paiement '+name+' en attente de confirmation.').waitFor();
  assert.equal(await page.locator(control).getAttribute('aria-busy'),null);
  const saved=await page.evaluate(ownerId=>JSON.parse(localStorage.getItem('anba-a4-moncash-return:'+ownerId)),owner);
  assert.equal(saved.id,order);
  if(width===390){
   confirmed=true;
   await page.locator('#a4-check').click();
   await page.locator('#a4-order-state').getByText(/tentative a échoué/).waitFor();
   assert.equal(await page.locator('#a4-wallet').isVisible(),false);
   assert.equal(await page.locator('#a4-provider-link').count(),0);
  }else{
   confirmed=true;await page.locator('#a4-check').click();
   await page.locator('#a4-order-state').getByText(/Paiement reçu.*imprimerie/).waitFor();
  }
  assert.equal(starts.length,1);
  assert.equal(starts[0]?.method,selected);
  assert.equal(await page.locator('#a4-order-result.a4-order-paid').count(),width===390?0:1);
  assert.equal(await page.getByText('À rembourser',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);console.log(width+' px : paiement immédiat par commande, une seule action pour ouvrir le portail, retour sans deuxième tentative.');
  await page.close();
 }
 const account=await browser.newPage({viewport:{width:390,height:850}});
 const calls=[],errors=[];
 account.on('pageerror',e=>errors.push(e.message));
 const sdk=`export function createClient(){
  const empty={then:resolve=>resolve({data:[]})};for(const n of ['select','eq','order','limit','in'])empty[n]=()=>empty;
  return {from:()=>empty,rpc:async n=>({data:n==='anbalakay_a4_my_orders'?[{order_id:'${order}',total_minor:5000,currency:'HTG',state:'awaiting_payment',prepay_enabled:true,created_at:new Date().toISOString()}]:[]}),
   auth:{getUser:async()=>({data:{user:{id:'${owner}'}}}),getSession:async()=>({data:{session:{access_token:'fixture'}}})}};
 }`;
 await account.route('**/*',async r=>{
  const u=new URL(r.request().url()),s=(body)=>r.fulfill({contentType:'text/javascript',body});
  if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return s(sdk);
  if(u.origin!==origin)return r.abort();
  if(u.pathname==='/commande-nav.mjs')return s('export const attachOrderNavigation=()=>{};');
  if(u.pathname==='/profil.js')return s('export const mountProfile=()=>{};');
  if(u.pathname==='/api/a4-prepay'){
   calls.push(r.request().postDataJSON());return r.fulfill({json:{order_id:order,amount:50,currency:'HTG',method:'moncash',mode:'live',state:'completed'}});
  }
  const local=path.join(process.cwd(),u.pathname);return fs.existsSync(local)?r.fulfill({path:local}):r.fulfill({status:404,body:''});
 });
 await account.goto(origin+'/client.html');
 const card=account.locator('#commande-'+order+'.account-order-card--paid');
 await card.waitFor();assert.match(await card.locator('.account-badge').textContent(),/^Payée/);
 assert.deepEqual(calls,[{operation:'status',order_id:order}]);
 assert.deepEqual(errors,[]);console.log('Mon espace, sans paramètre retour : rapprochement par statut et carte verte.');
 await account.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
