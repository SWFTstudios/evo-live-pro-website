// One address per page, and only the live domain in search results.
//  - http:// and www. go to https://evolivepro.com with a permanent redirect
//  - workers.dev (staging, PR previews) is marked noindex
//  - /preview/ (the old wireframes, with out-of-date contact details) is not served on the live domain
const CANONICAL = 'evolivepro.com';
const LIVE = [CANONICAL, 'www.' + CANONICAL];
const isLive = (url) => LIVE.includes(url.hostname.toLowerCase());

export function canonicalRedirect(request, url) {
  if (!isLive(url) || (request.method !== 'GET' && request.method !== 'HEAD')) return null;
  if (url.hostname.toLowerCase() === CANONICAL && url.protocol === 'https:') return null;
  const to = new URL(url);
  to.protocol = 'https:';
  to.hostname = CANONICAL;
  return Response.redirect(to.href, 301);
}

export async function serveAsset(request, env, url) {
  if (isLive(url) && /^\/preview(\/|$)/i.test(url.pathname)) {
    // Let the asset server answer with its normal 404 page.
    return env.ASSETS.fetch(new Request(new URL('/404-preview-not-here', url), { method: request.method }));
  }
  const res = await env.ASSETS.fetch(request);
  // The asset server tidies /about.html and /about/ to /about with a temporary redirect. It is permanent here.
  const permanent = res.status === 307 && (request.method === 'GET' || request.method === 'HEAD');
  if (!permanent && isLive(url)) return res;
  const out = new Response(res.body, { status: permanent ? 301 : res.status, headers: res.headers });
  if (!isLive(url)) out.headers.set('x-robots-tag', 'noindex');
  return out;
}
