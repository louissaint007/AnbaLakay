// Install only after the application verifies the logged-in account is an admin.
const statusLabels={queued:'E-mail en attente',sending:'Envoi en cours',accepted:'Accepté par le service e-mail',attention:'E-mail à vérifier'};
export function installPilotNotifications({client,container,reloadOrders,doc=document,clock=globalThis}){
 if(!container)return;
 const rows=container.querySelector('[data-pilot-rows]');
 const info=container.querySelector('[data-pilot-status]');
 let busy=false,lastOrder=null,signature='',stopped=false;
 async function refresh(){
  if(busy||stopped||doc.hidden)return;
  busy=true;
  try{
   const {data,error}=await client.rpc('anbalakay_pilot_alerts');
   if(error||!Array.isArray(data))throw Error('No alert data');
   if(stopped)return;
   const current=JSON.stringify(data);
   if(current!==signature){
    signature=current;
    info.textContent=data.length?(data.some(x=>!x.seen)?'Paiement pilote confirmé, à consulter.':'Alerte du paiement pilote consultée.'):'Aucun paiement pilote confirmé à signaler.';
    rows.replaceChildren();
    for(const order of data){
     const item=doc.createElement('li');
     const ref=doc.createElement('span');
     ref.textContent='Commande '+order.order_id+' · '+(statusLabels[order.email_state]??'État e-mail inconnu')+'. ';
     item.append(ref);
     if(!order.seen){
      const button=doc.createElement('button');
      button.type='button';button.className='row-button';button.textContent='Marquer comme lue';
      button.onclick=async()=>{
       button.disabled=true;
       try{
        const {data,error}=await client.rpc('anbalakay_pilot_ack',{p_order_id:order.order_id});
        if(error||data!==true)throw Error('No acknowledgement');
        await refresh();
       }catch{info.textContent='Impossible de marquer l’alerte comme lue. Réessayez.';}
       finally{button.disabled=false;}
      };
      item.append(button);
     }
     rows.append(item);
    }
   }else if(info.textContent.startsWith('Alertes indisponibles')){
    info.textContent=data.length?(data.some(x=>!x.seen)?'Paiement pilote confirmé, à consulter.':'Alerte du paiement pilote consultée.'):'Aucun paiement pilote confirmé à signaler.';
   }
   if(data[0]?.order_id&&data[0].order_id!==lastOrder){
    lastOrder=data[0].order_id;
    void Promise.resolve().then(()=>reloadOrders?.()).catch(()=>{});
   }
  }catch{if(!stopped)info.textContent='Alertes indisponibles pour le moment. Les commandes restent dans la liste ci-dessous.';}
  finally{busy=false;}
 }
 const interval=clock.setInterval(refresh,20000);
 doc.addEventListener('visibilitychange',refresh);
 void refresh();
 return ()=>{stopped=true;clock.clearInterval(interval);doc.removeEventListener('visibilitychange',refresh);};
}

