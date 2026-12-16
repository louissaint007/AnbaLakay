let items=[{name:'T-shirt personnalisé',cat:'À porter',price:'1 050',bg:'#e8d1c0',type:'shirt',tag:'À PERSONNALISER'},{name:'Casquette personnalisée',cat:'À porter',price:'850',bg:'#dcdcc4',type:'cap',tag:'VOTRE STYLE'},{name:'Tasse personnalisée',cat:'À offrir',price:'sur devis',bg:'#e8c3ae',type:'mug',tag:'À OFFRIR'},{name:'Gobelet personnalisé',cat:'À offrir',price:'750',bg:'#e5ddc9',type:'cup',tag:'À PERSONNALISER'},{name:'Tableau PVC',cat:'À afficher',price:'sur devis',bg:'#c6d4c2',type:'frame',tag:'VOS SOUVENIRS'}];
const illustrations={shirt:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M60 30 80 26Q100 42 120 26l20 4 40 31-20 30-18-11v91H58V80L40 91 20 61z" fill="#f8f5e8" stroke="#ded6c7" stroke-width="2"/><text x="100" y="98" text-anchor="middle" fill="#df7958" font-size="14" font-weight="bold">BONJOU</text><text x="100" y="116" text-anchor="middle" fill="#df7958" font-size="16" font-weight="bold">LAKAY ✳</text></svg>`,cap:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M39 115c0-48 26-72 64-72 36 0 59 26 59 72z" fill="#e4ad86" stroke="#c78e6b" stroke-width="2"/><path d="M39 115q52-10 123 0l18 16q-55 21-108 7-24-6-33-23" fill="#cc8b68"/><path d="M103 43v65" stroke="#ca9375" fill="none"/><text x="105" y="92" text-anchor="middle" fill="#fff7e8" font-size="16" font-weight="bold">✳</text></svg>`,mug:`<svg viewBox="0 0 200 200" aria-hidden="true"><ellipse cx="109" cy="160" rx="58" ry="8" fill="#ddd8cf"/><path d="M65 72h-12q-33 0-29 32 3 21 41 21" fill="none" stroke="#dfd9cf" stroke-width="13"/><path d="M62 53h91v87q0 17-45 17t-46-17z" fill="#fcfaf5" stroke="#dfd9cf"/><ellipse cx="107.5" cy="53" rx="45.5" ry="9" fill="#e5ddd1"/><ellipse cx="107.5" cy="54" rx="38" ry="5" fill="#d9cfc2"/></svg>`,cup:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M59 50h82l-10 106q-31 13-62 0z" fill="#fbf8ee" stroke="#ded9ca" stroke-width="2"/><path d="M55 50h90l-5-14H61z" fill="#597964"/><path d="M100 39V13" stroke="#597964" stroke-width="5"/><text x="100" y="101" text-anchor="middle" fill="#e37a59" font-size="13" font-weight="bold">BONJOU</text><text x="100" y="119" text-anchor="middle" fill="#e37a59" font-size="16">✳</text></svg>`,frame:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M44 43h112l3 3v117H47l-3-3z" fill="#b4a69c"/><rect x="44" y="43" width="112" height="117" fill="#e7ae91"/><circle cx="115" cy="78" r="20" fill="#f6dfb0"/><path d="M44 145 81 93l25 26 17-15 33 41v15H44z" fill="#52745e"/><path d="M44 150 88 123l22 17 25-17 21 16v21H44z" fill="#345945"/></svg>`};
const exampleItems=items.slice();const localDemo=['localhost','127.0.0.1'].includes(location.hostname);let selection=[];try{const saved=JSON.parse(sessionStorage.getItem('anbalakay-selection')||'[]');if(Array.isArray(saved))selection=saved.filter(line=>line&&(localDemo||line.example!==true))}catch{}let activeService='Impression',activeSlug='impression',vitrine=null,directA4Id=null,catalogueReady=false,catalogueFailed=false;
let resolvePrintCatalogue;const printCatalogue=new Promise(resolve=>{resolvePrintCatalogue=resolve});
document.addEventListener('anba-a4-enabled',event=>{if(typeof event.detail?.productId!=='string')return;directA4Id=event.detail.productId;render()});const saveSelection=()=>{try{sessionStorage.setItem('anbalakay-selection',JSON.stringify(selection))}catch{}};const numberPrice=v=>{const n=Number(String(v??'').replace(/[^0-9,.]/g,'').replace(',','.'));return Number.isFinite(n)&&n>0?n:null};const $=s=>document.querySelector(s);const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const productDialog=$('#product-dialog'),cartDialog=$('#cart-dialog');
function render(){
 const visible=items.filter(x=>(x.serviceType||'impression')===activeSlug&&(!directA4Id||x.id!==directA4Id));
 const sorted=vitrine?vitrine.featuredFirst(visible):visible;
 const available=sorted.filter(x=>x.example===false),samples=sorted.filter(x=>x.example!==false);
 const card=(x,sample)=>`<article class="product shop-card${sample?' shop-card-preview':''}"><div class="product-art"><span class="pill">${escapeHtml(sample?'Inspiration':x.featured?'En vedette':x.cat||'Impression')}</span>${x.id===copyA4Id ? copyA4Art : x.mediaUrl ? (x.mediaType === "video" ? `<video class="product-photo" src="${escapeHtml(x.mediaUrl)}" controls muted playsinline preload="metadata" aria-label="Vidéo de ${escapeHtml(x.name)}"></video>` : `<img class="product-photo" src="${escapeHtml(x.mediaUrl)}" alt="${escapeHtml(x.name)}" loading="lazy">`) : (x.type === "cup" ? '<img class="product-photo" src="gobelet-reference.png" alt="Gobelet blanc avec poignée et couvercle">' : illustrations[x.type])}<span class="product-decor" aria-hidden="true"></span></div><div class="shop-card-body"><h3>${escapeHtml(x.name)}</h3><p>${sample?'Aperçu uniquement':x.price==='sur devis'?'Prix à confirmer':'Dès '+escapeHtml(x.price)+' HTG'}</p><button class="card-link" type="button" data-product="${escapeHtml(x.id||x.type)}" aria-label="Découvrir ${escapeHtml(x.name)}">${sample?'Voir le modèle':'Voir l’offre'}<span aria-hidden="true"> →</span></button></div></article>`;
 const preview=document.querySelector('#catalog-ideas');
 document.querySelector('#products').innerHTML=available.length?available.map(x=>card(x,false)).join(''):(directA4Id||!catalogueReady||catalogueFailed)?'':`<div class="service-empty" role="status"><strong>Aucune offre disponible pour le moment.</strong><p>${samples.length?'Les modèles ci-dessous donnent des idées pour vos futures impressions.':'De nouvelles offres seront affichées après validation des partenaires.'}</p></div>`;
 if(preview){preview.hidden=!samples.length;preview.querySelector('.products').innerHTML=samples.map(x=>card(x,true)).join('')}
 document.querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>openProduct(b.dataset.product))
}
const copyA4Art='<div class="copy-card-art" aria-hidden="true"><div><svg viewBox="0 0 120 152" fill="none" aria-hidden="true"><circle cx="79" cy="43" r="19" fill="#e9815a"/><path d="M7 126V104L41 70l27 24 17-15 28 29v18H7Z" fill="#a5af8c"/><path d="M7 126v-8l37-26 22 14 21-5 26 15v10H7Z" fill="#355744"/><path d="M7 137h70M7 143h43" stroke="#c4cbbe" stroke-width="2" stroke-linecap="round"/></svg></div></div>';
const copyA4Id='29af911d-cc63-4dbe-a09a-83c98e62e88d';
async function a4ImagePng(file){
 const maxInput=5*1024*1024,maxOutput=10*1024*1024;
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>maxInput)throw Error('Choisissez une image JPG, PNG ou WebP de 5 Mo maximum.');
 let image;
 try{image=await createImageBitmap(file)}catch{throw Error('Cette image ne peut pas être ouverte. Essayez un autre fichier.')}
 try{
  if(image.width*image.height>30000000||Math.max(image.width,image.height)>12000)throw Error('Cette image est trop grande. Choisissez une image de 30 mégapixels maximum.');
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const context=canvas.getContext('2d');if(!context)throw Error('Impossible de préparer l’image sur cet appareil.');
  context.drawImage(image,0,0);
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!png||png.size>maxOutput)throw Error('Le fichier préparé est trop lourd. Essayez une image plus légère.');
  return png;
 }finally{image.close()}
}
function openCopyA4(x){
 $('#dialog-content').innerHTML=`<div class="copy-studio">
  <figure class="copy-visual"><span class="copy-format">A4 · 210 × 297 mm</span><div class="copy-sheet"><div class="copy-placeholder"><svg viewBox="0 0 120 152" fill="none" aria-hidden="true"><circle cx="79" cy="43" r="19" fill="#e9815a"/><path d="M7 126V104L41 70l27 24 17-15 28 29v18H7Z" fill="#a5af8c"/><path d="M7 126v-8l37-26 22 14 21-5 26 15v10H7Z" fill="#355744"/><path d="M7 137h70M7 143h43" stroke="#c4cbbe" stroke-width="2" stroke-linecap="round"/></svg></div><img class="copy-preview" alt="Aperçu de l’image à imprimer" hidden></div><figcaption>Aperçu indicatif · Sans recadrage</figcaption></figure>
  <div class="copy-content">
   <p class="copy-kicker">IMPRESSION LOCALE</p><h2 id="copy-a4-title">Copie A4</h2>
   <p class="copy-intro">Ton image, imprimée sur une feuille A4.</p>
   <p class="copy-pickup"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/></svg><span><b>Retrait à Lalue</b><br>Gladimy’s Enterprise</span></p>
   <form id="copy-a4-form">
    <label class="copy-upload"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" stroke-linecap="round" stroke-linejoin="round"/></svg><span><b id="copy-file-label">Choisir une image</b><small id="copy-file-help">JPG, PNG ou WebP · 5 Mo max.</small></span><input type="file" name="print_image" aria-labelledby="copy-file-label" aria-describedby="copy-file-help" accept="image/jpeg,image/png,image/webp" required></label>
    <p id="copy-a4-status" role="status" aria-live="polite"></p>
    <div class="copy-summary"><label>Nombre de feuilles<input name="quantity" type="number" min="${Number(x.minQuantity)||1}" max="100000" value="${Number(x.minQuantity)||1}" required></label><div class="copy-total"><span>${escapeHtml(x.price)} HTG / feuille</span><output id="copy-a4-total" aria-label="Total des impressions">${escapeHtml(x.price)} HTG</output></div></div>
    <button class="copy-add" type="submit">Ajouter au panier <span aria-hidden="true">→</span></button>
   </form>
  </div></div>`;
 const form=$('#copy-a4-form'),file=form.elements.print_image,status=$('#copy-a4-status'),button=form.querySelector('button');
 const preview=$('.copy-preview'),placeholder=$('.copy-placeholder'),fileLabel=$('#copy-file-label'),quantityInput=form.elements.quantity;
 let previewURL='';
 const clearPreview=()=>{if(previewURL)URL.revokeObjectURL(previewURL);previewURL='';preview.removeAttribute('src');preview.hidden=true;placeholder.hidden=false};
 productDialog.setAttribute('aria-labelledby','copy-a4-title');
 productDialog.addEventListener('close',()=>{clearPreview();productDialog.removeAttribute('aria-labelledby')},{once:true});
 quantityInput.oninput=()=>{$('#copy-a4-total').textContent=quantityInput.validity.valid&&quantityInput.value
  ?(numberPrice(x.price)*Number(quantityInput.value)).toLocaleString('fr-FR')+' HTG':'—'};
 file.onchange=()=>{
  clearPreview();const chosen=file.files[0];status.textContent='';fileLabel.textContent=chosen?'Remplacer l’image':'Choisir une image';
  if(!chosen)return;
  if(!['image/jpeg','image/png','image/webp'].includes(chosen.type)||chosen.size<1||chosen.size>5*1024*1024){
   status.textContent='Choisis une image JPG, PNG ou WebP de 5 Mo maximum.';file.value='';fileLabel.textContent='Choisir une image';return;
  }
  status.textContent=chosen.name;
  previewURL=URL.createObjectURL(chosen);preview.src=previewURL;preview.hidden=false;placeholder.hidden=true;
 };
 preview.onerror=()=>{clearPreview();file.value='';fileLabel.textContent='Choisir une image';status.textContent='Impossible d’ouvrir cette image. Essaie un autre fichier.'};
 form.onsubmit=async e=>{
  e.preventDefault();if(button.disabled)return;
  const original=file.files[0],quantity=form.elements.quantity.value;
  button.disabled=true;file.disabled=true;status.textContent='Préparation de l’image…';let artworkId;
  const current=()=>productDialog.open&&form.isConnected;
  try{
   const png=await a4ImagePng(original);if(!current())return;
   if(!window.anbaArtwork)throw Error('Le stockage local des images n’est pas disponible. Rechargez la page.');
   artworkId=crypto.randomUUID();
   await window.anbaArtwork.put(artworkId,png);
   if(!current()){await window.anbaArtwork.remove(artworkId).catch(()=>{});return}
   selection.push({id:x.id,name:'Copie A4',thumbType:x.type,quantity,zone:'Lalue',idea:'Impression sur feuille A4 à partir de l’image jointe, sans recadrage demandé.',fulfilment:'pickup',example:false,unitPrice:numberPrice(x.price),artworkId});
   $('#count').textContent=selection.length;saveSelection();productDialog.close();renderCart();cartDialog.showModal();
  }catch(error){if(current())status.textContent=error instanceof Error&&error.message&&!(error instanceof DOMException)?error.message:'Impossible de joindre cette image. Vérifiez que le stockage local est autorisé.'}
  finally{button.disabled=false;file.disabled=false}
 };
 productDialog.showModal();
}
function openProduct(key){
 const x=items.find(y=>(y.id||y.type)===key);if(!x)return;
 if(x.id===copyA4Id&&x.example===false){if(directA4Id){location.href='impression-a4.html';return;}openCopyA4(x);return;}
 if((x.printSpec||['cup','mug','frame'].includes(x.type))&&(x.serviceType||'impression')==='impression'&&x.customizationType!=='none'&&window.openPrintDesigner){window.openPrintDesigner(x);return;}
 const minimum=Number(x.minQuantity)||1;
 const media=x.mediaUrl?(x.mediaType==='video'?`<video src="${escapeHtml(x.mediaUrl)}" muted controls playsinline preload="metadata" aria-label="Vidéo de ${escapeHtml(x.name)}"></video>`:`<img alt="${escapeHtml(x.name)}" src="${escapeHtml(x.mediaUrl)}">`):(illustrations[x.type]||'');
 const price=numberPrice(x.price)?`${escapeHtml(x.price)} HTG par unité`:'Prix sur devis';
 const preview=x.example!==false&&!localDemo;
 const details=preview?'Ce modèle donne une idée du rendu. Il n’est pas à vendre pour le moment.':'Le prix final est confirmé avant tout paiement.';
 $('#dialog-content').innerHTML=`<div class="product-sheet"><figure class="product-visual" aria-label="Aperçu du produit">${media}</figure><div class="product-purchase"><p class="purchase-kicker">${escapeHtml(x.cat||'Impression locale')}</p><h2>${escapeHtml(x.name)}</h2>${preview?'<p class="shop-preview-tag">Modèle d’inspiration</p>':`<p class="purchase-price">${price}</p>`}<p class="purchase-note">${details}${x.leadTime?' Délai indicatif : '+escapeHtml(x.leadTime)+'.':''}</p>${x.pickup?`<p class="purchase-note">Retrait : ${escapeHtml(x.pickup.name)} · ${escapeHtml(x.pickup.zone)}${x.pickup.address?' · '+escapeHtml(x.pickup.address):''}. ${x.pickup.latitude!=null && x.pickup.longitude!=null ? `<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(x.pickup.latitude+','+x.pickup.longitude)}">Voir sur la carte</a>` : ''}</p>`:''}${preview?'<button type="button" class="shop-secondary" id="return-to-ideas">Retour au catalogue</button>':`<form class="product-form" id="idea-form"><label>Quantité<input name="quantity" type="number" min="${minimum}" max="100000" value="${minimum}" inputmode="numeric" required></label><label>Comment le récupérer ?<select name="fulfilment"><option value="pickup">Retrait</option><option value="delivery">Livraison</option></select></label><label class="span-form" data-delivery-zone hidden><span>Votre zone <small>(facultative)</small></span><select name="zone"><option value="">Choisir plus tard</option><option>Pétion-Ville</option><option>Bourdon</option><option>Lalue</option><option>Turgeau</option><option>Canapé-Vert</option><option>Delmas — à vérifier</option><option>Autre zone — à vérifier</option></select></label>${x.customizationType==='none'?'':`<label class="span-form">${x.serviceType==='patisserie'?'Texte à écrire sur le gâteau':'Précisions (facultatif)'}<textarea name="idea" rows="3" placeholder="Couleur, texte, dimensions…"></textarea></label>`}<div class="product-actions span-form"><button class="shop-primary" type="submit">Ajouter au panier</button><small>Aucun paiement à cette étape.</small></div></form>`}</div></div>`;
 productDialog.showModal();if(preview){$('#return-to-ideas').onclick=()=>productDialog.close();return;}
 const form=$('#idea-form');const showZone=()=>{const delivery=form.elements.fulfilment.value==='delivery';const zone=form.elements.zone;zone.closest('label').hidden=!delivery;if(!delivery)zone.value='';};form.elements.fulfilment.addEventListener('change',showZone);showZone();form.onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);selection.push({id:x.id||null,thumbType:x.type,name:x.name,quantity:d.get('quantity'),zone:d.get('zone'),idea:d.get('idea')||'',fulfilment:d.get('fulfilment')||'pickup',example:x.example!==false,unitPrice:numberPrice(x.price)});$('#count').textContent=selection.length;saveSelection();productDialog.close();renderCart();cartDialog.showModal()};
}

