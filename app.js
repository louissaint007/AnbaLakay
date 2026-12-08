let items=[{name:'T-shirt personnalisé',cat:'À porter',price:'1 050',bg:'#e8d1c0',type:'shirt',tag:'À PERSONNALISER'},{name:'Casquette personnalisée',cat:'À porter',price:'850',bg:'#dcdcc4',type:'cap',tag:'VOTRE STYLE'},{name:'Tasse personnalisée',cat:'À offrir',price:'650',bg:'#e8c3ae',type:'mug',tag:'À OFFRIR'},{name:'Gobelet personnalisé',cat:'À offrir',price:'750',bg:'#e5ddc9',type:'cup',tag:'À PERSONNALISER'},{name:'Tableau PVC',cat:'À afficher',price:'1 500',bg:'#c6d4c2',type:'frame',tag:'VOS SOUVENIRS'}];
const illustrations={shirt:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M60 30 80 26Q100 42 120 26l20 4 40 31-20 30-18-11v91H58V80L40 91 20 61z" fill="#f8f5e8" stroke="#ded6c7" stroke-width="2"/><text x="100" y="98" text-anchor="middle" fill="#df7958" font-size="14" font-weight="bold">BONJOU</text><text x="100" y="116" text-anchor="middle" fill="#df7958" font-size="16" font-weight="bold">LAKAY ✳</text></svg>`,cap:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M39 115c0-48 26-72 64-72 36 0 59 26 59 72z" fill="#e4ad86" stroke="#c78e6b" stroke-width="2"/><path d="M39 115q52-10 123 0l18 16q-55 21-108 7-24-6-33-23" fill="#cc8b68"/><path d="M103 43v65" stroke="#ca9375" fill="none"/><text x="105" y="92" text-anchor="middle" fill="#fff7e8" font-size="16" font-weight="bold">✳</text></svg>`,mug:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M133 70h17q29 0 24 32-3 21-35 21" fill="none" stroke="#f7f4e9" stroke-width="14"/><path d="M44 55h95v83q0 22-47 22t-48-22z" fill="#fcfaf2"/><ellipse cx="91" cy="55" rx="47" ry="10" fill="#e5ddd1"/><text x="91" y="104" text-anchor="middle" fill="#e67a58" font-size="17" font-weight="bold">LOVE</text><text x="91" y="120" text-anchor="middle" fill="#e67a58" font-size="9">LAKAY ✳</text></svg>`,cup:`<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M59 50h82l-10 106q-31 13-62 0z" fill="#fbf8ee" stroke="#ded9ca" stroke-width="2"/><path d="M55 50h90l-5-14H61z" fill="#597964"/><path d="M100 39V13" stroke="#597964" stroke-width="5"/><text x="100" y="101" text-anchor="middle" fill="#e37a59" font-size="13" font-weight="bold">BONJOU</text><text x="100" y="119" text-anchor="middle" fill="#e37a59" font-size="16">✳</text></svg>`,frame:`<svg viewBox="0 0 200 200" aria-hidden="true"><rect x="35" y="34" width="130" height="135" fill="#faf5e7"/><rect x="44" y="43" width="112" height="117" fill="#e7ae91"/><circle cx="115" cy="78" r="20" fill="#f6dfb0"/><path d="M44 145 81 93l25 26 17-15 33 41v15H44z" fill="#52745e"/><path d="M44 150 88 123l22 17 25-17 21 16v21H44z" fill="#345945"/></svg>`};
const exampleItems=items.map(item=>({...item,example:true,minQuantity:1}));
items=exampleItems;
let selection=AnbaQuoteDraft.readCart();
const $=s=>document.querySelector(s);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const productDialog=$('#product-dialog'),cartDialog=$('#cart-dialog');
$('#count').textContent=selection.length;
function render(filter='Tous'){const selected=items.filter(x=>filter==='Tous'||x.cat===filter);$('#products').innerHTML=selected.map(x=>`<article class="product"><div class="product-art" style="background:${x.bg}"><span class="pill">${escapeHtml(x.tag)}</span>${x.mediaUrl ? (x.mediaType === "video" ? `<video class="product-photo" src="${escapeHtml(x.mediaUrl)}" controls muted playsinline preload="metadata" aria-label="Vidéo de ${escapeHtml(x.name)}"></video>` : `<img class="product-photo" src="${escapeHtml(x.mediaUrl)}" alt="${escapeHtml(x.name)}" loading="lazy">`) : (x.type === "cup" ? '<img class="product-photo" src="gobelet-reference.png" alt="Gobelet blanc avec poignée et couvercle">' : illustrations[x.type])}<button class="plus" data-product="${escapeHtml(x.id||x.type)}" aria-label="Découvrir ${escapeHtml(x.name)}">+</button></div><h3>${escapeHtml(x.name)}</h3><p>${escapeHtml(x.cat)}${x.example === false ? "" : " · Prix exemple"}</p><strong>${x.price === "sur devis" ? "Sur devis" : "Dès " + escapeHtml(x.price) + " HTG"}</strong></article>`).join('');document.querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>openProduct(b.dataset.product))}function openProduct(key){const x=items.find(y=>(y.id||y.type)===key);if(!x)return;$('#dialog-content').innerHTML=`<div class="modal-body"><div class="eyebrow"><span></span> VOTRE CRÉATION</div><h2>${escapeHtml(x.name.split(' ')[0])}<br><em>à votre image.</em></h2><p>${x.example ? "Prix indicatif de démonstration." : x.price === "sur devis" ? "Prix sur devis." : "Prix indicatif : " + escapeHtml(x.price) + " HTG."} Le tarif et la disponibilité seront confirmés avec un partenaire.${x.pickup ? `<br><br>Retrait : ${escapeHtml(x.pickup.name)} · ${escapeHtml(x.pickup.zone)}${x.pickup.address ? " · " + escapeHtml(x.pickup.address) : ""}. <a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(x.pickup.latitude+','+x.pickup.longitude)}">Voir sur la carte</a>` : ""}</p><form id="idea-form"><label>Quantité<input name="quantity" type="number" min="${x.minQuantity}" max="100000" value="${x.minQuantity}" required></label><label>Votre zone<select name="zone" required><option value="">Choisir une zone</option><option>Pétion-Ville</option><option>Bourdon</option><option>Lalue</option><option>Turgeau</option><option>Canapé-Vert</option><option>Delmas — à vérifier</option><option>Autre zone — à vérifier</option></select></label><label>Parlez-nous de votre idée<textarea name="idea" rows="3" maxlength="2000" placeholder="Couleur, texte, dimensions, occasion…"></textarea></label><button class="button dark" type="submit">Ajouter à ma sélection</button></form><small>${x.example ? "Produit de démonstration : aucun devis disponible." : "Aucun paiement à cette étape. Vous pourrez demander un devis après avoir ajouté cet article."}</small></div>`;productDialog.showModal();$('#idea-form').onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);if(selection.length>=40){productDialog.close();renderCart();cartDialog.showModal();$('#cart-status').textContent='La sélection contient déjà 40 articles. Retirez-en un avant de continuer.';return}selection.push({key:AnbaQuoteDraft.newKey(),id:x.id||null,name:x.name,quantity:Number(d.get('quantity')),zone:d.get('zone'),idea:d.get('idea')||'',example:x.example!==false});
AnbaQuoteDraft.writeCart(selection);
$('#count').textContent=selection.length;
productDialog.close();
renderCart();
cartDialog.showModal();
}};
function renderCart(){
 const quoteable=selection.some(x=>x.id&&!x.example);
 $('#cart-content').innerHTML=`<div class="modal-body"><div class="eyebrow"><span></span> VOS ENVIES</div><h2>Ma <em>sélection.</em></h2><p>${quoteable?'Une demande de devis par article. Les autres restent dans la sélection.':'Retrouvez vos idées avant de demander un devis.'}</p><p id="cart-status" role="status"></p>${selection.length?selection.map((x,i)=>`<div class="cart-item"><span><b>${escapeHtml(x.name)}</b><br><small>Quantité : ${escapeHtml(x.quantity)} · ${escapeHtml(x.zone)}${x.example?' · Exemple':''}</small></span><div class="cart-actions"><button type="button" data-remove="${i}" aria-label="Retirer ${escapeHtml(x.name)}">Retirer</button>${x.id&&!x.example?`<button class="cart-quote" type="button" data-quote="${i}" aria-label="Demander un devis pour ${escapeHtml(x.name)}">Demander un devis</button>`:''}</div></div>`).join(''):'<div class="empty">Votre sélection est vide pour le moment. Découvrez nos créations et ajoutez vos idées.</div>'}<button class="button dark" id="continue">Continuer à découvrir</button></div>`;
 $('#cart-content').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
  const [removed]=selection.splice(Number(b.dataset.remove),1);
  AnbaQuoteDraft.writeCart(selection);
  if(AnbaQuoteDraft.readQuote()?.key===removed.key) AnbaQuoteDraft.clearQuote();
  $('#count').textContent=selection.length;
  renderCart();
 });
 $('#cart-content').querySelectorAll('[data-quote]').forEach(b=>b.onclick=()=>{
  const selected=selection[Number(b.dataset.quote)];
  if(!selected?.id||selected.example)return;
  const submitting=new URL('client.html',location.href);
  submitting.searchParams.set('intent','quote');
  AnbaQuoteDraft.writeQuote(selected);
  submitting.searchParams.set('product',selected.id);
  location.assign(submitting.href);
 });
 $('#continue').onclick=()=>cartDialog.close();
}
window.addEventListener('pageshow',event=>{
 if(!event.persisted)return;
 selection=AnbaQuoteDraft.readCart();
 $('#count').textContent=selection.length;
 if(cartDialog.open)renderCart();
});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-filter]').forEach(x=>x.classList.remove('active'));b.classList.add('active');render(b.dataset.filter)});document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('#open-cart').onclick=()=>{renderCart();cartDialog.showModal()};render();

