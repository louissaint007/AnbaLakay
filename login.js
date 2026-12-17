import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const recoveryLink=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const message=document.querySelector('#message');
const loginPasswordError=document.querySelector('#login-password-error');
const passwordInput=document.querySelector('#password');
function clearLoginPasswordError(){loginPasswordError.textContent='';passwordInput.removeAttribute('aria-invalid')}
document.querySelector('#login-panel').addEventListener('submit',clearLoginPasswordError,true);
document.querySelector('#password-form').addEventListener('input',clearLoginPasswordError);
const tabLogin=document.querySelector('#tab-login'),tabSignup=document.querySelector('#tab-signup');
function showTab(signup){clearLoginPasswordError();tabLogin.setAttribute('aria-selected',String(!signup));tabSignup.setAttribute('aria-selected',String(signup));tabLogin.tabIndex=signup?-1:0;tabSignup.tabIndex=signup?0:-1;document.querySelector('#login-panel').hidden=signup;document.querySelector('#signup-panel').hidden=!signup;message.textContent=''}
tabLogin.addEventListener('click',()=>showTab(false));tabSignup.addEventListener('click',()=>showTab(true));
document.querySelector('.tabs').addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const signup=event.key==='End'||(event.key!=='Home'&&event.target===tabLogin);showTab(signup);(signup?tabSignup:tabLogin).focus()});
const requested=new URLSearchParams(location.search).get('retour');
const fixed={boutique:'index.html',commandes:'client.html',assistance:'client.html?assistance=1',vendeur:'partner.html#commandes-entreprise',gestion:'espaces.html'};
const returnPoint=new URLSearchParams(location.search).get('point');
if(requested==='retrait'&&/^[A-F0-9]{8}$/.test(returnPoint||''))fixed.retrait='retrait.html?point='+returnPoint;
const callback=new URL('connexion.html',location.href);
if(Object.hasOwn(fixed,requested)){callback.searchParams.set('retour',requested);if(requested==='retrait')callback.searchParams.set('point',returnPoint);}
async function route(user){
 const [admin,partner]=await Promise.all([
  client.from('anbalakay_admins').select('user_id').eq('user_id',user.id).maybeSingle(),
  client.from('anbalakay_partner_members').select('partner_id').eq('user_id',user.id).limit(1)
 ]);
 if(admin.error||partner.error){message.textContent='Impossible de vérifier votre compte. Réessayez.';return}
 const seller=Array.isArray(partner.data)&&partner.data.length>0;
 const allowed=(requested==='retrait'&&Object.hasOwn(fixed,'retrait'))||requested==='boutique'||requested==='commandes'||requested==='assistance'||(requested==='vendeur'&&seller)||(requested==='gestion'&&admin.data);
 location.replace(allowed?fixed[requested]:seller?fixed.vendeur:admin.data?fixed.gestion:fixed.boutique);
}
const form=document.querySelector('#login-form');form.addEventListener('submit',async e=>{e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;message.textContent='Envoi du lien…';try{const {error}=await client.auth.signInWithOtp({email:document.querySelector('#email').value.trim(),options:{shouldCreateUser:false,emailRedirectTo:callback.href}});if(error)throw error;message.textContent='Si le compte existe, un lien de connexion a été envoyé. Consultez votre messagerie.'}catch{message.textContent='Le lien n’a pas pu être envoyé. Vérifiez votre adresse et réessayez.'}finally{btn.disabled=false}});
document.querySelector('#password-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;message.textContent='Connexion…';try{const {data,error}=await client.auth.signInWithPassword({email:document.querySelector('#password-email').value.trim(),password:document.querySelector('#password').value});if(error)throw error;await route(data.user)}catch{message.textContent='';loginPasswordError.textContent='Adresse ou mot de passe incorrect.';passwordInput.setAttribute('aria-invalid','true');passwordInput.focus()}finally{b.disabled=false}});
const signupPassword=document.querySelector('#signup-password'),signupConfirm=document.querySelector('#signup-confirm'),signupPasswordError=document.querySelector('#signup-password-error');
function clearSignupPasswordError(){signupPasswordError.textContent='';signupConfirm.removeAttribute('aria-invalid')}
signupPassword.addEventListener('input',clearSignupPasswordError);
signupConfirm.addEventListener('input',clearSignupPasswordError);
document.querySelector('#signup-form').addEventListener('submit',async e=>{e.preventDefault();clearSignupPasswordError();const pass=signupPassword,confirm=signupConfirm;if(pass.value!==confirm.value){message.textContent='';signupPasswordError.textContent='Les deux mots de passe ne correspondent pas.';confirm.setAttribute('aria-invalid','true');confirm.focus();return}if(pass.value.length<9){message.textContent='Le mot de passe doit contenir au moins 9 caractères.';return}const b=e.target.querySelector('button');b.disabled=true;message.textContent='Création du compte…';try{const {data,error}=await client.auth.signUp({email:document.querySelector('#signup-email').value.trim(),password:pass.value,options:{emailRedirectTo:callback.href}});if(error)throw error;pass.value='';confirm.value='';if(data.session){await route(data.user)}else{message.textContent='Si cette adresse peut être inscrite, un e-mail de confirmation vous a été envoyé. Ouvrez-le pour activer votre compte.'}}catch{message.textContent='Impossible de créer le compte. Vérifiez vos informations et réessayez.'}finally{b.disabled=false}});
const recoveryRequest=document.querySelector('#recovery-request');
const recoveryForm=document.querySelector('#recovery-form');
const recoveryPanel=document.querySelector('#recovery-panel');
let recoveryUserId=null;
const recoveryConfirm=document.querySelector('#recovery-confirm'),recoveryError=document.querySelector('#recovery-password-error');
function clearRecoveryError(){recoveryError.textContent='';recoveryConfirm.removeAttribute('aria-invalid')}
recoveryForm.addEventListener('input',clearRecoveryError);
const genericRecovery='Si un compte correspond à cette adresse, vous recevrez un lien. Consultez votre messagerie.';
recoveryRequest.addEventListener('submit',async e=>{
  e.preventDefault();
  const button=recoveryRequest.querySelector('button');
  button.disabled=true;
  message.textContent='Envoi du lien…';
  try {
    const {error}=await client.auth.resetPasswordForEmail(document.querySelector('#recovery-email').value.trim(),{redirectTo:new URL('connexion.html',location.href).href});
    if(error?.status===429||error?.status>=500)message.textContent='L’envoi est indisponible pour le moment. Réessayez plus tard.';
    else message.textContent=genericRecovery;
  } catch {
    message.textContent='L’envoi est indisponible pour le moment. Réessayez plus tard.';
  } finally {button.disabled=false}
});
client.auth.onAuthStateChange((event,session)=>{
  if(event!=='PASSWORD_RECOVERY'||!recoveryLink||!session?.user?.id)return;
  recoveryUserId=session.user.id;
  document.querySelector('.tabs').hidden=true;
  document.querySelector('#login-panel').hidden=true;
  document.querySelector('#signup-panel').hidden=true;
  recoveryPanel.hidden=false;
  message.textContent='';
  document.querySelector('#recovery-password').focus();
});
recoveryForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!recoveryUserId||recoveryPanel.hidden)return;
  const pass=document.querySelector('#recovery-password'),confirm=document.querySelector('#recovery-confirm');
  clearRecoveryError();
  if(pass.value!==confirm.value){message.textContent='';recoveryError.textContent='Les deux mots de passe ne correspondent pas.';confirm.setAttribute('aria-invalid','true');confirm.focus();return}
  if(pass.value.length<9){message.textContent='Le mot de passe doit contenir au moins 9 caractères.';return}
  const button=recoveryForm.querySelector('button');
  button.disabled=true;
  try {
    const {data:{user},error:sessionError}=await client.auth.getUser();
    if(sessionError||user?.id!==recoveryUserId){message.textContent='Lien expiré. Demandez un nouveau lien depuis la page de connexion.';return}
    const {error}=await client.auth.updateUser({password:pass.value});
    if(error)throw error;
    recoveryUserId=null;
    recoveryForm.reset();
    recoveryPanel.hidden=true;
    await client.auth.signOut({scope:'local'});
    location.replace('connexion.html?mot-de-passe=modifie');
  } catch {
    message.textContent='Impossible d’enregistrer le mot de passe. Réessayez ou demandez un nouveau lien.';
  } finally {button.disabled=false}
});
const {data:{session}}=await client.auth.getSession();
if(recoveryLink){
  if(!recoveryUserId)message.textContent='Ouvrez le lien le plus récent de votre messagerie ou demandez-en un nouveau.';
}else if(session){
  await route(session.user);
}else if(new URLSearchParams(location.search).get('mot-de-passe')==='modifie'){
  message.textContent='Mot de passe mis à jour. Vous pouvez vous connecter.';
}
