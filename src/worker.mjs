// Cloudflare Worker: serves public/ as static assets with Tim's edits on top, runs the website editor,
// and handles the booking form's POST /api/inquiry.
import { handleInquiry } from './inquiry.mjs';
import { withAnalytics } from './analytics.mjs';
import { canonicalRedirect, serveAsset } from './seo.mjs';
import { gateApplies, handleGate } from './gate.mjs';
import { editDoor, editorOf, handleEditor, serveEdited, serveMedia } from './editor.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const moved = canonicalRedirect(request, url);
    if (moved) return moved;
    if (url.pathname.startsWith('/__edit/')) return handleEditor(request, env, url, (r) => serveAsset(r, env, new URL(r.url)));
    if (url.pathname.startsWith('/media/')) return serveMedia(request, env, url);
    const editor = await editorOf(request, env);
    if (/^\/edit\/?$/i.test(url.pathname)) return editDoor(editor);
    if (!editor && gateApplies(env, url)) {
      const blocked = await handleGate(request, env);
      if (blocked) return withAnalytics(blocked, env, url);
    }
    if (url.pathname === '/api/inquiry') return handleInquiry(request, env);
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    const page = await serveEdited(request, env, url, editor, (r) => serveAsset(r, env, url));
    if (editor && url.searchParams.has('edit')) return page; // editing visits stay out of the numbers
    return withAnalytics(page, env, url);
  }
};
