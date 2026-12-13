// Le compte AnbaLakay sert uniquement à autoriser l’essai ; aucune donnée MonCash demandée.
let apiClient;
async function getClient(){
 if(!apiClient){const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm');apiClient=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY)}
 return apiClient;
}
const buttons=[...document.querySelectorAll('[data-moncash-scenario]')],notice=document.querySelector('#moncash-result'),login=document.querySelector('#moncash-login');
const messages={
 sandbox_not_configured:'La clé Tranzak sandbox n’est pas configurée sur ce déploiement.',
 sandbox_provider_error:'Tranzak Sandbox a rejeté la demande. Aucun débit réel.',
 invalid_session:'Reconnecte-toi avec ton compte administrateur AnbaLakay.',
 tester_required:'Cet essai Tranzak est réservé au compte administrateur AnbaLakay.',
 sandbox_in_progress:'La tentative est en cours. Réessaie avec le même bouton pour la vérifier.',
 tester_check_unavailable:'Impossible de vérifier l’accès administrateur pour le moment.'
};
async function run(button){
 const scenario=button.dataset.moncashScenario;
 const key='anbalakay-moncash-attempt-'+scenario;
 buttons.forEach(b=>b.disabled=true);login.hidden=true;notice.textContent='Vérification auprès de Tranzak Sandbox…';
 try{
  const client=await getClient();
  const {data:{session}}=await client.auth.getSession();
  if(!session){notice.textContent='Connecte-toi avec ton compte administrateur AnbaLakay.';login.hidden=false;return}
  let attempt=sessionStorage.getItem(key);
  if(!attempt){attempt=crypto.randomUUID();sessionStorage.setItem(key,attempt)}
  const response=await fetch('/api/moncash-sandbox',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({attempt_id:attempt,scenario})});
  const result=await response.json();
  if(!response.ok||result.test_mode!==true){notice.textContent=messages[result.error]||'L’état n’a pas pu être vérifié. Réessaie avec le même bouton.';login.hidden=result.error!=='invalid_session'&&result.error!=='authentication_required';return}
  const reference=result.transaction_id||result.reference;
  if(result.status==='completed'||result.status==='failed'){
   sessionStorage.removeItem(key);
   notice.textContent=(result.status==='completed'?'Paiement sandbox confirmé par Tranzak.':'Paiement sandbox refusé par Tranzak.')+' Montant test : '+result.amount+' HTG. Référence : '+reference+'. Aucun débit réel.';
  }else notice.textContent='Tranzak n’a pas encore confirmé ce paiement test. Réessaie avec le même bouton pour vérifier.';
 }catch{notice.textContent='Le test n’a pas abouti. Réessaie avec le même bouton. Aucun débit réel.'}
 finally{buttons.forEach(b=>b.disabled=false)}
}
buttons.forEach(button=>button.addEventListener('click',()=>run(button)));

