/* Evo Live Pro: one way for the site to report events to Google Analytics.
   src/analytics.mjs adds this file and Google's tag to pages on evolivepro.com only. Everywhere else
   window.evoTrack doesn't exist, so callers check for it first. Never pass names, emails, phone
   numbers or anything typed into a form: Google doesn't allow personal details in Analytics. */
(function () {
  if (!window.gtag || window.evoTrack) return;
  // The container forwards gtag commands to GA4 but not plain { event: ... } data-layer pushes.
  window.evoTrack = function (event, formName) { window.gtag('event', event, { form_name: formName || '' }); };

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
