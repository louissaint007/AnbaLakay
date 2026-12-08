import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const message=document.querySelector('#message');
const loginCallback=new URL('connexion.html',location.href).href;
const incoming=new URLSearchParams(location.search),quoteIntent=incoming.get('intent')==='quote'||Boolean(AnbaQuoteDraft.readQuote());
function quoteTarget(page){
 const url=new URL(page,location.href);
 if(quoteIntent){
  url.searchParams.set('intent','quote');
  const id=incoming.get('product');
  if(id&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))url.searchParams.set('product',id);
 }
 return url.href;
}
const tabLogin=document.querySelector('#tab-login'),tabSignup=document.querySelector('#tab-signup');
function showTab(signup){tabLogin.setAttribute('aria-selected',String(!signup));tabSignup.setAttribute('aria-selected',String(signup));document.querySelector('#login-panel').hidden=signup;document.querySelector('#signup-panel').hidden=!signup;message.textContent=''}
tabLogin.addEventListener('click',()=>showTab(false));tabSignup.addEventListener('click',()=>showTab(true));
async function route(user){if(quoteIntent){location.replace(quoteTarget('client.html'));return}const {data,error}=await client.from('anbalakay_admins').select('user_id').eq('user_id',user.id).maybeSingle();if(error){message.textContent='Impossible de vérifier votre compte. Réessayez.';return}if(data){location.replace('espaces.html');return}const partner=await client.from('anbalakay_partner_members').select('partner_id').eq('user_id',user.id).maybeSingle();if(partner.error){message.textContent='Impossible de vérifier votre compte.';return}location.replace(partner.data?'partner.html':'client.html')}
const form=document.querySelector('#login-form');form.addEventListener('submit',async e=>{e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;message.textContent='Envoi du lien…';try{const {error}=await client.auth.signInWithOtp({email:document.querySelector('#email').value.trim(),options:{shouldCreateUser:false,emailRedirectTo:loginCallback}});if(error)throw error;message.textContent='Si le compte existe, un lien de connexion a été envoyé. Consultez votre messagerie.'+(quoteIntent?' Revenez ensuite à cet onglet pour reprendre votre devis.':'')}catch{message.textContent='Le lien n’a pas pu être envoyé. Vérifiez votre adresse et réessayez.'}finally{btn.disabled=false}});
document.querySelector('#password-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;message.textContent='Connexion…';try{const {data,error}=await client.auth.signInWithPassword({email:document.querySelector('#password-email').value.trim(),password:document.querySelector('#password').value});if(error)throw error;await route(data.user)}catch{message.textContent='Adresse ou mot de passe incorrect.'}finally{b.disabled=false}});
document.querySelector('#signup-form').addEventListener('submit',async e=>{e.preventDefault();const pass=document.querySelector('#signup-password'),confirm=document.querySelector('#signup-confirm');if(pass.value!==confirm.value){message.textContent='Les deux mots de passe ne correspondent pas.';confirm.focus();return}if(pass.value.length<9){message.textContent='Le mot de passe doit contenir au moins 9 caractères.';return}const b=e.target.querySelector('button');b.disabled=true;message.textContent='Création du compte…';try{const {data,error}=await client.auth.signUp({email:document.querySelector('#signup-email').value.trim(),password:pass.value,options:{emailRedirectTo:loginCallback}});if(error)throw error;pass.value='';confirm.value='';if(data.session){await route(data.user)}else{message.textContent='Si cette adresse peut être inscrite, un e-mail de confirmation vous a été envoyé. Ouvrez-le pour activer votre compte.'}}catch{message.textContent='Impossible de créer le compte. Vérifiez vos informations et réessayez.'}finally{b.disabled=false}});
const {data:{session}}=await client.auth.getSession();if(session)await route(session.user);
