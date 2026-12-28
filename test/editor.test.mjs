import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import EvoDC from '../public/assets/evo-dc.js';
import worker from '../src/worker.mjs';
import { cleanChange, sniff } from '../src/editor.mjs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const HOST = 'https://evolivepro.com';
const home = read('public/index.html');

// D1 on top of node:sqlite, just enough for the Worker.
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(read('migrations/0001_site_edits.sql') + read('migrations/0002_uploads.sql'));
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args)
  });
  return {
    raw: db, prepare,
    batch: async (list) => { db.exec('BEGIN'); try { for (const s of list) await s.run(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
}
function site(over = {}) {
  const files = new Map(), seen = [];
  const env = {
    EDITS: d1(), COMING_SOON: 'on', SITE_PASSWORD: 'x',
    MEDIA: { put: async (k, v) => { files.set(k, v); }, get: async (k) => (files.has(k) ? { body: files.get(k), httpEtag: '"m"' } : null) },
    ASSETS: { fetch: async (r) => { seen.push(r); const p = new URL(r.url).pathname; return p === '/' || p === '/about' ? new Response(p === '/' ? home : read('public/about.html'), { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"code"' } }) : p === '/assets/photos.json' ? new Response(read('public/assets/photos.json')) : new Response('asset'); } },
    ...over
  };
  return { env, files, seen, go: (path, init) => worker.fetch(new Request(HOST + path, { redirect: 'manual', ...init }), env) };
}
async function signIn(s) {
  const ticket = 'a'.repeat(64);
  s.env.EDITS.raw.prepare('INSERT INTO tickets VALUES (?, ?, ?)').run(sha(ticket), 'tim@example.com', Date.now() + 60000);
  const r = await s.go('/__edit/enter?ticket=' + ticket);
  assert.equal(r.status, 303);
  return { cookie: r.headers.get('set-cookie').split(';')[0], ticket, set: r.headers.get('set-cookie') };
}
const fieldsOf = (page, html) => { const e = { fields: {} }; EvoDC.applyEdits(html, page, {}, e); return e.fields; };
const region = (html) => html.slice(html.indexOf('<div id="dc-root">'), html.indexOf('<script type="text/x-template"'));
const keyOf = (page, html, original) => Object.entries(fieldsOf(page, region(html))).find(([, f]) => f.original === original)[0];
const post = (s, cookie, path, body, origin = HOST) => s.go(path, { method: 'POST', headers: { cookie, origin }, body });

test('with no edits every page comes out byte for byte the same', () => {
  for (const f of ['index', 'about', 'rentals', 'events', 'photos', 'contact', 'search']) {
    const r = region(read(`public/${f}.html`));
    assert.equal(EvoDC.applyEdits(r, f === 'index' ? 'home' : f, {}), r, f);
  }
});

test('one period can be changed without touching anything else', () => {
  const r = region(home), was = 'Book one, or bring us in for all four.';
  const out = EvoDC.applyEdits(r, 'home', { [keyOf('home', home, was)]: 'Book one, or bring us in for all four!' });
  assert.equal(out, r.replaceAll(was, 'Book one, or bring us in for all four!'));
});

test('new words are escaped, never treated as HTML', () => {
  const k = keyOf('home', home, 'Grab your');
  const out = EvoDC.applyEdits(region(home), 'home', { [k]: '<img src=x onerror=alert(1)> & "you"' });
  assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;you&quot;'));
});

test('a photo swap changes every copy of it in its section, and its description', () => {
  const k = keyOf('home', home, '/assets/img/dom-red.webp'), src = '/media/' + 'b'.repeat(32) + '.webp';
  assert.match(k, /^home\/services:/);
  const out = EvoDC.applyEdits(region(home), 'home', { [k]: { src, alt: 'A "new" photo' } });
  assert.equal(out.split(src).length - 1, 3); // the carousel renders its cards three times
  assert.ok(!out.includes('dom-red.webp'));
  assert.ok(out.includes('alt="A &quot;new&quot; photo"'));
});

test('logos are not editable, and forms Stagera fills are left alone', () => {
  const f = Object.values(fieldsOf('home', region(home)));
  assert.ok(!f.some((x) => /logo-/.test(x.original)));
  assert.equal(EvoDC.applyEdits('<div data-keep>Hello</div>', 'home', {}, { fields: {} }), '<div data-keep>Hello</div>');
});

test('the footer is shared: an edit made on Home shows on About', async () => {
  const s = site({ COMING_SOON: 'off' }), was = 'Planning something?', k = keyOf('home', home, was);
  assert.match(k, /^site:/);
  s.env.EDITS.raw.prepare("INSERT INTO edits VALUES (?, 'text', ?, 'Got a date?', '', '')").run(k, was);
  assert.ok(region(await (await s.go('/about')).text()).includes('Got a date?'));
});

test('a visitor gets the page exactly as built until something is published', async () => {
  const s = site({ COMING_SOON: 'off' }), r = await s.go('/');
  assert.equal(await r.text(), home);
  assert.equal(r.headers.get('etag'), '"code"');
});

test('a ticket works once, and an expired one never does', async () => {
  const s = site(), { ticket, set } = await signIn(s);
  assert.match(set, /^__Host-evo_edit=[a-f0-9]{64}; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal((await s.go('/__edit/enter?ticket=' + ticket)).status, 401);
  s.env.EDITS.raw.prepare('INSERT INTO tickets VALUES (?, ?, ?)').run(sha('c'.repeat(64)), 't', Date.now() - 1);
  assert.equal((await s.go('/__edit/enter?ticket=' + 'c'.repeat(64))).status, 401);
});

test('without a session nothing can be read or changed, and the Coming Soon page stays up', async () => {
  const s = site(), fake = '__Host-evo_edit=' + 'd'.repeat(64);
  for (const cookie of ['', fake]) {
    assert.equal((await post(s, cookie, '/__edit/publish', '{}')).status, 401);
    assert.equal((await post(s, cookie, '/__edit/upload', 'x')).status, 401);
    assert.equal((await s.go('/__edit/history', { headers: { cookie } })).status, 401);
    assert.equal((await s.go('/?edit=1', { headers: { cookie } })).status, 503);
  }
});

test('/edit goes to the SWFT login, or straight to the editor when signed in, even while Coming Soon is up', async () => {
  const s = site(), login = 'https://www.swftstudios.com/portal/dashboard.html?edit=evolivepro.com';
  for (const path of ['/edit', '/edit/', '/Edit']) {
    const r = await s.go(path);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), login);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await s.go('/editor')).status, 503);
  const { cookie } = await signIn(s);
  assert.equal((await s.go('/edit', { headers: { cookie } })).headers.get('location'), '/?edit=1');
});

test('an expired session is refused', async () => {
  const s = site(), { cookie } = await signIn(s);
  s.env.EDITS.raw.exec('UPDATE editor_sessions SET expires_at = 1');
  assert.equal((await s.go('/__edit/history', { headers: { cookie } })).status, 401);
});

test('publish, see it live, reset, and keep the history', async () => {
  const s = site(), { cookie } = await signIn(s), was = 'Grab your', key = keyOf('home', home, was);
  const send = (value) => post(s, cookie, '/__edit/publish', JSON.stringify({ changes: [{ key, kind: 'text', original: was, value }] }));
  assert.equal((await send('Get your </script>')).status, 200);
  s.env.COMING_SOON = 'off';
  const r = await s.go('/', { headers: { 'if-none-match': '"code"' } }), html = await r.text();
  assert.equal(s.seen.at(-1).headers.get('if-none-match'), null);
  assert.equal(r.headers.get('etag'), null);
  assert.ok(region(html).includes('Get your &lt;/script&gt;'));
  assert.ok(html.includes('window.EVO_EDITS={"' + key + '":"Get your \\u003c/script>"}'));
  assert.ok(!html.includes('evo-editor.js'), 'visitors never load the editor');
  assert.equal((await send(null)).status, 200);
  assert.equal(await (await s.go('/')).text(), home);
  const { items } = await (await s.go('/__edit/history', { headers: { cookie } })).json();
  assert.deepEqual(items.map((i) => [i.before, i.value, i.by]), [['Get your </script>', null, 'tim@example.com'], [null, 'Get your </script>', 'tim@example.com']]);
});

test('publishing is refused from another site, and is all or nothing', async () => {
  const s = site(), { cookie } = await signIn(s), key = keyOf('home', home, 'Grab your');
  const good = { key, kind: 'text', original: 'Grab your', value: 'Hi' };
  assert.equal((await post(s, cookie, '/__edit/publish', JSON.stringify({ changes: [good] }), 'https://evil.example')).status, 403);
  assert.equal((await post(s, cookie, '/__edit/publish', JSON.stringify({ changes: [good, { ...good, value: '' }] }))).status, 400);
  assert.equal(s.env.EDITS.raw.prepare('SELECT count(*) n FROM edits').get().n, 0);
});

test('changes are checked', () => {
  const t = { key: 'home/book:abc', kind: 'text', original: 'A' }, i = { ...t, kind: 'image' };
  assert.equal(cleanChange({ ...t, value: ' B \n c ' }).value, 'B c');
  assert.equal(cleanChange({ ...t, value: 'A' }).value, null);
  for (const bad of [{ ...t, value: 'x'.repeat(2001) }, { ...t, value: 5 }, { ...t, key: '"><', value: 'x' }, { ...t, kind: 'html', value: 'x' },
    { ...i, value: { src: 'https://evil.example/a.png' } }, { ...i, value: { src: 'javascript:alert(1)' } }, { ...i, value: { src: '/assets/img/../../x' } }]) assert.equal(cleanChange(bad), null);
});

test('only real photos can be uploaded', async () => {
  const s = site(), { cookie } = await signIn(s), png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]);
  assert.equal((await post(s, cookie, '/__edit/upload', '<svg onload=alert(1)>')).status, 415);
  const { src } = await (await post(s, cookie, '/__edit/upload', png)).json();
  assert.match(src, /^\/media\/[a-f0-9]{32}\.png$/);
  const r = await s.go(src);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await s.go('/media/../secret')).status, 503); // not a photo path, so the gate answers
  assert.equal(sniff(new TextEncoder().encode('RIFF0000WEBPVP8 ')), 'webp');
});

test('edit mode loads the editor on Home, skips the numbers, and sends other pages back to Home', async () => {
  const s = site({ GTM_ID: 'GTM-TEST' }), { cookie } = await signIn(s), h = { headers: { cookie } };
  const r = await s.go('/?edit=1', h), html = await r.text();
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.ok(html.includes('/assets/evo-editor.js') && html.includes('"email":"tim@example.com"'));
  assert.equal((await s.go('/about?edit=1', h)).headers.get('location'), '/?edit=1');
});

test('if the database is down, visitors still get the original page', async () => {
  const s = site({ COMING_SOON: 'off', EDITS: { prepare() { throw new Error('down'); } } });
  assert.equal(await (await s.go('/')).text(), home);
});

const WEBP = new Uint8Array([...'RIFF0000WEBPVP8 '].map((c) => c.charCodeAt(0)));

test('the photo library lists uploads by name, newest first, then the photos that came with the site', async () => {
  const s = site(), { cookie } = await signIn(s);
  const up = (name) => s.go('/__edit/upload', { method: 'POST', headers: { cookie, origin: HOST, 'x-photo-name': name }, body: WEBP });
  const first = await (await up(encodeURIComponent('Prom night é.HEIC'))).json();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await up('%E0%A4%A')).status, 200); // a broken name never loses the photo
  const { photos } = await (await s.go('/__edit/photos', { headers: { cookie } })).json();
  assert.deepEqual(photos.slice(0, 2).map((p) => [p.name, p.group]), [['Uploaded photo', 'Your Uploads'], ['Prom night é', 'Your Uploads']]);
  assert.equal(photos[1].src, first.src);
  assert.deepEqual([...new Set(photos.map((p) => p.group))], ['Your Uploads', 'Website Photos', 'Rental Gear']);
  assert.equal((await s.go('/__edit/photos')).status, 401);
});

