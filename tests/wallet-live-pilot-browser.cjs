const assert=require('node:assert/strict'),{chromium,devices}=require('playwright'),fs=require('node:fs'),path=require('node:path');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 for(const cfg of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
  const pg=await b.newPage(cfg);let mode='dry-run',calls=[],completion=false;
  await pg.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:"export const createClient=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}}),signOut:async()=>({})}})"});
   if(u.hostname==='tranzak.co')return r.fulfill({contentType:'text/html',body:'<h1>Prestataire fixture</h1>'});
   if(u.hostname!=='pilot.fixture.test')return r.abort();
   if(u.pathname==='/api/wallet-live-pilot'){
    if(r.request().method()==='GET')return r.fulfill({json:{mode,project:'https://sandbox.invalid',publishable:'public'}});
    const {operation,confirm}=r.request().postDataJSON();calls.push(operation);
    if(operation==='start')assert(confirm);
    return r.fulfill({json:{mode,method:'moncash',product:'Impression pilote',state:completion?'completed':operation==='start'?(mode==='dry-run'?'dry_run_passed':'pending'):'ready',...(mode==='live'&&operation==='start'&&!completion?{payment_url:'https://tranzak.co/checkout/fixture'}:{})}});
   }
   const file=path.resolve(__dirname,'..','.'+u.pathname);return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''});
  });
  await pg.goto('http://pilot.fixture.test/paiement-pilote.html');
  await pg.getByText('La commande pilote est prête.').waitFor();
  assert.equal(await pg.locator('#start').isDisabled(),true);assert.match(await pg.locator('#mode').textContent(),/TEST SANS DÉBIT/);
  await pg.locator('#confirm').check();await pg.locator('#start').click();
  await pg.getByText(/Test réussi/).waitFor();assert.deepEqual(calls,['status','start']);
  mode='live';await pg.reload();await pg.getByText(/PILOTE RÉEL/).waitFor();assert.equal(await pg.locator('#start').isDisabled(),true);
  await pg.locator('#confirm').check();await pg.locator('#start').click();await pg.waitForURL('https://tranzak.co/**');
  await pg.goto('http://pilot.fixture.test/paiement-pilote.html?status=forged-success');await pg.getByText('La commande pilote est prête.').waitFor();assert.equal(await pg.getByText('Paiement confirmé par le serveur AnbaLakay.').count(),0);
  completion=true;await pg.getByRole('button',{name:'Vérifier le statut'}).click();await pg.getByText('Paiement confirmé par le serveur AnbaLakay.').waitFor();
  assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));console.log(cfg.viewport.width+' px: confirmation explicite, dry-run, redirection simulée et retour non probant');await pg.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});