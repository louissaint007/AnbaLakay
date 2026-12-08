// Runs with Playwright and Chromium installed. Every non-fixture browser request is blocked.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'http://anbalakay.test';
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const example = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const goods = [
 {id:A,name:'T-shirt local',category:'À porter',price_htg:800,artwork:'shirt',badge:'IMPRIMER',min_quantity:1,is_example:false},
 {id:B,name:'Tasse locale',category:'À offrir',price_htg:null,artwork:'mug',badge:'IMPRIMER',min_quantity:3,is_example:false},
 {id:example,name:'Exemple imprimé',category:'À offrir',price_htg:500,artwork:'mug',badge:'EXEMPLE',min_quantity:1,is_example:true}
];
const mockModule = `
const local=async (p,options)=>await (await fetch('/__test/'+p,options)).json();
const user={id:'test-customer'};
export function createClient(){
 return {
  auth:{
   getUser:async()=>({data:{user:sessionStorage.getItem('test-auth')?user:null}}),
   getSession:async()=>({data:{session:sessionStorage.getItem('test-auth')?{user}:null}}),
   signInWithPassword:async()=>{sessionStorage.setItem('test-auth','yes');return {error:null,data:{user}};}
  },
  from(table){
   const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,
    then:resolve=>local(table).then(resolve),
    insert:body=>local('submit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})};
   return q;
  }
 };
}`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:840}});
 const attempts=[],unhandled=[];let available=goods;let reject=true;
 try{
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='cdn.jsdelivr.net')return route.fulfill({status:200,contentType:'text/javascript',body:mockModule,headers:{'access-control-allow-origin':'*'}});
   if(url.pathname.startsWith('/rest/v1/')&&(url.pathname.endsWith('/anbalakay_products')||url.pathname.endsWith('/anbalakay_pickup_places')))return route.fulfill({json:url.pathname.endsWith('products')?available:[],headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey'}});
   if(url.hostname==='fonts.googleapis.com')return route.fulfill({status:200,contentType:'text/css',body:''});
   if(url.origin!==origin){unhandled.push(url.origin);return route.abort()}
   if(url.pathname.startsWith('/__test/')){
    if (url.pathname.endsWith('/submit')){
     attempts.push(route.request().postDataJSON());
     return route.fulfill({json:reject?{error:{message:'fixture unavailable'}}:{error:null}});
    }
    const data=url.pathname.endsWith('anbalakay_products')?available.filter(item=>!item.is_example):[];
    return route.fulfill({json:{data,error:null}});
   }
   const file=path.basename(url.pathname)||'index.html';
   const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png'}[path.extname(file)];
   if(!mime)return route.fulfill({status:404,body:''});
   return route.fulfill({status:200,contentType:mime,body:await fs.readFile(path.join(root,file))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  const jsErrors=[];
  page.on('pageerror',error=>{if(error.message!=='auth')jsErrors.push(error.message)});
  await page.goto(origin+'/index.html');
  await page.getByText(/Catalogue connecté/).waitFor();
  await page.getByRole('button',{name:'Découvrir T-shirt local',exact:true}).click();
  await page.locator('#idea-form select').selectOption('Pétion-Ville');
  await page.locator('#idea-form textarea').fill('Texte pour le T-shirt');
  await page.getByRole('button',{name:'Ajouter à ma sélection'}).click();
  await page.getByRole('button',{name:'Continuer à découvrir'}).click();
  await page.getByRole('button',{name:'Découvrir Tasse locale',exact:true}).click();
  assert.equal(await page.locator('#idea-form input').inputValue(),'3');
  assert.equal(await page.getByText('Prix sur devis.',{exact:false}).count(),1);
  await page.locator('#idea-form select').selectOption('Lalue');
  await page.locator('#idea-form textarea').fill('Visuel pour la tasse');
  await page.getByRole('button',{name:'Ajouter à ma sélection'}).click();
  await page.getByRole('button',{name:'Continuer à découvrir'}).click();
  await page.getByRole('button',{name:'Découvrir Exemple imprimé',exact:true}).click();
  await page.locator('#idea-form select').selectOption('Lalue');
  await page.getByRole('button',{name:'Ajouter à ma sélection'}).click();
  assert.equal(await page.getByRole('button',{name:/Demander un devis pour/}).count(),2);
  await page.reload();
  await page.getByRole('button',{name:'Voir ma sélection'}).click();
  assert.equal(await page.getByRole('button',{name:/Demander un devis pour/}).count(),2);
  await page.getByRole('button',{name:'Demander un devis pour Tasse locale'}).click();
  await page.waitForURL('**/connexion.html?**');
  assert.equal(new URL(page.url()).searchParams.get('product'),B);
  await page.locator('#password-email').fill('test@example.test');
  await page.locator('#password').fill('fictional test password');
  await page.locator('#password-form button').click();
  await page.waitForURL('**/client.html?**');
  await page.getByText('Votre sélection est reprise.',{exact:false}).waitFor();
  assert.equal(await page.locator('#products').inputValue(),B);
  assert.equal(await page.locator('[name=quantity]').inputValue(),'3');
  assert.equal(await page.locator('[name=zone]').inputValue(),'Lalue');
  assert.equal(await page.locator('[name=details]').inputValue(),'Visuel pour la tasse');
  await page.reload();
  await page.getByText('Votre sélection est reprise.',{exact:false}).waitFor();
  assert.equal(await page.locator('#products').inputValue(),B);
  await page.locator('[name=customer_name]').fill('Test Client');
  await page.locator('[name=customer_phone]').fill('00000000');
  await page.getByRole('button',{name:'Envoyer ma demande'}).click();
  await page.getByText('La demande n’a pas pu être confirmée.',{exact:false}).waitFor();
  assert.equal(await page.locator('[name=details]').inputValue(),'Visuel pour la tasse');
  reject=false;
  await page.getByRole('button',{name:'Envoyer ma demande'}).click();
  await page.getByText('Votre demande a été envoyée.').waitFor();
  assert.deepEqual(attempts.map(x=>[x.product_id,x.quantity,x.zone,x.details]),Array(2).fill([B,3,'Lalue','Visuel pour la tasse']));
  assert.equal(new URL(page.url()).search,'');
  await page.goto(origin+'/index.html');
  await page.getByRole('button',{name:'Voir ma sélection'}).click();
  assert.equal(await page.getByRole('button',{name:'Demander un devis pour Tasse locale'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Demander un devis pour T-shirt local'}).count(),1);
  await page.getByRole('button',{name:'Demander un devis pour T-shirt local'}).click();
  await page.getByText('Votre sélection est reprise.',{exact:false}).waitFor();
  available=goods.filter(item=>item.id!==A);
  await page.reload();
  await page.getByText('Le produit sélectionné n’est plus disponible.',{exact:false}).waitFor();
  assert.equal(await page.locator('#products').inputValue(),'');
  assert.equal(await page.locator('[name=details]').inputValue(),'Texte pour le T-shirt');
  assert.deepEqual(jsErrors,[]);
  assert.deepEqual(unhandled,[]);
  console.log('PASS: storefront → 3-item cart → password login → correct quote → reload → failed submission → retry → confirmation → other selections retained → withdrawn product');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
