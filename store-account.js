import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const account = document.querySelector('#store-account');
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let currentUserId;
let roleRequest = 0;

function label(text, href) {
  account.textContent = text;
  account.href = href;
  account.setAttribute('aria-label', text);
}

function renderAccount(user) {
  const id = user?.id ?? null;
  if (id === currentUserId) return;
  currentUserId = id;
  const request = ++roleRequest;
  label(id ? 'Mon compte' : 'Se connecter', id ? 'profil.html' : 'connexion.html');
  if (!id) return;
  // Run our database request after the Auth callback releases its session lock.
  setTimeout(async () => {
    try {
      const { data, error } = await supabase.from('anbalakay_admins')
        .select('user_id').eq('user_id', id).maybeSingle();
      if (request === roleRequest && !error && data?.user_id === id) {
        label('Administration', 'espaces.html');
      }
    } catch {
      // The original account link stays available if the role check fails.
    }
  }, 0);
}

supabase.auth.onAuthStateChange((_event, session) => {
  renderAccount(session?.user ?? null);
});
