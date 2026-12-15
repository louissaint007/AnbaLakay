export function attachOrderNavigation(client,role,orderCount){
 const count=Number(orderCount)||0;
 const link=document.querySelector('[data-order-chat-nav]');
 if(!link)return;
 const show=(a,n,label)=>{
  if(!a)return;const span=a.querySelector('[data-count]');span.textContent=n>99?'99+':String(n);span.hidden=!n;
  a.setAttribute('aria-label',label+(n?' : '+n+' à consulter':''));
 };
 show(document.querySelector('[data-order-nav]'),count,'Commandes');
 if(link.dataset.watching)return;link.dataset.watching='true';
 let running=false;
 async function refresh(){
  if(running||document.hidden)return;running=true;
  try{
   const r=await client.rpc('anbalakay_order_chat',{p_role:role,p_action:'inbox'});
   if(!r.error&&Array.isArray(r.data))show(link,r.data.reduce((n,x)=>n+(Number(x.unread)||0),0),'Messages');
   const pickup=document.querySelector('[data-pickup-nav]');
   if(pickup){const r=await client.rpc('anba_pickup_nav_count',{p_role:role});if(!r.error&&typeof r.data==='number')show(pickup,r.data,role==='seller'?'Retraits':'Retrait');}
  }catch{}finally{running=false;}
 }
 void refresh();document.addEventListener('visibilitychange',refresh);
 setInterval(refresh,45000);
}
