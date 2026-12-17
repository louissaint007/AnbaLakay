import {attachOrderNavigation} from './commande-nav.mjs?v=pickup-1';
import { mountProfile } from './profil.js?v=photo-1';
import{createClient}from'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY),status=document.querySelector('#status');const escape=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));const auth=await c.auth.getUser();if(!auth.data.user){sessionStorage.removeItem('anbalakay-quote');location.replace('connexion.html');await new Promise(()=>{})}const u=auth.data.user;const avatar=document.querySelector('.account-avatar');if(avatar)avatar.textContent=(u.user_metadata?.full_name||u.email||'A').trim().charAt(0).toUpperCase()||'A';let activeDraft=null,draftUnavailable=false;try{activeDraft=JSON.parse(sessionStorage.getItem('anbalakay-quote')||'null')}catch{activeDraft=null}document.body.classList.remove('auth-pending');
void mountProfile(c,u);
const settings=document.querySelector('#account-settings');
const showSettings=()=>{if(location.hash==='#account-settings')settings.open=true};
window.addEventListener('hashchange',showSettings);
document.querySelectorAll('a[href="#account-settings"]').forEach(a=>a.addEventListener('click',()=>{settings.open=true;const menu=a.closest('.account-menu');if(menu)menu.open=false}));
showSettings();
document.querySelector('#logout').onclick=async()=>{await c.auth.signOut();location.href='connexion.html'};
const lbl={a_confirmer:'À confirmer',en_preparation:'En préparation',pret:'Prête',remis:'Remise',annule:'Annulée',non_paye:'Non payée',paye:'Payée',nouveau:'Reçue',en_etude:'En cours d’étude',devis_envoye:'Prix proposé',accepte:'Accepté',a_planifier:'À planifier',planifiee:'Planifiée',en_route:'En route',remise:'Remise',annulee:'Annulée'};
const statusLabel=x=>Object.hasOwn(lbl,x)?lbl[x]:String(x??'').replaceAll('_',' ')||'Non renseigné';
const badge=x=>'<span class="account-badge account-badge--'+(['payee','paye','remis','remise','accepte'].includes(x)?'success':['annule','annulee'].includes(x)?'danger':['en_preparation','pret','en_route','devis_envoye','en_etude'].includes(x)?'progress':'neutral')+'">'+escape(statusLabel(x))+'</span>';
const orderDate=x=>new Date(x).toLocaleDateString('fr-HT',{day:'numeric',month:'short',year:'numeric'});
const totalHtg=x=>new Intl.NumberFormat('fr-HT',{maximumFractionDigits:2}).format(Number(x)||0)+' HTG';
async function load(){const [p,q]=await Promise.all([c.from('anbalakay_products').select('id,name,min_quantity').eq('is_published',true).eq('is_example',false).eq('service_type','impression').order('display_order'),c.from('anbalakay_quotes').select('id,quantity,zone,status,quoted_price,quoted_product_price,quoted_delivery_fee,fulfilment,created_at,product_id').eq('is_direct_a4',false).eq('user_id',u.id).order('created_at',{ascending:false})]);if(p.error||q.error){status.textContent='Impossible de charger vos données.';document.querySelector('#quotes').textContent='Impossible de charger les demandes.';return}const sel=document.querySelector('#products');sel.innerHTML=p.data.length?'<option value="">Choisir un produit</option>'+p.data.map(x=>`<option value="${escape(x.id)}" data-min="${x.min_quantity}">${escape(x.name)} · minimum ${x.min_quantity}</option>`).join(''):'<option value="">Aucun produit disponible actuellement</option>';document.querySelector('#quote-form button').disabled=!p.data.length;if(activeDraft)document.querySelector('#new-quote').open=true;if(activeDraft&&!p.data.some(x=>x.id===activeDraft.id)){draftUnavailable=true;activeDraft=null;sessionStorage.removeItem('anbalakay-quote');}if(activeDraft){sel.value=activeDraft.id;const form=document.querySelector('#quote-form');form.elements.quantity.value=activeDraft.quantity||1;const zone=form.elements.zone;zone.value=[...zone.options].find(o=>o.value.replace(/[–—]/g,'-')===(activeDraft.zone||'').replace(/[–—]/g,'-'))?.value||'';form.elements.fulfilment.value=activeDraft.fulfilment||'pickup';form.elements.details.value=(activeDraft.idea||(activeDraft.artworkId?'Personnalisation selon le visuel joint.':'Commande sans précision.'))+(activeDraft.fulfilment==='delivery'?'\nLivraison demandée : prix à confirmer.':'\nRetrait souhaité.');if(activeDraft.artworkId)document.querySelector('#artwork-note').textContent='Votre visuel sera joint à cette demande.'}document.querySelector('#quotes').innerHTML=q.data.length?q.data.map(x=>`<div class="account-row"><div class="account-row-header"><strong>Demande du ${escape(new Date(x.created_at).toLocaleDateString('fr-FR'))}</strong>${badge(x.status)}</div><p>${escape(x.zone)} · ${x.quantity} unité(s)${x.quoted_price?' · Total '+escape(x.quoted_price)+' HTG':''}</p>${x.quoted_product_price?`<p>Produits : ${escape(x.quoted_product_price)} HTG · Livraison : ${escape(x.quoted_delivery_fee||0)} HTG</p>`:''}${x.status==='devis_envoye'?`<button class="row-button" data-accept="${escape(x.id)}">Confirmer le prix proposé</button>`:''}</div>`).join(''):'<p class="account-empty muted">Vous n’avez pas encore envoyé de demande de commande.</p>';status.textContent=draftUnavailable?'Ce produit n’est plus disponible. Votre panier est conservé.':activeDraft?'Vérifiez votre demande de commande avant de l’envoyer.':p.data.length?'Choisissez un produit pour commencer.':'Les premières offres seront ajoutées après validation des partenaires.'}
document.querySelector('#quote-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),select=document.querySelector('#products'),q=Number(f.get('quantity')),min=Number(select.selectedOptions[0]?.dataset.min||1);if(q<min){status.textContent='La quantité minimale est de '+min+'.';return}if(activeDraft?.artworkId&&f.get('product_id')!==activeDraft.id){status.textContent='Le visuel est lié au produit choisi. Revenez à la boutique pour créer une autre demande.';return}const b=e.target.querySelector('button');b.disabled=true;let path=null,created=false;try{if(activeDraft?.artworkId){const blob=await window.anbaArtwork.get(activeDraft.artworkId);if(!blob)throw Error('artwork_missing');path=u.id+'/'+crypto.randomUUID()+'.png';const uploaded=await c.storage.from('anbalakay-quote-artwork').upload(path,blob,{contentType:'image/png',upsert:false});if(uploaded.error)throw uploaded.error;const result=await c.rpc('anbalakay_submit_artwork_quote_v2',{p_product:f.get('product_id'),p_quantity:q,p_zone:f.get('zone').trim(),p_details:f.get('details').trim(),p_name:f.get('customer_name').trim(),p_phone:f.get('customer_phone').trim(),p_path:path,p_fulfilment:f.get('fulfilment')});if(result.error||!result.data)throw result.error||Error('submit');created=true;await window.anbaArtwork.remove(activeDraft.artworkId).catch(()=>{});}else{const result=await c.from('anbalakay_quotes').insert({user_id:u.id,product_id:f.get('product_id'),quantity:q,zone:f.get('zone').trim(),details:f.get('details').trim(),customer_name:f.get('customer_name').trim(),customer_phone:f.get('customer_phone').trim(),fulfilment:f.get('fulfilment')});if(result.error)throw result.error;created=true}draftUnavailable=false;if(activeDraft){try{const saved=JSON.parse(sessionStorage.getItem('anbalakay-selection')||'[]');const i=saved.findIndex(x=>activeDraft.artworkId?x.artworkId===activeDraft.artworkId:x.id===activeDraft.id&&!x.artworkId);if(i>=0){saved.splice(i,1);sessionStorage.setItem('anbalakay-selection',JSON.stringify(saved))}}catch{}}activeDraft=null;sessionStorage.removeItem('anbalakay-quote');document.querySelector('#artwork-note').textContent='';e.target.reset();await load();status.textContent='Votre demande a été envoyée.'}catch(error){if(path&&!created)await c.storage.from('anbalakay-quote-artwork').remove([path]).catch(()=>{});status.textContent=error?.message==='artwork_missing'?'Le visuel n’est plus disponible sur cet appareil. Recréez-le avant d’envoyer la demande.':'La demande ou son visuel n’a pas pu être envoyé. Réessayez.'}finally{b.disabled=false}};await load();

document.addEventListener('click',async e=>{const b=e.target.closest('[data-accept]');if(!b)return;b.disabled=true;const {data,error}=await c.rpc('accept_anbalakay_quote',{quote_id:b.dataset.accept});if(error||!data){document.querySelector('#account-feedback').textContent='Le prix n’a pas pu être confirmé. Actualisez la page.';b.disabled=false;return}await load();await loadOrders();document.querySelector('#account-feedback').textContent='Prix confirmé. La commande a été créée, mais aucun paiement n’a été effectué.'});

const returnQuery=new URLSearchParams(location.search);
const monCashReturn=['moncash','natcash'].includes(returnQuery.get('retour'));
const checkableA4=o=>(o?.state==='awaiting_payment'&&o.prepay_enabled===true)||(o?.state==='ready_to_pay'&&o.wallet_enabled===true);
const paidA4=o=>['paid','paid_awaiting_partner'].includes(o.state);
let paymentChecks=[];
if(monCashReturn)history.replaceState(history.state,'',location.pathname+'?retour=moncash'+location.hash);
function recentMonCashOrder(){
 try{
  const saved=JSON.parse(localStorage.getItem('anba-a4-moncash-return:'+u.id)||'null');
  return saved&&Number.isFinite(saved.at)&&Date.now()-saved.at>=0&&Date.now()-saved.at<86400000&&typeof saved.id==='string'?saved.id:null;
 }catch{return null}
}
function reconcileMonCash(order,row){
 const note=document.createElement('p');note.setAttribute('role','status');row.querySelector('.account-order-content').append(note);
 const button=document.createElement('button');button.type='button';button.className='row-button';button.textContent='Vérifier le paiement';row.querySelector('.account-order-content').append(button);
 let finished=false,lastCheck=0;
 async function check(automatic=false){
  const now=Date.now();
  if(finished||button.disabled||!row.isConnected||(automatic&&now-lastCheck<20000))return;
  lastCheck=now;
  button.disabled=true;note.textContent='Vérification du paiement…';
  try{
   const {data}=await c.auth.getSession();
   const token=data?.session?.access_token;if(!token)throw Error('session');
   const prepay=order.state==='awaiting_payment';
   const response=await fetch(prepay?'/api/a4-prepay':'/api/wallet-live-pilot',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({operation:'status',...(prepay?{order_id:order.order_id}:{})})});
   const v=await response.json();
   if(!response.ok||v.order_id!==order.order_id||v.mode!=='live'||!(prepay?['moncash','natcash']:['moncash']).includes(v.method)||v.currency!=='HTG'||Math.round(Number(v.amount)*100)!==order.total_minor)throw Error('evidence');
   if(v.state==='completed'){
    const badge=row.querySelector('.account-badge');badge.textContent=prepay?'Payée · en attente de l’imprimerie':'Payée';badge.className='account-badge account-badge--success';
    row.classList.add('account-order-card--paid');
    note.textContent='Paiement confirmé par AnbaLakay.';finished=true;button.hidden=true;
    return;
   }
   if(v.state==='failed'){
    const badge=row.querySelector('.account-badge');badge.textContent='Paiement non abouti';badge.className='account-badge account-badge--danger';
    note.textContent='La tentative a échoué. Vérifiez votre portefeuille avant une nouvelle commande.';finished=true;button.hidden=true;
   }else if(v.state==='ready'){note.textContent='';}
   else{row.querySelector('.account-badge').textContent='Paiement en attente';note.textContent='Ne payez pas une deuxième fois.';}
  }catch{note.textContent='Le paiement n’a pas pu être vérifié. Ne payez pas une deuxième fois.'}
  finally{button.disabled=false}
 }
 button.onclick=()=>void check();return check;
}
const orderPicture = '<svg viewBox="0 0 32 32" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 4h10l5 5v19H9zM19 4v6h5M12 20l3-3 3 3 2-2 2 2"/><circle cx="14" cy="12" r="1.5"/></svg>';
const orderThumbnail=id=>`<span class="account-order-thumb" data-order-thumb="${escape(id)}" aria-hidden="true">${orderPicture}</span>`;
async function loadOrderThumbnails(container,rows){
 const quotes=[...new Set(rows.map(o=>o.quote_id).filter(id=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id)))];
 if(!quotes.length)return;
 try{
  const {data,error}=await c.from('anbalakay_quote_artworks').select('quote_id,storage_path').eq('user_id',u.id).in('quote_id',quotes);
  if(error||!Array.isArray(data))return;
  const prefix=u.id+'/';
  const byQuote=new Map(data.filter(x=>quotes.includes(x.quote_id)&&typeof x.storage_path==='string'&&x.storage_path.startsWith(prefix)&&/^[0-9a-f-]{36}\.png$/i.test(x.storage_path.slice(prefix.length))).map(x=>[x.quote_id,x.storage_path]));
  const paths=[...new Set(byQuote.values())];if(!paths.length)return;
  const signed=await c.storage.from('anbalakay-quote-artwork').createSignedUrls(paths,300);
  if(signed.error||!Array.isArray(signed.data))return;
  const thumbs=new Map(signed.data.filter(x=>x.signedUrl&&!x.error).map(x=>[x.path,x.signedUrl]));
  const ordered=new Map(rows.map(x=>[x.id,x]));
  container.querySelectorAll('[data-order-thumb]').forEach(box=>{
    const source=thumbs.get(byQuote.get(ordered.get(box.dataset.orderThumb)?.quote_id));if(!source)return;
    const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
    img.addEventListener('load',()=>box.querySelector('svg')?.setAttribute('hidden',''),{once:true});
    img.addEventListener('error',()=>img.remove(),{once:true});img.src=source;box.append(img);
  });
 }catch{/* A private preview is optional; the order remains readable. */}
}

