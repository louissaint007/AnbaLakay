(()=>{
const {chromium,devices}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.TEST_BASE||'http://127.0.0.1:26844/';
const item={id:'test-mug',name:'Tasse pilote',category:'Impression',price_htg:1200,artwork:'mug',is_example:false,display_order:1,service_type:'impression',customization_type:'image',min_quantity:2};
const cup={...item,id:'test-cup',name:'Gobelet démo',artwork:'cup',is_example:true,min_quantity:1};
const sdk=`
const item=${JSON.stringify(item)},user={id:'test-customer',email:'fixture@example.invalid',user_metadata:{}};
const getUser=()=>sessionStorage.testCustomer?user:null;
const quotes=()=>JSON.parse(sessionStorage.testQuotes||'[]');
export function createClient(){return {auth:{onAuthStateChange(){},getUser:async()=>({data:{user:getUser()}}),getSession:async()=>({data:{session:getUser()?{user}:null}}),signInWithPassword:async()=>{sessionStorage.testCustomer='1';return {data:{user}}}},storage:{from:bucket=>({upload:async(path,blob)=>{if(bucket!=='anbalakay-quote-artwork'||blob.type!=='image/png'||!path.endsWith('.png'))throw Error('unexpected upload'); const bytes=new DataView(await blob.arrayBuffer());if(bytes.getUint32(16)!==2400||bytes.getUint32(20)!==1050)throw Error('unexpected file dimensions');sessionStorage.fixtureUpload=path;return {data:{path}};},remove:async()=>({data:[]})})},rpc:async(name,arg)=>{if(name!=='anbalakay_submit_artwork_quote_v2')return {data:[]};if(arg.p_path!==sessionStorage.fixtureUpload||arg.p_quantity!==2||arg.p_product!==item.id||arg.p_fulfilment!=='pickup')throw Error('invalid request');sessionStorage.testQuotes=JSON.stringify([{id:'fixture-quote',quantity:arg.p_quantity,zone:arg.p_zone,status:'recu',created_at:new Date().toISOString()}]);return {data:'fixture-quote'}},from(table){const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:null}),then(resolve){return Promise.resolve({data:table==='anbalakay_products'?[item]:table==='anbalakay_quotes'?quotes():[],error:null}).then(resolve)}};return q;}}}
`;
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});try{
for(const [name,opts] of [['desktop',{viewport:{width:1280,height:920}}],['mobile',devices['Pixel 5']]]){
const p=await b.newPage(opts),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',r=>{const req=r.request(),u=new URL(req.url());
if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:sdk});
if(u.hostname.endsWith('supabase.co')){const data=u.pathname.endsWith('anbalakay_products')?[item,cup]:u.pathname.endsWith('anbalakay_services')?[{slug:'impression',label:'Impression',active:true,sort_order:1}]:[];return r.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}})}
return req.url().startsWith(base)&&req.method()==='GET'?r.continue():r.abort();});
await p.goto(base+'#collections');await p.locator('[data-product="test-mug"]').waitFor();
const imgs=await p.evaluate(()=>['#cb2431','#216bb2'].map(color=>{const c=document.createElement('canvas');c.width=800;c.height=600;const d=c.getContext('2d');d.fillStyle=color;d.fillRect(0,0,800,600);return c.toDataURL().split(',')[1]}));
const upload=i=>p.locator('#designer-files').setInputFiles({name:'Photo-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(imgs[i],'base64')});
const zone=p.locator('.designer-print-zone'),img=zone.locator('img');
const size=()=>img.evaluate(e=>parseFloat(e.style.width));
await p.locator('[data-product="frame"]').click();
assert.equal(await p.locator('[data-collage-layout], .designer-zoom').count(),0);
assert.equal(await p.locator('#designer-files').getAttribute('multiple'),null);
await upload(0);await img.waitFor();
const changed=await size();
assert.ok(changed>100);
const m=await zone.boundingBox(),x=Math.floor(m.x+m.width/2),y=Math.floor(m.y+m.height/2);
if(name==='desktop'){await p.mouse.move(x,y);await p.mouse.wheel(0,-120);await p.waitForFunction(s=>parseFloat(document.querySelector('.designer-print-zone img').style.width)>s,changed);await p.mouse.wheel(0,120);await p.waitForFunction(s=>Math.abs(parseFloat(document.querySelector('.designer-print-zone img').style.width)-s)<1,changed);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+40,y-20,{steps:5});await p.mouse.up();assert.ok(await img.evaluate(e=>parseFloat(e.style.left)>55));}
else{
 const dev=await p.context().newCDPSession(p);
 const send=(type,touchPoints)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints});
 await send('touchStart',[{x:x-22,y,id:1}]);await send('touchStart',[{x:x+22,y,id:2},{x:x-22,y,id:1}]);await send('touchMove',[{x:x+46,y,id:2},{x:x-46,y,id:1}]);
 await p.waitForFunction(s=>parseFloat(document.querySelector('.designer-print-zone img').style.width)>s,changed);await send('touchEnd',[]);
}
await upload(1);await p.getByText('Photo-1.png').waitFor();assert.equal(await img.count(),1);
await p.locator('#designer-zone').selectOption({label:'Lalue'});
await p.locator('.designer-add').click();await p.locator('#cart-dialog[open]').waitFor();assert.equal(await p.locator('[data-quote-item]').count(),0);await p.locator('#continue').click();
await p.locator('[data-product="test-cup"]').click();await upload(0);await img.waitFor();await p.locator('[data-design-mode="product"]').click();await p.waitForFunction(()=>!document.querySelector('#designer-orbit').hidden);await p.locator('.designer-close').click();
await p.locator('[data-product="test-mug"]').click();await upload(1);await img.waitFor();
await p.locator('[data-design-mode="product"]').click();
assert.equal(await p.locator('.designer-plain-preview').evaluate(c=>{const d=c.getContext('2d').getImageData(223,200,1,1).data;return d[2]>d[0]+60}),true);
await p.locator('#designer-zone').selectOption({label:'Delmas - à vérifier'});
await p.locator('.designer-add').click();await p.locator('#cart-dialog[open]').waitFor();
assert.equal(await p.locator('.cart-item').count(),2);
await p.locator('[data-quote-item]').click();await p.waitForURL('**/connexion.html');
await p.locator('#password-email').fill('fixture@example.invalid');await p.locator('#password').fill('not-a-real-password');await p.locator('#password-form button').click();
await p.waitForURL('**/index.html');assert.equal(await p.evaluate(()=>sessionStorage.getItem('anbalakay-quote')),null);
assert.equal(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('anbalakay-selection')).length),2);
await p.getByRole('button',{name:'Retrouver mon panier'}).waitFor();
assert.equal(await p.locator('#cart-dialog').evaluate(d=>d.open),false);
await p.getByRole('button',{name:'Retrouver mon panier'}).click();await p.locator('[data-quote-item]').click();
await p.waitForURL('**/client.html');await p.waitForFunction(()=>document.querySelector('#products').value==='test-mug');
const form=p.locator('#quote-form');
assert.equal(await form.locator('[name=quantity]').inputValue(),'2');assert.match(await form.locator('[name=zone]').inputValue(),/Delmas/);
assert.match(await p.locator('#artwork-note').textContent(),/visuel sera joint/);
await form.locator('[name=customer_name]').fill('Client Fictif');await form.locator('[name=customer_phone]').fill('00000000');await form.locator('button').click();
await p.getByText('Votre demande a été envoyée.').waitFor();await p.locator('#quotes .row').waitFor();await p.reload();await p.locator('#quotes .row').waitFor();
assert.equal(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('anbalakay-selection')).length),1);
assert.deepEqual(errors,[]);
console.log(name+' PASS : PVC, zoom/déplacement, un seul visuel, aperçu tasse/gobelet, panier mixte, connexion et devis avec PNG, historique');
await p.close();
}
const normal=await b.newPage();await normal.route('**/*',r=>r.request().url().includes('supabase-js')?r.fulfill({contentType:'text/javascript',body:sdk}):r.request().url().startsWith(base)?r.continue():r.abort());
await normal.goto(base+'connexion.html');await normal.locator('#password-email').fill('fixture@example.invalid');await normal.locator('#password').fill('not-a-real-password');await normal.locator('#password-form button').click();await normal.waitForURL('**/index.html');assert.equal(await normal.locator('#cart-return-notice').isVisible(),false);console.log('PASS : connexion normale sans devis conserve l’accueil');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
})();
