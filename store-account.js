import {mountProfileAvatar,clearProfileAvatar} from './profile-avatar.mjs?v=1';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

import { makePrintPreviews } from './print-previews.mjs?v=1';

const account = document.querySelector('#store-account');
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
window.anbaPrintPreviews=makePrintPreviews(supabase);
let currentUserId;
let roleRequest = 0;

function label(text, href) {
  let labelText=account.querySelector('[data-account-label]');
  if(!labelText){labelText=document.createElement('span');labelText.setAttribute('data-account-label','');account.replaceChildren(labelText);}
  labelText.textContent=text;
  account.href = href;
  account.setAttribute('aria-label', text);
}

function renderAccount(user) {
  const id = user?.id ?? null;
  if (id === currentUserId) return;
  currentUserId = id;
  const request = ++roleRequest;
  label(id ? 'Mon compte' : 'Se connecter', id ? 'client.html' : 'connexion.html');
  document.querySelectorAll('[data-store-admin],[data-store-messages]').forEach(a=>a.hidden=true);
  document.querySelectorAll('[data-store-orders]').forEach(a=>{a.href='client.html';a.textContent='Mon espace';});
  let icon=account.querySelector('[data-profile-avatar]');
  if(!id){clearProfileAvatar();icon?.remove();account.classList.remove('anba-store-account');return;}
  if(!icon){icon=document.createElement('span');icon.setAttribute('data-profile-avatar','');account.prepend(icon);}
  icon.textContent=Array.from((user.user_metadata?.full_name||user.email||'A').trim())[0]?.toUpperCase()||'A';
  account.classList.add('anba-store-account');
  document.querySelectorAll('[data-store-messages]').forEach(a=>{a.href='messages-commande.html?role=buyer';a.hidden=false;});
  // Run our database request after the Auth callback releases its session lock.
  setTimeout(async () => {
    try {
      if(request!==roleRequest)return;
      void mountProfileAvatar(supabase,user);
      const [admin,seller]=await Promise.all([
        supabase.from('anbalakay_admins').select('user_id').eq('user_id',id).maybeSingle(),
        supabase.from('anbalakay_partner_members').select('partner_id').eq('user_id',id).limit(1)
      ]);
      if(request!==roleRequest)return;
      const sellerOrder='partner.html#commandes-entreprise';
      if(!seller.error&&seller.data?.length){
        label('Mes commandes',sellerOrder);
        document.querySelectorAll('[data-store-orders]').forEach(a=>{a.href=sellerOrder;a.textContent='Commandes';});
        document.querySelectorAll('[data-store-messages]').forEach(a=>a.href='messages-commande.html?role=seller');
      }else if(!admin.error&&admin.data?.user_id===id){
        label('Gestion','connexion.html?retour=gestion');
      }
      if(!admin.error&&admin.data?.user_id===id)document.querySelectorAll('[data-store-admin]').forEach(a=>a.hidden=false);
    } catch {
      // The original account link stays available if the role check fails.
    }
  }, 0);
}

supabase.auth.onAuthStateChange((_event, session) => {
  renderAccount(session?.user ?? null);
});

const draftId=new URL(location.href).searchParams.get('apercu');
if(draftId){
 const host=document.querySelector('#collections');
 const box=document.createElement('aside');box.className='service-empty print-preview-return';box.setAttribute('role','status');
 const text=document.createElement('p'), back=document.createElement('a');back.className='shop-secondary';back.href='client.html#print-previews';back.textContent='Retour à mes aperçus';
 text.textContent='Ouverture de votre aperçu…';box.append(text,back);host?.prepend(box);
 function alternative(name,open){const button=document.createElement('button');button.type='button';button.className='shop-primary';button.textContent='Utiliser sur : '+name;button.onclick=open;box.append(button)}
 (async()=>{
  try{
   const data=await window.anbaPrintPreviews.get(draftId);
   const opened=typeof window.anbaRestorePrintPreview==='function'&&await window.anbaRestorePrintPreview(data,alternative);
   text.textContent=opened?'Aperçu repris. Vous pouvez encore ajuster le visuel.':'Le support n’est plus disponible. Votre fichier reste dans Mon espace.';
  }catch(e){
   text.textContent=e.code==='auth_required'?'Connectez-vous avant de reprendre un aperçu.':e.message||'Le chargement de l’aperçu a échoué.';
   if(e.code==='auth_required'){const login=document.createElement('a');login.href='connexion.html';login.textContent='Se connecter';login.className='shop-primary';box.append(login)}
  }
 })();
}