async function loadOrders(){
 const out=document.querySelector('#client-orders');
 const [records,direct]=await Promise.all([c.from('anbalakay_orders').select('id,quote_id,product_name,quantity,status,payment_status,pickup_address,amount_htg,created_at,is_direct_a4,anbalakay_quotes(quoted_product_price,quoted_delivery_fee,fulfilment),anbalakay_deliveries(destination,status)').eq('user_id',u.id).order('created_at',{ascending:false}).limit(100),c.rpc('anbalakay_a4_my_orders')]);
 const listed=Array.isArray(records.data)?records.data:[];
 const data=listed.filter(o=>!o.is_direct_a4), a4Fields=new Map(listed.filter(o=>o.is_direct_a4).map(o=>[o.id,o]));
 const states={payment_failed:'Paiement non abouti',awaiting_payment:'À payer',paid_awaiting_partner:'Payée · en attente de l’imprimerie',awaiting_partner:"En attente de l’imprimerie",ready_to_pay:'À payer',paid:'Payée',unavailable:'Non disponible'};
 const a4=Array.isArray(direct.data)?direct.data.filter(o=>o&&Object.hasOwn(states,o.state)&&typeof o.order_id==='string'&&/^[0-9a-f-]{36}$/i.test(o.order_id)):[];
 attachOrderNavigation(c,'buyer',a4.filter(o=>['ready_to_pay','awaiting_payment'].includes(o.state)).length+data.filter(o=>o.status==='pret').length);
 const chatLink=id=>`<a class="account-inline-link" href="messages-commande.html?role=buyer&amp;commande=${encodeURIComponent(id)}">Messages</a>`;
 const visibleIds=new Set([...data.map(o=>o.id),...a4.map(o=>o.order_id)]);
 const directRows=a4.map(o=>{
  const quantity=Number(a4Fields.get(o.order_id)?.quantity||o.quantity);
  const pages=Number.isSafeInteger(quantity)&&quantity>0?quantity+' '+(quantity===1?'page':'pages'):'';
  const pickupLabel={pret:'Prête pour le retrait',remis:'Retrait confirmé'}[o.pickup_status]||'';
  const pickupLink=paidA4(o)&&o.state==='paid'?`<a class="account-inline-link" href="retrait.html?commande=${encodeURIComponent(o.order_id)}">${pickupLabel||'Voir le retrait'}</a>`:'';
  return `<article class="account-row account-order-card${paidA4(o)?' account-order-card--paid':''}" id="commande-${escape(o.order_id)}" tabindex="-1">${orderThumbnail(o.order_id)}<div class="account-order-content"><div class="account-row-header"><strong>Impression A4</strong><span class="account-badge account-badge--${paidA4(o)?'success':['unavailable','payment_failed'].includes(o.state)?'danger':'progress'}">${states[o.state]}</span></div><p>${pages?escape(pages)+' · ':''}${escape(orderDate(o.created_at))} · <b>${escape(totalHtg(Number(o.total_minor)/100))}</b></p><a class="account-inline-link account-order-link" href="impression-a4.html?commande=${encodeURIComponent(o.order_id)}">Suivre cette impression <span aria-hidden="true">›</span></a> ${pickupLink}</div></article>`;
 }).join('');
 const issue=records.error||direct.error?'<p class="account-empty" role="status">Certaines commandes n’ont pas pu être chargées.</p>':'';
 out.innerHTML=data.length||directRows||issue?directRows+issue+data.map(o=>`<div class="account-row account-order-card${o.payment_status==='paye'?' account-order-card--paid':''}">${orderThumbnail(o.id)}<div class="account-order-content"><div class="account-row-header"><strong>${escape(o.product_name)} · ${escape(o.quantity)} unité(s)</strong>${badge(o.status)}</div><p>${escape(orderDate(o.created_at))} · ${escape(totalHtg(o.amount_htg))} · ${escape(statusLabel(o.payment_status))}</p>${o.anbalakay_quotes?.quoted_product_price?`<p>Produits : ${escape(o.anbalakay_quotes.quoted_product_price)} HTG · Livraison : ${escape(o.anbalakay_quotes.quoted_delivery_fee||0)} HTG</p>`:''}${o.anbalakay_quotes?.fulfilment==='pickup'?`<p>Retrait chez l’imprimeur</p>${o.pickup_address&&o.status!=='annule'?`<p>Point de retrait : ${escape(o.pickup_address)}</p>`:''}${o.status==='pret'&&o.pickup_address?'<p>Votre commande est prête à être retirée.</p>':['a_confirmer','en_preparation','pret'].includes(o.status)?'<p>Attendez la confirmation du point de retrait avant de vous déplacer.</p>':''}`:o.anbalakay_deliveries?`<p>Livraison : ${escape(o.anbalakay_deliveries.destination)} · ${escape(statusLabel(o.anbalakay_deliveries.status))}</p>` :''}${['en_preparation','pret','remis'].includes(o.status)?chatLink(o.id):''}</div></div>`).join(''):'<div class="account-empty"><p>Aucune commande pour le moment.</p><a class="account-inline-link" href="index.html#collections">Voir les produits</a></div>';void loadOrderThumbnails(out, listed.filter(o=>visibleIds.has(o.id)));
 const savedId=recentMonCashOrder(),now=Date.now();
 paymentChecks=a4.filter(checkableA4).flatMap(o=>{
  const row=document.getElementById('commande-'+o.order_id);if(!row)return [];
  const age=now-Date.parse(o.created_at);
  return [{id:o.order_id,recent:age>=0&&age<7200000,check:reconcileMonCash(o,row)}];
 });
 const automatic=paymentChecks.filter(x=>x.id===savedId||x.recent).sort((x,y)=>Number(y.id===savedId)-Number(x.id===savedId)).slice(0,3);
 paymentChecks=automatic;
 for(const item of automatic)void item.check(true);
};await loadOrders();
window.addEventListener('focus',()=>{for(const item of paymentChecks)void item.check(true);});

if(monCashReturn){
 const id=recentMonCashOrder();
 const row=id?document.getElementById('commande-'+id):null;
 const out=document.querySelector('#client-orders');
 if(row){
  history.replaceState(history.state,'',location.pathname+'?retour=moncash#'+row.id);
  row.focus();row.scrollIntoView({block:'nearest'});

 }else{
  const note=document.createElement('p');note.setAttribute('role','status');
  note.textContent='Retrouvez votre commande ci-dessous pour vérifier son paiement. Ne payez pas une deuxième fois.';
  out.prepend(note);
  out.scrollIntoView({block:'nearest'});
 }
}