function thumbSource(line){
 const item=line.id?items.find(product=>product.id===line.id):items.find(product=>product.name===line.name||String(line.name??'').startsWith(product.name+' · '));
 return {url:item?.mediaType!=='video'?item?.mediaUrl:null,type:item?.type||line.thumbType};
}
function updateCartThumbnails(){
 cartDialog.querySelectorAll('[data-cart-thumb]').forEach(slot=>{
  const entry=selection[Number(slot.dataset.cartThumb)];
  if(!entry)return;
  const {url,type}=thumbSource(entry);
  const fallback=()=>{
   if(type==='cup'){const img=document.createElement('img');img.src='gobelet-reference.png';img.alt='';img.width=62;img.height=62;slot.replaceChildren(img)}
   else if(Object.hasOwn(illustrations,type))slot.innerHTML=illustrations[type];
   else slot.innerHTML='<svg class="cart-bag-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 8h15l1.3 12H3.2L4.5 8Z"/><path d="M8.5 9V6.5a3.5 3.5 0 1 1 7 0V9"/></svg>';
  };
  if(!url){fallback();return}
  const img=new Image(62,62);img.alt='';img.decoding='async';img.onerror=()=>{if(slot.firstElementChild===img)fallback()};img.src=url;
  slot.replaceChildren(img);
 });
}

