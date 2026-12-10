import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const account = document.querySelector('#store-account');
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

function renderAccount(user) {
  account.textContent = user ? 'Mon compte' : 'Se connecter';
  account.href = user ? 'profil.html' : 'connexion.html';
  account.setAttribute('aria-label', user ? 'Ouvrir mon compte' : 'Se connecter');
}

supabase.auth.onAuthStateChange((_event, session) => {
  renderAccount(session?.user ?? null);
});
