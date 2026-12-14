(() => {
  const views = [...document.querySelectorAll('[data-studio-view]')];
  const links = [...document.querySelectorAll('[data-studio-nav]')];
  const aliases = new Map([['admin-quotes','commandes-recues'],['admin-orders','commandes-recues'],['gestion-vitrine','catalogue-gestion'],['product-form','catalogue-gestion'],['add-product','catalogue-gestion'],['add-partner','entreprises'],['partner-form','entreprises'],['link-partner','entreprises'],['delivery-rate-form','livraison']]);
  function show(focus = false) {
    const hash = location.hash.slice(1);
    const key = aliases.get(hash) || (views.some(v => v.dataset.studioView === hash) ? hash : 'commandes-recues');
    for (const view of views) view.hidden = view.dataset.studioView !== key;
    for (const link of links) {
      if (link.dataset.studioNav === key) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if (hash === 'admin-quotes' || hash === 'admin-orders') document.querySelector('[data-archives]').open = true;
    if (hash === 'product-form' || hash === 'add-product') document.querySelector('#add-product').open = true;
    if (hash === 'add-partner' || hash === 'partner-form') document.querySelector('#add-partner').open = true;
    if (hash === 'link-partner') document.querySelector('#associate-partner').open = true;
    if (!aliases.has(hash)) {
      window.scrollTo(0, 0);
      if (focus) views.find(view => !view.hidden)?.querySelector('h1')?.focus({preventScroll:true});
    }
  }
  show();
  window.addEventListener('hashchange', () => show(true));
  window.addEventListener('load', () => {if (!aliases.has(location.hash.slice(1))) window.scrollTo(0, 0)}, {once:true});
  for (const picker of document.querySelectorAll('.place-picker')) {
    const form = picker.closest('form');
    const locate = picker.querySelector('[data-geo]');
    const manual = picker.querySelector('[data-manual]');
    const status = picker.querySelector('[data-geo-status]');
    const { address, latitude, longitude } = form.elements;
    let request = 0;
    function showLocation(info = '') {
      const hasGps = Boolean(latitude.value && longitude.value);
      manual.hidden = !hasGps;
      address.required = !hasGps;
      status.textContent = info || (hasGps ? 'Position GPS enregistrée.' : '');
    }
    form.addEventListener('anba:location-loaded', () => showLocation());
    form.addEventListener('reset', () => {
      request++;
      locate.disabled = false;
      queueMicrotask(() => showLocation());
    });
    manual.addEventListener('click', () => {
      request++;
      locate.disabled = false;
      latitude.value = longitude.value = '';
      showLocation('Saisissez l’adresse et un repère.');
      address.focus();
    });
    locate.addEventListener('click', () => {
      const token = ++request;
      const fail = () => {
        if (token !== request) return;
        locate.disabled = false;
        showLocation('Position indisponible. Vous pouvez saisir l’adresse.');
        address.focus();
      };
      if (!navigator.geolocation) return fail();
      locate.disabled = true;
      showLocation('Recherche de votre position…');
      navigator.geolocation.getCurrentPosition(({coords}) => {
        if (token !== request) return;
        latitude.value = coords.latitude.toFixed(6);
        longitude.value = coords.longitude.toFixed(6);
        locate.disabled = false;
        showLocation('Position actuelle ajoutée. Vérifiez que vous êtes à la boutique.');
      }, fail, {timeout:9000, maximumAge:0});
    });
    showLocation();
  }
  const feedback = document.querySelector('#feedback');
  let timer;
  new MutationObserver(() => {
    clearTimeout(timer);
    const quiet = /^(?:Chargement|Données chargées)/.test(feedback.textContent.trim());
    feedback.hidden = quiet || !feedback.textContent.trim();
    if (!feedback.hidden) timer = setTimeout(() => {feedback.hidden = true}, 11000);
  }).observe(feedback, {childList:true, subtree:true, characterData:true});
})();