const sandboxPrices={shirt:1050,cap:850,mug:650,cup:750,frame:1500};
function sandboxCartLines(){
 return selection.map(line=>{
  const type=thumbSource(line).type;
  return {type,quantity:Number(line.quantity)};
 });
}

const walletNames={moncash:'MonCash',natcash:'NatCash'};
const walletIcon='<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="3"/><path d="M10 6h4M11 17.5h2"/></svg>';
const secureIcon='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
function sandboxCartMarkup(){
 if(!['localhost','127.0.0.1'].includes(location.hostname)||!selection.length||selection.some(item=>item.example===false))return '';
 const lines=sandboxCartLines();
 if(lines.some(x=>!Object.hasOwn(sandboxPrices,x.type)))return '';
 const total=lines.reduce((n,line)=>n+sandboxPrices[line.type]*line.quantity,0).toLocaleString('fr-FR')+' HTG';
 return '<div class="cart-test"><button type="button" class="button dark" id="show-cart-payment">Passer au paiement</button><section id="cart-payment" aria-labelledby="cart-payment-title" hidden><div id="wallet-choose"><p class="wallet-kicker">ANBALAKAY · PAIEMENT</p><h3 id="cart-payment-title" tabindex="-1">Moyen de paiement</h3><p class="cart-sandbox-label">Sandbox · aucun débit réel</p><div class="cart-wallet-methods">'+Object.entries(walletNames).map(([id,name])=>'<button type="button" data-cart-wallet="'+id+'"><span class="wallet-symbol">'+walletIcon+'</span><strong>'+name+'</strong><span class="wallet-arrow" aria-hidden="true">›</span></button>').join('')+'</div></div><div id="wallet-review" class="wallet-review" hidden><button type="button" id="wallet-back">← Changer de moyen de paiement</button><div class="wallet-sheet"><header class="wallet-sheet-head"><span class="wallet-symbol">'+walletIcon+'</span><div><p class="wallet-kicker">ANBALAKAY · AVANT LE PAIEMENT</p><h3 id="wallet-review-title" tabindex="-1"></h3></div></header><dl class="wallet-summary"><div><dt>Marchand</dt><dd>AnbaLakay</dd></div><div><dt>Total de test</dt><dd>'+total+'</dd></div></dl><p class="cart-sandbox-label">Sandbox · aucun débit réel</p><div class="wallet-safety">'+secureIcon+'<p>Après avoir continué, vous quitterez AnbaLakay pour la page du prestataire. Ne saisissez jamais votre code PIN ou SMS sur AnbaLakay.</p></div><button type="button" id="wallet-next" class="button dark"></button><p id="cart-payment-status" role="status" aria-live="polite"></p><a href="connexion.html" target="_blank" rel="noopener" id="cart-payment-login" hidden>Se connecter, puis revenir au panier</a></div></div></section></div>';
}
function bindCartPayment(){
 const stage=$('#cart-payment'),open=$('#show-cart-payment');
 if(!stage||!open)return;
 const choose=stage.querySelector('#wallet-choose'),review=stage.querySelector('#wallet-review'),title=stage.querySelector('#wallet-review-title'),back=stage.querySelector('#wallet-back');
 const next=stage.querySelector('#wallet-next'),state=stage.querySelector('#cart-payment-status'),login=stage.querySelector('#cart-payment-login');
 let current=null,prior=null,version=0;
 open.onclick=()=>{stage.hidden=false;open.hidden=true;stage.querySelector('#cart-payment-title').focus()};
 for(const button of choose.querySelectorAll('[data-cart-wallet]'))button.onclick=()=>{
  current=button.dataset.cartWallet;if(!Object.hasOwn(walletNames,current))return;
  prior=button;version++;state.textContent='';login.hidden=true;next.disabled=false;
  title.textContent='Payer avec '+walletNames[current];next.textContent='Continuer vers '+walletNames[current];
  review.dataset.method=current;choose.hidden=true;review.hidden=false;stage.setAttribute('aria-labelledby',title.id);
  title.focus();
 };
 back.onclick=()=>{
  current=null;version++;review.hidden=true;choose.hidden=false;stage.setAttribute('aria-labelledby','cart-payment-title');prior?.focus();
 };
 next.onclick=async()=>{
  const method=current;if(!method||next.disabled)return;
  const mark=++version;next.disabled=true;state.textContent='Ouverture de la page du prestataire…';login.hidden=true;
  const active=()=>version===mark&&stage.isConnected&&cartDialog.open&&!review.hidden;
  try{
   const {openSandbox}=await import('./wallet-sandbox.mjs');
   if(!active())return;
   const result=await openSandbox(method,sandboxCartLines());
   if(!active())return;
   if(result.url){location.assign(result.url);return}
   state.textContent=result.message;login.hidden=!result.needsLogin;
  }catch{if(active())state.textContent='La page de paiement de test est indisponible pour le moment.'}
  finally{if(active())next.disabled=false}
 };
}
function renderCart(){
 const known=selection.every(x=>numberPrice(x.unitPrice)!==null),subtotal=selection.reduce((sum,x)=>sum+(numberPrice(x.unitPrice)||0)*Number(x.quantity||1),0),fmt=n=>n.toLocaleString('fr-FR')+' HTG';
 const list=selection.map((x,i)=>`<div class="cart-item"><span class="cart-thumb" data-cart-thumb="${i}" aria-hidden="true"></span><span class="cart-item-info"><b>${escapeHtml(x.name)}</b><br><small>Quantité : ${escapeHtml(x.quantity)} · ${escapeHtml(x.zone||'Zone à préciser')}${x.artworkId?' · Fichier ajouté':''} · ${x.fulfilment==='delivery'?'Livraison à confirmer':'Retrait'}</small><br><small>${numberPrice(x.unitPrice)?escapeHtml(fmt(numberPrice(x.unitPrice)*Number(x.quantity))):'Prix à confirmer'}</small></span><div class="cart-item-actions">${x.id&&!x.example?(x.id===directA4Id?'<a class="shop-secondary" href="impression-a4.html">Suivre l’impression A4</a>':`<button class="shop-secondary" type="button" data-quote-item="${i}" aria-label="Demander un devis : ${escapeHtml(x.name)}">Demander un devis</button>`):'<small>Modèle indicatif</small>'}<button type="button" data-remove="${i}" aria-label="Retirer ${escapeHtml(x.name)}">Retirer</button></div></div>`).join('');
 $('#cart-content').innerHTML=`<div class="cart-sheet"><p class="purchase-kicker">AnbaLakay · Boutique</p><h2>Votre panier</h2>${selection.length?`<p class="purchase-note">Vérifiez vos articles, puis demandez le prix final.</p><div class="cart-grid"><div>${list}</div><aside class="cart-summary" aria-label="Récapitulatif"><h3>Résumé</h3><dl><dt>Estimation des articles</dt><dd>${known?escapeHtml(fmt(subtotal)):'À confirmer'}</dd></dl><p class="purchase-note">La livraison, si choisie, sera confirmée avant le paiement.</p></aside></div>`:'<div class="cart-empty"><strong>Votre panier est vide.</strong>Retrouvez vos prochaines créations dans le catalogue.</div>'}${sandboxCartMarkup()}<button type="button" class="shop-secondary" id="continue">Retour au catalogue</button></div>`;
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{const removed=selection.splice(Number(b.dataset.remove),1)[0];if(removed?.artworkId)window.anbaArtwork?.remove(removed.artworkId).catch(()=>{});$('#count').textContent=selection.length;saveSelection();renderCart();$('#continue').focus()});
 $('#continue').onclick=()=>cartDialog.close();
 document.querySelectorAll('[data-quote-item]').forEach(button=>button.onclick=()=>{const selected=selection[Number(button.dataset.quoteItem)];if(!selected?.id||selected.example)return;sessionStorage.setItem('anbalakay-quote',JSON.stringify(selected));location.href='client.html'});
 updateCartThumbnails();bindCartPayment();
}

