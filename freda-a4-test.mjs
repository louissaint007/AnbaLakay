import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const sandbox = 'https://yleljcpiebcwuxbwgoit.supabase.co';
const script = document.createElement('script');
script.src = '/supabase-config.js';
await new Promise((resolve, reject) => { script.onload = resolve; script.onerror = reject; document.head.append(script); });
const auth = typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL === sandbox ? createClient(sandbox,SUPABASE_PUBLISHABLE_KEY) : null;
const status = document.querySelector('#freda-status'), link = document.querySelector('#freda-pay-link');
const refresh = document.querySelector('#freda-refresh'), choices = [...document.querySelectorAll('[data-method]')];
let attempt, busy = false;
async function run(operation, method) {
  if (busy) return;
  busy = true; choices.forEach(b => b.disabled = true); refresh.disabled = true;
  status.textContent = 'Vérification en cours…';
  link.hidden = true; link.removeAttribute('href');
  try {
    const session = (await auth.auth.getSession()).data.session;
    if (!session) { status.textContent = 'Connecte-toi avec le compte autorisé de l’environnement de test.'; return; }
    const response = await fetch('/api/freda-a4-sandbox',{
      method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + session.access_token},
      body: JSON.stringify({operation,method,id:operation==='status' ? attempt?.id : undefined,confirm:operation==='start'})
    });
    if (!response.ok) throw Error('check');
    const info = await response.json();
    attempt = {id:info.id,method}; refresh.hidden = false;
    if (info.status === 'succeeded') status.textContent = 'Paiement fictif confirmé par Freda Pay. Frais : ' + info.fee + ' G. Net : ' + info.net_amount + ' G.';
    else if (info.status === 'failed') status.textContent = 'Le paiement fictif n’a pas abouti.';
    else {
      status.textContent = 'Paiement fictif en attente. Après le paiement, reviens ici pour vérifier son statut.';
      if (info.checkout_url) { link.href = info.checkout_url; link.hidden = false; }
    }
  } catch { status.textContent = 'L’essai n’a pas pu être vérifié. Réessaie avec le même portefeuille : la référence de test reste la même.'; }
  finally { busy = false; choices.forEach(b => b.disabled = false); refresh.disabled = false; }
}
if (!auth) {
  choices.forEach(b => b.disabled = true);
  status.textContent = 'Cet essai est réservé à l’environnement de test AnbaLakay.';
} else {
  for (const button of choices) button.onclick = () => void run('start',button.dataset.method);
  refresh.onclick = () => { if (attempt) void run('status',attempt.method); };
}
