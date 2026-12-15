const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const site='https://anba.fixture.test',order='00000000-0000-4000-8000-000000000001';
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{for(const cfg of [{viewport:{width:1280,height:900}},devices['Pixel 5']]){
const p=await b.newPage(cfg);let mode='sellerAdmin',items=[],reports=[];
await p.exposeFunction('rpc fixture'.replace(' ',''),async(name,a)=>{reports.push([name,a]);if(name!=='anbalakay_order_chat')return{data:[]};if(a.p_action==='inbox')return {data:[{order_id:order,label:'Tasse',unread:1}]};if(a.p_action==='send'){items.push({id:'1',body:a.p_text,side:a.p_role,mine:true,reply_requested:a.p_reply,sent_at:new Date().toISOString()});return {data:true}};if(a.p_action==='read')return {data:true};return {data:{label:'Tasse',messages:items}}});
await p.route('**/*',r=>{
 const u=new URL(r.request().url());
 if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'text/javascript',body:`export const createClient=()=>({auth:{getSession:async()=>({data:{session:{user:{id:'u'}}}}),getUser:async()=>({data:{user:{id:'u'}}}),onAuthStateChange(){}},from(table){const self={select(){return self},eq(){return self},order(){return self},limit(){return self},then(fn){return Promise.resolve({data:table==='anbalakay_partner_members'&&${mode.startsWith('seller')}?[{partner_id:'p'}]:[]}).then(fn)},maybeSingle:async()=>({data:(table==='anbalakay_admins'? ${mode.includes('Admin')}: ${mode.startsWith('seller')})?{partner_id:'p'}:null})};return self},rpc:window.rpcfixture})`});
 if(u.origin!==site)return r.abort();if(['index.html','espaces.html'].some(x=>u.pathname==='/'+x))return r.fulfill({contentType:'text/html',body:'<h1>fixture destination</h1>'});
 const f=path.resolve('.'+u.pathname);return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''});
});
await p.goto(site+'/connexion.html');await p.waitForURL('**/partner.html#commandes-entreprise');await p.locator('header').getByRole('link',{name:'Messages : 1 à consulter'}).click();
await p.getByRole('link',{name:'Tasse · 1 non lu(s)'}).click();await p.getByLabel('Votre message').fill('<b>Bonjour</b>');
await p.getByLabel('J’attends la réponse du client avant de poursuivre').check();
await p.getByRole('button',{name:'Envoyer'}).click();await p.getByText('<b>Bonjour</b>',{exact:true}).waitFor();assert.equal(await p.locator('#chat-list b').count(),0);
assert.ok(reports.some(([,a])=>a?.p_action==='read'&&a.p_cursor==='1'));
mode='buyer';await p.goto(site+'/connexion.html');await p.waitForURL('**/index.html');
await p.goto(site+'/connexion.html?retour=retrait&point=ABCDEF12');await p.waitForURL('**/retrait.html?point=ABCDEF12');
await p.goto(site+'/connexion.html?retour=retrait&point=AAAA');await p.waitForURL('**/index.html');
await p.goto(site+'/connexion.html?retour=%2F%2Fexample.com');await p.waitForURL('**/index.html');
mode='onlyAdmin';await p.goto(site+'/connexion.html');await p.waitForURL('**/espaces.html');
mode='sellerAdmin';await p.goto(site+'/connexion.html?retour=gestion');await p.waitForURL('**/espaces.html');
console.log(cfg.viewport.width+' px: role landing, explicit role route, outside route refused, unread seller badge, exact chat and safe rendering');await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
