import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const host=document.querySelector('#a4-entry');
if(host){
 try{
  const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
  const {data,error}=await c.rpc('anbalakay_a4_checkout_info');
  if(!error&&data?.direct_mode===true&&data.product?.id)document.dispatchEvent(new CustomEvent('anba-a4-enabled',{detail:{productId:data.product.id}}));
  if(error||(data?.enabled!==true&&data?.sign_in_required!==true&&data?.direct_mode!==true)||data.product?.currency!=='HTG'||!Number.isSafeInteger(data.product?.unit_price_minor)||data.product.unit_price_minor<=0)throw Error('ineligible');
  host.querySelector('[data-a4-name]').textContent=data.product.name||'Impression A4';
  const fmt=new Intl.NumberFormat('fr-HT',{maximumFractionDigits:2});
  host.querySelector('[data-a4-price]').textContent=data.pilot?fmt.format(data.product.unit_price_minor/100)+' HTG par exemplaire · retrait':'Retrait chez l’imprimeur · minimum '+fmt.format(data.product.minimum_minor/100)+' HTG';
  host.hidden=false;document.dispatchEvent(new CustomEvent('anba-a4-enabled',{detail:{productId:data.product.id}}));
 }catch{}
}