async function loadCatalogue(){
 const status=document.querySelector('#catalog-status');
 try {
  const query='select=id,name,category,price_htg,min_quantity,artwork,badge,display_order,is_example,media_path,media_type,partner_id&order=display_order.asc';
  const response=await fetch(`${SUPABASE_URL}/rest/v1/anbalakay_products?${query}`,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY}});
  if(!response.ok) throw new Error('Catalogue inaccessible');
  const rows=await response.json();
  const placesResponse=await fetch(`${SUPABASE_URL}/rest/v1/anbalakay_pickup_places?select=partner_id,name,zone,address,latitude,longitude`,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY}});const places=placesResponse.ok?await placesResponse.json():[];
  items=await Promise.all(rows.filter(x=>Object.hasOwn(illustrations,x.artwork)).map(async x=>{let mediaUrl=null;if(x.media_path){try{const result=await fetch(`${SUPABASE_URL}/storage/v1/object/sign/anbalakay-product-media/${x.media_path.split('/').map(encodeURIComponent).join('/')}`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})});if(result.ok){const v=await result.json();if(typeof v.signedURL==='string'&&v.signedURL.startsWith('/object/sign/anbalakay-product-media/'))mediaUrl=SUPABASE_URL+'/storage/v1'+v.signedURL}}catch{}}return {id:x.id,name:x.name,cat:x.category,price:x.price_htg===null?'sur devis':Number(x.price_htg).toLocaleString('fr-FR'),bg:'#f5f5f7',type:x.artwork,tag:x.badge,example:x.is_example,minQuantity:AnbaQuoteDraft.minQuantity(x.min_quantity),mediaUrl,mediaType:x.media_type,pickup:places.find(p=>p.partner_id===x.partner_id&&p.latitude!==null&&p.longitude!==null)}}));
  status.textContent=rows.some(x=>x.is_example)?'Catalogue connecté · Certains produits et prix sont des exemples.':'Catalogue connecté';
  if(!items.length)status.textContent='Aucun produit disponible pour le moment.';
 } catch(error) {items=exampleItems;status.textContent='Catalogue de démonstration · Connexion à la base indisponible.';}
 document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x.dataset.filter==='Tous'));render();
}
loadCatalogue();
