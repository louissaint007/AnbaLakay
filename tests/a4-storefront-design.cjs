const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const base='https://boutique-anbalakay.test',root=path.resolve(__dirname,'..'),shots=process.env.ANBA_STYLE_SHOTS||path.join(require('os').tmpdir(),'AnbaLakay-design-shots');
fs.mkdirSync(shots,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 for(const cfg of [{viewport:{width:1440,height:970}},devices['Pixel 5']]){
  const p=await b.newPage(cfg),w=cfg.viewport.width;const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:`export const createClient=()=>({auth:{getUser:async()=>({data:{user:null}}),onAuthStateChange(){}},rpc:async()=>({data:{enabled:false}}),from(){const b={select:()=>b,eq:()=>b,order:()=>b,maybeSingle:async()=>({data:null}),then:b=>Promise.resolve({data:[]}).then(b)};return b}})`});
   if(u.hostname.endsWith('.supabase.co'))return r.fulfill({json:u.pathname.endsWith('anbalakay_products')?[{id:'test-shirt',name:'T-shirt personnalisé',artwork:'shirt',category:'À porter',price_htg:1050,badge:'EXEMPLE',is_example:false,partner_id:'shop-qa',service_type:'impression',customization_type:'text',min_quantity:1},{id:'qa-model',name:'Casquette exemple',artwork:'cap',category:'À porter',price_htg:850,is_example:true,service_type:'impression',customization_type:'text',min_quantity:1}]:u.pathname.endsWith('anbalakay_pickup_places')?[{partner_id:'shop-qa',name:'Imprimerie Démo',zone:'Lalue',address:'22 rue Démo',latitude:null,longitude:null}]:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
   if(u.hostname==='fonts.googleapis.com')return r.fulfill({contentType:'text/css',body:''});
   if(u.origin!==base)return r.abort();
   const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''});
  });
  const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  const screen=(name)=>p.screenshot({path:path.join(shots,name+'-'+w+'.png'),animations:'disabled'});
  await p.goto(base+'/#collections');await p.getByRole('link',{name:'Explorer les impressions'}).waitFor({state:'attached'});assert(await fits());
  assert.match(await p.locator('.hero-art').evaluate(x=>getComputedStyle(x).backgroundImage),/hero-studio/);
  await p.screenshot({path:path.join(shots,'storefront-'+w+'.png'),animations:'disabled'});
  if(w<700){await p.locator('.shop-mobile summary').click();await p.locator('.shop-mobile-panel').getByText('Mon espace').waitFor();await p.locator('.shop-mobile summary').click();}
  await p.locator('#products').getByText('T-shirt personnalisé').waitFor();
  await p.locator('#catalog-ideas').getByRole('button',{name:/Découvrir Casquette exemple/}).click();
  await p.getByText('Modèle d’inspiration',{exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Ajouter au panier'}).count(),0);
  await screen('example');
  await p.locator('#product-dialog').getByRole('button',{name:'Retour au catalogue'}).click();
  assert.equal(await p.locator('#count').textContent(),'0');
  await p.getByRole('button',{name:/Découvrir T-shirt/}).click();await p.locator('#product-dialog').getByRole('heading',{name:'T-shirt personnalisé'}).waitFor();await p.getByText(/22 rue Démo/).waitFor();assert.equal(await p.getByRole('link',{name:'Voir sur la carte'}).count(),0);
  assert.equal(await p.locator('[data-delivery-zone]').isVisible(),false);await p.getByLabel('Comment le récupérer ?').selectOption('delivery');assert.equal(await p.locator('[data-delivery-zone]').isVisible(),true);await p.getByLabel('Comment le récupérer ?').selectOption('pickup');
  await screen('product');
  await p.getByLabel('Quantité',{exact:true}).fill('3');await p.getByRole('button',{name:'Ajouter au panier'}).click();await p.getByRole('heading',{name:'Votre panier'}).waitFor();assert(await fits());
  assert.equal(await p.locator('#count').textContent(),'1');assert.equal(await p.locator('#show-cart-payment').count(),0);assert.equal(await p.locator('.cart-thumb svg').count(),1);await screen('cart');
  await p.getByRole('button',{name:/Retirer T-shirt/}).click();await p.getByText('Votre panier est vide.').waitFor();assert.equal(await p.locator('#count').textContent(),'0');
  await p.keyboard.press('Escape');assert.equal(await p.locator('#cart-dialog').isVisible(),false);
  await p.goto(base+'/legal.html');await p.getByRole('navigation',{name:'Sommaire'}).getByRole('link',{name:'Confidentialité'}).click();await p.waitForURL(/#confidentialite$/);assert(await fits());await screen('mentions');
  await p.goto(base+'/commande-test.html');await p.waitForURL(/index\.html#collections/);assert(await fits());assert.deepEqual(errors,[]);
  console.log(w+'px: original hero asset, catalogue, responsive navigation, fiche produit, quantity, cart thumbnail/remove, policy anchors and legacy return.');
  await p.close();
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
