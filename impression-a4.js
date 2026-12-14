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
 awaiting_partner:'Commande reçue. L’imprimerie doit l’accepter. Aucun paiement demandé.',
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
 $('a4-min-note').textContent=valid?'Le prix final est vérifié par AnbaLakay.':info?'Le minimum est de '+htg(info.product.minimum_minor)+'.':'';
 submit.disabled=busy||(!pending?.uploaded&&!valid);
 return valid;
}
function validateInfo(x){
 return x?.enabled===true&&x.product?.currency==='HTG'&&Number.isSafeInteger(x.product?.unit_price_minor)&&x.product.unit_price_minor>0&&Number.isSafeInteger(x.product?.minimum_minor)&&x.product.minimum_minor>0;
}
function validOrder(x){
 return ids.test(x?.order_id||'')&&Object.hasOwn(labels,x.state)&&x.currency==='HTG'&&Number.isSafeInteger(x.total_minor)&&x.total_minor>=0;
}
function show(x,focus=false){
 if(!validOrder(x))throw Error('invalid_order');
 active=x;set(activeKey,{owner:user.id,id:x.order_id});panel.hidden=true;result.hidden=false;
 $('a4-order-total').textContent=htg(x.total_minor);$('a4-order-state').textContent=labels[x.state];
 const allowed=x.state==='ready_to_pay'&&x.wallet_enabled===true&&info?.pilot===true&&x.total_minor===2500;
 wallet.hidden=true;
 if(allowed)void verifyWallet(x.order_id);
 $('a4-wallet-note').textContent=allowed?'Vérification du paiement en ligne…':x.state==='ready_to_pay'?'Le paiement en ligne n’est pas ouvert pour cette commande. Aucun débit n’a été effectué.':'';
 if(focus)$('a4-result-title').focus();
}
async function verifyWallet(id){
 try{
  const {data}=await c.auth.getSession();
  if(!data?.session?.access_token)throw Error('sign_in');
  const r=await fetch('/api/wallet-live-pilot',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({operation:'status'})});
  if(!r.ok)throw Error('unavailable');
  const p=await r.json();
  if(p.order_id!==id||p.mode!=='live'||p.amount!==25||p.currency!=='HTG'||!['ready','creating','pending','processing'].includes(p.state))throw Error('mismatch');
  if(active?.order_id!==id||active?.state!=='ready_to_pay')return;
  wallet.hidden=false;$('a4-wallet-note').textContent='Vérifiez le montant sur la page de paiement avant de confirmer.';
 }catch{
  if(active?.order_id===id&&active?.state==='ready_to_pay')$('a4-wallet-note').textContent='Le paiement en ligne n’est pas ouvert pour cette commande. Aucun nouveau débit n’a été lancé.';
 }
}
async function historyList(){
 const {data,error}=await c.rpc('anbalakay_a4_my_orders');
 if(error||!Array.isArray(data)||!data.some(validOrder))return;
 const list=$('a4-history-list');list.replaceChildren(...data.filter(validOrder).map(x=>{
  const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='a4-secondary';
  const date=typeof x.created_at==='string'&&!Number.isNaN(Date.parse(x.created_at))?new Date(x.created_at).toLocaleDateString('fr-HT')+' · ':'';
  b.textContent=date+htg(x.total_minor)+' · '+labels[x.state];b.onclick=()=>{show(x,true);void refresh()};li.append(b);return li;
 }));
 $('a4-history').hidden=false;
}
async function refresh(){
 if(!active||busy)return;
 $('a4-check').disabled=true;
 try{
  const {data,error}=await c.rpc('anbalakay_a4_order_status',{p_order_id:active.order_id});
  if(error)throw error;show(data);msg.textContent='';
 }catch{msg.textContent='Le statut n’a pas pu être actualisé. Aucun paiement n’est confirmé par cet écran.'}
 finally{$('a4-check').disabled=false}
}
async function imagePNG(file){
 if(!file||!mime.includes(file.type)||file.size<=0||file.size>5*1024*1024)throw Error('format');
 const image=await createImageBitmap(file);
 try{
  if(image.width>10000||image.height>10000||image.width*image.height>36000000)throw Error('dimensions');
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d',{colorSpace:'srgb'}).drawImage(image,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob||blob.size>10*1024*1024)throw Error('png');return blob;
 }finally{image.close()}
}
function renderPending(){
 const locked=!!pending?.uploaded;
 form.elements.upload.disabled=locked;form.elements.quantity.disabled=locked;form.elements.instructions.disabled=locked;form.elements.zone.disabled=locked;
 $('a4-file-help').textContent=locked?'Fichier joint. La tentative précédente sera reprise sans recréer la commande.':'Une image JPG, PNG ou WebP de 5 Mo maximum. Le fichier reste privé.';
 if(pending){form.elements.quantity.value=pending.quantity;form.elements.instructions.value=pending.instructions;form.elements.zone.value=pending.zone}
 submit.textContent=locked?'Vérifier et reprendre l’envoi':'Envoyer à l’imprimerie';compute();
}
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('a4-preview-img').removeAttribute('src');$('a4-file-preview').hidden=true;}
form.elements.upload.addEventListener('change',()=>{
 clearPreview();
 const f=form.elements.upload.files[0];
 if(!f)return;
 if(!mime.includes(f.type)||f.size<=0||f.size>5*1024*1024){msg.textContent='Choisissez une image JPG, PNG ou WebP de 5 Mo maximum.';form.elements.upload.value='';return;}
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
   if(pending&&pending.digest!==digest)throw Error('same_file');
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
  del(orderKey);pending=null;form.reset();clearPreview();msg.textContent='';show(data,true);void historyList();
 }catch(error){
  const code=error?.message;
  msg.textContent=code==='format'||code==='dimensions'||code==='png'?'Fichier invalide ou trop volumineux. Choisissez un JPG, PNG ou WebP de 5 Mo maximum.':code==='storage'?'Votre navigateur ne peut pas conserver la demande. Le fichier joint n’a pas été effacé.':code==='same_file'?'Sélectionnez le même fichier pour reprendre sans doublon.':code==='upload'?'L’envoi du fichier n’a pas été confirmé. Sélectionnez de nouveau le même fichier et réessayez.':'L’envoi de la commande n’a pas été confirmé. Reprenez la même demande : aucun paiement n’est déclenché.';
 }finally{busy=false;renderPending()}
};
$('a4-check').onclick=()=>void refresh();
$('a4-new').onclick=()=>{active=null;del(activeKey);result.hidden=true;panel.hidden=!info;renderPending()};
login.onsubmit=async e=>{
 e.preventDefault();const b=login.querySelector('button');b.disabled=true;
 try{const {error}=await c.auth.signInWithPassword({email:login.elements.email.value.trim(),password:login.elements.password.value});if(error)throw error;login.elements.password.value='';await init()}
 catch{msg.textContent='Adresse ou mot de passe incorrect.'}finally{b.disabled=false}
};
async function init(){
 try{
  const auth=await c.auth.getUser();user=auth.data?.user||null;
  const {data,error}=await c.rpc('anbalakay_a4_checkout_info');
  if(!error&&validateInfo(data)){
   info=data;$('a4-title').textContent=info.product.name||'Impression A4';$('a4-unit').textContent=htg(info.product.unit_price_minor);$('a4-min').textContent=htg(info.product.minimum_minor);
  }
  if(!user){
   login.hidden=!info&&data?.sign_in_required!==true;msg.textContent=!login.hidden?'Connectez-vous pour envoyer votre commande et consulter son statut.':'L’impression A4 en ligne n’est pas disponible pour le moment.';return
  }
  login.hidden=true;
  const saved=get(orderKey);pending=saved?.owner===user.id&&ids.test(saved.id||'')?saved:null;
  const remembered=get(activeKey);
  if(remembered?.owner===user.id&&ids.test(remembered.id||'')){
   const r=await c.rpc('anbalakay_a4_order_status',{p_order_id:remembered.id});
   if(!r.error&&validOrder(r.data)){show(r.data);msg.textContent='';void historyList();return}
  }
  if(info){panel.hidden=false;form.elements.quantity.value=Math.max(info.product.minimum_quantity||1,Math.ceil(info.product.minimum_minor/info.product.unit_price_minor));renderPending();msg.textContent=pending?.uploaded?'Une demande attend une confirmation. Reprenez-la sans créer de doublon.':''}
  else msg.textContent='L’impression A4 en ligne n’est pas disponible pour le moment.';
  void historyList();
 }catch{msg.textContent='AnbaLakay ne peut pas charger ce service pour le moment.'}
}
void init();