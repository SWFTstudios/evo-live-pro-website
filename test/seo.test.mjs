import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import worker from '../src/worker.mjs';
import { PAGES, PACKAGES, EVENT_TYPES, RENTAL_CATEGORIES, SITE, metaOf, renderedOf } from '../tools/seo.mjs';

const read = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const pages = PAGES.map((p) => ({ ...p, html: read(p.file) }));
const text = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

test('generated structured data, sitemap and llms.txt are up to date', () => {
  for (const t of ['prerender', 'seo', 'photos']) execFileSync('node', [new URL(`../tools/${t}.mjs`, import.meta.url).pathname, '--check']);
});

test('every page has its own title, description, canonical, share card and one h1', () => {
  const seen = new Set();
  for (const p of pages) {
    const { title, description } = metaOf(p.html);
    for (const s of [title, description]) { assert.ok(!seen.has(s), 'duplicate: ' + s); seen.add(s); }
    assert.ok(description.length >= 70 && description.length <= 165, p.file + ' description is ' + description.length);
    assert.ok(p.html.includes(`<link rel="canonical" href="${SITE + p.path}">`), p.file);
    assert.ok(p.html.includes(`<meta property="og:url" content="${SITE + p.path}">`), p.file);
    assert.match(p.html, /<meta property="og:image" content="https:\/\/evolivepro\.com\//);
    assert.doesNotMatch(p.html, /<meta name="robots"/);
    assert.equal(renderedOf(p.html).match(/<h1[\s>]/g).length, 1, p.file);
  }
});

test('no placeholder copy in what crawlers read', () => {
  for (const p of pages) assert.doesNotMatch(text(renderedOf(p.html)), /\[[A-Z][^\]]{8,}\]|\bword word\b|lorem ipsum/i, p.file);
});

test('structured data only says what the pages show', () => {
  const events = text(renderedOf(read('events.html'))), rentals = text(renderedOf(read('rentals.html')));
  for (const [name, price] of PACKAGES) {
    assert.ok(events.includes(name), name);
    if (price) assert.ok(events.includes('$' + price.toLocaleString('en-US')), name);
  }
  for (const [name, id] of EVENT_TYPES) { assert.ok(events.includes(name)); assert.ok(renderedOf(read('events.html')).includes(`id="${id}"`)); }
  for (const c of RENTAL_CATEGORIES) assert.ok(rentals.includes(c), c);
  assert.equal(PACKAGES.find((p) => /Bespoke/.test(p[0]))[1], null, 'the Reserve price stays private');
  for (const p of pages) {
    const raw = p.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
    const g = JSON.parse(raw)['@graph'];
    assert.equal(g[0].address.addressLocality, 'North Arlington');
    assert.doesNotMatch(raw, /streetAddress|postalCode|aggregateRating|"Review"/);
  }
});

const ASSETS = { fetch: async (r) => { const p = new URL(r.url).pathname; return p === '/about.html' ? new Response(null, { status: 307, headers: { location: '/about' } }) : new Response(p, { status: /^\/404/.test(p) ? 404 : 200 }); } };
const go = (url, init) => worker.fetch(new Request(url, init), { ASSETS, COMING_SOON: 'off' });

test('www and http go to https://evolivepro.com, keeping the path', async () => {
  for (const from of ['http://evolivepro.com', 'http://www.evolivepro.com', 'https://www.evolivepro.com']) {
    const r = await go(from + '/rentals?q=led');
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('location'), 'https://evolivepro.com/rentals?q=led');
  }
  assert.equal((await go('https://evolivepro.com/rentals')).status, 200);
});

test('only the live domain can be indexed', async () => {
  assert.equal((await go('https://evolivepro.com/')).headers.get('x-robots-tag'), null);
  assert.equal((await go('https://evo-live-pro-website.elombe.workers.dev/')).headers.get('x-robots-tag'), 'noindex');
});

test('old wireframes are not served on the live domain; .html addresses redirect for good', async () => {
  assert.equal((await go('https://evolivepro.com/preview/home')).status, 404);
  assert.equal((await go('https://x.workers.dev/preview/home')).status, 200);
  const r = await go('https://evolivepro.com/about.html');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), '/about');
});
