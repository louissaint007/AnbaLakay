import{createClient}from'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY),status=document.querySelector('#status');const escape=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));const incoming=new URLSearchParams(location.search),fromQuote=incoming.get('intent')==='quote';const auth=await c.auth.getUser();if(!auth.data.user){const login=new URL('connexion.html',location.href);if(fromQuote)login.search=location.search;location.replace(login.href);throw Error('auth')}const u=auth.data.user;document.body.classList.remove('auth-pending');document.querySelector('#logout').onclick=async()=>{await c.auth.signOut();AnbaQuoteDraft.clearQuote();AnbaQuoteDraft.writeCart([]);location.href='connexion.html'};
const form=document.querySelector('#quote-form'),select=document.querySelector('#products');
const draftNote=document.querySelector('#quote-draft-note');
let pendingDraft=null;
const products=new Map();
function showDraftNote(message){draftNote.hidden=!message;draftNote.textContent=message;}
function syncMinimum(){
 const min=AnbaQuoteDraft.minQuantity(products.get(select.value)?.min_quantity);
 form.elements.quantity.min=String(min);
 if(Number(form.elements.quantity.value)<min)form.elements.quantity.value=String(min);
}
select.addEventListener('change',syncMinimum);
function restoreQuote(){
 if(!fromQuote)return;
 const requested=incoming.get('product'),saved=AnbaQuoteDraft.readQuote();
 pendingDraft=saved&&(!requested||saved.id===requested)?saved:null;
 const id=requested||pendingDraft?.id;
 if(products.has(id)){
  select.value=id;
  if(pendingDraft){
   form.elements.quantity.value=pendingDraft.quantity;
   form.elements.zone.value=pendingDraft.zone;
   form.elements.details.value=pendingDraft.idea;
   showDraftNote('Votre sélection est reprise. Complétez et envoyez votre demande de devis.');
  }else showDraftNote('Votre produit est sélectionné. Complétez les détails de votre demande.');
 }else if(pendingDraft){
  form.elements.quantity.value=pendingDraft.quantity;
  form.elements.zone.value=pendingDraft.zone;
  form.elements.details.value=pendingDraft.idea;
  showDraftNote('Le produit sélectionné n’est plus disponible. Choisissez un autre produit : vos autres détails ont été conservés.');
 }else showDraftNote('Choisissez votre produit et complétez votre demande.');
 syncMinimum();
}
function finishDraft(){
 if(!fromQuote)return;
 if(pendingDraft)AnbaQuoteDraft.completeQuote(pendingDraft.key);
 pendingDraft=null;
 showDraftNote('');
 history.replaceState(null,'',location.pathname+location.hash);
}
async function load({restore=false}={}){
 const [p,q]=await Promise.all([
  c.from('anbalakay_products').select('id,name,min_quantity').eq('is_published',true).eq('is_example',false).order('display_order'),
  c.from('anbalakay_quotes').select('id,quantity,zone,status,quoted_price,created_at,product_id').eq('user_id',u.id).order('created_at',{ascending:false})
 ]);
 if(p.error||q.error){status.textContent='Impossible de charger vos données.';return}
 const selected=select.value;
 products.clear();
 p.data.forEach(x=>products.set(x.id,x));
 select.innerHTML=p.data.length?'<option value="">Choisir un produit</option>'+p.data.map(x=>`<option value="${escape(x.id)}">${escape(x.name)} · minimum ${AnbaQuoteDraft.minQuantity(x.min_quantity)}</option>`).join(''):'<option value="">Aucun produit disponible actuellement</option>';
 form.querySelector('button').disabled=!p.data.length;
 if(products.has(selected))select.value=selected;
 if(restore)restoreQuote();
 syncMinimum();
 document.querySelector('#quotes').innerHTML=q.data.length?q.data.map(x=>`<div class="row"><div><strong>Demande du ${escape(new Date(x.created_at).toLocaleDateString('fr-FR'))}</strong><p>${escape(x.zone)} · ${x.quantity} unité(s)${x.quoted_price?' · '+escape(x.quoted_price)+' HTG':''}</p></div><div><span class="status">${escape(x.status.replaceAll('_',' '))}</span>${x.status==='devis_envoye'?`<button class="row-button" data-accept="${escape(x.id)}">Accepter le devis</button>`:''}</div></div>`).join(''):'<p class="muted">Vous n’avez pas encore envoyé de demande.</p>';
 status.textContent=p.data.length?'Choisissez un produit pour commencer.':'Les premières offres seront ajoutées après validation des partenaires.';
}
let sending=false;
form.onsubmit=async e=>{
 e.preventDefault();
 if(sending)return;
 const f=new FormData(form),q=Number(f.get('quantity')),product=products.get(select.value);
 if(!product){status.textContent='Choisissez un produit disponible.';return}
 const min=AnbaQuoteDraft.minQuantity(product.min_quantity);
 if(!Number.isInteger(q)||q<min||q>100000){status.textContent='Choisissez une quantité entière entre '+min+' et 100 000.';return}
 const details=f.get('details').trim(),zone=f.get('zone').trim(),customer_name=f.get('customer_name').trim(),customer_phone=f.get('customer_phone').trim();
 if(details.length<3||zone.length<2||!customer_name||!customer_phone){status.textContent='Vérifiez votre nom, le téléphone, la zone et les détails de la demande.';return}
 const b=form.querySelector('button');
 sending=true;b.disabled=true;
 try{
  const {error}=await c.from('anbalakay_quotes').insert({user_id:u.id,product_id:product.id,quantity:q,zone,details,customer_name,customer_phone});
  if(error)throw error;
 }catch{
  status.textContent='La demande n’a pas pu être confirmée. Vérifiez vos demandes avant de réessayer.';
  sending=false;b.disabled=false;
  return;
 }
 finishDraft();
 form.reset();
 try{await load()}catch{}
 status.textContent='Votre demande a été envoyée.';
 sending=false;b.disabled=!products.size;
};
await load({restore:true});

