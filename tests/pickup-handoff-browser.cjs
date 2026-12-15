const a=require('node:assert/strict'),p=require('node:path'),fs=require('node:fs'),http=require('node:http');
const {chromium}=require(p.join(process.env.LOCALAPPDATA,'npm-cache/_npx/31e32ef8478fbf80/node_modules/playwright-core'));
const srv=http.createServer((req,res)=>{const fn=new URL(req.url,'http://127.0.0.1').pathname.slice(1);if(!['retrait.html','retrait.js','retrait.css','vendor/qrcode-generator.js','supabase-config.js'].includes(fn)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',(fn.endsWith('.html')?'text/html':fn.endsWith('.css')?'text/css':'application/javascript')+'; charset=utf-8');res.end(fn==='supabase-config.js'?'const SUPABASE_URL="",SUPABASE_PUBLISHABLE_KEY="";':fs.readFileSync(p.join(__dirname,'..',fn)));});
const mock=`export const createClient=()=>({auth:{getUser:async()=>({data:{user:{id:'u'}}})},async rpc(_,args){
 const t=window.ts, p=args.p_payload;
 if(args.p_action==='list')return {data:{orders:[t],points:[{id:'p',shop:'s',label:'Atelier',code:'1234ABCD'}],shops:[{shop:'s',name:'Atelier'}]}};
 if(args.p_action==='arrive'){if(p.code!=='1234ABCD')throw Error('incorrect');t.arrived_at='2026-12-15';}
 if(args.p_action==='received'){t.buyer_at='2026-12-15';t.confirmed=!!t.seller_at;}
 if(args.p_action==='handoff'){t.seller_at='2026-12-15';t.confirmed=!!t.buyer_at;}
 return {data:{ok:true}};
}})`;
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));let b;
try{
 b=await chromium.launch({channel:'msedge'});const origin='http://127.0.0.1:'+srv.address().port;
 for(const width of [390,1440]){
 const page=await b.newPage({viewport:{width,height:1000}});
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'text/javascript',body:mock}));
 await page.addInitScript(()=>{window.ts={order_id:'Test01',quantity:12,product_name:'A4',ready_at:'2026-12-14',partner_id:'s'};if(location.search.includes('seller'))window.ts.arrived_at='2026-12-15';});
 await page.goto(origin+'/retrait.html?point=1234ABCD');await page.getByRole('button',{name:'Signaler mon arrivée'}).click();
 await page.getByText('Acheteur arrivé',{exact:true}).waitFor();
 await page.getByRole('button',{name:'J’ai reçu ma commande'}).click();
 await page.getByText('Réception déclarée, remise à confirmer',{exact:true}).waitFor();
 await page.goto(origin+'/retrait.html?role=seller');
 await page.getByAltText('QR code du point de retrait').waitFor();
 a.match(await page.getByAltText('QR code du point de retrait').getAttribute('src'),/^data:image\/gif;base64,/);
 await page.getByRole('button',{name:'J’ai remis la commande'}).click();
 await page.getByText('Remise par le vendeur, en attente de confirmation',{exact:true}).waitFor();
 a.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);console.log(width+' PASS mocked browser: buyer arrival and receipt are distinct; seller QR and handoff');
 await page.close();
 }
}finally{await b?.close();srv.close();}})().catch(e=>{console.error(e);process.exitCode=1});
