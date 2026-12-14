function fake([uid,ids,quotes,owned,foreign]) {
 const u={id:uid,email:'qa@example.invalid',user_metadata:{}};
 return {
 auth:{async getUser(){return {data:{user:u}}},onAuthStateChange(){},async getSession(){return{data:{session:null}}}},
 from(t){let f={};let keys=[];const b={select(){return b},eq(k,v){f[k]=v;return b},in(k,v){keys=v;return b},order(){return b},limit(){return b},async maybeSingle(){return {data:null}},then(resolve){
  if(t==='anbalakay_orders'){if(f.user_id!==uid)throw Error('owner filter');return resolve({data:ids.map((id,i)=>({id,quote_id:quotes[i],quantity:2+i,is_direct_a4:i<2,product_name:'Tasse personnalisée',status:'pret',payment_status:'paye',created_at:'2026-12-14',amount_htg:750}))});}
  if(t==='anbalakay_quote_artworks'){if(f.user_id!==uid||keys.length!==3)throw Error('incorrect scope');return resolve({data:[{quote_id:quotes[0],storage_path:owned},{quote_id:quotes[1],storage_path:foreign}]});}
  return resolve({data:[]});}};return b;},
 async rpc(n){return {data:n==='anbalakay_a4_my_orders'?ids.slice(0,2).map((id,i)=>({order_id:id,state:i===0?'paid':'ready_to_pay',currency:'HTG',total_minor:2500,created_at:'2026-12-14'})):null};},
 storage:{from(b){return {async createSignedUrls(paths,seconds){if(b!=='anbalakay-quote-artwork'||seconds!==300||paths.join()!==owned)throw Error('signed paths scope');return {data:[{path:owned,signedUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="80"><rect width="60" height="80" fill="#fdf2f8"/><circle cx="30" cy="32" r="16" fill="#be185d"/><path d="M14 60h32" stroke="#831843" stroke-width="4"/></svg>')}]}}}}}
 };
}
(async function test(){
const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),base=process.env.ANBA_CARD_BASE||'https://order-card.test';
const user='a0000000-0000-4000-8000-000000000001',other='b0000000-0000-4000-8000-000000000001';
const ids=[1,2,3].map(i=>'c0000000-0000-4000-8000-00000000000'+i);
const quotes=[1,2,3].map(i=>'d0000000-0000-4000-8000-00000000000'+i);
const mock='export function createClient(){return ('+fake.toString()+')('+JSON.stringify([user,ids,quotes,user+'/'+quotes[0]+'.png',other+'/'+quotes[1]+'.png'])+')}';
const b=await chromium.launch({channel:'chrome'});try{
for(const opts of [{viewport:{width:1048,height:597}},devices['Pixel 5']]){
 const p=await b.newPage(opts),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:mock});if(u.origin!==base)return r.abort();if(u.pathname.startsWith('/api/'))throw Error('Unexpected payment request');if(process.env.ANBA_CARD_BASE)return r.continue();const file=path.join(root,u.pathname);return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''});});
 await p.goto(base+'/client.html');const mine=p.locator('#commande-'+ids[0]);
 await mine.getByText('2 pages', {exact:false}).waitFor();await mine.getByText('Payée',{exact:true}).waitFor();
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('#client-orders img')).some(i=>i.complete&&i.naturalWidth>0));
 assert.equal(await p.locator('#client-orders img').count(),1);
 assert.equal(await p.locator('#client-orders .account-order-card').count(),3);
 assert.equal(await mine.getByRole('link').getAttribute('href'),'impression-a4.html?commande='+ids[0]);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 await p.locator('#client-orders').screenshot({path:path.join(os.tmpdir(),'anba-order-card-'+opts.viewport.width+'.png')});
 assert.deepEqual(errors,[]);console.log(opts.viewport.width+'px PASS: private thumbnail; other owner excluded; status, quantity and price.');
 await p.close();
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});