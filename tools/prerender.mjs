// Rebuilds each page's pre-rendered HTML (inside #dc-root) from its dc-tpl template and dc-logic,
// so the first paint matches what evo-dc.js renders in the browser.
// Usage: node tools/prerender.mjs [--check] [page.html ...]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const EvoDC = require('../public/assets/evo-dc.js');
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
const args = process.argv.slice(2);
const check = args.includes('--check');
const files = args.filter(a => !a.startsWith('--'));
const pages = files.length ? files : ['index.html', 'about.html', 'rentals.html', 'events.html', 'photos.html', 'contact.html', 'search.html'];
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub, construct: () => stub });
let changed = 0;
for (const f of pages) {
  const file = path.join(dir, f);
  const html = fs.readFileSync(file, 'utf8');
  const tpl = html.match(/<script type="text\/x-template" id="dc-tpl">([\s\S]*?)<\/script>/)[1];
  const logic = html.match(/<script type="text\/x-dc" id="dc-logic">([\s\S]*?)<\/script>/)[1];
  const propsM = html.match(/EvoDC\.mount\([^)]*?,\s*(\{[^)]*\})\);/);
  const props = propsM ? JSON.parse(propsM[1]) : {};
  const c = EvoDC.makeComponent(logic, props, { window: stub, document: stub, setTimeout: () => 0 });
  const out = EvoDC.render(tpl, c.renderVals());
  const start = html.indexOf('<div id="dc-root">') + '<div id="dc-root">'.length;
  const end = html.indexOf('<script type="text/x-template" id="dc-tpl">');
  const before = html.slice(start, end);
  const next = out + '\n</div>\n\n';
  if (before !== next) {
    changed++;
    if (!check) fs.writeFileSync(file, html.slice(0, start) + next + html.slice(end));
    console.log((check ? 'stale: ' : 'updated: ') + f);
  }
}
if (check && changed) process.exit(1);
