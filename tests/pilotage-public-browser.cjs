const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const {chromium}=require('playwright');
const payload={as_of:'2026-12-15T00:00:00Z',database_bytes:450000000,usage:{},traffic:[{page:'boutique',views:17}],cash:{gross_minor:2500,paid_orders:1},orders:{submitted:4,accepted:2,awaiting:1,refusals:1,unavailable:1,partners:[{name:'Imprimerie <Nord>',submitted:4,accepted:2,refused:1}]},profit:{earned_minor:null,withdrawn_minor:0,supplier_due_known_minor:0,unreconciled:1},withdrawals:[]};
const mock=`window.anbaClient={from:()=>({select(){return this},eq(){return this},then(cb){return Promise.resolve({count:1}).then(cb)}}),rpc:async n=>({data:n==='anbalakay_pilotage_snapshot'?${JSON.stringify(payload)}:null})};document.body.classList.remove('auth-pending');window.renderRealDashboard();`;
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
  for(const width of [320,393,768,1048,1440]){
   const page=await browser.newPage({viewport:{width,height:720}});
   await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
   await page.goto('http://127.0.0.1:'+server.address().port+'/espaces.html');
   await page.getByRole('heading',{name:'Statistiques et finances'}).waitFor();
   await page.getByText('Imprimerie <Nord>',{exact:true}).waitFor();
   assert.match(await page.locator('[data-pilot=paidgross]').innerText(),/25[.,]00/);
   assert.equal(await page.getByText('Paiement de test',{exact:true}).count(),0);
   assert.equal(await page.getByText('À surveiller',{exact:true}).count(),1);
   const customer=await page.getByRole('link',{name:'Espace client',exact:true}).boundingBox();
   const partner=await page.getByRole('link',{name:'Espace entreprise',exact:true}).boundingBox();
   assert(customer.height>=44&&partner.height>=44);
   assert(Math.max(partner.x-(customer.x+customer.width),partner.y-(customer.y+customer.height))>=10);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.getByRole('button',{name:'Commandes',exact:true}).click();
   assert.equal(await page.locator('#pilotage-business').isVisible(),false);
   await page.getByRole('button',{name:/Vue d.ensemble/}).click();
   assert.equal(await page.locator('#pilotage-business').isVisible(),true);
   await page.close();
  }
  console.log('Chrome : 5 largeurs 320 à 1440 px, 44 px cibles, ≥10 px d’écart, statistiques et seuil, aucun module de test visible.');
 } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
