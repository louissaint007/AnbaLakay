import {mountProfileAvatar} from './profile-avatar.mjs?v=1';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);window.anbaClient=c;const {data:{user},error}=await c.auth.getUser();if(error||!user){location.replace('connexion.html')}else{const result=await c.from('anbalakay_admins').select('user_id').eq('user_id',user.id).maybeSingle();if(result.error||!result.data){document.body.innerHTML='<main class="login-shell"><h1>Accès réservé</h1><p>Ce compte ne dispose pas de l’accès administrateur.</p><a href="connexion.html">Retour à la connexion</a></main>';document.body.classList.remove('auth-pending')}else{document.body.classList.remove('auth-pending');void mountProfileAvatar(c,user);if(window.renderRealDashboard)window.renderRealDashboard();initSupportBadge(c);document.querySelector('#logout').onclick=async()=>{await c.auth.signOut();location.href='connexion.html'}}}
const accountMenu=document.querySelector('.account-menu');
document.addEventListener('click',event=>{if(accountMenu?.open&&!accountMenu.contains(event.target))accountMenu.open=false});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&accountMenu?.open){accountMenu.open=false;accountMenu.querySelector('summary').focus()}});

function initSupportBadge(client){
 const badge=document.querySelector('[data-support-notice]');
 if(!badge)return;
 let last=0,busy=false;
 const update=async()=>{
  if(busy||document.visibilityState!=='visible'||Date.now()-last<15000)return;
  busy=true;last=Date.now();
  try{
   const {data,error}=await client.rpc('anbalakay_support_pending_count');
   if(error||!Number.isSafeInteger(data)||data<0)return;
   badge.hidden=data===0;badge.textContent=data===0?'':' ('+data+' en attente'+')';
  }catch{}finally{busy=false;}
 };
 void update();window.addEventListener('focus',update);
}
