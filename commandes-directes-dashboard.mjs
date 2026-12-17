import {downloadSellerPrint, sellerPrintPreviews} from './seller-print-preview.mjs?v=1';
const waiting=x=>['awaiting_partner','paid_awaiting_partner'].includes(x);
const status={
 paid_awaiting_partner:'Payée · Attente de votre réponse', awaiting_payment:'En attente du paiement',
 awaiting_partner:'Attente de votre réponse',ready_to_pay:'Acceptée, en attente du paiement',paid:'Paiement confirmé',unavailable:'Refusée'
};
export function renderDirectOrders({client,out,role='seller',doc=document,onCount}){
 const tag=(name,value)=>{const x=doc.createElement(name);if(value)x.textContent=value;return x;};
 const seller=role==='seller';
 const previews=seller?sellerPrintPreviews(client,doc):null;
 const message=tag('p');message.setAttribute('role','status');message.className='direct-message';
 const list=tag('div');list.className='direct-list';
 const refresh=tag('button','Actualiser les commandes');refresh.type='button';refresh.className='row-button direct-refresh';refresh.onclick=()=>load();
 out.replaceChildren(refresh,message,list);
 let busy=false;
 async function load(){
  if(busy)return;busy=true;refresh.disabled=true;message.textContent='Chargement…';
  try{
   const {data,error}=await client.rpc('anbalakay_a4_seller_orders');
   if(error||!Array.isArray(data))throw Error('load');
   onCount?.(data.filter(x=>waiting(x.state)).length);
   previews?.clear();
   list.replaceChildren();
   for(const order of data){
    const row=tag(seller?'article':'div');row.className='row direct-order';
    if(previews){row.classList.add('seller-print-order');row.append(previews.create(order.storage_path));}
    const body=tag('div');row.append(body);list.append(row);
    const actions=tag('div');actions.className='seller-print-actions';
    const total=Number.isSafeInteger(Number(order.total_minor))&&Number(order.total_minor)>0&&order.currency==='HTG'?new Intl.NumberFormat('fr-HT',{style:'currency',currency:'HTG'}).format(Number(order.total_minor)/100):'Montant indisponible';
    const heading=tag('div');heading.className='direct-heading';heading.append(tag('strong','Impression A4'),tag('span',total));body.append(heading,tag('p',order.quantity+(Number(order.quantity)===1?' page':' pages')));
    if(seller){row.dataset.orderId=order.order_id;const ref=tag('small','Réf. '+String(order.order_id).slice(0,8).toUpperCase());ref.title=order.order_id;body.append(ref);}
    else body.append(tag('p','Référence : '+order.order_id));
    const state=tag('p',(role==='admin'&&order.state==='awaiting_partner'?'En attente de l’imprimerie':status[order.state])??'État indisponible');state.className='direct-state';if(order.state==='paid'||order.state==='paid_awaiting_partner')state.classList.add('direct-state-paid');body.append(state);
    if(seller&&order.state==='paid'){
     const pickupLabel={pret:'Prête pour le retrait',remis:'Retrait confirmé'}[order.pickup_status];
     if(pickupLabel)body.append(tag('p',pickupLabel));
    }
    if(order.partner_name)body.append(tag('p','Imprimerie : '+order.partner_name));
    if(order.instructions){const instructions=tag('p',order.instructions);if(seller){instructions.className='seller-print-instructions';instructions.prepend(tag('strong','Consignes du client'));}body.append(instructions);}
    if(order.reason)body.append(tag('p','Motif : '+order.reason));
    if(order.storage_path){
     const button=tag('button',seller?'Télécharger le fichier':'Ouvrir le fichier');button.type='button';button.className='row-button';
     button.onclick=async()=>{
      button.disabled=true;
      try{
       if(seller){await downloadSellerPrint(client,doc,order.storage_path);return;}
       const r=await client.storage.from('anbalakay-quote-artwork').createSignedUrl(order.storage_path,300);
       const url=new URL(r.data?.signedUrl);
       if(r.error||url.protocol!=='https:')throw Error('file');
       const link=tag('a','Télécharger le fichier');link.href=url.href;link.rel='noopener noreferrer';link.target='_blank';button.replaceWith(link);
      }catch{message.textContent='Le fichier n’est pas accessible. Actualisez avant de réessayer.';}
      finally{button.disabled=false;}
     };
     (seller?actions:body).append(button);
    }
    if(role==='seller'&&['ready_to_pay','paid'].includes(order.state)){
     const chat=tag('a','Messages');chat.className='row-button';chat.href='messages-commande.html?role=seller&commande='+encodeURIComponent(order.order_id);actions.append(chat);
     if(order.state==='paid'){const pickup=tag('a',order.pickup_status==='remis'?'Voir le retrait':'Gérer le retrait');pickup.className='row-button';pickup.href='retrait.html?role=seller&commande='+encodeURIComponent(order.order_id);actions.append(pickup);}
    }
    if(seller)body.append(actions);
    if(!['seller','admin'].includes(role)||!waiting(order.state))continue;
    const accept=tag('button',role==='admin'?'Accepter pour l’imprimerie':'Accepter la commande');accept.type='button';accept.className=role==='admin'?'button':'button secondary';(seller?actions:body).prepend(accept);
    const form=tag('form');const label=tag('label','Motif du refus');const reason=tag('textarea');reason.required=true;reason.maxLength=500;reason.rows=2;label.append(reason);form.append(label);
    const reject=tag('button',role==='admin'?'Refuser pour l’imprimerie':'Refuser la commande');reject.type='submit';reject.className='button secondary';form.append(reject);const disclosure=tag('details');disclosure.className='direct-refusal';disclosure.append(tag('summary','Refuser la commande'),form);body.append(disclosure);
    const guidance=tag('p','Accepter ne débite pas le client.');guidance.className='muted';body.append(guidance);
    async function decide(p_accept,p_reason){
     accept.disabled=reject.disabled=true;
     try{
      const {data,error}=await client.rpc('anbalakay_a4_decide',{p_order_id:order.order_id,p_accept,p_reason});
      if(error||data?.order_id!==order.order_id||!(p_accept?['ready_to_pay','paid'].includes(data.state):['awaiting_partner','paid_awaiting_partner','unavailable'].includes(data.state)))throw Error('decision');
      await load();
     }catch{message.textContent='Décision non confirmée. Actualisez les commandes avant de réessayer.';}
     finally{accept.disabled=reject.disabled=false;}
    }
    accept.onclick=()=>decide(true,null);
    form.onsubmit=e=>{e.preventDefault();const value=reason.value.trim();if(value.length<3){message.textContent='Indiquez le motif avant de refuser.';reason.focus();return;}void decide(false,value);};
   }
   message.textContent=data.length?(data.length===1?'1 commande':data.length+' commandes'):'Aucune commande A4 pour le moment.';
  }catch{message.textContent='Les commandes directes ne sont pas disponibles pour le moment.';}
  finally{busy=false;refresh.disabled=false;}
 }
 return load();
}
