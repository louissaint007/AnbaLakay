export async function mountRefunds(client,out,doc=document){
 const tag=(name,text)=>Object.assign(doc.createElement(name),{textContent:text||''});
 const title=tag('h2','Remboursements manuels'),info=tag('p'),list=tag('div');
 info.setAttribute('role','status');
 const refresh=tag('button','Actualiser');refresh.type='button';refresh.className='row-button';
 out.replaceChildren(title,info,refresh,list);
 const fmt=new Intl.NumberFormat('fr-HT',{style:'currency',currency:'HTG'});
 let loading=false;
 async function load(){
  if(loading)return;loading=true;refresh.disabled=true;info.textContent='Vérification…';
  try{
   const {data,error}=await client.rpc('anbalakay_a4_admin_refunds');
   if(error||!Array.isArray(data)){out.hidden=true;return;}
   out.hidden=false;list.replaceChildren();
   info.textContent=data.length?'Cette liste ne déclenche aucun virement.':'Aucune commande à rembourser.';
   for(const row of data){
    const wrap=tag('section');wrap.className='row direct-order';
    const details=tag('div');wrap.append(details);
    details.append(tag('strong',(row.recorded_at?'Remboursement enregistré':'À rembourser')+' · '+fmt.format(row.amount)),
      tag('p','Commande : '+row.order_id),tag('p','Paiement Tranzak : '+row.paid_transaction));
    if(row.recorded_at)details.append(tag('p','Référence du remboursement : '+row.refund_reference));
    else{
     const form=tag('form'),label=tag('label','Référence du remboursement déjà effectué'),ref=tag('input');
     ref.required=true;ref.minLength=3;ref.maxLength=100;label.append(ref);
     const bt=tag('button','Enregistrer le remboursement effectué');bt.className='row-button';bt.type='submit';form.append(label,bt);
     form.onsubmit=async e=>{e.preventDefault();bt.disabled=true;try{
       const r=await client.rpc('anbalakay_a4_admin_record_refund',{p_order:row.order_id,p_reference:ref.value.trim()});
       if(r.error||r.data!==true)throw Error();await load();
     }catch{info.textContent='Enregistrement non confirmé. Vérifiez la référence et le statut.';}finally{bt.disabled=false;}};
     details.append(form);
    }
    list.append(wrap);
   }
  }catch{out.hidden=false;info.textContent='Le suivi des remboursements est indisponible.';}
  finally{loading=false;refresh.disabled=false;}
 }
 refresh.onclick=()=>void load();await load();
}