/* Evo Live Pro: loads Google Tag Manager and gives the site one way to report events.
   src/analytics.mjs adds this file to pages on evolivepro.com only. Everywhere else
   window.evoTrack doesn't exist, so callers check for it first. Never pass names, emails, phone
   numbers or anything typed into a form: Google doesn't allow personal details in Analytics. */
(function () {
  var id = document.currentScript && document.currentScript.getAttribute('data-gtm');
  if (!id || window.evoTrack) return;
  var dl = window.dataLayer = window.dataLayer || [];
  dl.push({ 'gtm.start': Date.now(), event: 'gtm.js' }); // what "All Pages" triggers listen for
  var s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(id);
  document.head.appendChild(s);

  // The container forwards gtag-style commands to GA4 but not plain { event: ... } pushes, and a gtag
  // command has to be an arguments object, not an array.
  function gtag() { dl.push(arguments); }
  window.evoTrack = function (event, formName) { gtag('event', event, { form_name: formName || '' }); };

  // A Stagera form scrolled into view: the last step we can see for certain, since the form is Stagera's page.
  if (!('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      window.evoTrack('form_view', 'stagera-' + e.target.getAttribute('data-stagera-slot'));
    });
  }, { rootMargin: '0px 0px -25% 0px' });
  function watch() { [].forEach.call(document.querySelectorAll('[data-stagera-slot]'), function (el) { io.observe(el); }); }
  if (document.readyState === 'complete') watch(); else window.addEventListener('load', watch);
})();
