import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const message=document.querySelector('#message');
const tabLogin=document.querySelector('#tab-login'),tabSignup=document.querySelector('#tab-signup');
function showTab(signup){tabLogin.setAttribute('aria-selected',String(!signup));tabSignup.setAttribute('aria-selected',String(signup));document.querySelector('#login-panel').hidden=signup;document.querySelector('#signup-panel').hidden=!signup;message.textContent=''}
tabLogin.addEventListener('click',()=>showTab(false));tabSignup.addEventListener('click',()=>showTab(true));
async function route(user){const {data,error}=await client.from('anbalakay_admins').select('user_id').eq('user_id',user.id).maybeSingle();if(error){message.textContent='Impossible de vérifier votre compte. Réessayez.';return}if(data){location.replace('espaces.html');return}const partner=await client.from('anbalakay_partner_members').select('partner_id').eq('user_id',user.id).maybeSingle();if(partner.error){message.textContent='Impossible de vérifier votre compte.';return}location.replace(partner.data?'partner.html':'client.html')}
const form=document.querySelector('#login-form');form.addEventListener('submit',async e=>{e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;message.textContent='Envoi du lien…';try{const {error}=await client.auth.signInWithOtp({email:document.querySelector('#email').value.trim(),options:{shouldCreateUser:false,emailRedirectTo:new URL('connexion.html',location.href).href}});if(error)throw error;message.textContent='Si le compte existe, un lien de connexion a été envoyé. Consultez votre messagerie.'}catch{message.textContent='Le lien n’a pas pu être envoyé. Vérifiez votre adresse et réessayez.'}finally{btn.disabled=false}});
document.querySelector('#password-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;message.textContent='Connexion…';try{const {data,error}=await client.auth.signInWithPassword({email:document.querySelector('#password-email').value.trim(),password:document.querySelector('#password').value});if(error)throw error;await route(data.user)}catch{message.textContent='Adresse ou mot de passe incorrect.'}finally{b.disabled=false}});
document.querySelector('#signup-form').addEventListener('submit',async e=>{e.preventDefault();const pass=document.querySelector('#signup-password'),confirm=document.querySelector('#signup-confirm');if(pass.value!==confirm.value){message.textContent='Les deux mots de passe ne correspondent pas.';confirm.focus();return}if(pass.value.length<9){message.textContent='Le mot de passe doit contenir au moins 9 caractères.';return}const b=e.target.querySelector('button');b.disabled=true;message.textContent='Création du compte…';try{const {data,error}=await client.auth.signUp({email:document.querySelector('#signup-email').value.trim(),password:pass.value,options:{emailRedirectTo:new URL('connexion.html',location.href).href}});if(error)throw error;pass.value='';confirm.value='';if(data.session){await route(data.user)}else{message.textContent='Si cette adresse peut être inscrite, un e-mail de confirmation vous a été envoyé. Ouvrez-le pour activer votre compte.'}}catch{message.textContent='Impossible de créer le compte. Vérifiez vos informations et réessayez.'}finally{b.disabled=false}});
const google=document.querySelector('#google-signin');
if(globalThis.ANBALAKAY_GOOGLE_OAUTH_ENABLED===true){
 google.hidden=false;
 google.onclick=async()=>{
  google.disabled=true;message.textContent='Redirection vers Google…';
  try{
   const redirectTo=new URL('connexion.html',location.href).href;
   const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo}});
   if(error)throw error;
  }catch{message.textContent='Connexion Google indisponible. Utilisez votre adresse et votre mot de passe, ou réessayez.';google.disabled=false}
 };
 const params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
 if(params.has('error')||hash.has('error'))message.textContent='Connexion Google interrompue. Vous pouvez réessayer ou vous connecter avec votre adresse.';
}
const {data:{session}}=await client.auth.getSession();if(session)await route(session.user);
