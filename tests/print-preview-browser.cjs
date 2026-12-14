const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const base='https://anbalakay-previews.test',root=path.resolve(__dirname,'..');
const account='a0000000-0000-4000-8000-000000000001', product='f0000000-0000-4000-8000-000000000004', order='f0000000-0000-4000-8000-000000000005';
const out=path.join(os.tmpdir(),'Anba-mon-espace-preview-evidence'); fs.mkdirSync(out,{recursive:true});
const mock=`
const id='${account}',product='${product}',order='${order}';
const u={id,email:'client@example.invalid',user_metadata:{}};
const all=()=>JSON.parse(localStorage.getItem('qa-apercus')||'[]');
const put=a=>localStorage.setItem('qa-apercus',JSON.stringify(a));
const a4={order_id:order,quantity:1,state:'ready_to_pay',currency:'HTG',total_minor:2500,created_at:'2026-12-14T18:00:00Z'};
let n=0;
export function createClient(){return {
 auth:{getUser:async()=>({data:{user:u}}),onAuthStateChange(fn){fn('INITIAL_SESSION',{user:u})},getSession:async()=>({data:{session:null}})},
 from(t){let filters=[],del=false;const b={select(){return b},eq(k,v){filters.push([k,v]);return b},order(){return b},limit(){return b},delete(){del=true;return b},maybeSingle:async()=>({data:t==='anbalakay_print_previews'?all().find(row=>filters.every(([k,v])=>row[k]===v))||null:null}),then(f){const selected=t==='anbalakay_print_previews'?all().filter(r=>filters.every(([k,v])=>r[k]===v)):t==='anbalakay_products'?[{id:product,name:'Gobelet disponible',min_quantity:1}]:[]; if(del)put(all().filter(r=>!selected.includes(r) && !selected.some(q=>q.id===r.id)));return Promise.resolve({data:selected}).then(f)}};return b;},
 async rpc(name,p){
  if(name==='anbalakay_begin_print_preview'){const draft=crypto.randomUUID();put([...all(),{id:draft,user_id:id,kind:p.p_kind,name:p.p_name,product_id:p.p_product_id,settings:p.p_settings,ready:false,created_at:new Date().toISOString()}]);return {data:draft}}
  if(name==='anbalakay_finish_print_preview'){put(all().map(x=>x.id===p.p_id?{...x,ready:true}:x));return {data:true}}
  if(name==='anbalakay_a4_my_orders')return {data:[a4]};
  if(name==='anbalakay_a4_order_status')return {data:p.p_order_id===order?a4:null};
  if(name==='anbalakay_a4_checkout_info')return {data:{enabled:false}};
  throw Error('Unexpected RPC '+name);
 },
 storage:{from(bucket){if(bucket!=='anbalakay-print-previews')throw Error('Unexpected bucket');
  const dataURL=blob=>new Promise((res,rej)=>{let f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(blob);});
  const key=p=>'qa-storage/'+p;
  return {
   async upload(p,b){localStorage.setItem(key(p),await dataURL(b));return {data:{path:p}}},
   async createSignedUrls(paths){return {data:paths.map(path=>({path,signedUrl:localStorage.getItem(key(path))}))}},
   async download(p){return {data:await (await fetch(localStorage.getItem(key(p)))).blob()}},
   async remove(paths){paths.forEach(p=>localStorage.removeItem(key(p)));return {data:[]}}
  }}}
}};
`;
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});try{
 for(const cfg of [{viewport:{width:1280,height:840}},devices['Pixel 5']]){
 const p=await b.newPage(cfg),errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:mock});
  if(u.hostname.endsWith('.supabase.co'))return r.fulfill({json:u.pathname.endsWith('anbalakay_products')?[{id:product,name:'Gobelet disponible',artwork:'cup',is_example:false,service_type:'impression',customization_type:'image',price_htg:750,min_quantity:1}]:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
  if(u.origin!==base)return u.protocol==='data:'?r.continue():r.abort();
  if(u.pathname.startsWith('/api/')){writes.push(r.request().method());return r.fulfill({json:{enabled:false}})}
  const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''});
 });
 await p.goto(base+'/#collections');
 const pic=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=40;c.height=55;c.getContext('2d').fillRect(0,0,40,55);return c.toDataURL().split(',')[1]});
 await p.locator('[data-product="'+product+'"]').click();
 await p.locator('#designer-files').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from(pic,'base64')});
 await p.locator('.designer-print-zone img').first().waitFor({state:'attached'});
 await p.locator('#designer-variant').selectOption('25');
 await p.locator('.designer-print-zone').press('ArrowRight');
 await p.getByRole('button',{name:'Enregistrer mon aperçu'}).click();
 await p.getByRole('link',{name:'Voir mes aperçus dans Mon espace'}).click();
 await p.locator('#print-previews-list').getByText('Gobelet disponible',{exact:true}).waitFor();
 await p.reload();await p.locator('#print-previews-list').getByText('Gobelet disponible',{exact:true}).waitFor();
 assert.ok(await p.locator('#print-previews-list img').count());
 assert.ok(await p.locator('#client-orders').getByText('Impression A4',{exact:false}).count());
 assert.equal(await p.locator('#client-orders').getByRole('link',{name:'Suivre cette impression'}).getAttribute('href'),'impression-a4.html?commande='+order);
 assert.equal(await p.locator('footer').getByRole('link',{name:/réclamations/i}).count(),1);
 await p.screenshot({path:path.join(out,'mon-espace-'+cfg.viewport.width+'.png'),timeout:12000});
 await p.locator('#client-orders').getByRole('link',{name:'Suivre cette impression'}).click();
 await p.locator('#a4-order-total').getByText('25 HTG').waitFor();
 await p.goBack();
 await p.locator('#print-previews-list').getByText('Gobelet disponible',{exact:true}).waitFor();
 await p.getByRole('link',{name:'Reprendre l’aperçu'}).click();
 await p.locator('#designer-dialog[open] .designer-print-zone img').waitFor({state:'attached'});
 assert.equal(await p.locator('#designer-variant').inputValue(),'25');
 assert.equal(await p.locator('.designer-print-zone img').first().evaluate(i=>i.style.left),'51%');
 await p.locator('.designer-add').click();await p.locator('#cart-dialog[open]').waitFor();
 assert.match(await p.locator('#cart-dialog').textContent(),/Gobelet disponible/);assert.ok(await p.locator('#cart-dialog').getByText('Fichier ajouté',{exact:false}).count());
 await p.goto(base+'/profil.html');await p.waitForURL('**/client.html');
 await p.getByRole('button',{name:/Supprimer l’aperçu/}).click();
 await p.getByRole('button',{name:'Oui, supprimer'}).click();
 await p.getByText('Aucun aperçu enregistré.').waitFor();
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(x=>x.startsWith('qa-storage')).length),0);
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 console.log(cfg.viewport.width+'px PASS: save, account history/A4, footer, reload, resume image and transform, cart, old profile route, delete.');
 await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
