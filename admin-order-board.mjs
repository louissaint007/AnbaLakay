import {renderDirectOrders} from './commandes-directes-dashboard.mjs?v=tranzak-prepay-1';
import {mountRefunds} from './admin-a4-refunds.mjs?v=1';

const names={a_confirmer:'À confirmer',en_preparation:'En préparation',pret:'Prêt au retrait',remis:'Remis',annule:'Annulé'};
const currency=new Intl.NumberFormat('fr-HT',{style:'currency',currency:'HTG'});
const date=new Intl.DateTimeFormat('fr-HT',{dateStyle:'medium',timeZone:'America/Port-au-Prince'});

export function mountOrderBoard({client,out,legacy}){
 void renderDirectOrders({client,out,role:'admin'});
 void renderLegacy(client,legacy);
 const refunds=document.createElement('section');refunds.className='order-board';refunds.hidden=true;
 out.closest('.order-board').after(refunds);void mountRefunds(client,refunds);
}
async function renderLegacy(client,out){
 const tag=(name,content)=>Object.assign(document.createElement(name),{textContent:content});
 const notice=text=>{const n=tag('p',text);n.setAttribute('role','status');out.replaceChildren(n);out.hidden=false;};
 try{
  const {data,error}=await client.from('anbalakay_orders')
   .select('id,status,payment_status,amount_htg,created_at,anbalakay_quotes(anbalakay_products(name))')
   .eq('is_direct_a4',false).order('created_at',{ascending:false}).order('id').limit(100);
  if(!out.isConnected)return;
  if(error||!Array.isArray(data))throw Error('orders');
  if(!data.length){out.hidden=true;return;}
  const title=tag('h2','Commandes de l’ancien parcours');
  const list=tag('ul','');list.className='board-legacy-list';
  for(const order of data){
   const li=tag('li',''),headline=tag('div','');headline.className='direct-heading';
   const product=order.anbalakay_quotes?.anbalakay_products?.name||'Commande';
   const amount=order.amount_htg!=null&&Number.isFinite(Number(order.amount_htg))?currency.format(Number(order.amount_htg)):'Montant indisponible';
   headline.append(tag('strong',product),tag('span',amount));li.append(headline);
   const at=new Date(order.created_at);
   if(order.created_at&&Number.isFinite(at.getTime()))li.append(tag('p',date.format(at)));
   const state=tag('p',Object.hasOwn(names,order.status)?names[order.status]:'État indisponible');
   state.className='direct-state';
   li.append(state);
   if(order.payment_status==='paye')li.append(tag('p','Paiement confirmé'));
   if(order.id)li.append(tag('p','Référence : '+order.id));
   list.append(li);
  }
  out.replaceChildren(title,list);
  if(data.length===100)out.append(tag('p','Les 100 commandes les plus récentes sont affichées.'));
  out.hidden=false;
 }catch{
  if(!out.isConnected)return;
  notice('Impossible de charger les commandes de l’ancien parcours.');
  const retry=tag('button','Réessayer');retry.type='button';retry.className='row-button';
  retry.onclick=()=>{retry.disabled=true;void renderLegacy(client,out);};out.append(retry);
 }
}
