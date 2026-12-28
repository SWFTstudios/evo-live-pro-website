// Website editor: lets Tim change words and photos on the live pages.
//
//  1. He signs in at swftstudios.com and presses "Edit website". The dashboard writes a one-time ticket
//     into this site's EDITS database (D1) and sends him to /__edit/enter?ticket=...
//  2. That trades the ticket for a 12-hour editing cookie and opens the page with ?edit=1.
//  3. In edit mode the page loads assets/evo-editor.js. Publishing writes to EDITS; photos go to MEDIA (R2).
//  4. Every visitor's page has the published edits laid over it here, before it leaves the Worker.
//
// If the database is missing or down, visitors get the original page.
import EvoDC from '../public/assets/evo-dc.js';

export const EDIT_PAGES = { '/': 'Home' }; // pages Tim can edit; add a path to open another one
const DASHBOARD = 'https://www.swftstudios.com/portal/dashboard.html';
const FRAMES = 'https://www.swftstudios.com https://swftstudios.com';
// Every script on the page sees "reduced motion", so nothing slides away under the pointer.
const CALM = "(function(){var m=window.matchMedia;window.matchMedia=function(q){return m.call(window,/prefers-reduced-motion/.test(q)?'all':q)}})();";
const COOKIE = '__Host-evo_edit';
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_UPLOAD = 12 * 1024 * 1024;
const MAX_TEXT = 2000;
const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const PHOTO = /^\/(?:media\/[a-f0-9]{32}\.(?:webp|jpg|png)|assets\/(?:img|gear)\/[\w.-]+)$/;

const noStore = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...noStore, 'content-type': 'application/json' } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const inline = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** The signed-in editor's email, or null. Touches the database only when the cookie is there. */
export async function editorOf(request, env) {
  const m = /(?:^|;\s*)__Host-evo_edit=([a-f0-9]{64})/.exec(request.headers.get('cookie') || '');
  if (!m || !env.EDITS) return null;
  try {
    const row = await env.EDITS.prepare('SELECT email, expires_at FROM editor_sessions WHERE hash = ?').bind(await sha(m[1])).first();
    return row && row.expires_at > Date.now() ? row.email : null;
  } catch (e) { console.error('editor session check failed', e); return null; }
}

/** evolivepro.com/edit, the address Tim types: the editor if he is signed in, otherwise his SWFT login, which brings him back here. */
export function editDoor(editor) {
  return new Response(null, { status: 302, headers: { ...noStore, location: editor ? '/?edit=1' : `${DASHBOARD}?edit=evolivepro.com` } });
}

/** Uses up a one-time ticket. DELETE ... RETURNING so it can only ever work once. */
async function redeem(url, env) {
  const ticket = url.searchParams.get('ticket') || '';
  if (!/^[a-f0-9]{64}$/.test(ticket)) return null;
  const row = await env.EDITS.prepare('DELETE FROM tickets WHERE hash = ? RETURNING email, expires_at').bind(await sha(ticket)).first();
  return row && row.expires_at > Date.now() ? row : null;
}

async function enter(url, env) {
  const row = await redeem(url, env);
  if (!row) {
    return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Link Expired</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;background:#0A0A0A;color:#EDEBE6;font:17px/1.6 system-ui"><p style="margin:0">This editing link has already been used or has expired.</p><a href="${DASHBOARD}" style="color:#F4F2EC">Open your dashboard and press Edit Website again</a>`, { status: 401, headers: { ...noStore, 'content-type': 'text/html; charset=utf-8' } });
  }
  const session = random(32), now = Date.now();
  await env.EDITS.batch([
    env.EDITS.prepare('INSERT INTO editor_sessions (hash, email, expires_at) VALUES (?, ?, ?)').bind(await sha(session), row.email, now + SESSION_MS),
    env.EDITS.prepare('DELETE FROM editor_sessions WHERE expires_at <= ?').bind(now),
    env.EDITS.prepare('DELETE FROM tickets WHERE expires_at <= ?').bind(now)
  ]);
  return new Response(null, { status: 303, headers: { ...noStore, 'referrer-policy': 'no-referrer', location: '/?edit=1', 'set-cookie': `${COOKIE}=${session}; Path=/; Max-Age=${SESSION_MS / 1000}; HttpOnly; Secure; SameSite=Lax` } });
}

/**
 * The Home page as visitors will see it, for the picture of the site in the dashboard. Works while Coming Soon
 * is up. It signs nobody in, and only swftstudios.com may show it in a frame.
 */
