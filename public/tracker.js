(function () {
  'use strict';
  const script = document.currentScript;
  if (!script || !script.src) return;

  const trackerOrigin = new URL(script.src).origin;
  const pageUrl = new URL(window.location.href);
  const subid = pageUrl.searchParams.get('subid') || '';
  const stage = script.getAttribute('data-stage') || '';
  const storageKey = 'clickatlas:' + (subid || 'sem-subid');
  const visitorStorageKey = 'clickatlas:visitor-id';
  let clickId = pageUrl.searchParams.get('subid2') || '';
  let visitorId = '';

  try {
    clickId = clickId || sessionStorage.getItem(storageKey) || '';
  } catch {}
  if (!clickId && window.crypto && window.crypto.randomUUID) {
    clickId = window.crypto.randomUUID().replace(/-/g, '');
  }
  if (!clickId) return;

  try {
    visitorId = localStorage.getItem(visitorStorageKey) || '';
  } catch {}
  if (!/^AT-[A-Z0-9]{8,64}$/.test(visitorId)) {
    if (window.crypto && window.crypto.randomUUID) {
      visitorId =
        'AT-' +
        window.crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    } else {
      visitorId =
        'AT-' +
        (Date.now().toString(36) + Math.random().toString(36).slice(2))
          .slice(0, 12)
          .toUpperCase();
    }
    try {
      localStorage.setItem(visitorStorageKey, visitorId);
    } catch {}
  }

  const accessId =
    window.crypto && window.crypto.randomUUID
      ? window.crypto.randomUUID().replace(/-/g, '')
      : (Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(
          0,
          32,
        );

  try {
    sessionStorage.setItem(storageKey, clickId);
    if (!pageUrl.searchParams.get('subid2')) {
      pageUrl.searchParams.set('subid2', clickId);
      history.replaceState(null, '', pageUrl.toString());
    }
  } catch {}

  function endpoint(path) {
    const url = new URL(path, trackerOrigin);
    url.searchParams.set('subid', subid);
    url.searchParams.set('subid2', clickId);
    url.searchParams.set('atlas_vid', visitorId);
    // Cada clique consulta novamente o destino salvo no ClickAtlas. Sem este
    // identificador, alguns navegadores reutilizam um redirect 302 antigo.
    url.searchParams.set('ca', Date.now().toString(36));
    return url.toString();
  }

  function visitorCountry() {
    const countryKey = 'clickatlas:country';
    try {
      const cached = sessionStorage.getItem(countryKey) || '';
      if (/^[A-Z]{2}$/.test(cached)) return Promise.resolve(cached);
    } catch {}

    const controller = new AbortController();
    const timeout = window.setTimeout(function () {
      controller.abort();
    }, 1800);
    return fetch('https://ipwho.is/?fields=success,country_code', {
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(function (response) {
        return response.ok ? response.json() : {};
      })
      .then(function (data) {
        const country = String(data.country_code || '').toUpperCase();
        if (!data.success || !/^[A-Z]{2}$/.test(country)) return '';
        try {
          sessionStorage.setItem(countryKey, country);
        } catch {}
        return country;
      })
      .catch(function () {
        return '';
      })
      .finally(function () {
        window.clearTimeout(timeout);
      });
  }

  const countryPromise = visitorCountry();

  function track(eventName) {
    countryPromise.then(function (country) {
      fetch(new URL('/api/events', trackerOrigin).toString(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          subid: subid,
          click_id: clickId,
          visitor_id: visitorId,
          access_id: accessId,
          event: eventName,
          country: country,
        }),
        keepalive: true,
        mode: 'cors',
      }).catch(function () {});
    });
  }

  if (stage === 'bridge') track('bridge_view');
  if (!subid || stage !== 'bridge') return;

  function isPassageButton(item) {
    if (!item || item.closest('[data-clickatlas-ignore]')) return false;
    if (item.closest('nav, footer')) return false;

    const label = [
      item.textContent,
      item.getAttribute('aria-label'),
      item.getAttribute('title'),
      item.getAttribute('id'),
      item.getAttribute('class'),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (
      /menu|close|fechar|cookie|privacy|privacidade|terms|termos|login/.test(
        label,
      )
    ) {
      return false;
    }

    if (item.tagName === 'A') {
      const rawHref = item.getAttribute('href') || '';
      if (/^(mailto:|tel:|javascript:)/i.test(rawHref)) return false;
      if (rawHref.startsWith('#')) {
        return /continuar|assistir|conhecer|descobrir|quero|acessar|começar|saiba|ver|watch|continue|learn|discover|get|start|claim|buy|comprar/i.test(
          label,
        );
      }
      return Boolean(rawHref);
    }

    if (item.tagName === 'BUTTON') {
      return (item.getAttribute('type') || 'button').toLowerCase() !== 'submit';
    }
    return true;
  }

  document.addEventListener(
    'click',
    function (event) {
      const source = event.target;
      if (!(source instanceof Element)) return;
      const item = source.closest(
        'a[href], button, [role="button"], input[type="button"]',
      );
      if (!isPassageButton(item)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.location.assign(endpoint('/r/vsl'));
    },
    true,
  );
})();
