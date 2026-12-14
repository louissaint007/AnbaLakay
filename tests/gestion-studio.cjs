const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http'), os=require('node:os');
const {chromium}=require('playwright');
const files=new Set(['gestion.html','gestion.js','gestion-studio.js','gestion-studio.css','dashboard.css','console-workspace.css','service-form.js','account-menu.js','vitrine.mjs','commandes-directes-dashboard.mjs','supabase-config.js']);
const mocked=`
export function createClient(){return {
 auth:{getUser:async()=>({data:{user:{id:'qa',email:'qa@example.invalid'}}})},
 from(table){return {select(){return this},eq(k,v){this.key=k;this.val=v;return this},order(){return this},limit(){return this},
 insert(v){window.writes.push({table,v});return this},update(v){window.writes.push({table,v});return this},upsert(v){window.writes.push({table,v});return this},single:async()=>({data:{id:'new-company'}}),
 async maybeSingle(){return {data:table==='anbalakay_vitrine'?{id:1}:table==='anbalakay_pickup_places'?{address:'Rue du test',latitude:18.53,longitude:-72.34}:table==='anbalakay_partners'?{id:'shop',name:'Imprimerie Démo',zone:'Delmas'}:{user_id:'qa'}}},
 then(resolve){return Promise.resolve({data:table==='anbalakay_partners'?[{id:'shop',name:'Imprimerie Démo',zone:'Delmas',active:true}]:[]}).then(resolve);}}}, async rpc(n){return {data:n==='anbalakay_a4_seller_orders'?[{order_id:'A4-QA-01',quantity:12,total_minor:75000,currency:'HTG',state:'awaiting_partner',instructions:'Impression recto, noir et blanc.',partner_name:'Imprimerie Démo'}]:[]}}}
}`;
const server=http.createServer((req,res)=>{
 const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
 if(!files.has(f)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',(f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'text/javascript')+'; charset=utf-8');
 if(f==='supabase-config.js')return res.end('const SUPABASE_URL="https://example.invalid",SUPABASE_PUBLISHABLE_KEY="fake";');
 res.end(fs.readFileSync(f));
});
const base=process.env.ANBA_QA_URL;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 const out=path.join(os.tmpdir(),'Anba-gestion-studio-evidence');fs.mkdirSync(out,{recursive:true});
 try {browser=await chromium.launch({channel:'msedge'});
 for(const width of [320,393,1366]) {
  const ctx=await browser.newContext({viewport:{width,height:width===1366?768:844},geolocation:{latitude:18.544,longitude:-72.329},permissions:['geolocation']});
  await ctx.addInitScript(()=>{window.writes=[]});
  await ctx.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:mocked}));
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto((base||'http://127.0.0.1:'+server.address().port)+'/gestion.html#commandes-recues',{waitUntil:'load'});
  await page.getByText('A4-QA-01',{exact:false}).waitFor();
  assert.equal(await page.locator('#product-form').isVisible(),false);
  assert.equal(await page.locator('#partner-form').isVisible(),false);
  assert.equal(await page.evaluate(()=>window.scrollY),0);
  assert.equal(await page.locator('.studio-intro:visible').evaluate(el=>getComputedStyle(el).backgroundImage.includes('radial-gradient')),true);
  await page.screenshot({path:path.join(out,'commandes-'+width+'.png')});
  const nav=page.getByRole('navigation');
  await nav.getByRole('link',{name:'Catalogue'}).click();
  await page.getByText('Ajouter un produit',{exact:true}).click();
  await page.locator('#product-form').waitFor();
  assert.equal(await page.locator('#admin-direct-orders').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
  await page.screenshot({path:path.join(out,'catalogue-'+width+'.png')});
  await page.getByText('Modifier la vitrine',{exact:true}).click();
  await page.getByRole('button',{name:'Enregistrer la bannière'}).waitFor();
  await nav.getByRole('link',{name:'Entreprises'}).click();
  await page.getByText('Ajouter une entreprise',{exact:true}).click();
  const form=page.locator('#partner-form');
  await form.waitFor();
  assert.equal(await page.locator('input[name=latitude]:visible,input[name=longitude]:visible').count(),0);
  assert.equal(await form.locator('input[name=address]').getAttribute('required'),'');
  await form.getByRole('button',{name:'Utiliser ma position actuelle'}).click();
  await form.getByText('Position actuelle ajoutée.',{exact:false}).waitFor();
  assert.equal(await form.locator('input[name=latitude]').inputValue(),'18.544000');
  await form.getByRole('button',{name:'Utiliser seulement l’adresse'}).click();
  assert.equal(await form.locator('input[name=latitude]').inputValue(),'');
  await form.locator('[name=name]').fill('Atelier QA');
  await form.locator('[name=zone]').fill('Delmas');
  await form.locator('[name=address]').fill('22, rue Démo, porte bleue');
  await form.getByRole('button',{name:'Ajouter l’entreprise'}).click();
  await page.getByText('Entreprise et informations enregistrées.').waitFor();
  assert.ok((await page.evaluate(()=>window.writes)).some(x=>x.table==='anbalakay_pickup_places' && x.v.address==='22, rue Démo, porte bleue' && x.v.latitude===null && x.v.longitude===null && x.v.visible));
  await page.screenshot({path:path.join(out,'entreprises-'+width+'.png')});
  await page.locator('#partner-list').getByRole('button',{name:'Modifier'}).click();
  await page.getByText('Position GPS enregistrée.').waitFor();
  assert.equal(await page.locator('#edit-partner [name=latitude]').inputValue(),'18.53');
  assert.equal(await page.getByRole('dialog').locator('input[name=latitude]:visible').count(),0);
  await page.keyboard.press('Escape');
  await nav.getByRole('link',{name:'Livraison',exact:true}).click();
  assert.equal(await page.locator('#delivery-rate-form').isVisible(),true);
  await page.goBack();
  assert.equal(await page.locator('[data-studio-nav="entreprises"]').getAttribute('aria-current'),'page');
  await page.evaluate(()=>Object.defineProperty(navigator.geolocation,'getCurrentPosition',{configurable:true,value:(_ok,fail)=>fail({code:1})}));
  await form.getByRole('button',{name:'Utiliser ma position actuelle'}).click();
  await form.getByText('Position indisponible.',{exact:false}).waitFor();
  assert.equal(await form.locator('[name=address]').evaluate(e=>document.activeElement===e),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'route exacte; catalogue; adresse enregistrée; GPS accepté/refusé; édition; retour navigateur');
  await ctx.close();
 }
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