async function view(url, env, serve) {
  const headers = { ...noStore, 'referrer-policy': 'no-referrer', 'content-security-policy': `frame-ancestors ${FRAMES}`, 'content-type': 'text/html; charset=utf-8' };
  if (!await redeem(url, env)) return new Response('<!doctype html><meta charset="utf-8"><title>Preview Expired</title><body style="background:#0A0A0A">', { status: 401, headers });
  const home = new URL('/', url);
  const res = await serveEdited(new Request(home), env, home, null, serve);
  // The page works out what it is from its address, so give it its real one. Calm mode keeps it still.
  const boot = `<script>history.replaceState(null,'','/');${CALM}</script><style>.ea-pill{display:none!important}</style>`;
  return new Response((await res.text()).replace(/<head[^>]*>/i, (h) => h + boot), { status: res.status, headers });
}

/** Checks one change from the editor. Returns { key, kind, original, value } ready to store, or null. */
export function cleanChange(c) {
  if (!c || typeof c.key !== 'string' || !/^[a-z0-9/-]{1,120}:[a-z0-9]{1,14}$/.test(c.key)) return null;
  if (c.kind !== 'text' && c.kind !== 'image') return null;
  const original = typeof c.original === 'string' ? c.original.slice(0, 5000) : '';
  if (!original) return null;
  const base = { key: c.key, kind: c.kind, original };
  if (c.value === null) return { ...base, value: null };
  if (c.kind === 'text') {
    const value = typeof c.value === 'string' ? c.value.replace(/\s+/g, ' ').trim() : '';
    if (!value || value.length > MAX_TEXT) return null;
    return { ...base, value: value === original ? null : value };
  }
  const src = c.value && c.value.src, alt = c.value && typeof c.value.alt === 'string' ? c.value.alt.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  if (typeof src !== 'string' || !PHOTO.test(src)) return null;
  return { ...base, value: JSON.stringify({ src, alt }) };
}

async function publish(request, env, email) {
  let list;
  try { list = (await request.json()).changes; } catch { list = null; }
  if (!Array.isArray(list) || !list.length || list.length > 200) return json({ ok: false, error: 'Nothing to publish.' }, 400);
  const changes = list.map(cleanChange);
  if (changes.includes(null)) return json({ ok: false, error: 'One of the changes isn’t valid. Nothing was published.' }, 400);
  const at = new Date().toISOString(), ops = [];
  for (const c of changes) {
    ops.push(env.EDITS.prepare('INSERT INTO edit_history (key, kind, original, before, value, at, by) VALUES (?1, ?2, ?3, (SELECT value FROM edits WHERE key = ?1), ?4, ?5, ?6)').bind(c.key, c.kind, c.original, c.value, at, email));
    ops.push(c.value === null ? env.EDITS.prepare('DELETE FROM edits WHERE key = ?').bind(c.key)
      : env.EDITS.prepare('INSERT INTO edits (key, kind, original, value, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(key) DO UPDATE SET value = ?4, updated_at = ?5, updated_by = ?6').bind(c.key, c.kind, c.original, c.value, at, email));
  }
  await env.EDITS.batch(ops); // all or nothing
  return json({ ok: true, edits: await loadEdits(env) });
}

/** What the file really is, from its first bytes. The name and declared type are not trusted. */
export function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  const s = String.fromCharCode(...b.slice(0, 12));
  return s.startsWith('RIFF') && s.slice(8) === 'WEBP' ? 'webp' : null;
}

async function upload(request, env, email) {
  if (Number(request.headers.get('content-length') || 0) > MAX_UPLOAD) return json({ ok: false, error: 'That photo is too big. The limit is 12 MB.' }, 413);
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_UPLOAD) return json({ ok: false, error: 'That photo is too big. The limit is 12 MB.' }, 413);
  const ext = sniff(new Uint8Array(body.slice(0, 12)));
  if (!ext) return json({ ok: false, error: 'Please use a JPG, PNG or WebP photo.' }, 415);
  const name = `${random(16)}.${ext}`;
  await env.MEDIA.put(name, body, { httpMetadata: { contentType: TYPES[ext] }, customMetadata: { by: email } });
  const src = '/media/' + name;
  let label = '';
  try { label = decodeURIComponent(request.headers.get('x-photo-name') || ''); } catch {}
  label = label.replace(/\.\w{2,5}$/, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Uploaded photo';
  await env.EDITS.prepare('INSERT INTO uploads (src, name, at, by) VALUES (?, ?, ?, ?)').bind(src, label, new Date().toISOString(), email).run();
  return json({ ok: true, src });
}

/** The photo library: everything uploaded, newest first, then the photos that came with the site. */
async function photos(env, url) {
  const { results } = await env.EDITS.prepare('SELECT src, name, at FROM uploads ORDER BY at DESC LIMIT 500').all();
  const built = await (await env.ASSETS.fetch(new Request(new URL('/assets/photos.json', url)))).json();
  return json({ ok: true, photos: [...results.map((r) => ({ ...r, group: 'Your Uploads' })), ...built] });
}

