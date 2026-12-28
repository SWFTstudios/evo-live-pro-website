import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';

const ASSETS = { fetch: async (r) => new Response('REAL SITE ' + new URL(r.url).pathname, { status: 200 }) };
const env = (o = {}) => ({ ASSETS, COMING_SOON: 'on', SITE_PASSWORD: 'open-sesame', ...o });
const get = (host, path = '/', headers = {}) => new Request(`https://${host}${path}`, { headers });
const unlock = (host, password, e = env()) => worker.fetch(new Request(`https://${host}/__unlock`, { method: 'POST', body: new URLSearchParams({ password }) }), e);

test('live domain shows Coming Soon (503, noindex) without the password', async () => {
  const r = await worker.fetch(get('evolivepro.com'), env());
  assert.equal(r.status, 503);
  assert.match(await r.text(), /Coming/);
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
  for (const path of ['/about', '/rentals', '/sitemap.xml']) assert.equal((await worker.fetch(get('evolivepro.com', path), env())).status, 503);
});

test('photos and scripts load by address while Coming Soon is up, pages do not', async () => {
  assert.equal((await worker.fetch(get('evolivepro.com', '/assets/img/dom-red.webp'), env())).status, 200);
  assert.equal((await worker.fetch(get('evolivepro.com', '/rentals'), env())).status, 503);
  assert.equal((await worker.fetch(get('evolivepro.com', '/assets/evo-analytics.js'), env())).status, 200);
});

test('robots.txt blocks everything while gated', async () => {
  assert.match(await (await worker.fetch(get('evolivepro.com', '/robots.txt'), env())).text(), /Disallow: \//);
});

test('preview hostnames are never gated', async () => {
  const r = await worker.fetch(get('evo-live-pro-website.elombe.workers.dev'), env());
  assert.equal(r.status, 200);
  assert.match(await r.text(), /REAL SITE/);
});

test('wrong password is refused, right password sets a cookie that opens the site', async () => {
  assert.equal((await unlock('evolivepro.com', 'nope')).status, 401);
  const ok = await unlock('evolivepro.com', 'open-sesame');
  assert.equal(ok.status, 303);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  const r = await worker.fetch(get('evolivepro.com', '/about', { cookie }), env());
  assert.equal(r.status, 200);
  assert.match(await r.text(), /REAL SITE \/about/);
});

test('with no SITE_PASSWORD set the gate stays closed', async () => {
  assert.equal((await worker.fetch(get('evolivepro.com'), env({ SITE_PASSWORD: '' }))).status, 503);
  assert.equal((await unlock('evolivepro.com', '', env({ SITE_PASSWORD: '' }))).status, 401);
});

test('COMING_SOON=off launches the site', async () => {
  assert.equal((await worker.fetch(get('evolivepro.com'), env({ COMING_SOON: 'off' }))).status, 200);
});
