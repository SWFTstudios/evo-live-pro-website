// Writes the structured data (JSON-LD) in each page's <head>, plus sitemap.xml and llms.txt.
// Titles and descriptions are edited in the pages; this reads them from there.
// Usage: node tools/seo.mjs [--check]   (run it after tools/prerender.mjs)
//
// Ground rules: only state what the page itself shows. Town only, never a street address. The Bespoke
// Production Reserve has no public price. The reviews on Home are from Tim's Flare Entertainment days, so
// they are never marked up as reviews of Evo. test/seo.test.mjs checks all of this.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://evolivepro.com';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const check = process.argv.includes('--check');
const BUSINESS = { '@id': SITE + '/#business' };
const AREA = [{ '@type': 'State', name: 'New Jersey' }, { '@type': 'City', name: 'New York City' }];

export const SERVICES = [
  ['DJ', 'DJs and MCs for weddings, corporate events, concerts and private parties. We learn your must-plays, build the timeline with you and read your crowd all night.', '/contact'],
  ['Production', 'We design the rig, load in, focus every light and run the show: truss, moving heads, line arrays, haze, CO2 and sparks.', '/events'],
  ['Rentals', 'Sound, lights, LED walls, staging, DJ gear and FX to rent, with delivery, setup and a tech available.', '/rentals'],
  ['Audio/Video Installations', 'LED walls, screens and sound for an activation, office or venue, installed and tested by our own crew.', '/contact']
];
// Must match the wedding packages on /events. No price = none shown on the page.
export const PACKAGES = [
  ['The Architectural Essentials', 5500, 'Up to 150 guests', '4 hour reception, custom DJ furniture, 2 intelligent lights, 12 wireless uplights and a high end sound system'],
  ['The Elevated Design Experience', 8500, 'Up to 250 guests', '4 hour reception, custom DJ furniture, 4 intelligent lights, 18 wireless uplights, a digital photo booth and a choice of cold sparks or dancing on the clouds'],
  ['The Nightlife Reserve', 12500, 'Up to 350 guests', '4 hour reception, custom DJ furniture with an integrated media screen, 6 intelligent lights, 24 wireless uplights, CO2, cold sparks and a concert level sound system'],
  ['The Bespoke Production Reserve', null, '', 'Custom modular LED video wall, tailored stage build, perimeter rigging, full FX suite and an RCF line array system']
];
export const EVENT_TYPES = [
  ['Weddings', 'weddings', 'Ceremony audio, cocktail hour and reception, with a lead DJ/MC, lighting, cold sparks, CO2 and dancing on the clouds.'],
  ['Corporate Events', 'corporate', 'Brand activations, launches, galas and holiday parties, with LED walls, speech and presentation audio and a DJ.'],
  ['Concerts & Live Events', 'live', 'Outdoor stages, club nights, town events and festivals, with line arrays, truss, lasers and an engineering crew.'],
  ['Private Parties', 'private', 'Birthdays, proms, sweet 16s and milestone celebrations in any size room.']
];
export const RENTAL_CATEGORIES = ['Sound Systems', 'Visuals', 'Lighting', 'Staging', 'DJ Equipment', 'Special FX', 'Power & Cable Safety'];

export const PAGES = [
  { file: 'index.html', path: '/', type: 'WebPage', name: 'Home' },
  { file: 'about.html', path: '/about', type: 'AboutPage', name: 'About Us' },
  { file: 'rentals.html', path: '/rentals', type: 'CollectionPage', name: 'Rentals' },
  { file: 'events.html', path: '/events', type: 'WebPage', name: 'Events' },
  { file: 'photos.html', path: '/photos', type: 'ImageGallery', name: 'Photos' },
  { file: 'contact.html', path: '/contact', type: 'ContactPage', name: 'Contact Us' },
  { file: 'stage-builder/index.html', path: '/stage-builder/', type: 'WebPage', name: '3D Stage Builder', parent: { path: '/rentals', name: 'Rentals' } }
];

const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export const metaOf = (html) => ({
  title: unesc(html.match(/<title>([^<]*)<\/title>/)[1]),
  description: unesc(html.match(/<meta name="description" content="([^"]*)"/)[1])
});
// What a crawler gets: the pre-rendered page, without the template that follows it.
export const renderedOf = (html) => html.slice(html.indexOf('<body')).split('<script type="text/x-template"')[0];

const service = (name, description, url, extra) => ({ '@type': 'Service', name, serviceType: name, description, url, provider: BUSINESS, areaServed: AREA, ...extra });

function business() {
  return {
    '@type': 'LocalBusiness', ...BUSINESS,
    name: 'Evo Live Pro',
    description: 'DJ, event production, rental and audio/video installation company in North Arlington, NJ, working weddings, corporate events, concerts and private parties across New Jersey, New York City and beyond.',
    url: SITE + '/',
    logo: SITE + '/assets/img/icon-512.png',
    image: SITE + '/assets/img/og-evo-live-pro.jpg',
    email: 'info@evolivepro.com',
    address: { '@type': 'PostalAddress', addressLocality: 'North Arlington', addressRegion: 'NJ', addressCountry: 'US' },
    areaServed: AREA,
    founder: [
      { '@type': 'Person', name: 'Tim', jobTitle: 'Co-Founder & Creative Director' },
      { '@type': 'Person', name: 'Dom', jobTitle: 'Co-Founder & Technical Operations' }
    ],
    sameAs: ['https://www.instagram.com/evolivepro/'],
    hasOfferCatalog: {
      '@type': 'OfferCatalog', name: 'Services',
      itemListElement: SERVICES.map(([n, d, u]) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: n, description: d, url: SITE + u } }))
    }
  };
}

