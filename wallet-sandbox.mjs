let supabase;
const message={
 sign_in:'Connectez-vous à AnbaLakay avant de continuer.',
 confirmed_account_required:'Confirmez votre compte AnbaLakay avant de continuer.',
 invalid_cart:'Le panier de test doit contenir de 1 à 25 articles admissibles, pour un total de 50 000 HTG maximum.',
 sandbox_unavailable:'Le paiement de test est momentanément indisponible.',
 sandbox_pending:'Le prestataire prépare la page. Réessayez dans un instant.',
 sandbox_provider_error:'Tranzak n’a pas pu ouvrir la page de test.',
 sandbox_page_unavailable:'Tranzak ne fournit pas de page utilisable pour ce moyen en sandbox.'
};
export async function openSandbox(method,items){
 if(!supabase){const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm');supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY)}
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)return {message:message.sign_in,needsLogin:true};
 const r=await fetch('/api/wallet-sandbox',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({method,items})});
 const d=await r.json();
 if(!r.ok||d.test_mode!==true)return {message:message[d.error]||message.sandbox_provider_error,needsLogin:d.error==='sign_in'};
 return {url:d.payment_url};
}