test('every photo in the library can be put on the page', () => {
  for (const p of JSON.parse(read('public/assets/photos.json'))) assert.ok(cleanChange({ key: 'home/services:abc', kind: 'image', original: '/assets/img/x.webp', value: { src: p.src, alt: p.name } }), p.src);
});

test('the dashboard picture: shows published edits, works once, signs nobody in, and only frames in swftstudios.com', async () => {
  const s = site(), { cookie } = await signIn(s), was = 'Book one, or bring us in for all four.';
  await post(s, cookie, '/__edit/publish', JSON.stringify({ changes: [{ key: keyOf('home', home, was), kind: 'text', original: was, value: 'All four!' }] }));
  s.env.EDITS.raw.prepare('INSERT INTO tickets VALUES (?, ?, ?)').run(sha('c'.repeat(64)), 'tim@example.com', Date.now() + 60000);
  const r = await s.go('/__edit/view?ticket=' + 'c'.repeat(64)), html = await r.text();
  assert.equal(r.status, 200);
  assert.ok(html.includes('All four!') && html.includes("history.replaceState(null,'','/')"));
  assert.ok(!html.includes('evo-editor') && !html.includes('googletagmanager'));
  assert.equal(r.headers.get('set-cookie'), null);
  assert.match(r.headers.get('content-security-policy'), /^frame-ancestors https:\/\/www\.swftstudios\.com https:\/\/swftstudios\.com$/);
  assert.equal((await s.go('/__edit/view?ticket=' + 'c'.repeat(64))).status, 401);
});