function extras(p, html) {
  const url = SITE + p.path;
  if (p.path === '/') return [{ '@type': 'WebSite', '@id': SITE + '/#website', name: 'Evo Live Pro', url: SITE + '/', inLanguage: 'en-US', publisher: BUSINESS }];
  if (p.path === '/events') return EVENT_TYPES.map(([n, id, d]) => service(n, d, url + '#' + id, id !== 'weddings' ? {} : {
    hasOfferCatalog: {
      '@type': 'OfferCatalog', name: 'Wedding packages',
      itemListElement: PACKAGES.map(([name, price, guests, what]) => ({
        '@type': 'Offer', name, description: what + '.' + (guests ? ' ' + guests + '.' : ''), url: url + '#packages',
        ...(price ? { priceSpecification: { '@type': 'PriceSpecification', price, priceCurrency: 'USD', valueAddedTaxIncluded: false } } : {})
      }))
    }
  }));
  if (p.path === '/rentals') return [service('Event equipment rental', SERVICES[2][1], url, {
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Rental gear', itemListElement: RENTAL_CATEGORIES.map((name) => ({ '@type': 'OfferCatalog', name })) }
  })];
  return [];
}

function photos(html) {
  const seen = new Map();
  for (const [tag] of renderedOf(html).matchAll(/<img[^>]*>/g)) {
    const src = tag.match(/\ssrc="(\/assets\/img\/[^"]+)"/), alt = tag.match(/\salt="([^"]+)"/);
    if (src && alt && !src[1].includes('logo-')) seen.set(src[1], unesc(alt[1]));
  }
  return [...seen].map(([src, caption]) => ({ '@type': 'ImageObject', contentUrl: SITE + src, caption }));
}

export function graph(p, html) {
  const url = SITE + p.path, m = metaOf(html);
  const page = { '@type': p.type, '@id': url + '#webpage', url, name: m.title, description: m.description, inLanguage: 'en-US', isPartOf: { '@id': SITE + '/#website' }, about: BUSINESS };
  if (p.type === 'ImageGallery') page.image = photos(html);
  const out = [business(), page, ...extras(p, html)];
  if (p.path !== '/') {
    const trail = [{ path: '/', name: 'Home' }, ...(p.parent ? [p.parent] : []), p];
    out.push({ '@type': 'BreadcrumbList', itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: SITE + t.path })) });
  }
  return { '@context': 'https://schema.org', '@graph': out };
}

export function sitemap() {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    PAGES.map((p) => `  <url><loc>${SITE + p.path}</loc></url>`).join('\n') + '\n</urlset>\n';
}

export function llms(read) {
  const usd = (n) => '$' + n.toLocaleString('en-US');
  return `# Evo Live Pro

> DJ and live event production company based in North Arlington, New Jersey. Evo Live Pro provides DJs, event production, equipment rentals and audio/video installations for weddings, corporate events, concerts and private parties across New Jersey, New York City and beyond.

- Founders: Tim (Co-Founder & Creative Director) and Dom (Co-Founder & Technical Operations)
- Base: North Arlington, NJ
- Service area: New Jersey and New York City. Travel outside NYC and NJ is quoted.
- Email: info@evolivepro.com
- Instagram: https://www.instagram.com/evolivepro/
- Booking and quotes: ${SITE}/contact

## Services

${SERVICES.map(([n, d]) => `- **${n}**: ${d}`).join('\n')}

## Events

${EVENT_TYPES.map(([n, id, d]) => `- [${n}](${SITE}/events#${id}): ${d}`).join('\n')}

## Wedding packages

Prices are before applicable state and local tax. Current details: ${SITE}/events#packages

${PACKAGES.map(([n, price, g, d]) => `- **${n}**: ${price ? usd(price) : 'price on request'}. ${d}.${g ? ' ' + g + '.' : ''}`).join('\n')}

## Rentals

Categories: ${RENTAL_CATEGORIES.join(', ')}. Rental gear is priced on request. Pick up in North Arlington, or have it delivered, set up and run by the crew.

## Pages

${PAGES.map((p) => `- [${p.name}](${SITE + p.path}): ${metaOf(read(p.file)).description}`).join('\n')}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  let stale = 0;
  const put = (f, next) => {
    const now = fs.existsSync(path.join(dir, f)) ? read(f) : '';
    if (now === next) return;
    stale++;
    if (!check) fs.writeFileSync(path.join(dir, f), next);
    console.log((check ? 'stale: ' : 'updated: ') + f);
  };
  for (const p of PAGES) {
    const html = read(p.file), a = html.indexOf('<!-- schema:start'), b = html.indexOf('<!-- schema:end -->');
    if (a < 0 || b < 0) throw new Error(p.file + ': schema markers missing');
    const json = JSON.stringify(graph(p, html)).replace(/</g, '\\u003c');
    put(p.file, html.slice(0, a) + '<!-- schema:start (tools/seo.mjs) -->\n<script type="application/ld+json">' + json + '</script>\n' + html.slice(b));
  }
  put('sitemap.xml', sitemap());
  put('llms.txt', llms(read));
  if (check && stale) process.exit(1);
}
