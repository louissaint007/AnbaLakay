export function mountProfile(client, user) {
  const status = document.querySelector('#notice');
  const details = document.querySelector('#details-form');
  const info = document.querySelector('.account-profile-details');
  if (!status || !details || !info) return;
  document.querySelector('#email').textContent = user.email || 'Adresse indisponible';
  details.elements.full_name.value = user.user_metadata?.full_name || '';
  details.elements.phone.value = user.user_metadata?.phone || '';
  details.addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(details);
    const button = details.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const { error } = await client.auth.updateUser({
        data: { full_name: form.get('full_name').trim(), phone: form.get('phone').trim() },
      });
      if (error) throw error;
      const avatar = document.querySelector('.account-avatar');
      if (avatar) avatar.textContent = (form.get('full_name').trim() || user.email || 'A').charAt(0).toUpperCase();
      status.textContent = 'Coordonnées mises à jour.';
    } catch {
      status.textContent = 'Impossible de modifier les coordonnées. Réessayez.';
    } finally {
      button.disabled = false;
    }
  });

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
