const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.ANBA_TEST_PLAYWRIGHT||'playwright-core');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
 const file=path.join(root,new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.png':'image/png','.js':'text/javascript','.mjs':'text/javascript'})[path.extname(file)]||'text/plain');if(/\.(js|mjs)$/.test(file))res.end(fs.readFileSync(file,'utf8').replaceAll('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm','/__test_supabase.mjs'));else fs.createReadStream(file).pipe(res);
});
const order='00000000-0000-4000-8000-000000000001', user='00000000-0000-4000-8000-000000000002';
const code='AA0123BC';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox']});
 for(const width of [320,390,1280]){
  const seller=await browser.newPage({viewport:{width,height:900}}),buyer=await browser.newPage({viewport:{width,height:900}});
  let accepted=false,point=false,ready=false,arrived=false,handed=false,received=false,servedFile=0;
  const errors=[];
  for(const [page,role] of [[seller,'seller'],[buyer,'buyer']]){
   page.on('pageerror',e=>errors.push(e.message));
   await page.exposeFunction('mockAnba',async(n,args)=>{
    if(n==='anbalakay_a4_seller_orders')return {data:[
     {order_id:order,quantity:2,partner_name:'Atelier de test',state:accepted?'paid':'paid_awaiting_partner',instructions:'Imprimer sans rognage',total_minor:5000,currency:'HTG',storage_path:'private/fixture.png'},
     {order_id:'00000000-0000-4000-8000-000000000003',quantity:1,state:'unavailable',total_minor:2500,currency:'HTG',storage_path:'private/missing.png'}
    ]};
    if(n==='anbalakay_a4_decide'){assert.equal(role,'seller');assert.equal(args.p_order_id,order);assert.equal(args.p_accept,true);accepted=true;return {data:{order_id:order,state:'paid'}};}
    if(n!=='anba_pickup_run')return {data:[]};
    const p=args.p_payload;
    switch(args.p_action){
    case 'list':return {data:{orders:(role==='seller'?accepted:ready)?[{order_id:order,quantity:2,product_name:'Impression A4',partner_id:'shop',ready_at:ready?'2026-12-17':null,arrived_at:arrived?'2026-12-17':null,seller_at:handed?'2026-12-17':null,buyer_at:received?'2026-12-17':null,confirmed:handed&&received,address:ready?'Lalue, test':null,latitude:ready?18.53:null,longitude:ready?-72.28:null}]:[],shops:[{shop:'shop',name:'Atelier de test'}],points:point?[{id:'pt',shop:'shop',label:'Comptoir de test',code}]:[]}};
    case 'register_point':assert.equal(role,'seller');assert.equal(p.address,'Lalue, test');point=true;break;
    case 'ready':assert.equal(role,'seller');assert.ok(accepted&&point);ready=true;break;
    case 'arrive':assert.equal(role,'buyer');assert.equal(p.code,code);assert.ok(ready);arrived=true;break;
    case 'handoff':assert.equal(role,'seller');assert.ok(arrived);handed=true;break;
    case 'received':assert.equal(role,'buyer');assert.ok(handed);received=true;break;
    }
    return {data:{ok:true}};
   });
   await page.exposeFunction('mockDownload',()=>{servedFile++;return true;});
   await page.route('**/__test_supabase.mjs',r=>r.fulfill({contentType:'text/javascript',body:`
    const table=name=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:{partner_id:'shop'}}),then:(a,b)=>Promise.resolve({data:[]}).then(a,b)};return q};
    export const createClient=()=>({auth:{getUser:async()=>({data:{user:{id:'${user}',email:'demo@example.invalid'}}})},from:table,rpc:window.mockAnba,storage:{from:name=>({
     download:async p=>{if(p!=='private/fixture.png')return {error:{message:'not found'}};await window.mockDownload();return {data:new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAGAAAACACAIAAAB7vvvtAAACUElEQVR42u3cP2oCURDHcR28gIXgNRSE3CCkSBlyhtSpAiFFSGsdyA1Sp5DcQMgBcogUOYIpBBH8i3kz7zfP75S66u7H39sdZ8HuYrHoULvLIAAIIIAAAgigVqu39dH+5CbF3g9H47Jv+P320E6Cius0tcRidLIChemkBIrUyQcUrJMMKF4nE1AVnTRAtXRyAFXUSQBUV0cdqLqONJCCji6QiI4okI6OIpCUjhyQmk5n18BMROfl6Xpzs8fnj3MEWtfZ6rL5bIyU5dI5mK8GE7TSOeGAly9xjZLl1YmJkmXX8Tay6jriZdV1Sn35TiGyNnT8jIyVJQSUTicUaFOnPxkU/5Tiq6zaVWypM53NSdCW+KxnR9zI6uroG1mkTn8y2HXekTWySJ39G09nc0EmE9GRjZJJ6fzfqPjow9R01HJkgjpSRqapc5qRx2jRPHT2XM79jJwGr+ahU3YX6641E9c50shvbm/6OgeNXO9q9FLorBvdX13E0BRIUKTOZpRi7qz2cumsjH6/fqRP0hV1gj/XTtYp2OwoG9nJOgq/AwJ2w/LqxBhZap0AI8uu421kDei4GlkbOsWnCMcCDUfj6pfzulGygzqdhFVwt609nbJG1qROQaMu/0DlOO4AiAIIIIAAAggggAA62zpwX+z1/bOlo727vSRBLDGApIpxBwkCCCCAaBSlej8SBBBANIokCCCAKIDOoVH0bjJJEEAA0SiSIIAAAohGUbxR9J4ckiCAAKJRJEEAAQQQBRBAAAEEEEAAAUQBBBBAAAEEEEBN1x9cv5vlmyepdgAAAABJRU5ErkJggg=='),x=>x.charCodeAt(0))],{type:'image/png'})}},
     createSignedUrl:async()=>({data:{signedUrl:'https://storage.example.invalid/fixture.png'}})
    })}});`}));
   await page.route('https://storage.example.invalid/**',r=>r.fulfill({headers:{'content-disposition':'attachment; filename="fixture.png"'},body:'SYNTHETIC'}));
  }
  await seller.goto(origin+'/partner.html#commandes-entreprise');
  const first=seller.locator('[data-order-id="'+order+'"]');
  const preview=first.getByAltText('Aperçu du fichier à imprimer');
  await first.scrollIntoViewIfNeeded({timeout:8000}).catch(async e=>{console.log(errors,await seller.locator('body').innerText());throw e});
  await preview.waitFor();
  await seller.waitForFunction(()=>document.querySelector('.seller-print img')?.naturalWidth===96);
  assert.match(await preview.getAttribute('src'),/^blob:/);
  assert.ok(servedFile>0);
  const download=seller.waitForEvent('download');
  await first.getByRole('button',{name:'Télécharger le fichier'}).click();
  assert.equal((await download).suggestedFilename(),'impression-a4.png');
  await first.getByText('Imprimer sans rognage').waitFor();
  const fallback=seller.getByText('Aperçu indisponible').first();
  await seller.locator('.seller-print-order').last().scrollIntoViewIfNeeded();
  await fallback.waitFor();
  assert.equal(await first.getByRole('textbox',{name:'Motif du refus'}).isVisible(),false);
  await first.getByText('Refuser la commande',{exact:true}).first().click();
  assert.equal(await first.getByRole('textbox',{name:'Motif du refus'}).isVisible(),true);
  assert.equal(await seller.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await first.getByRole('button',{name:'Accepter la commande'}).click();
  await first.getByRole('link',{name:'Gérer le retrait'}).click();
  await seller.getByLabel('Nom du point').fill('Comptoir de test');
  await seller.getByLabel('Adresse ou repère').fill('Lalue, test');
  await seller.getByRole('button',{name:'Créer le point de retrait'}).click();
  await seller.getByAltText('QR code du point de retrait').waitFor();
  const qrRoute=await seller.getByRole('link',{name:'Ouvrir le lien de retrait'}).getAttribute('href');
  assert.equal(new URL(qrRoute).searchParams.get('point'),code);
  await seller.getByRole('button',{name:'Marquer prête pour le retrait'}).click();
  await buyer.goto(qrRoute);
  await buyer.getByRole('link',{name:'Voir le point sur la carte'}).waitFor();
  await buyer.getByRole('button',{name:'Signaler mon arrivée'}).click();
  await seller.reload();
  await seller.getByRole('button',{name:'J’ai remis la commande'}).click();
  await seller.getByText('Remise par le vendeur, en attente de confirmation',{exact:true}).waitFor();
  assert.equal(received,false);
  await buyer.reload();
  await buyer.getByRole('button',{name:'J’ai reçu ma commande'}).click();
  await buyer.getByText('Retrait confirmé',{exact:true}).waitFor();
  assert.equal(await buyer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  if(width!==320&&process.env.ANBA_TEST_SCREENSHOTS){await seller.goto(origin+'/partner.html#commandes-entreprise');await seller.getByAltText('Aperçu du fichier à imprimer').first().scrollIntoViewIfNeeded();await seller.screenshot({path:process.env.ANBA_TEST_SCREENSHOTS+'/vendeur-'+width+'.png'});}
  console.log('PASS '+width+' px : visuel privé, consignes, alternative, QR, carte et double confirmation (simulation).');
  await seller.close();await buyer.close();
 }
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
