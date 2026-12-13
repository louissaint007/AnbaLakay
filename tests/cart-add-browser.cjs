(()=>{
const {chromium,devices}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.TEST_BASE||'http://127.0.0.1:26845/';
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
for(const config of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
const p=await b.newPage(config),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(base).origin&&r.request().method()==='GET')return r.continue();return r.abort()});
await p.goto(base+'#collections');
for(const [card,form,btn] of [['Gobelet','#designer-dialog','.designer-add'],['T-shirt','#product-dialog','button[type=submit]'],['Tasse','#designer-dialog','.designer-add'],['Tableau PVC','#designer-dialog','.designer-add']]){
 const a=p.locator('.product').filter({hasText:card}).first();await a.locator('button').click();
 await p.locator(form+' '+btn).click();await p.locator('#cart-dialog[open]').waitFor();
 const row=p.locator('.cart-item').filter({hasText:card});assert.match(await row.textContent(),/Zone à préciser/);assert.equal(await row.count(),1);
 await p.locator('#continue').click();
}
assert.equal(await p.locator('#count').textContent(),'4');await p.reload();
await p.locator('#open-cart').click();assert.equal(await p.locator('.cart-item').count(),4);
assert.equal(await p.locator('[data-quote-item]').count(),0);
await p.locator('.cart-item').filter({hasText:'Gobelet'}).getByRole('button',{name:'Retirer'}).click();assert.equal(await p.locator('#count').textContent(),'3');
await p.locator('#continue').click();
await p.locator('.product').filter({hasText:'Gobelet'}).first().locator('button').click();
await p.locator('#designer-quantity').fill('0');await p.locator('.designer-add').click();
assert.match(await p.locator('#designer-message').textContent(),/Indiquez une quantité/);assert.equal(await p.locator('#count').textContent(),'3');
assert.deepEqual(errors,[]);console.log(config.viewport.width+' px : 4 articles ajoutés sans image ni zone ; panier persistant, retrait et quantité vérifiés.');
await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
})();
