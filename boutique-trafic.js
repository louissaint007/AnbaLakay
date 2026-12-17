(() => {
 const page = document.body.dataset.trafficPage;
 const allowed = {"boutique":["page_view","catalog_seen","zones_seen","guide_seen","offer_open","idea_open","cart_open","a4_click","app_error"],"impression-a4":["page_view","file_ready","order_saved","pay_moncash","pay_natcash","portal_redirect","payment_paid_view","file_rejected","order_error","portal_error","payment_failed_view","app_error"]};
 if (!Object.hasOwn(allowed,page)) return;
 const key='anbalakay-statistics-choice';
 const privacySignal=()=>navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1';
 const get=()=>{try{return localStorage.getItem(key)}catch{return null}};
 let choice=get(), legacySent=false, trackedView=false, sent=0;
 const seen=new Set(), last=new Map();
 const visible=()=>document.visibilityState==='visible'&&!document.prerendering;
 function post(fn,body){
  try{
   const u=new URL(SUPABASE_URL);
   if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||!SUPABASE_PUBLISHABLE_KEY)return;
   fetch(u.origin+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
    body:JSON.stringify(body),credentials:'omit',referrerPolicy:'no-referrer',keepalive:true}).catch(()=>{});
  }catch{/* Analytics can never interrupt shopping. */}
 }
 function event(name,once=false){
  if(privacySignal()||choice!=='yes'||!visible()||sent>=36||!allowed[page].includes(name))return;
  const now=Date.now();
  if((once&&seen.has(name))||(last.has(name)&&now-last.get(name)<1000))return;
  if(once)seen.add(name);
  last.set(name,now);sent++;
  post('anbalakay_count_behavior',{p_page:page,p_event:name});
 }
 function views(){
  if(!visible()||privacySignal()||choice==='no')return;
  if(!legacySent){legacySent=true;post('anbalakay_track_page',{p_page:page});}
  if(choice==='yes'&&!trackedView){trackedView=true;event('page_view',true);}
 }
 document.addEventListener('visibilitychange',views);
 document.addEventListener('prerenderingchange',views);
 document.addEventListener('anba-behavior',e=>event(e.detail));
 window.addEventListener('error',e=>{if(e.target===window)event('app_error',true);});
 window.addEventListener('unhandledrejection',()=>event('app_error',true));
 const scopes=[['#collections','catalog_seen'],['#zones','zones_seen'],['#comment','guide_seen']];
 let observer=null;
 function observeSections(){
  if(page!=='boutique'||choice!=='yes'||privacySignal()||observer||!('IntersectionObserver' in window))return;
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting&&visible()&&choice==='yes'&&!privacySignal()){
    const match=scopes.find(([sel])=>entry.target.matches(sel));
    if(match){event(match[1],true);observer.unobserve(entry.target);}
   }
  },{rootMargin:'0px 0px -20% 0px',threshold:0.01});
  for(const [sel] of scopes){const node=document.querySelector(sel);if(node)observer.observe(node);}
 }
 if(page==='boutique')document.addEventListener('click',e=>{
  if(!e.isTrusted||!(e.target instanceof Element))return;
  if(e.target.closest('#open-cart'))event('cart_open');
  else if(e.target.closest('#a4-entry a'))event('a4_click');
  else if(e.target.closest('#catalog-ideas [data-product]'))event('idea_open');
  else if(e.target.closest('#products [data-product]'))event('offer_open');
 },true);
 function mountPreference(){
  const style=document.createElement('link');style.rel='stylesheet';style.href='/analytics-preferences.css?v=1';document.head.append(style);
  const footer=document.querySelector('.account-footer')||document.createElement('footer');
  if(!footer.isConnected){footer.className='anba-stats-footer';footer.setAttribute('aria-label','Informations du site');document.body.append(footer);}
  const details=document.createElement('details');details.id='preferences-statistiques';details.className='anba-stats-preferences';
  const make=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
  const summary=make('summary','Préférences statistiques');
  const description=make('p','Les pages vues sont comptées sans identifiant. Vous pouvez aussi choisir de partager des clics et erreurs sous forme de compteurs, sans votre compte ni le contenu saisi. Vous pouvez tout désactiver ici.');
  const row=make('div',''), status=make('p','');
  status.setAttribute('role','status');
  const accept=make('button','Autoriser les statistiques détaillées'), refuse=make('button','Désactiver les statistiques');
  accept.type=refuse.type='button';
  function render(){
   accept.disabled=privacySignal()||choice==='yes';
   refuse.disabled=privacySignal()||choice==='no';
   status.textContent=privacySignal()?'Désactivées par le réglage de confidentialité de votre navigateur.':choice==='yes'?'Statistiques détaillées autorisées.':choice==='no'?'Statistiques désactivées.':'Statistiques détaillées désactivées par défaut.';
  }
  function choose(next){
   if(privacySignal())return;
   choice=next;let saved=true;try{localStorage.setItem(key,next)}catch{saved=false;}
   if(choice==='no'){observer?.disconnect();observer=null;}
   render();if(!saved)status.textContent+=' Votre choix s’applique à cette page.';
   views();observeSections();
  }
  accept.onclick=()=>choose('yes');refuse.onclick=()=>choose('no');
  window.addEventListener('storage',e=>{if(e.key!==key)return;choice=e.newValue;if(choice!=='yes'){observer?.disconnect();observer=null;}render();views();observeSections();});
  row.className='stats-actions';row.append(accept,refuse);details.append(summary,description,row,status);footer.append(details);render();
  if(location.hash==='#preferences-statistiques')details.open=true;
 }
 mountPreference();views();observeSections();
})();