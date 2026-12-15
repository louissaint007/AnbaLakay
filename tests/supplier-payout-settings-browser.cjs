const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{for(const cfg of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
 const p=await b.newPage(cfg), calls=[];
 await p.exposeFunction('observePayout',async(n,x)=>{if(n==='anbalakay_supplier_payout_setting'){calls.push(x); return {data:{configured:!!x?.p_write,last4:x?.p_write?'1111':null,verified:false}};}return {data:[]};});
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:`export const createClient=()=>{const q={select:()=>q,eq:()=>q,order:()=>q,maybeSingle:async()=>({data:{partner_id:'fictional'}}),then:f=>Promise.resolve(f({data:[]}))};return {auth:{getUser:async()=>({data:{user:{id:'staff',email:'fixture@invalid.test'}}})},from:()=>q,rpc:window.observePayout}}`});
 if(u.hostname!=='fixture.test')return r.abort();const f=path.resolve('.'+u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''});});
 await p.goto('https://fixture.test/partner.html');
 await p.getByText('Mon numéro MonCash',{exact:true}).click();
 await p.getByText('Aucun numéro MonCash enregistré.').waitFor();
 await p.getByLabel('Numéro MonCash',{exact:true}).fill('+509 0000 1111');
 await p.getByRole('button',{name:'Enregistrer le numéro'}).click();
 await p.getByText('Numéro se terminant par 1111. Vérification requise.').waitFor();
 assert.equal(await p.getByLabel('Numéro MonCash',{exact:true}).inputValue(),'');
 assert.deepEqual(calls,[undefined,{p_phone:'+509 0000 1111',p_write:true}]);console.log(cfg.viewport.width+'px partner MonCash settings masked, verify required, no transfer');await p.close();
 }}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
