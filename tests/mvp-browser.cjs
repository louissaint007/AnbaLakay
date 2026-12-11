// Isolated Chromium fixture. No request is sent to Google, Supabase, or a payment provider.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const origin='http://anbalakay.test',root=path.resolve(__dirname,'..');
const data={
 services:[
  {slug:'impression',label:'Impression',active:true,sort_order:0},
  {slug:'gravure',label:'Gravure',active:true,sort_order:1},
  {slug:'nourriture',label:'Nourriture',active:false,sort_order:2},
 ],
 products:[
  {id:'fake-print',name:'Tasse locale',category:'À offrir',price_htg:600,artwork:'mug',is_example:false,service_type:'impression',min_quantity:1},
  {id:'fake-engrave',name:'Plaque gravée',category:'À offrir',price_htg:750,artwork:'mug',is_example:false,service_type:'gravure',min_quantity:1},
  {id:'fake-food',name:'Plat en attente',category:'À offrir',price_htg:500,artwork:'mug',is_example:false,service_type:'nourriture',min_quantity:1}
 ],
};
const moduleMock=`
export const createClient=()=>({auth:{
 getUser:async()=>({data:{user:null}}),
 onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
 getSession:async()=>({data:{session:null}}),
 signInWithOAuth:async (params)=>{window.oauthCall=params;return {error:{message:'mock unavailable'}}}
}});
`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
 let enableGoogle=false, activeCategories=data.services;
 const errors=[],unexpected=[];
 try{
  const context=await browser.newContext({viewport:{width:390,height:840}});
  await context.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.hostname==='cdn.jsdelivr.net')return r.fulfill({status:200,contentType:'text/javascript',body:moduleMock,headers:{'access-control-allow-origin':'*'}});
   if(url.hostname==='fonts.googleapis.com')return r.fulfill({status:200,contentType:'text/css',body:''});
   if(url.pathname.startsWith('/rest/v1/')){
    const key=url.pathname.split('/').pop();
    const payload=key==='anbalakay_services'?activeCategories:key==='anbalakay_products'?data.products:[];
    return r.fulfill({json:payload,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey'}});
   }
   if(url.origin!==origin){unexpected.push(url.origin);return r.abort();}
   const file=path.basename(url.pathname);
   if(file==='auth-features.js'&&enableGoogle)return r.fulfill({contentType:'text/javascript',body:'globalThis.ANBALAKAY_GOOGLE_OAUTH_ENABLED=true;'});
   const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(file)];
   if(!mime)return r.fulfill({status:404,body:''});
   return r.fulfill({contentType:mime,body:await fs.readFile(path.join(root,file))});
  });
  const page=await context.newPage();
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(origin+'/connexion.html');
  assert.equal(await page.getByRole('button',{name:'Continuer avec Google'}).count(),0);
  await page.getByRole('button',{name:'Se connecter',exact:true}).waitFor();
  enableGoogle=true;
  await page.reload();
  await page.getByRole('button',{name:'Continuer avec Google'}).click();
  await page.getByText('Connexion Google indisponible.',{exact:false}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.oauthCall),{provider:'google',options:{redirectTo:origin+'/connexion.html'}});
  assert.equal(await page.getByRole('button',{name:'Continuer avec Google'}).isEnabled(),true);
  await page.goto(origin+'/index.html');
  await page.getByRole('button',{name:'Gravure',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Nourriture',exact:true}).count(),0);
  await page.getByText('Tasse locale',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Gravure',exact:true}).click();
  await page.getByText('Plaque gravée',{exact:true}).waitFor();
  assert.equal(await page.getByText('Plat en attente',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Impression',exact:true}).click();
  await page.getByText('Tasse locale',{exact:true}).waitFor();
  activeCategories=[data.services[0],data.services[2]];
  await page.reload();
  await page.getByText('Tasse locale',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Gravure',exact:true}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS: staged Google flag, exact callback, OAuth failure fallback, printing, dynamic active service and hidden food');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
