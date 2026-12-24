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

export function withAnalytics(response, env, url, Rewriter = globalThis.HTMLRewriter) {
  const id = gtmId(env, url);
  if (!id || !Rewriter || !(response.headers.get('content-type') || '').includes('text/html')) return response;
  return new Rewriter()
    .on('head', { element(el) { el.append(`<script src="/assets/evo-analytics.js?v=2" data-gtm="${id}" defer></script>`, { html: true }); } })
    .transform(response);
}
