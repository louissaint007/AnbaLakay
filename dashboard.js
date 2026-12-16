const main=document.querySelector('#main-content'),nav=document.querySelector('#side-nav');
const views={overview:'Vue d’ensemble',orders:'Commandes',products:'Produits à valider',partners:'Partenaires',zones:'Zones et livraison'};
const panel=(title,body)=>`<section class="panel"><div class="panel-head"><h3>${title}</h3></div>${body}</section>`;
const link=(href,text)=>`<a class="button" href="${href}">${text}</a>`;
let selected;
let authorized=false;
function routePage(){const name=location.hash.slice(1);return Object.hasOwn(views,name)?name:'overview';}
function openView(page){
 if(page!==routePage())history.pushState(null,'',page==='overview'?location.pathname+location.search:'#'+page);
 show(page);
}
function show(page='overview'){
 selected=page;
 const task=document.querySelector('.task-home');if(task)task.hidden=page==='orders';
 nav.innerHTML=Object.entries(views).map(([id,title])=>`<button data-page="${id}" class="${id===page?'active':''}" aria-current="${id===page?'page':'false'}">${title}</button>`).join('');
 nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{openView(b.dataset.page);nav.querySelector('[aria-current=page]')?.focus({preventScroll:true});});
 let content='';
 if(page==='overview')content=`<div class="stats"><div class="stat"><small>Commandes</small><strong id="count-orders">—</strong><span>Toutes les commandes enregistrées</span></div><div class="stat"><small>Offres à valider</small><strong id="count-offers">—</strong><span>Propositions partenaires</span></div><div class="stat"><small>Entreprises actives</small><strong id="count-partners">—</strong><span>Partenaires enregistrés</span></div></div><div class="content-grid"><div>${panel('Votre activité',`<p class="muted">Retrouvez les commandes et les demandes reçues, avec leurs fichiers d’impression.</p>${link('espaces.html#orders','Voir les commandes reçues')}`)}</div><div>${panel('Espaces de la plateforme',`<p class="muted">Chaque espace donne accès aux données autorisées pour le compte connecté.</p><div class="platform-actions">${link('client.html','Espace client')}${link('partner.html#commandes-entreprise','Espace entreprise')}</div>`)}${panel('Zones de lancement','<p class="muted">Pétion-Ville, Bourdon, Lalue, Turgeau, Canapé-Vert et certaines zones de Delmas. Chaque remise est à confirmer.</p>')}</div></div>`;
 else if(page==='orders')content=`<section class="order-board" aria-label="Commandes directes"><div id="board-direct-orders"><p role="status" class="muted">Chargement des commandes…</p></div></section><section class="order-board" id="board-legacy-orders" aria-label="Commandes de l’ancien parcours" hidden></section>`;
 else if(page==='products')content=panel('Offres et catalogue',`<p class="muted">Examinez les propositions, puis publiez les offres approuvées.</p>${link('gestion.html#catalogue-gestion','Gérer les offres')}`);
 else if(page==='partners')content=panel('Entreprises',`<p class="muted">Ajoutez vos partenaires, leurs contacts, leur position et leurs modalités de versement.</p>${link('gestion.html#partner-form','Gérer les entreprises')}`);
 else content=panel('Ateliers A4 par zone','<p class="muted">Ajoute uniquement les ateliers qui peuvent assurer la même impression A4 au tarif affiché. Place l’atelier le plus proche en premier ; en cas de refus, la prochaine entreprise de la liste prend le relais.</p><div id="route-a4"></div>')+panel('Livraisons',`<p class="muted">La livraison est organisée manuellement depuis une commande. Le réseau ouvert de livreurs sera une étape ultérieure.</p>${link('gestion.html#admin-orders','Suivre les remises')}`);
 main.innerHTML=`<div class="page-head"><div><div class="kicker">ANBALAKAY · ADMINISTRATION</div><h1>${views[page]}</h1><p ${page==='orders'?'hidden':''}>${page==='overview'?'Accédez aux commandes, aux offres et aux entreprises.':page==='orders'?'':'Ouvrez la rubrique pour gérer les dossiers.'}</p></div></div>${content}`;
 const pilot=document.getElementById('pilotage-business'); if(pilot){pilot.hidden=page!=='overview'; if(page==='overview'&&authorized)window.mountAnbaPilotage?.(pilot,window.anbaClient);}
 if(page==='overview'&&authorized)loadCounts();
 if(page==='orders'&&authorized)mountOrders();
 if(page==='zones'&&authorized)mountRouting();
}
async function loadCounts(){const db=window.anbaClient;const [a,b,c]=await Promise.all([db.from('anbalakay_orders').select('id',{count:'exact',head:true}),db.from('anbalakay_submissions').select('id',{count:'exact',head:true}).eq('status','en_attente'),db.from('anbalakay_partners').select('id',{count:'exact',head:true}).eq('active',true)]);for(const [id,result] of [['count-orders',a],['count-offers',b],['count-partners',c]]){const e=document.getElementById(id);if(e)e.textContent=result.error?'—':result.count}}
async function mountOrders(){
 const out=document.querySelector('#board-direct-orders'),legacy=document.querySelector('#board-legacy-orders');
 if(!out||out.dataset.mounted)return;
 out.dataset.mounted='true';
 try{
  const {mountOrderBoard}=await import('./admin-order-board.mjs?v=1');
  if(out.isConnected)mountOrderBoard({client:window.anbaClient,out,legacy});
 }catch{
  if(!out.isConnected)return;
  const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Impossible de charger les commandes.';
  const retry=document.createElement('button');retry.type='button';retry.className='row-button';retry.textContent='Réessayer';
  retry.onclick=()=>{delete out.dataset.mounted;mountOrders();};out.replaceChildren(message,retry);
 }
}
async function mountRouting(){
 const out=document.querySelector('#route-a4');if(!out)return;
 try{ const {mountA4Routing}=await import('./a4-routing-admin.mjs?v=1');if(out.isConnected)mountA4Routing(out,window.anbaClient); }
 catch{if(out.isConnected)out.textContent='Impossible de charger les réglages des ateliers.';}
}
window.renderRealDashboard=()=>{
 authorized=true;
 if(selected==='orders')mountOrders();
 if(selected==='zones')mountRouting();
 if(selected==='overview'){
  window.mountAnbaPilotage?.(document.getElementById('pilotage-business'),window.anbaClient);
  return loadCounts();
 }
};
window.addEventListener('hashchange',()=>{const page=routePage();if(page!==selected)show(page);});
show(routePage());
