const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const id='88888888-1111-4444-8888-888888888888',other='88888888-1111-4444-8888-888888888889',host=process.env.ANBA_CARD_BASE||'https://anbalakay.fixture.test';
const owner='owner-fixture', row={order_id:id,quantity:1,currency:'HTG',state:'ready_to_pay',total_minor:2500,wallet_enabled:true};
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{for(const cfg of [{viewport:{width:1280,height:920}},devices['Pixel 5']]){
 const p=await browser.newPage(cfg),seen=[];let response='processing';
 await p.addInitScript(({id,owner})=>localStorage.setItem('anba-a4-moncash-return:'+owner,JSON.stringify({id,at:Date.now()})),{id,owner});
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:`export const createClient=()=>{const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,then:f=>Promise.resolve(f({data:[]}))};return {from:()=>q,auth:{getUser:async()=>({data:{user:{id:'${owner}',email:'fixture@example.test'}}}),getSession:async()=>({data:{session:{access_token:'fixture-token'}}}),onAuthStateChange(){}},rpc:async(name)=>({data:name==='anbalakay_a4_my_orders'?${JSON.stringify([row,{...row,order_id:other}])}:name==='anbalakay_a4_order_status'?${JSON.stringify(row)}:null})}};`});
  if(u.origin!==host)return r.abort();
  if(u.pathname==='/api/wallet-live-pilot'){seen.push(r.request().postDataJSON());return r.fulfill({json:{order_id:response==='wrong'?other:id,mode:'live',method:'moncash',amount:25,currency:'HTG',state:response==='wrong'?'completed':response}});}
  if(process.env.ANBA_CARD_BASE)return r.continue();
  const file=path.join(__dirname,'..',u.pathname);return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''});
 });
 await p.goto(host+'/client.html?retour=moncash&transaction_id=fixture&status=success&signature=invalid');
 const selected=p.locator('#commande-'+id);
 await selected.getByText('Paiement non confirmé pour le moment.',{exact:false}).waitFor();
 assert.equal(new URL(p.url()).hash,'#commande-'+id);assert.equal(new URL(p.url()).search,'?retour=moncash');
 assert.equal(await selected.getByText('À payer').count(),1);
 response='wrong';await selected.getByRole('button',{name:'Vérifier le paiement MonCash'}).click();await selected.getByText('Le paiement n’a pas pu être vérifié.',{exact:false}).waitFor();assert.equal(await selected.getByText('À payer').count(),1);
 response='completed';await selected.getByRole('button',{name:'Vérifier le paiement MonCash'}).click();await selected.getByText('Paiement MonCash confirmé par AnbaLakay.').waitFor();assert.equal(await selected.getByText('Payée',{exact:true}).count(),1);assert.equal(await p.locator('#commande-'+other).getByText('À payer').count(),1);
 assert.deepEqual(seen,[{operation:'status'},{operation:'status'},{operation:'status'}]);console.log(cfg.viewport.width+'px return only status, wrong order ignored, matched server confirmation');await p.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
