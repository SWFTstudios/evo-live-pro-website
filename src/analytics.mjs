// Google Tag Manager, added to pages as they are served so the HTML files stay untouched.
// It loads only on the real domain (the Coming Soon page included), so previews and workers.dev never
// reach the numbers. The container id is the GTM_ID var in
// wrangler.jsonc; remove it to turn analytics off. The browser side is public/assets/evo-analytics.js.

const HOSTS = ['evolivepro.com', 'www.evolivepro.com'];

export function gtmId(env, url) {
  const id = String(env.GTM_ID || '').trim();
  if (!/^GTM-[A-Z0-9]+$/.test(id)) return '';
  if (!HOSTS.includes(url.hostname.toLowerCase())) return '';
  if (url.pathname.startsWith('/preview/')) return ''; // old design drafts
  return id;
}

// Google's own snippet, word for word and first in <head>: its "test your website" check reads the HTML for it.
export const snippet = (id) => `
<script async src="https://www.googletagmanager.com/gtm.js?id=${id}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<script src="/assets/evo-analytics.js?v=2" defer></script>
`;

export function withAnalytics(response, env, url, Rewriter = globalThis.HTMLRewriter) {
  const id = gtmId(env, url);
  if (!id || !Rewriter || !(response.headers.get('content-type') || '').includes('text/html')) return response;
  return new Rewriter()
    .on('head', { element(el) { el.prepend(snippet(id), { html: true }); } })
    .transform(response);
}
