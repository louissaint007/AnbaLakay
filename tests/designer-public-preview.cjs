const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),production='https://anbalakay.fixture.test',local='http://localhost:26085';
const liveId='88888888-1111-4444-8888-888888888888';
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});try{
for(const cfg of [{viewport:{width:1280,height:920}},devices['Pixel 5']]){
 const p=await b.newPage(cfg);const errors=[];p.on('pageerror',e=>errors.push(e.message));let genuine=false;
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:"export const createClient=()=>({auth:{onAuthStateChange(){}},rpc:async()=>({data:{enabled:false}})})"});
  if(genuine&&u.hostname.endsWith('.supabase.co'))return r.fulfill({json:u.pathname.endsWith('anbalakay_products')?[{id:liveId,name:'Gobelet disponible',artwork:'cup',is_example:false,service_type:'impression',customization_type:'image',price_htg:750,min_quantity:1}]:[],headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});
  if(![production,local].includes(u.origin))return r.abort();
  const target=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(target)?r.fulfill({path:target}):r.fulfill({status:404,body:''});
 });
 const open=id=>p.locator('[data-product="'+id+'"]').click();
 await p.goto(production+'/#collections');
 const pic=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=40;c.height=55;c.getContext('2d').fillRect(0,0,40,55);return c.toDataURL().split(',')[1]});
 for(const sample of ['cup','mug','frame']){
  await open(sample);await p.locator('#designer-dialog[open]').waitFor();await p.getByText('Aperçu seulement. Ce modèle ne peut pas être commandé pour le moment.').waitFor();
  assert.equal(await p.locator('.designer-add').isVisible(),false);assert.equal(await p.locator('.designer-order-fields').isVisible(),false);
  await p.locator('#designer-files').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from(pic,'base64')});await p.locator('.designer-print-zone img').first().waitFor({state:'attached'});
  if(sample==='cup')await p.screenshot({path:'visual/'+cfg.viewport.width+'-studio-exemple-public.png'});
  await p.locator('.designer-add').evaluate(e=>e.dispatchEvent(new MouseEvent('click',{bubbles:true})));assert.equal(await p.locator('#count').textContent(),'0');
  await p.locator('.designer-close').click();
 }
 genuine=true;await p.reload();await open(liveId);assert.equal(await p.locator('.designer-order-fields').isVisible(),true);await p.locator('.designer-add').click();await p.locator('#cart-dialog[open]').waitFor();assert.match(await p.locator('#cart-content').textContent(),/Gobelet disponible/);
 genuine=false;await p.goto(local+'/#collections');await open('cup');assert.equal(await p.locator('.designer-add').isVisible(),true);await p.locator('.designer-add').click();await p.locator('#cart-dialog[open]').waitFor();assert.equal(await p.locator('#count').textContent(),'1');assert.deepEqual(errors,[]);
 console.log(cfg.viewport.width+' px: 3 example editors preview-only on public host, upload intact, event injection no add, genuine and loopback sandbox add intact');await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});