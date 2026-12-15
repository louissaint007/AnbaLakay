const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const d={as_of:'2026-12-15T00:00:00Z',database_bytes:450000000,usage:{},traffic:[{page:'boutique',views:17}],orders:{submitted:4,accepted:2,awaiting:1,refusals:1,unavailable:1,partners:[{name:'Imprimerie <Nord>',submitted:4,accepted:2,refused:1}]},profit:{earned_minor:16675,withdrawn_minor:0,supplier_due_known_minor:2250,unreconciled:1},withdrawals:[]};
const mock=`
window.anbaClient={from:()=>({select(){return this},eq(){return this},then(cb){return Promise.resolve({count:2}).then(cb)}}),
 async rpc(name,args){
  if(name==='anbalakay_payout_review')return {data:{accounts:window.supplierConfirmed?[]:[{name:'Imprimerie Nord',partner_id:'fixture',revision:7,last4:'1234'}],terms:[{name:'Imprimerie Nord',order_id:'order-fixture',product_name:'Impression A4',amount_htg:1150}],queue:[]}};
  if(name==='anbalakay_supplier_verify_moncash'){window.supplierConfirmed=args.p_partner_id==='fixture'&&args.p_expected_revision===7&&args.p_verified_phone==='37001234';return {data:window.supplierConfirmed};}
  if(name==='anbalakay_supplier_set_terms')return {data:args.p_order_id==='order-fixture'&&args.p_supplier_minor===90000};
  if(name==='anbalakay_set_usage')d.usage[args.p_metric]={value:args.p_usage,captured:new Date().toISOString()};
  if(name==='anbalakay_log_profit_withdrawal'){d.profit.withdrawn_minor+=args.p_amount_minor;d.withdrawals.push({reference:args.p_reference,amount_minor:args.p_amount_minor,created_at:new Date().toISOString()});return {data:true};}
  return {data:d};
 }};
 const d=${JSON.stringify(d)};document.body.classList.remove('auth-pending');window.renderRealDashboard();`;
const server=http.createServer((q,r)=>{
 const f=new URL(q.url,'http://127.0.0.1').pathname.slice(1);
 if(!/^[\w.-]+$/.test(f)){r.statusCode=404;return r.end();}
 r.setHeader('Content-Type',(f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8');
 if(f==='admin-auth.js')return r.end(mock);
 if(f==='supabase-config.js')return r.end('');
 if(!fs.existsSync(f)){r.statusCode=404;return r.end();}
 r.end(fs.readFileSync(f));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,channel:'chrome'});
  for(const width of [1280,393]){
   const page=await browser.newPage({viewport:{width,height:850}});
   await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
   await page.goto('http://127.0.0.1:'+server.address().port+'/espaces.html');
   await page.getByText('Imprimerie <Nord>',{exact:true}).waitFor();
   assert.match(await page.locator('[data-pilot="profit"]').innerText(),/166[.,]75/);
   assert.equal(await page.locator('[data-pilot="views"]').innerText(),'17');
   assert.equal(await page.getByText('À surveiller',{exact:true}).count(),1);
   await page.getByText('Enregistrer un retrait déjà payé sur Tranzak',{exact:true}).click();
   await page.getByLabel('Référence Tranzak').fill('PAY-TEST');
   await page.getByLabel('Montant total débité, frais inclus (HTG)').fill('50,00');
   await page.getByRole('button',{name:'Enregistrer le retrait'}).click();
   await page.getByText('PAY-TEST',{exact:true}).waitFor();
   assert.match(await page.locator('[data-pilot="available"]').innerText(),/116[.,]75/);
   await page.getByText('Reporter une mesure Supabase',{exact:true}).click();
   await page.locator('#pilot-usage select[name=metric]').selectOption('egress');
   await page.getByLabel('Consommation actuelle').fill('5');
   await page.getByRole('button',{name:'Enregistrer le relevé'}).click();
   await page.getByText('Quota atteint',{exact:true}).waitFor();
   await page.getByText('Confirmer le numéro d’une imprimerie',{exact:true}).click();
   await page.locator('#pilot-supplier-verify select').selectOption('fixture:7');
   await page.getByLabel('Numéro MonCash confirmé',{exact:true}).fill('37001234');
   await page.getByRole('button',{name:'Confirmer le numéro',exact:true}).click();
   await page.locator('#pilot-supplier-verify [role=status]').getByText('Enregistré. Aucun transfert n’a été effectué.').waitFor();
   await page.getByText('Fixer la part de l’imprimerie',{exact:true}).click();
   await page.locator('#pilot-supplier-terms select').selectOption('order-fixture');
   await page.getByLabel('Montant convenu (HTG)',{exact:true}).fill('900');
   await page.getByRole('button',{name:'Enregistrer la part'}).click();
   await page.locator('#pilot-supplier-terms [role=status]').getByText('Enregistré. Aucun transfert n’a été effectué.').waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(process.env.ANBA_QA)await page.screenshot({path:path.join(process.env.ANBA_QA,'pilotage-'+width+'.png'),fullPage:true});
   await page.close();
  }
  console.log('Pilotage Chrome : 1280 px et 393 px, saisies et bascule des seuils, pas de réseau externe.');
 } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
