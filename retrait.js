import {mountProfileAvatar} from './profile-avatar.mjs?v=1';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY), params=new URLSearchParams(location.search);
const role=['buyer','seller','admin'].includes(params.get('role'))?params.get('role'):'buyer';
const back=document.querySelector('#pickup-back');
if(role==='seller'){back.href='partner.html#commandes-entreprise';back.textContent='Mes commandes';}
if(role==='admin'){back.href='espaces.html';back.textContent='Administration';}
const root=document.querySelector('#pickup'),status=document.querySelector('#pickup-status');
let filter=(role==='buyer'?params.get('point')?.toUpperCase():null)||null;
const requestedOrder=role==='admin'?null:params.get('commande');
let busy=false,signature='',pointGps=null,jumped=false;
const el=(tag,value)=>{const node=document.createElement(tag);if(value!=null)node.textContent=value;return node;};
const say=value=>status.textContent=value;
const link=(name,href)=>{const a=el('a',name);a.href=href;return a;};
const read=(values,key)=>String(values.get(key)||'').trim();
const yes=async(action,payload)=>{const {data,error}=await c.rpc('anba_pickup_run',{p_action:action,p_payload:payload});if(error)throw Error('request');return data;};
const field=(title,name,{type='text',max,required=false,min, options}={})=>{
 const label=el('label',title),input=el(options?'select':type==='textarea'?'textarea':'input');input.name=name;
 if(!options&&type!=='textarea')input.type=type;
 if(options)for(const [value,text] of options){const opt=el('option',text);opt.value=value;input.append(opt);}
 if(max)input.maxLength=max;if(min)input.min=min;input.required=required;
 label.append(input);return label;
};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch{say('Action impossible. Vérifiez la commande et réessayez.');}finally{b.disabled=false;}};return b;};
const form=(fields,label,fn)=>{
 const f=el('form');f.append(...fields);const b=el('button',label);b.type='submit';f.append(b);
 f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await fn(new FormData(f));}catch{say('Impossible d’enregistrer. Vérifiez les champs et réessayez.');}finally{b.disabled=false;}};
 return f;
};
const auth=await c.auth.getUser();
if(!auth.data?.user){
 say('Connectez-vous pour accéder à votre retrait.');
 const target=link('Se connecter',filter&&/^[A-F0-9]{8}$/.test(filter)?'connexion.html?retour=retrait&point='+filter:'connexion.html');root.replaceChildren(target);
}else{
 void mountProfileAvatar(c,auth.data.user);
 await refresh();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh(false);});
 setInterval(()=>{if(!document.hidden&&!root.contains(document.activeElement))void refresh(false);},18000);
}
async function refresh(force=true){
 if(busy)return;busy=true;
 try{
  const data=await yes('list',{role,code:filter});
  if(!force&&signature===JSON.stringify(data))return;
  signature=JSON.stringify(data);draw(data);
  say(filter&&!data.orders?.length?'Aucune commande prête ne correspond à ce code pour votre compte.':'');
 }catch{say('Impossible de charger cet espace de retrait.');}
 finally{busy=false;}
}
async function save(action,payload){await yes(action,payload);await refresh();}
function draw(data){
 root.replaceChildren();
 const top=el('section');
 if(role==='buyer'){
  const search=form([field('Code affiché en magasin','code',{max:8,required:true})],'Vérifier le point de retrait',async v=>{
   const code=read(v,'code').toUpperCase();if(!/^[0-9A-F]{8}$/.test(code)){say('Saisissez les huit caractères du code affiché.');return;}
   filter=code;await refresh();
  });
  if(filter)search.querySelector('input').value=filter;
  top.append(search);
  if(filter)top.append(button('Voir toutes mes commandes',async()=>{filter=null;await refresh();}));
 }
 if(role==='admin'){
  const delay=field('Délai automatique en minutes. Laissez vide pour désactiver.','delay',{type:'number',min:5});
  delay.querySelector('input').max=43200;
  if(data.timeout_minutes!=null)delay.querySelector('input').value=data.timeout_minutes;
  top.append(el('h2','Confirmation automatique'),el('p','Le délai reste sans effet tant que le planificateur serveur n’est pas activé.'),form([delay],'Enregistrer le délai',async v=>save('configure',{timeout_minutes:read(v,'delay')?Number(read(v,'delay')):null})));
 }
 if(role==='seller'){
  top.append(el('h2','Points de retrait'));
  const shops=(data.shops||[]).map(s=>[s.shop,s.name]);
  if(shops.length){
   const marker=el('p',pointGps?'Position ajoutée.':'Ajoutez une adresse ou utilisez votre position.');
   const gps=button('Utiliser ma position',async()=>{
    if(!navigator.geolocation){marker.textContent='Position indisponible. Indiquez une adresse.';return;}
    try{
     pointGps=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(({coords})=>resolve({latitude:coords.latitude,longitude:coords.longitude}),reject,{timeout:6000,maximumAge:0}));
     marker.textContent='Position ajoutée.';
    }catch{marker.textContent='Position indisponible. Indiquez une adresse.';}
   });
   const fields=[field('Entreprise','shop',{options:shops}),field('Nom du point','label',{max:120,required:true}),field('Adresse ou repère','address',{max:240}),gps,marker];
   top.append(form(fields,'Créer le point de retrait',async v=>{
    const address=read(v,'address');
    if(address.length<5&&!pointGps){say('Indiquez une adresse ou utilisez votre position.');return;}
    await yes('register_point',{shop:read(v,'shop'),label:read(v,'label'),address,...(pointGps||{})});
    pointGps=null;await refresh();
   }));
  }
  for(const point of data.points||[]){
   const article=el('div');article.className='pickup-card';
   const url=new URL('retrait.html',location.href);url.searchParams.set('point',point.code);
   article.append(el('h3',point.label));if(point.address)article.append(el('p',point.address));
   if(typeof window.qrcode==='function'){const qr=window.qrcode(0,'M');qr.addData(url.href);qr.make();const img=el('img');img.src=qr.createDataURL(4,12);img.alt='QR code du point de retrait';article.append(img);}
   const code=el('p',point.code);code.className='pickup-code';article.append(code,link('Ouvrir le lien de retrait',url.href));top.append(article);
  }
  if(data.points?.length){const print=button('Imprimer les codes',()=>window.print());print.className='hide-print';top.append(print);}
 }
 root.append(top);
 if(!data.orders?.length)root.append(el('p',filter?'Aucune commande à sélectionner.':'Aucune commande de retrait à afficher.'));
 for(const order of data.orders||[])drawOrder(order,data);
 if(requestedOrder&&!jumped){
  const selected=Array.from(root.querySelectorAll('[data-pickup-order]')).find(x=>x.dataset.pickupOrder===requestedOrder);
  if(selected){jumped=true;selected.focus({preventScroll:true});selected.scrollIntoView({block:'start'});}
 }
}
function drawOrder(o,data){
 const article=el('article');article.dataset.pickupOrder=o.order_id;article.tabIndex=-1;article.append(el('h2',o.product_name+' · '+o.quantity),el('p','Référence : '+o.order_id));
 if(o.shop_name)article.append(el('p',o.shop_name));
 const state=el('p',o.cancelled?'Commande annulée':o.confirmed?(o.automatic?'Retrait confirmé automatiquement':'Retrait confirmé'):o.seller_at?'Remise par le vendeur, en attente de confirmation':o.buyer_at?'Réception déclarée, remise à confirmer':o.arrived_at?'Acheteur arrivé':o.ready_at?'Prête pour le retrait':'En préparation');state.className='pickup-state';article.append(state);
 if(o.buyer_name)article.append(el('p','Acheteur : '+o.buyer_name));
 if(o.pickup_label||o.address)article.append(el('p',[o.pickup_label,o.address].filter(Boolean).join(' · ')));
 if(o.latitude!=null&&o.longitude!=null)article.append(link('Voir le point sur la carte','https://www.openstreetmap.org/?mlat='+encodeURIComponent(o.latitude)+'&mlon='+encodeURIComponent(o.longitude)));
 if(o.instructions)article.append(el('p',o.instructions));
 if(o.cancelled){root.append(article);return;}
 if(role==='seller'&&!o.ready_at){
  const pts=(data.points||[]).filter(p=>p.shop===o.partner_id);
  if(pts.length)article.append(form([field('Point de retrait','point_id',{options:pts.map(p=>[p.id,p.label])}),field('Consignes ou heures','instructions',{type:'textarea',max:500})],'Marquer prête pour le retrait',async v=>save('ready',{order_id:o.order_id,point_id:read(v,'point_id'),instructions:read(v,'instructions')})));
  else article.append(el('p','Créez d’abord un point de retrait pour cette entreprise.'));
 }
 if(role==='buyer'&&filter&&o.ready_at&&!o.arrived_at)article.append(button('Signaler mon arrivée',async()=>{await yes('arrive',{order_id:o.order_id,code:filter});filter=null;await refresh();}));
 if(role==='seller'&&o.arrived_at&&!o.seller_at)article.append(button('J’ai remis la commande',()=>save('handoff',{order_id:o.order_id})));
 if(role==='buyer'&&o.arrived_at&&!o.buyer_at&&!o.automatic)article.append(button('J’ai reçu ma commande',()=>save('received',{order_id:o.order_id})));
 if(role==='buyer'&&(o.seller_at||o.buyer_at)){
  if(!o.stars)article.append(form([field('Note','stars',{options:[5,4,3,2,1].map(n=>[n,n+' étoile(s)'])}),field('Commentaire','comment',{type:'textarea',max:500})],'Enregistrer mon avis',async v=>save('rate',{order_id:o.order_id,stars:Number(read(v,'stars')),comment:read(v,'comment')})));
  const kinds=[['quality','Qualité ou conformité'],['not_received','Commande non reçue']].filter(([kind])=>!(o.reports||[]).some(x=>x.kind===kind));
  if(kinds.length)article.append(form([field('Type de problème','kind',{options:kinds}),field('Décrivez le problème','reason',{type:'textarea',max:1000,required:true})],'Signaler un problème',async v=>save('report',{order_id:o.order_id,kind:read(v,'kind'),reason:read(v,'reason')})));
 }
 if(o.stars)article.append(el('p','Avis : '+o.stars+'/5'+(o.comment?' · '+o.comment:'')));
 for(const r of o.reports||[])article.append(el('p',(r.kind==='not_received'?'Non-réception signalée : ':'Qualité signalée : ')+r.reason));
 for(const [label,date] of [['Prête',o.ready_at],['Arrivée',o.arrived_at],['Remise',o.seller_at],['Réception',o.buyer_at],['Confirmation automatique',o.auto_at]])if(date)article.append(el('p',label+' : '+new Date(date).toLocaleString('fr-HT')));
 root.append(article);
}