async function history(env) {
  const { results } = await env.EDITS.prepare('SELECT id, key, kind, original, before, value, at, by FROM edit_history ORDER BY id DESC LIMIT 100').all();
  return json({ ok: true, items: results });
}

export async function serveMedia(request, env, url) {
  const m = /^\/media\/([a-f0-9]{32}\.(webp|jpg|png))$/.exec(url.pathname);
  if (!m || !env.MEDIA || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(m[1]);
  if (!obj) return new Response('Not found', { status: 404 });
  // The name is random and a photo is never changed in place, so browsers can keep it.
  return new Response(request.method === 'HEAD' ? null : obj.body, { headers: { 'content-type': TYPES[m[2]], 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', etag: obj.httpEtag } });
}

/** Everything under /__edit/ */
export async function handleEditor(request, env, url, serve) {
  if (!env.EDITS || !env.MEDIA) return new Response('Not found', { status: 404 });
  const route = request.method + ' ' + url.pathname;
  try {
    if (route === 'GET /__edit/enter') return await enter(url, env);
    if (route === 'GET /__edit/view') return await view(url, env, serve);
    const email = await editorOf(request, env);
    if (!email) return json({ ok: false, error: 'Your editing session ended. Open it again from your dashboard. Your unpublished changes are saved in this browser.', code: 'signed_out' }, 401);
    if (request.method === 'POST' && request.headers.get('origin') !== url.origin) return json({ ok: false, error: 'Bad origin.' }, 403);
    if (route === 'POST /__edit/publish') return await publish(request, env, email);
    if (route === 'POST /__edit/upload') return await upload(request, env, email);
    if (route === 'GET /__edit/history') return await history(env);
    if (route === 'GET /__edit/photos') return await photos(env, url);
  } catch (e) {
    console.error('editor request failed', route, e);
    return json({ ok: false, error: 'Something went wrong on our side. Nothing was changed. Please try again.' }, 500);
  }
  return new Response('Not found', { status: 404 });
}

async function loadEdits(env) {
  const { results } = await env.EDITS.prepare('SELECT key, kind, value FROM edits').all();
  const out = {};
  for (const r of results) out[r.key] = r.kind === 'image' ? JSON.parse(r.value) : r.value;
  return out;
}

const isPage = (url) => /^\/(?:[\w-]+(?:\.html)?)?\/?$/.test(url.pathname);

/**
 * Serves a page with the published edits on it. serve(request) gives the original.
 * With an editor signed in and ?edit=1, the page also gets the editor itself.
 */
export async function serveEdited(request, env, url, editor, serve) {
  if (!env.EDITS || request.method !== 'GET' || !isPage(url)) return serve(request);
  const wants = !!editor && url.searchParams.has('edit');
  if (wants && !EDIT_PAGES[url.pathname]) return new Response(null, { status: 303, headers: { ...noStore, location: '/?edit=1' } });
  let edits = {};
  try { edits = await loadEdits(env); } catch (e) {
    console.error('could not load site edits', e);
    if (wants) return new Response('The editor is unavailable right now. Please try again in a minute.', { status: 503, headers: noStore });
  }
  if (!wants && !Object.keys(edits).length) return serve(request);

  // The page now depends on the edits too, so a "not modified" answer based on the file alone would be wrong.
  const headers = new Headers(request.headers);
  headers.delete('if-none-match');
  headers.delete('if-modified-since');
  const res = await serve(new Request(request, { headers }));
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  let html = await res.text();
  const start = html.indexOf('<div id="dc-root">'), end = html.indexOf('<script type="text/x-template" id="dc-tpl">');
  if (start >= 0 && end > start) {
    const page = EvoDC.pageOf(url.pathname);
    html = html.slice(0, start) + EvoDC.applyEdits(html.slice(start, end), page, edits) + html.slice(end);
    const boot = `<script>window.EVO_EDITS=${inline(edits)};` + (wants ? `window.EVO_EDIT=${inline({ email: editor, page, pageName: EDIT_PAGES[url.pathname], dashboard: DASHBOARD, fields: {}, changed: {} })};${CALM}` : '') + '</script>';
    html = html.replace(/<head[^>]*>/i, (h) => h + boot);
    if (wants) html = html.replace(/<\/body>/i, () => '<link rel="stylesheet" href="/assets/evo-editor.css?v=2"><script src="/assets/evo-editor.js?v=3"></script></body>');
  }
  const out = new Headers(res.headers);
  for (const h of ['etag', 'last-modified', 'content-length']) out.delete(h);
  if (wants) for (const [k, v] of Object.entries(noStore)) out.set(k, v);
  return new Response(html, { status: res.status, headers: out });
}
