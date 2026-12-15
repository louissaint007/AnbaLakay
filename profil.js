import {installPhotoSettings,setAvatarInitial} from './profile-avatar.mjs?v=1';
export function mountProfile(client, user) {
  const status = document.querySelector('#notice');
  const details = document.querySelector('#details-form');
  const info = document.querySelector('.account-profile-details');
  if (!status || !details || !info) return;
  document.querySelector('#email').textContent = user.email || 'Adresse indisponible';
  details.elements.phone.value = user.user_metadata?.phone || '';
  details.addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(details);
    const button = details.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const { error } = await client.auth.updateUser({
        data: { phone: form.get('phone').trim() },
      });
      if (error) throw error;
      status.textContent = 'Téléphone mis à jour.';
    } catch {
      status.textContent = 'Impossible de modifier votre téléphone. Réessayez.';
    } finally {
      button.disabled = false;
    }
  });

  void installPhotoSettings(client,user);
  mountBirthName(client);

  let roleRequestStarted = false;
  info.addEventListener('toggle', async () => {
    if (!info.open || roleRequestStarted) return;
    roleRequestStarted = true;
    const role = document.querySelector('#role');
    role.textContent = 'Chargement…';
    try {
      const [admin, partner] = await Promise.all([
        client.from('anbalakay_admins').select('user_id').eq('user_id', user.id).maybeSingle(),
        client.from('anbalakay_partner_members').select('partner_id').eq('user_id', user.id).maybeSingle(),
      ]);
      if (admin.error || partner.error) throw admin.error || partner.error;
      const space = document.querySelector('#space');
      const adminLink = document.querySelector('#admin');
      role.textContent = admin.data ? 'Administrateur' : partner.data ? 'Partenaire' : 'Client';
      if (admin.data || partner.data) {
        space.href = admin.data ? 'espaces.html' : 'partner.html';
        space.hidden = false;
        adminLink.hidden = !admin.data;
        document.querySelector('#role-links').hidden = false;
      }
    } catch {
      role.textContent = 'Type de compte indisponible.';
      roleRequestStarted = false;
    }
  });
}

function mountBirthName(client) {
  const form = document.querySelector('#birth-name-form');
  const input = document.querySelector('#birth-name');
  const state = document.querySelector('#birth-name-state');
  const feedback = document.querySelector('#birth-name-message');
  const edit = document.querySelector('#edit-birth-name');
  const cancel = document.querySelector('#cancel-birth-name');
  const retry = document.querySelector('#retry-birth-name');
  if (![form,input,state,feedback,edit,cancel,retry].every(Boolean)) return;
  const button = form.querySelector('button[type=submit]');
  const formatDate = new Intl.DateTimeFormat('fr-HT', { dateStyle:'long', timeStyle:'short', timeZone:'America/Port-au-Prince' });
  let profile = null;
  function render(data) {
    profile = data;
    edit.hidden = !(data.birth_name && data.can_edit);
    form.hidden = Boolean(data.birth_name) || !data.can_edit;
    cancel.hidden = !data.birth_name;
    input.value = data.birth_name || '';
    state.replaceChildren();
    state.hidden = !data.birth_name;
    if (data.birth_name) {
      const name = document.createElement('strong');
      name.textContent = data.birth_name;
      state.append(name);
      if (!data.can_edit && data.editable_at) {
        const date = new Date(data.editable_at);
        const note = document.createElement('p');
        note.className = 'muted';
        note.textContent = Number.isNaN(date.getTime()) ? 'Le nom est temporairement verrouillé.' : 'Prochaine modification possible le '+formatDate.format(date)+' (heure d’Haïti).';
        state.append(note);
      }
      setAvatarInitial(Array.from(data.birth_name)[0]?.toUpperCase() || 'A');
    }
  }
  async function load() {
    state.hidden = false;
    state.textContent = 'Vérification du nom…';
    retry.hidden = true;
    try {
      const {data,error} = await client.rpc('anbalakay_get_birth_name');
      if (error || !data || typeof data.can_edit !== 'boolean') throw error || Error('profile');
      render(data);
    } catch {
      state.textContent = 'Impossible de vérifier votre nom pour le moment.';
      retry.hidden = false;
    }
  }
  retry.addEventListener('click', load);
  edit.addEventListener('click', () => {
    if (!profile?.can_edit) return;
    feedback.textContent = '';
    edit.hidden = true;
    form.hidden = false;
    input.focus();
  });
  cancel.addEventListener('click', () => {
    if (!profile) return;
    render(profile);
    edit.focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!profile?.can_edit || button.disabled) return;
    button.disabled = true;
    feedback.textContent = 'Enregistrement…';
    try {
      const {data,error} = await client.rpc('anbalakay_save_birth_name', {p_birth_name: input.value.trim()});
      if (error || !data || !['saved','unchanged','locked'].includes(data.result)) throw error || Error('profile');
      render(data);
      feedback.textContent = data.result === 'saved' ? 'Nom de naissance enregistré.' : data.result === 'unchanged' ? 'Ce nom est déjà enregistré.' : 'Le délai de 30 jours n’est pas encore écoulé.';
    } catch (error) {
      feedback.textContent = error?.code === '22023' ? 'Saisissez un nom de naissance valide.' : 'Impossible d’enregistrer le nom. Réessayez.';
    } finally {
      button.disabled = false;
    }
  });
  const settings = document.querySelector('#account-settings');
  if (!settings || settings.open) {
    void load();
  } else {
    const start = () => {
      if (!settings.open) return;
      settings.removeEventListener('toggle', start);
      void load();
    };
    settings.addEventListener('toggle', start);
  }
}
