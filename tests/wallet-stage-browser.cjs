(()=>{
const assert=require('node:assert/strict'),{chromium,devices}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const origin='http://anbalakay.test',root=path.resolve(__dirname,'..'),uid='aaaaaaaa-1111-4111-8111-111111111111',oid='bbbbbbbb-1111-4111-8111-111111111111';
const item={id:oid,user_id:uid,product_name:'Tasse atelier',quantity:2,status:'a_confirmer',payment_status:'non_paye',amount_htg:'725.00',created_at:'2026-12-12',anbalakay_quotes:{fulfilment:'pickup',quoted_product_price:725}};
const sdk="export function createClient(){const data=()=>JSON.parse(sessionStorage.fixturePayment||'false')?[{..."+JSON.stringify(item)+",payment_status:'paye'}]:["+JSON.stringify(item)+"];return {auth:{getUser:async()=>({data:{user:{id:'"+uid+"',user_metadata:{}}}}),getSession:async()=>({data:{session:{access_token:'fixture'}}})},from(n){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},then(y){return Promise.resolve({data:n==='anbalakay_orders'?data():[],error:null}).then(y)}};return q}}}";
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
for(const device of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
 const ctx=await b.newContext(device);let enabled=false,calls=[],completed=false;
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url()),m=r.request().method();
  if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:sdk});
  if(u.hostname==='tranzak.co')return r.fulfill({contentType:'text/html',body:'<h1>Prestataire de test '+u.pathname.split('/').at(-1)+'</h1>'});
  if(u.origin!==origin)return r.abort();
  if(u.pathname==='/api/wallet-stage-checkout'){
   if(m==='GET')return r.fulfill({json:{enabled}});
   const data=r.request().postDataJSON();calls.push(data);assert.equal(data.order_id,oid);
   return r.fulfill({json:data.operation==='status'||data.operation==='verify'?{status:completed?'completed':'pending'}:{status:'pending',method:data.method,payment_url:'https://tranzak.co/commerce/pay/'+data.method}});
  }
  const file=path.join(root,u.pathname);if(!fs.existsSync(file))return r.fulfill({status:404,body:''});
  return r.fulfill({path:file});
 });
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/client.html');const mc=p.getByRole('button',{name:'MonCash',exact:true}),nc=p.getByRole('button',{name:'NatCash',exact:true});
 await p.getByText('Tasse atelier',{exact:false}).waitFor();assert.equal(await mc.count(),0);assert.equal(await nc.count(),0);assert.equal(calls.length,0);
 
 enabled=true;await p.reload();await mc.click();await p.waitForURL('https://tranzak.co/**/moncash');
 await p.goto(origin+'/client.html');await nc.click();await p.waitForURL('https://tranzak.co/**/natcash');
 await p.goto(origin+'/client.html?transaction_id=unverified');await p.getByText('Paiement en attente de confirmation du prestataire.').waitFor();assert.match(await p.locator('#client-orders').textContent(),/non paye/);
 completed=true;await p.getByRole('button',{name:'Vérifier le paiement'}).click();await p.getByText('Paiement de test confirmé par Tranzak. Aucun paiement réel.').waitFor();assert.match(await p.locator('#client-orders').textContent(),/non paye/);assert.equal(await p.locator('.order-wallet input').count(),0);
 assert.deepEqual(calls.map(c=>[c.operation,c.method]),[['start','moncash'],['start','natcash'],['status','status'],['verify','verify']]);assert.deepEqual(errors,[]);
 console.log(device.viewport.width+' px : boutons inactifs sans clé, pages hébergées MonCash/NatCash et retour vérifié (prestataire simulé).');await ctx.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
})();
