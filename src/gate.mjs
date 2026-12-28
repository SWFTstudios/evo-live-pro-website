// Coming-soon gate for the live domain while the site is still being finished.
// On the gated hostnames (evolivepro.com, www) visitors see a Coming Soon page until they enter the
// preview password. Every other hostname (workers.dev previews) is untouched.
//
// Turn it on or off with the COMING_SOON var in wrangler.jsonc ("on" / "off").
// The password is the SITE_PASSWORD secret: `npx wrangler secret put SITE_PASSWORD`.
// With no SITE_PASSWORD set the gate stays closed for everyone (fails safe).

const COOKIE = 'evo_preview';
const MAX_AGE = 60 * 60 * 24 * 30;
const enc = new TextEncoder();

export function gateApplies(env, url) {
  if (String(env.COMING_SOON || '').toLowerCase() !== 'on') return false;
  const hosts = String(env.GATED_HOSTS || 'evolivepro.com,www.evolivepro.com').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return hosts.includes(url.hostname.toLowerCase());
}

async function token(password) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('evo-preview-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function cookieOf(request) {
  const m = /(?:^|;\s*)evo_preview=([a-f0-9]+)/.exec(request.headers.get('cookie') || '');
  return m ? m[1] : '';
}

const page = (error) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Evo Live Pro | Coming Soon</title>
<style>
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;padding:32px;text-align:center;background:radial-gradient(120% 80% at 80% 0%,rgba(232,80,30,.28),rgba(10,10,10,0) 55%),radial-gradient(90% 70% at 0% 100%,rgba(40,90,200,.28),rgba(10,10,10,0) 60%),#0A0A0A;color:#EDEBE6;font:16px/1.6 Inter,system-ui,-apple-system,Segoe UI,sans-serif}
img{height:30px;width:auto}
h1{margin:0;font:900 clamp(56px,12vw,150px)/.88 'Big Shoulders Display',Impact,'Arial Narrow Bold',sans-serif;text-transform:uppercase;letter-spacing:.01em}
h1 em{font-style:normal;color:#E8501E}
p{margin:0;max-width:34ch;color:#A3A39E}
form{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
input{min-height:48px;width:min(260px,70vw);padding:0 16px;border-radius:12px;border:1px solid #3A3A3A;background:#0F0F0F;color:#EDEBE6;font:inherit}
input:focus{outline:2px solid #EDEBE6;outline-offset:2px}
button{min-height:48px;padding:0 22px;border-radius:12px;border:0;background:#F4F2EC;color:#0A0A0A;font:700 15px Inter,system-ui,sans-serif;cursor:pointer}
.e{color:#ff8a66;min-height:1.4em;font-size:14px}
small{color:#6A6A66}
</style></head><body>
<img src="/assets/img/logo-wordmark.png" alt="Evo Live Pro">
<h1>Coming<br><em>soon.</em></h1>
<p>We're putting the final touches on our new home. Back very soon.</p>
<form method="post" action="/__unlock"><input type="password" name="password" placeholder="Preview password" autocomplete="current-password" aria-label="Preview password" required><button type="submit">Enter</button></form>
<div class="e" role="alert">${error ? 'That password didn\u2019t match. Try again.' : ''}</div>
<small>&copy; 2026 Evo Live Pro</small>
</body></html>`;

const noStore = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };

export async function handleGate(request, env) {
  const url = new URL(request.url);
  const secret = env.SITE_PASSWORD || '';
  const good = secret ? await token(secret) : '';

  if (url.pathname === '/__unlock' && request.method === 'POST') {
    let given = '';
    try { given = String((await request.formData()).get('password') || ''); } catch {}
    if (secret && same(await token(given), good)) {
      return new Response(null, { status: 303, headers: { ...noStore, location: '/', 'set-cookie': `${COOKIE}=${good}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax` } });
    }
    return new Response(page(true), { status: 401, headers: { ...noStore, 'content-type': 'text/html; charset=utf-8' } });
  }

  if (good && same(cookieOf(request), good)) return null; // unlocked: serve the real site

  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { ...noStore, 'content-type': 'text/plain' } });
  // Photos, styles and scripts load by their own address: the Coming Soon page and Tim's dashboard use them. Pages stay closed.
  if (url.pathname.startsWith('/assets/')) return null;
  return new Response(page(false), { status: 503, headers: { ...noStore, 'retry-after': '86400', 'content-type': 'text/html; charset=utf-8' } });
}
