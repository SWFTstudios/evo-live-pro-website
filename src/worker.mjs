// Cloudflare Worker: serves public/ as static assets and handles the booking form's POST /api/inquiry.
import { handleInquiry } from './inquiry.mjs';
import { withAnalytics } from './analytics.mjs';
import { canonicalRedirect, serveAsset } from './seo.mjs';
import { gateApplies, handleGate } from './gate.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const moved = canonicalRedirect(request, url);
    if (moved) return moved;
    if (gateApplies(env, url)) {
      const blocked = await handleGate(request, env);
      if (blocked) return withAnalytics(blocked, env, url);
    }
    if (url.pathname === '/api/inquiry') return handleInquiry(request, env);
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return withAnalytics(await serveAsset(request, env, url), env, url);
  }
};
