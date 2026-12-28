// Lists every photo that came with the site for the editor's photo library and Tim's dashboard:
// public/assets/photos.json. Names come from the alt text on the pages. Run after adding a photo:
//   node tools/photos.mjs          rewrite the list
//   node tools/photos.mjs --check  exit 1 if it is out of date (npm test does this too)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../public/', import.meta.url);
const OUT = new URL('assets/photos.json', root);
const SKIP = /^(apple-touch-icon|icon-\d+|logo-|og-|stage-builder-preview-800)/; // icons, logos and duplicates
// Photos that aren't described on any page.
const NAMES = {
  'duo-bw.webp': 'Dom and Tim in black and white', 'party-co2.webp': 'CO2 blast at a party', 'setup-sweet16.webp': 'Sweet 16 setup',
  'stage-truss.webp': 'Stage truss rig', 'tim-linearray.webp': 'Tim with a line array speaker', 'scene-rentals-rig.webp': 'Rental lighting rig'
};

const text = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
const pretty = (f) => { const s = f.replace(/\.\w+$/, '').replace(/-/g, ' '); return s[0].toUpperCase() + s.slice(1); };

export function photoList() {
  const alts = {};
  for (const f of fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort()) {
    for (const [tag] of fs.readFileSync(new URL(f, root), 'utf8').matchAll(/<img\b[^>]*>/g)) {
      const src = /\ssrc="([^"]+)"/.exec(tag), alt = /\salt="([^"]+)"/.exec(tag);
      if (src && alt && !alt[1].includes('{{')) alts[src[1]] ??= text(alt[1]);
    }
  }
  return ['img', 'gear'].flatMap((dir) => fs.readdirSync(new URL(`assets/${dir}/`, root)).sort()
    .filter((f) => /\.(webp|jpe?g|png)$/.test(f) && !SKIP.test(f))
    .map((f) => {
      const src = `/assets/${dir}/${f}`;
      return { src, name: alts[src] || NAMES[f] || pretty(f), group: dir === 'gear' && !/^(scene|stage-builder)-/.test(f) ? 'Rental Gear' : 'Website Photos' };
    })).sort((a, b) => (a.group < b.group) - (a.group > b.group));
}
export const photoFile = () => '[\n' + photoList().map((p) => JSON.stringify(p)).join(',\n') + '\n]\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = photoFile(), old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (process.argv.includes('--check')) { if (next !== old) { console.error('public/assets/photos.json is out of date. Run node tools/photos.mjs'); process.exit(1); } }
  else fs.writeFileSync(OUT, next);
}