document.addEventListener('click',async e=>{const b=e.target.closest('[data-accept]');if(!b)return;b.disabled=true;const {data,error}=await c.rpc('accept_anbalakay_quote',{quote_id:b.dataset.accept});if(error||!data){status.textContent='Le devis ne peut pas être accepté. Actualisez la page.';b.disabled=false;return}await load();await loadOrders();status.textContent='Devis accepté et commande créée. Aucun paiement n’a encore été effectué.'});

async function loadOrders(){const out=document.querySelector('#client-orders');const {data,error}=await c.from('anbalakay_orders').select('id,product_name,quantity,status,payment_status,amount_htg,created_at,anbalakay_checkout_tests(status),anbalakay_deliveries(destination,status)').order('created_at',{ascending:false}).limit(100);if(error){out.textContent='Impossible de charger les commandes.';return}out.innerHTML=data.length?data.map(o=>`<div class="row"><div><strong>${escape(o.product_name)} · ${o.quantity} unité(s)</strong><p>${escape(o.amount_htg)} HTG · ${escape(o.status.replaceAll('_',' '))} · ${escape(o.payment_status.replaceAll('_',' '))}</p>${o.anbalakay_deliveries?`<p>Livraison : ${escape(o.anbalakay_deliveries.destination)} · ${escape(o.anbalakay_deliveries.status.replaceAll('_',' '))}</p>`:''}${o.anbalakay_checkout_tests?`<p>Simulation : ${escape(o.anbalakay_checkout_tests.status)} · aucun paiement réel</p>${['creating','processing','unknown'].includes(o.anbalakay_checkout_tests.status)?`<button class="row-button" data-reconcile="${escape(o.id)}">Vérifier la simulation</button>`:''}`:`<button class="row-button" data-checkout-test="${escape(o.id)}">Simuler le paiement</button><p>Mode test : aucun argent réel.</p>`}</div></div>`).join(''):'<p class="muted">Aucune commande pour le moment.</p>'};await loadOrders();

document.addEventListener('click',async e=>{const b=e.target.closest('[data-checkout-test]');if(!b)return;b.disabled=true;status.textContent='Simulation en cours…';try{const {data:{session}}=await c.auth.getSession();if(!session)throw Error('session');const response=await fetch('/api/checkout-sandbox',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({order_id:b.dataset.checkoutTest})});const result=await response.json();if(!response.ok){status.textContent=result.error==='sandbox_checkout_not_configured'?'Simulation indisponible : configuration en cours.':result.error==='attempt_exists'?'Une simulation existe déjà pour cette commande.':'Simulation non confirmée. Contactez Anbalakay avant de réessayer.';await loadOrders();return}await loadOrders();status.textContent='Simulation '+result.status+' : aucun paiement réel effectué.'}catch{status.textContent='Simulation indisponible. Aucun paiement réel effectué.'}finally{b.disabled=false}});

document.addEventListener('click',async e=>{const b=e.target.closest('[data-reconcile]');if(!b)return;b.disabled=true;status.textContent='Vérification en cours…';try{const {data:{session}}=await c.auth.getSession();const r=await fetch('/api/reconcile-sandbox',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({order_id:b.dataset.reconcile})});const d=await r.json();if(!r.ok||!d.test_mode)throw Error('verify');await loadOrders();status.textContent='Simulation : '+d.status+'. Aucun argent réel.'}catch{status.textContent='Vérification indisponible. Aucun nouveau paiement n’a été créé.'}finally{b.disabled=false}});
