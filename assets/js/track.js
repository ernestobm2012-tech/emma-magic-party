// Cuenta la visita a la web, sin cookies y sin guardar nada sobre ti.
// Solo envía la página y de dónde vienes. Para no contar tus visitas: abre una vez la web con ?notrack=1
(function () {
  try {
    var q = location.search;
    try {
      if (/[?&]notrack=1/.test(q)) localStorage.setItem('emma_notrack', '1');
      if (/[?&]notrack=0/.test(q)) localStorage.removeItem('emma_notrack');
      if (localStorage.getItem('emma_notrack')) return;
    } catch (e) {}
    var p = location.pathname.replace(/^\/emma-magic-party/, '') || '/';
    var body = JSON.stringify({ c: 'emma-magic-party', p: p, r: document.referrer || '' });
    var url = 'https://rhjbpkaesobsbnkvioyh.supabase.co/functions/v1/track';
    if (navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }));
    else fetch(url, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });
  } catch (e) {}
})();