function bindServices(){document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{activeService=b.textContent.trim();activeSlug=b.dataset.filterSlug||'impression';document.querySelectorAll('[data-filter]').forEach(x=>{const selected=x===b;x.classList.toggle('active',selected);x.setAttribute('aria-pressed',String(selected))});render()})}bindServices();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('#open-cart').onclick=()=>{renderCart();cartDialog.showModal()};render();

async function loadCatalogue(){
 const status=document.querySelector('#catalog-status');
 try {
  const query='select=id,name,category,price_htg,artwork,badge,display_order,is_example,media_path,media_type,partner_id,service_type,customization_type,lead_time,min_quantity,featured,print_spec&is_published=eq.true&order=display_order.asc';
  let response=await fetch(`${SUPABASE_URL}/rest/v1/anbalakay_products?${query}`,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY}});
  if(!response.ok) {
   const info=await response.json().catch(()=>({}));
   if(info.code==='42703'||info.code==='PGRST204')response=await fetch(SUPABASE_URL+'/rest/v1/anbalakay_products?'+query.replace(',featured,print_spec',''),{headers:{apikey:SUPABASE_PUBLISHABLE_KEY}});
  }
  if(!response.ok) throw new Error('Catalogue inaccessible');
  const rows=await response.json();
  const placesResponse=await fetch(`${SUPABASE_URL}/rest/v1/anbalakay_pickup_places?select=partner_id,name,zone,address,latitude,longitude`,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY}});const places=placesResponse.ok?await placesResponse.json():[];
  items=await Promise.all(rows.filter(x=>Object.hasOwn(illustrations,x.artwork)).map(async x=>{let mediaUrl=null;if(x.media_path){try{const result=await fetch(`${SUPABASE_URL}/storage/v1/object/sign/anbalakay-product-media/${x.media_path.split('/').map(encodeURIComponent).join('/')}`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})});if(result.ok){const v=await result.json();if(typeof v.signedURL==='string'&&v.signedURL.startsWith('/object/sign/anbalakay-product-media/'))mediaUrl=SUPABASE_URL+'/storage/v1'+v.signedURL}}catch{}}return {id:x.id,name:x.name,cat:x.category,price:x.price_htg===null?'sur devis':Number(x.price_htg).toLocaleString('fr-FR'),bg:'#f5f5f7',type:x.artwork,tag:x.badge,example:x.is_example,featured:x.featured===true,serviceType:x.service_type,customizationType:x.customization_type,printSpec:window.AnbaPrintSpec?.valid(x.print_spec)?x.print_spec:null,leadTime:x.lead_time,minQuantity:x.min_quantity,mediaUrl,mediaType:x.media_type,pickup:places.find(p=>p.partner_id===x.partner_id&&(Boolean(p.address)||(p.latitude!=null&&p.longitude!=null)))}}));
  const printModels=exampleItems.filter(x=>['mug','frame'].includes(x.type)&&!items.some(y=>y.type===x.type&&y.serviceType==='impression'&&y.customizationType!=='none'));
  items.push(...printModels);
  status.textContent='';
  if(!items.length)status.textContent='Aucun produit disponible pour le moment.';
 } catch(error) {catalogueFailed=true;items=exampleItems;status.textContent='Impossible de charger les offres pour le moment. Les modèles restent visibles.';}
 catalogueReady=true;resolvePrintCatalogue();
 render();
 if(cartDialog.open)updateCartThumbnails();
}
import('./vitrine.mjs').then(async mod=>{
 vitrine=mod; const services=await mod.loadServices();
 const host=document.querySelector('[data-filter]')?.parentElement;
 if(host){host.hidden=services.length<2;host.replaceChildren(...services.map(x=>{const b=document.createElement('button');b.type='button';b.textContent=x.label;b.dataset.filter=x.label;b.dataset.filterSlug=x.slug;b.setAttribute('aria-pressed',String(x.slug===activeSlug));b.classList.toggle('active',x.slug===activeSlug);return b;}));bindServices()}
 void mod.showPublicBanner();
}).catch(()=>{}).finally(loadCatalogue);

window.addCustomizedItem=function(item){item.unitPrice=numberPrice(item.unitPrice);selection.push(item);saveSelection();$('#count').textContent=selection.length;renderCart();cartDialog.showModal()};
$('#count').textContent=selection.length;

window.anbaRestorePrintPreview=async function(draft,openAlternative){
 await printCatalogue;
 const compatible=x=>x.type===draft.kind&&(x.serviceType||'impression')==='impression'&&x.customizationType!=='none';
 const matches=items.filter(compatible);
 const exact=draft.product_id?matches.find(x=>x.id===draft.product_id):null;
 const sample=matches.find(x=>x.example!==false)||exampleItems.find(compatible);
 const item=exact||sample;
 const genuine=matches.filter(x=>x.example===false);
 if(item?.example!==false&&genuine.length===1)openAlternative?.(genuine[0].name,()=>window.openPrintDesigner(genuine[0],draft));
 if(!item||typeof window.openPrintDesigner!=='function')return false;
 window.openPrintDesigner(item,draft);
 return true;
};
