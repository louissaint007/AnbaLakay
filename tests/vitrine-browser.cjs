const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const origin='https://fixture.test', root=path.resolve(__dirname,'..');
const uid='11111111-1111-4111-8111-111111111111';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGWQAAAAASUVORK5CYII=','base64');
const services=[{slug:'impression',label:'Impression',active:true,sort_order:0},{slug:'nourriture',label:'Nourriture',active:false,sort_order:1}];
const products=['Tasse locale','Tasse en test','Archive masquée'].map((name,i)=>({id:'x'+i,name,category:'À offrir',price_htg:425,artwork:'mug',is_example:false,is_published:i!==2,service_type:'impression',featured:false}));
const banner={id:1,banner_path:null,banner_alt:null};let migrated=true;
const clientMock='export const createClient=()=>({auth:{getUser:async()=>({data:{user:{id:'+JSON.stringify(uid)+',email:"fixture@example.test"}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},storage:{from:()=>({upload:async()=>({data:{}}),createSignedUrl:async()=>({error:true})})},from(n){let action="read",arg=null,f={},single=false;let q={select(){return q},order(){return q},limit(){return q},eq(k,v){f[k]=v;return q},single(){single=true;return q},maybeSingle(){single=true;return q},insert(v){arg=v;action="insert";return q},update(v){arg=v;action="update";return q},then(y,n2){return window.mutate(n,action,arg,f,single).then(y,n2)}};return q},rpc:async()=>({data:null})})';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 await ctx.exposeFunction('mutate',(tab,action,arg,filters,single)=>{
   if(!migrated&&['anbalakay_services','anbalakay_vitrine'].includes(tab))return{error:true};
   if(tab==='anbalakay_admins')return{data:{user_id:uid}};
   const source={anbalakay_vitrine:[banner],anbalakay_services:services,anbalakay_products:products}[tab]||[];
   if(action==='insert')source.push(arg);
   const data=source.filter(x=>Object.entries(filters).every(([k,v])=>x[k]===v));
   if(action==='update')for(const x of data)Object.assign(x,arg);
   return{data:single?data[0]:data};
 });
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url()), h={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type'};
  if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers:h});
  if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'application/javascript',body:clientMock,headers:h});
  if(u.hostname==='fonts.googleapis.com')return r.fulfill({contentType:'text/css',body:''});
  if(u.pathname.startsWith('/rest/v1/')){
   if(!migrated&&(u.pathname.endsWith('anbalakay_vitrine')||u.pathname.endsWith('anbalakay_services')||u.searchParams.get('select')?.includes('featured')))return r.fulfill({status:400,json:{code:'42703'},headers:h});
   const json={anbalakay_vitrine:[banner],anbalakay_services:services.filter(x=>x.active),anbalakay_products:products.filter(x=>x.is_published)}[u.pathname.split('/').pop()]||[];
   return r.fulfill({json,headers:h});
  }
  if(u.pathname.startsWith('/storage/v1/object/sign/anbalakay-banner/')){
   if(r.request().method()==='POST')return r.fulfill({json:{signedURL:u.pathname.replace('/storage/v1','')+'?token=fixture'},headers:h});
   return r.fulfill({contentType:'image/png',body:png,headers:h});
  }
  if(u.origin!==origin)return r.abort();
  const file=u.pathname.slice(1)||'index.html';
  const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(file)];
  try{return r.fulfill({contentType:mime,body:await fs.readFile(path.join(root,file))});}catch{return r.fulfill({status:404,body:''});}
 });
 const admin=await ctx.newPage(),err=[];admin.on('pageerror',e=>err.push(e.message));admin.setDefaultTimeout(5000);
 await admin.goto(origin+'/gestion.html',{waitUntil:'domcontentloaded'});
 const p=admin.locator('#gestion-vitrine');await p.getByRole('heading',{name:'Vitrine publique'}).waitFor();
 await p.getByLabel('Nom du service').fill('Gravure');
 await p.getByRole('button',{name:'Ajouter le service'}).click();
 await p.getByText('Gravure · Masqué',{exact:true}).waitFor();
 await p.locator('.row').filter({hasText:'Gravure'}).getByRole('button',{name:'Activer le service'}).click();
 await p.getByText('Gravure · Actif',{exact:true}).waitFor();
 await p.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png});
 await p.getByLabel('Description accessible de la bannière').fill('Visuel de test');
 await p.getByRole('button',{name:'Enregistrer la bannière'}).click();
 await p.getByText('Bannière enregistrée.',{exact:true}).waitFor();
 const ordinary=p.locator('.row').filter({hasText:'Tasse locale'});
 await ordinary.getByLabel('Ordre : Tasse locale').fill('30');
 await ordinary.getByRole('button',{name:'Enregistrer l’ordre'}).click();
 await p.getByText('Ordre enregistré.',{exact:true}).waitFor();
 assert.equal(products[0].display_order,30);
 await p.locator('.row').filter({hasText:'Tasse en test'}).getByRole('button',{name:'Mettre en vedette'}).click();
 await p.getByText('Mise en avant enregistrée.',{exact:true}).waitFor();
 const store=await ctx.newPage();store.on('pageerror',e=>err.push(e.message));store.setDefaultTimeout(5000);
 await store.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
 await store.getByRole('img',{name:'Visuel de test'}).waitFor();await store.getByText('Tasse en test',{exact:true}).waitFor();
 assert.deepEqual(await store.locator('#products h3').allTextContents(),['Tasse en test','Tasse locale']);
 assert.equal(await store.getByRole('button',{name:'Nourriture',exact:true}).count(),0);
 await store.getByRole('button',{name:'Gravure',exact:true}).click();
 await store.getByText('Aucune offre disponible pour le moment.').waitFor();
 await p.getByRole('button',{name:'Revenir à la bannière par défaut'}).click();
 await p.getByText('Bannière par défaut rétablie.',{exact:true}).waitFor();
 await store.reload({waitUntil:'domcontentloaded'});await store.getByRole('button',{name:'Gravure',exact:true}).waitFor();
 assert.equal(await store.locator('[data-vitrine-banner]').count(),0);
 migrated=false;
 await admin.reload({waitUntil:'domcontentloaded'});
 const disabled=admin.locator('#gestion-vitrine');
 await disabled.getByText(/Les réglages de la vitrine sont indisponibles/).waitFor();
 assert.equal(await disabled.getByRole('button',{name:'Enregistrer la bannière'}).count(),0);
 await store.reload({waitUntil:'domcontentloaded'});
 await store.getByText('Tasse locale',{exact:true}).waitFor();
 assert.equal(await store.getByRole('button',{name:'Gravure',exact:true}).count(),0);
 assert.deepEqual(err,[]);
 console.log('PASS: mobile Gestion adds and enables service, replaces/resets banner, sets featured; storefront updates and hides ineligible offers.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
