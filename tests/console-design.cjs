const a=require('node:assert/strict'),p=require('node:path'),fs=require('node:fs'),http=require('node:http');
const {chromium}=require('playwright');
const actions=['espaces','gestion','partner'];
const direct=[{order_id:'A4-TEST-01',quantity:15,total_minor:37500,currency:'HTG',state:'awaiting_partner',instructions:'Impression recto, noir et blanc.',partner_name:'Atelier exemple'}];
const mock=`
export function createClient(){return {
 auth:{getUser:async()=>({data:{user:{id:'seller',email:'test@example.invalid'}}})},
 from(table){return {select(){return this},eq(){return this},order(){return this},limit(){return this},
 maybeSingle:async()=>({data:{partner_id:'partner',user_id:'admin'}}),
 then(resolve){return Promise.resolve({count:2,data:table==='anbalakay_quotes'?[{id:'legacy',status:'nouveau',quantity:10,anbalakay_products:{name:'A4 historique'}}]:[]}).then(resolve);}}},
 async rpc(name){return {data:name==='anbalakay_a4_seller_orders'?window.mockOrders:[]}}
}}`;
const server=http.createServer((req,res)=>{
 const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
 if(!/^[A-Za-z0-9._-]+$/.test(f)){res.statusCode=404;return res.end();}
 const type=f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'text/javascript';
 res.setHeader('Content-Type',type+'; charset=utf-8');
 if(f==='admin-auth.js')return res.end("document.body.classList.remove('auth-pending');");
 if(f==='supabase-config.js')return res.end('const SUPABASE_URL="https://example.invalid",SUPABASE_PUBLISHABLE_KEY="fake";');
 if(f==='vitrine.mjs')return res.end('export const installVitrineAdmin=()=>null;');
 if(f==='service-form.js'||f==='account-menu.js')return res.end('');
 if(!fs.existsSync(p.join(process.cwd(),f)))return res.end('');
 res.end(fs.readFileSync(p.join(process.cwd(),f)));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({channel:'msedge'});for(const width of [390,1440])for(const pageName of actions){
  const page=await browser.newPage({viewport:{width,height:width<500?844:1050}});
  await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:mock}));
  await page.addInitScript(d=>window.mockOrders=d,direct);
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+pageName+'.html');
  await page.locator('main h1:visible').waitFor();
  if(pageName==='espaces'){
   const link=page.getByRole('link',{name:'Voir les commandes reçues'});
   a.equal(await link.getAttribute('href'),'gestion.html#commandes-recues');
   await page.getByRole('button',{name:'Commandes',exact:true}).click();a.equal(await page.getByRole('button',{name:'Commandes',exact:true}).getAttribute('aria-current'),'page');
   await page.getByRole('button',{name:'Vue d’ensemble'}).click();
  } else {
   const panel=page.locator(pageName==='gestion'?'#admin-direct-orders':'#seller-direct-orders');
   await panel.getByText('A4-TEST-01',{exact:false}).waitFor();
   a.ok(await panel.getByRole('button',{name:/Accepter/}).count());
   const nav=page.getByRole('navigation');
   if(pageName==='gestion')a.ok(await nav.getByRole('link',{name:'Commandes reçues'}).count());
   else a.equal(await nav.getByRole('link',{name:'Voir les commandes'}).getAttribute('href'),'#commandes-entreprise');
   if(pageName==='gestion'){await page.getByText('Archives',{exact:true}).click();await page.locator('#admin-quotes').getByText('A4 historique',{exact:false}).waitFor();}
  }
  a.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true,pageName+' overflows at '+width);
  await page.screenshot({path:p.join(require("node:os").tmpdir(),pageName+'-'+width+'.png')});
  await page.close();
  console.log(pageName+' '+width+' PASS');
 }}finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
