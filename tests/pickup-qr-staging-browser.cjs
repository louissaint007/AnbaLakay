// Three isolated profiles; no external backend requests are allowed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const origin='http://anbalakay.test';
const root=path.resolve(__dirname,'..');
const customer='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',partner='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
const partnerId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',otherId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const product={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'Tasse pilote',min_quantity:1,is_published:true,is_example:false};
const quote={id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',product_id:product.id,user_id:customer,status:'nouveau',fulfilment:'pickup',quote_revision:'revision-test',quantity:1,zone:'Lalue',details:'Impression de test',created_at:'2026-12-07',customer_name:'Faux client',customer_phone:'00000000',anbalakay_products:{name:product.name}};
const orderId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
let order=null,submitted=false,redeemed=false;const proof='aa'.repeat(32);
const partnerRows=[{id:partnerId,name:'Imprimerie test',zone:'Lalue',active:true},{id:otherId,name:'Autre imprimerie',zone:'Delmas',active:true}];
const writes=[];
const mockModule=`
const data=(p,o)=>fetch('/__test/'+p,o).then(r=>r.json());
export function createClient(){
 const user={id:window.testUser};
 return {auth:{getUser:async()=>({data:{user}})},
  from(table){
   let filters={};
   const q={insert:o=>data(table,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(o)}),select:()=>q,eq:(k,v)=>(filters[k]=v,q),order:()=>q,limit:()=>q,
    then:r=>data(table+'?'+new URLSearchParams(filters)).then(r),
    maybeSingle:()=>data(table+'?'+new URLSearchParams(filters)).then(r=>({...r,data:r.data?.[0]||null}))};
   return q;
  },
  rpc:(name,body)=>data(name,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})})};
}`;
function read(id,t){
 switch(t){
  case 'anbalakay_admins':return id===admin?[{user_id:admin}]:[];
  case 'anbalakay_partner_members':return id===partner||id===other?[{partner_id:id===partner?partnerId:otherId}]:[];
  case 'anbalakay_products':return [product];
  case 'anbalakay_quotes':return submitted&&(id===customer||id===admin)?[quote]:[];
  case 'anbalakay_orders':return order&&(id===customer||id===admin)?[order]:[];
  case 'anbalakay_partners':return id===admin?partnerRows:[];
  case 'anbalakay_submissions':case 'anbalakay_delivery_rates':return [];
  case 'anbalakay_services':return [{slug:'impression',label:'Impression',active:true}];
  default:throw new Error('Unexpected read: '+t);
 }
}
function rpc(id,name,input){
 if(name==='anbalakay_pickup_map')return id===customer?{lat:18.5,lon:-72.2,name:'Atelier test'}:null;
 if(name==='anbalakay_enable_pickup_proof'){if(id!==admin||input.p_order!==order?.id||!order.partner_id)return false;order.pickup_proof_required=true;return true}
 if(name==='anbalakay_issue_pickup_proof')return id===customer&&input.p_order===order?.id&&order.status==='pret'&&order.pickup_proof_required?{proof,test_only:true,expires_at:new Date(Date.now()+90000).toISOString()}:null;
 if(name==='anbalakay_redeem_pickup_proof'){if(redeemed||id!==partner||order?.status!=='pret'||input.p_proof!==proof)return false;redeemed=true;order.status='remis';return true}
 if(name==='anbalakay_partner_artworks')return []; // this fixture submits no artwork
 if(name==='anbalakay_partner_orders'){
  if(!order||(order.partner_id===partnerId?id!==partner:order.partner_id===otherId?id!==other:true))return [];
  const {product_name,quantity,details,zone,status}=order;
  return [{product_name,quantity,details,zone,status}];
 }
 if(name==='anbalakay_quotes'){
  if(id!==customer||input.product_id!==product.id||input.zone!=='Lalue'||input.fulfilment!=='pickup')throw Error('wrong quote');
  submitted=true;Object.assign(quote,input);
 }else if(name==='anbalakay_price_quote'){
  if(id!==admin||input.p_quote!==quote.id||!submitted)return false;
  Object.assign(quote,{status:'devis_envoye',quoted_price:input.p_base,quoted_product_price:input.p_base,quoted_delivery_fee:0});
 }else if(name==='anbalakay_accept_quote_v2'){
  if(id!==customer||input.p_quote!==quote.id||input.p_revision!==quote.quote_revision||quote.status!=='devis_envoye'||order)return false;
  order={id:orderId,product_name:product.name,quantity:quote.quantity,details:quote.details,zone:quote.zone,amount_htg:quote.quoted_price,pickup_address:null,partner_id:null,status:'a_confirmer',payment_status:'non_paye',created_at:'2026-12-07',anbalakay_quotes:quote};
  quote.status='accepte';
 }else if(name==='anbalakay_assign_order'){
  if(id!==admin||input.p_order!==order?.id||!partnerRows.some(p=>p.id===input.p_partner))return false;
  order.partner_id=input.p_partner;
 }else if(name==='anbalakay_order_status'){
  if(id!==admin||input.p_id!==order?.id||!['en_preparation','pret','remis'].includes(input.p_status))return false;
  const expected={a_confirmer:'en_preparation',en_preparation:'pret',pret:'remis'}[order.status];
  if(input.p_status==='remis'&&order.pickup_proof_required||input.p_status!==expected||!order.partner_id||(input.p_status!=='en_preparation'&&!order.pickup_address))return false;
  order.status=input.p_status;
 }else if(name==='anbalakay_save_pickup'){
  if(id!==admin||input.p_order!==order?.id||!order.partner_id)return false;
  order.pickup_address=input.p_address;
 }else throw new Error('Unexpected RPC: '+name);
 writes.push([id,name,input]);
 return true;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
 const errors=[],externals=[];
 async function session(id,pagePath){
  const context=await browser.newContext({viewport:{width:390,height:840}});
  await context.addInitScript(value=>{window.testUser=value},id);
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='cdn.jsdelivr.net')return route.fulfill({status:200,contentType:'text/javascript',body:mockModule,headers:{'access-control-allow-origin':'*'}});
   if(url.hostname==='fonts.googleapis.com')return route.fulfill({status:200,contentType:'text/css',body:''});
   if(url.origin==='https://unconfigured.invalid'&&url.pathname==='/rest/v1/anbalakay_services')return route.fulfill({json:read(id,'anbalakay_services'),headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey'}});
   if(url.origin!==origin){externals.push(url.origin);return route.abort()}
   if(url.pathname.startsWith('/__test/')){
    const t=url.pathname.slice('/__test/'.length);
    try{
     const data=route.request().method()==='POST'?rpc(id,t,route.request().postDataJSON()):read(id,t);
     return route.fulfill({json:{data,error:null}});
    }catch(error){errors.push(error.message);return route.fulfill({json:{data:null,error:error.message}})}
   }
   const file=url.pathname.slice(1);
   const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png'}[path.extname(file)];
   if(!mime)return route.fulfill({status:404,body:''});
   return route.fulfill({status:200,contentType:mime,body:await fs.readFile(path.join(root,file))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/'+pagePath);
  return page;
 }
 try{
  const client=await session(customer,'client.html');
  const gestion=await session(admin,'gestion.html');
  const printer=await session(partner,'partner.html');
  const outsider=await session(other,'partner.html');
  await printer.getByText('Aucune commande attribuée.').waitFor();
  const form=client.locator('#quote-form');
  await form.locator('[name=product_id]').selectOption(product.id);
  await form.locator('[name=customer_name]').fill('Faux client');
  await form.locator('[name=customer_phone]').fill('00000000');
  await form.locator('[name=zone]').selectOption('Lalue');
  await form.locator('[name=details]').fill('Impression de test');
  await form.getByRole('button',{name:'Envoyer ma demande'}).click();
  await client.getByText('Votre demande a été envoyée.').waitFor();
  await gestion.reload();
  await gestion.locator('.quote-form [name=amount]').fill('650');
  await gestion.getByRole('button',{name:'Enregistrer le devis'}).click();
  await gestion.locator('#admin-quotes').getByText('650 HTG',{exact:false}).first().waitFor();
  await client.reload();
  await client.getByRole('button',{name:'Accepter le devis'}).click();
  await client.getByText('Devis accepté et commande créée.',{exact:false}).waitFor();
  assert.equal(order.payment_status,'non_paye');
  assert.equal(await client.getByRole('button',{name:'Accepter le devis'}).count(),0);
  await gestion.reload();
  const assign=gestion.locator('.assign-order');
  await assign.locator('select').selectOption(partnerId);
  await assign.getByRole('button',{name:'Attribuer'}).click();
  await gestion.getByText('Attribution enregistrée.').waitFor();
  await printer.reload();
  await printer.locator('#partner-orders').getByText('Tasse pilote',{exact:false}).waitFor();
  assert.equal(await printer.locator('#partner-orders button').count(),0);
  await outsider.reload();
  await outsider.getByText('Aucune commande attribuée.').waitFor();
  assert.equal(await gestion.getByText('Organiser une livraison manuelle').count(),0);
  const premature=gestion.locator('.order-status');
  await premature.locator('select').selectOption('remis');
  await premature.getByRole('button',{name:'Enregistrer',exact:true}).click();
  await gestion.getByText('Suivi non modifié.',{exact:false}).waitFor();
  const pickup=gestion.locator('.pickup-form');
  await pickup.locator('[name=pickup_address]').fill('Point de retrait fictif, Lalue');
  await pickup.getByRole('button',{name:'Enregistrer le point de retrait'}).click();
  await gestion.getByText('Point de retrait enregistré.').waitFor();
  await gestion.getByRole('button',{name:'Exiger le QR de retrait'}).click();
  await gestion.getByText('Retrait QR activé : l’imprimerie confirmera la remise.').waitFor();
  assert.equal(await gestion.locator('.order-status option[value=remis]').count(),0);
  for(const state of ['en_preparation','pret']){
   const follow=gestion.locator('.order-status');
   await follow.locator('select').selectOption(state);
   await follow.getByRole('button',{name:'Enregistrer',exact:true}).click();
   await gestion.getByText('Suivi de la commande enregistré.').waitFor();
   await printer.reload();
   await printer.locator('#partner-orders').getByText(state.replaceAll('_',' '),{exact:true}).waitFor();
   if(state==='pret'){
    await client.reload();
    await client.getByText('Votre commande est prête à être retirée.').waitFor();
    await client.getByText('Point de retrait : Point de retrait fictif, Lalue').waitFor();
   }
  }
  await client.getByRole('link',{name:'Ouvrir le point de retrait sur la carte'}).waitFor();
  assert.match(await client.getByRole('link',{name:'Ouvrir le point de retrait sur la carte'}).getAttribute('href'),/18.5%2C-72.2/);
  await client.getByRole('button',{name:'Afficher le QR de retrait'}).click();
  const code=client.getByRole('img',{name:'QR de retrait à montrer à l’imprimeur'});await code.waitFor();
  assert.equal(await client.getByText(proof,{exact:false}).count(),0);
  const png=await code.screenshot({type:'png'});
  const photo={name:'scan.png',mimeType:'image/png',buffer:png};
  const scan=async page=>{await page.locator('#qr-seller-form input').setInputFiles(photo);await page.getByRole('button',{name:'Vérifier et confirmer le retrait'}).click()};
  await scan(outsider);
  await outsider.getByText('Remise refusée :',{exact:false}).waitFor();
  await scan(printer);
  await printer.getByText('Retrait confirmé.').waitFor();
  await scan(printer);
  await printer.getByText('Remise refusée :',{exact:false}).waitFor();
  await client.reload();
  await client.locator('#client-orders').getByText('Point de retrait fictif',{exact:false}).waitFor();
  assert.match(await client.locator('#client-orders').innerText(),/remis.*non paye/);
  assert.equal(redeemed,true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(externals,[]);
  console.log('PASS: mobile buyer QR rendered/decoded; maps link, admin without bypass, wrong shop denied, assigned shop success and replay refused, payment untouched.');
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
