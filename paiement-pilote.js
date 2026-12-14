const $=id=>document.getElementById(id), status=$('status'), signIn=$('sign-in'), checkout=$('checkout'), start=$('start'),confirm=$('confirm');
const descriptions={ready:'La commande pilote est prête.',creating:'Création déjà lancée. Vérifiez le statut avant toute autre action.',pending:'En attente de confirmation du prestataire.',processing:'Le prestataire traite le paiement.',completed:'Paiement confirmé par le serveur AnbaLakay.',failed:'Paiement non confirmé. Ne répétez pas le débit sans vérification.',dry_run_passed:'Test réussi : aucun appel au prestataire, aucun paiement réel.'};
let client,mode,state,busy=false;
function render(d){
 state=d.state;mode=d.mode;$('mode').hidden=false;$('mode').textContent=mode==='live'?'PILOTE RÉEL · 25 HTG peuvent être débités.':'TEST SANS DÉBIT · aucun appel au prestataire.';
 $('product').textContent=d.product||'';$('method').textContent=d.method==='moncash'?'MonCash':'NatCash';
 $('confirm-text').textContent=mode==='live'?'Je souhaite ouvrir le paiement réel de 25 HTG.':'Je veux exécuter le test sans débit.';
 start.textContent=mode==='live'?'Continuer vers le prestataire':'Exécuter le test';
 status.textContent=descriptions[state]||'Statut indisponible.';
 $('confirm-row').hidden=!['ready','pending','processing'].includes(state);
 start.disabled=busy||!confirm.checked||$('confirm-row').hidden;
}
async function action(operation){
 if(busy)return;busy=true;start.disabled=true;$('status-check').disabled=true;
 try{
  const {data:{session}}=await client.auth.getSession();
  if(!session){checkout.hidden=true;signIn.hidden=false;status.textContent='Connectez-vous avec votre compte client autorisé.';return}
  const r=await fetch('/api/wallet-live-pilot',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({operation,confirm:operation==='start'&&confirm.checked})});
  const d=await r.json();
  if(!r.ok){status.textContent=d.error==='not_allowed'?'Ce compte n’est pas autorisé à payer cette commande pilote.':d.error==='check_status'?'Une tentative est déjà ouverte. Vérifiez son statut.':'Impossible de confirmer maintenant. Ne recommencez pas un débit déjà effectué.';return}
  render(d);checkout.hidden=false;signIn.hidden=true;
  const link=$('provider-link');
  if(operation==='start'&&d.mode==='live'&&d.payment_url){
   const u=new URL(d.payment_url);
   if(u.protocol==='https:'&&['tranzak.co','www.tranzak.co','api.tranzak.co','dashboard.tranzak.co','moncashbutton.digicelgroup.com'].includes(u.hostname)&&!u.port&&!u.username&&!u.password){
    link.href=u.href;link.hidden=false;link.focus();status.textContent='Ouvrez NatCash dans un autre onglet. Revenez ici après paiement pour vérifier le statut.';
   }
  }
  if(['completed','failed'].includes(state)){link.hidden=true;link.removeAttribute('href');}
 }catch{status.textContent='Statut indisponible. Aucun retour du navigateur ne prouve un paiement.'}
 finally{busy=false;$('status-check').disabled=false;start.disabled=!confirm.checked||$('confirm-row').hidden}
}
async function init(){
 try{
  const r=await fetch('/api/wallet-live-pilot',{cache:'no-store'});if(!r.ok)throw Error('disabled');const c=await r.json();
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm');client=createClient(c.project,c.publishable);
  if(location.search)history.replaceState(null,'',location.pathname);
  await action('status');
 }catch{status.textContent='Le paiement pilote est désactivé sur cette adresse.'}
}
confirm.onchange=()=>{start.disabled=busy||!confirm.checked||$('confirm-row').hidden};
start.onclick=()=>{if(confirm.checked)void action('start')};$('status-check').onclick=()=>void action('status');
$('sign-out').onclick=async()=>{await client.auth.signOut({scope:'local'});location.reload()};
signIn.onsubmit=async e=>{e.preventDefault();const b=signIn.querySelector('button');b.disabled=true;try{const {error}=await client.auth.signInWithPassword({email:signIn.elements.email.value.trim(),password:signIn.elements.password.value});if(error)throw error;signIn.elements.password.value='';await action('status')}catch{status.textContent='Adresse ou mot de passe incorrect.'}finally{b.disabled=false}};
await init();
