import {mountProfileAvatar} from './profile-avatar.mjs?v=1';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id), msg=$('a4-message'),login=$('a4-login'),form=$('a4-order-form'),submit=$('a4-submit');
const panel=$('a4-form-region'),result=$('a4-order-result'),wallet=$('a4-wallet');
const orderKey='anba-a4-request', activeKey='anba-a4-current-order', bucket='anbalakay-quote-artwork';
const formatter=new Intl.NumberFormat('fr-HT',{maximumFractionDigits:2});
const htg=minor=>formatter.format(minor/100)+' HTG';
const mime=['image/jpeg','image/png','image/webp'];
const zoneList=['Lalue','Delmas','Pétion-Ville','Port-au-Prince'];
const ids=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const labels={
 payment_failed:'La tentative a échoué. Vous pouvez reprendre le paiement sur cette commande.',
 awaiting_payment:'Commande enregistrée. Choisissez votre mode de paiement.',
 paid_awaiting_partner:'Paiement reçu. L’imprimerie doit encore confirmer la prise en charge.',
 awaiting_partner:'Commande reçue. Vous pourrez payer une fois qu’elle l’aura acceptée.',
 ready_to_pay:'L’imprimerie a accepté votre commande.',
 unavailable:'Cette commande ne peut pas être traitée pour le moment.',
 paid:'Paiement confirmé par AnbaLakay.'
};
let info=null,user=null,pending=null,active=null,busy=false,previewUrl=null;
const set=(key,value)=>{try{sessionStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const get=key=>{try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}};
const del=key=>{try{sessionStorage.removeItem(key)}catch{}};
const quantity=()=>{const raw=form.elements.quantity.value;return /^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))&&Number(raw)>0?Number(raw):null};
function compute(){
 const q=quantity();
 const total=info&&q!==null?q*info.product.unit_price_minor:NaN;
 $('a4-total').textContent=Number.isSafeInteger(total)?htg(total):'—';
 const valid=Number.isSafeInteger(total)&&total>=info.product.minimum_minor&&q>=(info.product.minimum_quantity||1);
 $('a4-min-note').textContent=valid?'':info?'Le minimum est de '+htg(info.product.minimum_minor)+'.':'';
 submit.disabled=busy||(!pending?.uploaded&&!valid);
 return valid;
}
function validateInfo(x){
 return x?.enabled===true&&x.product?.currency==='HTG'&&Number.isSafeInteger(x.product?.unit_price_minor)&&x.product.unit_price_minor>0&&Number.isSafeInteger(x.product?.minimum_minor)&&x.product.minimum_minor>0;
}
function validOrder(x){
 return ids.test(x?.order_id||'')&&Object.hasOwn(labels,x.state)&&x.currency==='HTG'&&Number.isSafeInteger(x.total_minor)&&x.total_minor>=0;
}
const canPay=x=>(['awaiting_payment','payment_failed'].includes(x?.state)&&x.prepay_enabled===true)||(x?.state==='ready_to_pay'&&x.wallet_enabled===true);
let paymentBusy=false,leavingToPay=false;
const behavior=event=>document.dispatchEvent(new CustomEvent('anba-behavior',{detail:event}));
const paymentViews=new WeakMap();
function countPaymentView(state){const old=paymentViews.get(active);if(old===state)return;paymentViews.set(active,state);behavior(state==='completed'?'payment_paid_view':'payment_failed_view');}
const walletNote=$('a4-wallet-note'), natcash=$('a4-natcash');
const walletButton=method=>method==='natcash'?natcash:wallet, walletName=method=>method==='natcash'?'NatCash':'MonCash';
function setWalletLabel(button,label){button.querySelector('.a4-wallet-caption').textContent=label;}
function clearPayment(){wallet.hidden=true;natcash.hidden=true;wallet.disabled=false;natcash.disabled=false;}
function show(x,focus=false){
 if(!validOrder(x))throw Error('invalid_order');
 const changed=active?.order_id!==x.order_id;
 if(changed||!canPay(x))clearPayment();
 active=x;result.classList.toggle('a4-order-paid',['paid','paid_awaiting_partner'].includes(x.state));set(activeKey,{owner:user.id,id:x.order_id});panel.hidden=true;result.hidden=false;
 $('a4-order-total').textContent=htg(x.total_minor);$('a4-order-state').textContent=labels[x.state];
 const allowed=canPay(x);
 if(allowed)$('a4-order-state').textContent='Vérification du statut du paiement…';
 walletNote.textContent=!allowed&&x.state==='ready_to_pay'?'Le paiement en ligne n’est pas disponible pour cette commande.':'';
 if(allowed)void walletAction(x.order_id,'status');
 if(focus)$('a4-result-title').focus();
}
async function walletAction(id,operation,method){
 if(paymentBusy||active?.order_id!==id||!canPay(active))return;
 const pressed=walletButton(method);
 paymentBusy=true;wallet.disabled=true;natcash.disabled=true;
 if(operation==='start'){
  behavior(method==='natcash'?'pay_natcash':'pay_moncash');
  pressed.setAttribute('aria-busy','true');
  setWalletLabel(pressed,'Ouverture de '+walletName(method)+'…');
  walletNote.textContent='Préparation du paiement en cours. Patiente un instant.';
 }
 try{
  const {data}=await c.auth.getSession();if(!data?.session?.access_token)throw Error('sign_in');
  const prepay=['awaiting_payment','payment_failed'].includes(active.state)&&active.prepay_enabled===true;
  const r=await fetch(prepay?'/api/a4-prepay':'/api/wallet-live-pilot',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({operation,confirm:operation==='start',...(prepay?{order_id:id,...(method?{method}:{})}:{})})});
  const p=await r.json();if(!r.ok)throw Error(p.error||'unavailable');
  if(active?.order_id!==id)return;
  if(p.order_id!==id||p.mode!=='live'||!(prepay?['moncash','natcash']:['moncash']).includes(p.method)||(operation==='start'&&method&&p.method!==method)||Math.round(Number(p.amount)*100)!==active.total_minor||p.currency!=='HTG')throw Error('mismatch');
  if(p.state==='completed'){countPaymentView('completed');clearPayment();active.state=prepay?'paid_awaiting_partner':'paid';result.classList.add('a4-order-paid');$('a4-order-state').textContent=labels[active.state];walletNote.textContent='';void historyList();return;}
  const name=walletName(p.method);
  if(p.state==='failed')countPaymentView('failed');
  if(!['failed','creating','ready','pending','processing'].includes(p.state))throw Error('mismatch');
  if(p.state==='failed'&&!prepay){clearPayment();$('a4-order-state').textContent='Le paiement a échoué.';walletNote.textContent='';return;}
  const choosing=['ready','failed'].includes(p.state);
  const noPortal=p.redirect_unavailable===true||p.redirect_available===false;
  if(noPortal&&operation==='start')behavior('portal_error');
  $('a4-order-state').textContent=p.state==='ready'?labels.awaiting_payment:p.state==='failed'?labels.payment_failed:
   p.state==='creating'?'Ouverture du paiement non confirmée.':noPortal?'Le portail '+name+' n’a pas pu s’ouvrir.':'Paiement '+name+' non confirmé.';
  const choices=choosing?['moncash',...(prepay&&Array.isArray(p.available_methods)&&p.available_methods.includes('natcash')?['natcash']:[])]:[p.method];
  for(const choice of ['moncash','natcash']){
   const b=walletButton(choice);
   setWalletLabel(b,p.state==='ready'?'Payer '+htg(active.total_minor)+' avec '+walletName(choice):
    p.state==='failed'?'Réessayer avec '+walletName(choice):
    p.state==='creating'||noPortal?'Réessayer d’ouvrir '+walletName(choice):'Rouvrir le même paiement '+walletName(choice));
   b.hidden=!choices.includes(choice);
  }
  walletNote.textContent=p.state==='ready'?'Vérifiez le montant avant de payer.':
   p.state==='failed'?'La commande et le fichier sont conservés. Si vous voyez un débit, vérifiez le statut avant de réessayer.':
   p.state==='creating'||noPortal?'Vous pouvez reprendre cette tentative sans refaire la commande.':
   'Si votre portefeuille a été débité, vérifiez le statut avant de réessayer.';
  if(operation==='start'&&p.payment_url){
   const u=new URL(p.payment_url);
   const hosts=['tranzak.co','www.tranzak.co','api.tranzak.co','dashboard.tranzak.co','moncashbutton.digicelgroup.com'];
   const allowed=p.method==='natcash'?(hosts.slice(0,4).includes(u.hostname)||/^(?:[a-z0-9-]+\.)*(?:natcom|natcash)\.com\.ht$/.test(u.hostname)):hosts.includes(u.hostname);
   if(u.protocol!=='https:'||u.port||u.username||u.password||!allowed)throw Error('invalid_provider_url');
   try{localStorage.setItem('anba-a4-moncash-return:'+user.id,JSON.stringify({id,at:Date.now()}))}catch{}
   const target=walletButton(p.method);
   setWalletLabel(target,'Ouverture de '+name+'…');
   walletNote.textContent='Redirection vers la page officielle '+name+'…';
   behavior('portal_redirect');
   location.assign(u.href);
   leavingToPay=true;
  }
 }catch(e){
  if(active?.order_id===id){
   clearPayment();
   const starting=operation==='start'&&['moncash','natcash'].includes(method)&&active.prepay_enabled===true;
   if(starting)behavior('portal_error');
   $('a4-order-state').textContent=starting?'Le portail '+walletName(method)+' n’a pas pu s’ouvrir.':'Statut du paiement non confirmé.';
   walletNote.textContent=starting?'Réessayez sur cette commande. Le site vérifie la tentative existante avant d’en ouvrir une autre.':'Utilisez « Vérifier le statut » dans un instant.';
   if(starting){pressed.hidden=false;setWalletLabel(pressed,'Réessayer d’ouvrir '+walletName(method));}
  }
 }finally{
  if(!leavingToPay){
   paymentBusy=false;wallet.disabled=false;natcash.disabled=false;
   if(operation==='start')pressed.removeAttribute('aria-busy');
  }
 }
}
window.addEventListener('pageshow',event=>{
 if(!event.persisted||!leavingToPay)return;
 leavingToPay=false;paymentBusy=false;
 for(const b of [wallet,natcash]){b.disabled=false;b.removeAttribute('aria-busy');}
 if(active)void refresh();
});
wallet.addEventListener('click',()=>{if(active)void walletAction(active.order_id,'start','moncash')});
natcash.addEventListener('click',()=>{if(active)void walletAction(active.order_id,'start','natcash')});
async function historyList(openReady=false){
 const {data,error}=await c.rpc('anbalakay_a4_my_orders');
 if(error||!Array.isArray(data)||!data.some(validOrder))return;
 const list=$('a4-history-list');list.replaceChildren(...data.filter(validOrder).map(x=>{
  const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='a4-secondary';
  const date=typeof x.created_at==='string'&&!Number.isNaN(Date.parse(x.created_at))?new Date(x.created_at).toLocaleDateString('fr-HT')+' · ':'';
  b.textContent=date+htg(x.total_minor)+' · '+labels[x.state];b.onclick=()=>{show(x,true);void refresh()};li.append(b);return li;
 }));
 $('a4-history').hidden=false;
 if(openReady&&!active){const ready=data.find(x=>validOrder(x)&&canPay(x));if(ready)show(ready);}
}
async function refresh(){
 if(!active||busy)return;
 $('a4-check').disabled=true;
 try{
  const {data,error}=await c.rpc('anbalakay_a4_order_status',{p_order_id:active.order_id});
  if(error)throw error;if(active?.order_id===data?.order_id){show(data);msg.textContent='';}
 }catch{msg.textContent='Le statut n’a pas pu être actualisé. Aucun paiement n’est confirmé par cet écran.'}
 finally{$('a4-check').disabled=false}
}
async function imagePNG(file){
 if(!file||!mime.includes(file.type)||file.size<=0||file.size>5*1024*1024)throw Error('format');
 let image;
 try{image=await createImageBitmap(file)}catch{throw Error('format')}
 try{
  if(!image.width||!image.height||image.width>10000||image.height>10000||image.width*image.height>36000000)throw Error('dimensions');
  const canvas=document.createElement('canvas');
  let scale=Math.min(1,3508/Math.max(image.width,image.height));
  for(let pass=0;pass<4;pass++){
   canvas.width=Math.max(1,Math.round(image.width*scale));
   canvas.height=Math.max(1,Math.round(image.height*scale));
   const ctx=canvas.getContext('2d',{colorSpace:'srgb'});
   if(!ctx)throw Error('png');
   ctx.imageSmoothingQuality='high';
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!blob||blob.size<=0)throw Error('png');
   if(blob.size<=10*1024*1024)return blob;
   scale*=Math.min(0.88,Math.sqrt(10*1024*1024/blob.size)*0.94);
  }
  throw Error('png');
 }finally{image.close()}
}
function renderPending(){
 const locked=!!pending?.uploaded;
 form.elements.upload.disabled=locked;form.elements.quantity.disabled=locked;form.elements.instructions.disabled=locked;form.elements.zone.disabled=locked;
 $('a4-file-help').textContent=locked?'Fichier joint. La tentative précédente sera reprise sans recréer la commande.':'Une image JPG, PNG ou WebP de 5 Mo maximum. Votre fichier reste privé.';
 if(pending){form.elements.quantity.value=pending.quantity;form.elements.instructions.value=pending.instructions;form.elements.zone.value=pending.zone}
 submit.textContent=locked?'Vérifier et reprendre l’envoi':info?.prepay_available?'Continuer vers le paiement':'Envoyer à l’imprimerie';compute();
}
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('a4-preview-img').removeAttribute('src');$('a4-file-preview').hidden=true;}
form.elements.upload.addEventListener('change',()=>{
 clearPreview();
 const f=form.elements.upload.files[0];
 if(!f)return;
 if(!mime.includes(f.type)||f.size<=0||f.size>5*1024*1024){behavior('file_rejected');msg.textContent='Choisissez une image JPG, PNG ou WebP de 5 Mo maximum.';form.elements.upload.value='';return;}
 behavior('file_ready');
 previewUrl=URL.createObjectURL(f);
 $('a4-preview-name').textContent=f.name;$('a4-preview-img').src=previewUrl;$('a4-file-preview').hidden=false;msg.textContent='';
});
form.elements.quantity.addEventListener('input',compute);
form.onsubmit=async e=>{
 e.preventDefault();if(busy||active)return;
 const q=quantity(),z=form.elements.zone.value;
 if(!pending?.uploaded&&(!compute()||!zoneList.includes(z))){msg.textContent='Vérifiez le minimum et votre zone.';return}
 busy=true;submit.disabled=true;msg.textContent='Préparation de votre fichier…';
 try{
  if(!pending?.uploaded){
   const source=form.elements.upload.files[0],blob=await imagePNG(source);
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await source.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
   if(pending&&pending.digest!==digest)pending=null; // A different file starts a new, still-unsent submission.
   if(!pending)pending={owner:user.id,id:crypto.randomUUID(),quantity:q,zone:z,instructions:form.elements.instructions.value.trim(),uploaded:false,digest};
   else Object.assign(pending,{quantity:q,zone:z,instructions:form.elements.instructions.value.trim()});
   pending.path=user.id+'/'+pending.id+'.png';
   if(!set(orderKey,pending))throw Error('storage');
   const up=await c.storage.from(bucket).upload(pending.path,blob,{contentType:'image/png',upsert:false});
   if(up.error){
    if(String(up.error.statusCode||up.error.status)!=='409'&&up.error.error!=='Duplicate')throw Error('upload');
   }
   pending.uploaded=true;if(!set(orderKey,pending))throw Error('storage');
  }
  msg.textContent='Envoi à l’imprimerie…';
  const {data,error}=await c.rpc('anbalakay_a4_place_order',{p_quantity:pending.quantity,p_instructions:pending.instructions,p_storage_path:pending.path,p_request_id:pending.id,p_zone:pending.zone});
  if(error||!validOrder(data))throw Error('order_uncertain');
  behavior('order_saved');
  del(orderKey);pending=null;form.reset();clearPreview();msg.textContent='';show(data,true);void historyList();
 }catch(error){
  const code=error?.message;
  behavior(['format','dimensions','png'].includes(code)?'file_rejected':'order_error');
  msg.textContent=code==='format'||code==='dimensions'||code==='png'?'Fichier invalide ou trop volumineux. Choisissez un JPG, PNG ou WebP de 5 Mo maximum.':code==='storage'?'Votre navigateur ne peut pas conserver la demande. Le fichier joint n’a pas été effacé.':code==='same_file'?'Sélectionnez le même fichier pour reprendre sans doublon.':code==='upload'?'L’envoi du fichier n’a pas été confirmé. Sélectionnez de nouveau le même fichier et réessayez.':'L’envoi de la commande n’a pas été confirmé. Reprenez la même demande : aucun paiement n’est déclenché.';
 }finally{busy=false;renderPending()}
};
$('a4-check').onclick=()=>void refresh();
$('a4-new').onclick=()=>{
 if(busy||paymentBusy||!info)return;
 clearPayment();active=null;del(activeKey);
 const url=new URL(location.href);
 if(url.searchParams.has('commande')){url.searchParams.delete('commande');history.replaceState(null,'',url.href);}
 result.hidden=true;result.classList.remove('a4-order-paid');panel.hidden=false;
 if(!pending){form.reset();clearPreview();form.elements.quantity.value=Math.max(info.product.minimum_quantity||1,Math.ceil(info.product.minimum_minor/info.product.unit_price_minor));}
 msg.textContent='';renderPending();form.elements.upload.focus();
};
$('a4-switch').onclick=async()=>{await c.auth.signOut({scope:'local'});location.reload()};
login.onsubmit=async e=>{
 e.preventDefault();const b=login.querySelector('button');b.disabled=true;
 try{const {error}=await c.auth.signInWithPassword({email:login.elements.email.value.trim(),password:login.elements.password.value});if(error)throw error;login.elements.password.value='';await init()}
 catch{msg.textContent='Adresse ou mot de passe incorrect.'}finally{b.disabled=false}
};
async function init(){
 try{
  const auth=await c.auth.getUser();user=auth.data?.user||null;
  if(user){$('a4-profile').hidden=false;void mountProfileAvatar(c,user);}
  const {data,error}=await c.rpc('anbalakay_a4_checkout_info');
  if(!error&&validateInfo(data)){
   info=data;
   if(info.prepay_available){$('a4-intro').textContent='Ajoutez votre image et choisissez le nombre de copies. Payez ensuite en ligne, sans attendre l’imprimerie.';$('a4-pay-guidance').textContent='Tu confirmes le paiement uniquement sur la page officielle de ton portefeuille.';}
   $('a4-title').textContent=info.product.name||'Impression A4';$('a4-unit').textContent=htg(info.product.unit_price_minor);$('a4-min').textContent=htg(info.product.minimum_minor);
  }
  if(!user){
   login.hidden=!info&&data?.sign_in_required!==true;msg.textContent=!login.hidden?'Connectez-vous pour envoyer votre commande et consulter son statut.':'L’impression A4 en ligne n’est pas disponible pour le moment.';return
  }
  login.hidden=true;$('a4-switch').hidden=false;
  const saved=get(orderKey);pending=saved?.owner===user.id&&ids.test(saved.id||'')?saved:null;
  const requested=new URLSearchParams(location.search).get('commande');
  if(requested&&ids.test(requested)){
   const r=await c.rpc('anbalakay_a4_order_status',{p_order_id:requested});
   if(!r.error&&validOrder(r.data)){show(r.data);msg.textContent='';void historyList();return}
   msg.textContent='Cette impression n’est pas accessible depuis ce compte.';await historyList();return;
  }
  const remembered=get(activeKey);
  if(remembered?.owner===user.id&&ids.test(remembered.id||'')){
   const r=await c.rpc('anbalakay_a4_order_status',{p_order_id:remembered.id});
   if(!r.error&&validOrder(r.data)){show(r.data);msg.textContent='';void historyList();return}
  }
  if(info){panel.hidden=false;form.elements.quantity.value=Math.max(info.product.minimum_quantity||1,Math.ceil(info.product.minimum_minor/info.product.unit_price_minor));renderPending();msg.textContent=pending?.uploaded?'Une demande attend une confirmation. Reprenez-la sans créer de doublon.':''}
  else msg.textContent='L’impression A4 en ligne n’est pas disponible pour le moment.';
  await historyList(true);
 }catch{msg.textContent='AnbaLakay ne peut pas charger ce service pour le moment.'}
}
void init();