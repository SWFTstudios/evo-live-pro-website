# Evo Live Pro Website

Website for Evo Live Pro, an audio-visual and live event production company. Designed and built by [SWFT Studios](https://swftstudios.com).

## Status

Staging. The site matches the Layout E design: Home, About Us, Rentals, Events, Photos and Contact Us, with the Evo Ember color treatment. A CMS so the client can edit content without touching code is still planned.

## Goals

- Present Evo Live Pro's services, past events and contact options
- Let the client update copy, images and pages through a CMS
- Fast, responsive and accessible on every device

## Project structure

```
public/
  index.html, about.html, rentals.html,
  events.html, photos.html, contact.html   Pages built from the Layout E design
  404.html                                  Not-found page
  assets/evo-dc.js                          Small runtime that keeps each page interactive
                                            (search, rentals quote, filters, forms)
  assets/evo-inquiry.js                     Sends the booking form to /api/inquiry
  assets/morphdom.min.js                    DOM patching used by the runtime
  assets/evo-fx.js, evo-fx.css              Motion layer: gradient backdrop, GSAP scroll reveals,
                                            smooth scroll, mega dropdown, Stagera embed slots
  assets/vendor/                            GSAP, ScrollTrigger, SplitText and Lenis (self-hosted)
  assets/fonts/                             Self-hosted web fonts
  _headers, robots.txt, sitemap.xml          Crawl rules, caching and staging noindex
  assets/img/, assets/gear/                 Photos (WebP), hero video and gear cutouts
  preview/                                  Older wireframes, not linked from the site
src/worker.mjs   Worker entry: static pages, plus POST /api/inquiry
src/inquiry.mjs  Booking form -> Stagera (validation, spam checks, the two API calls)
tools/prerender.mjs  Rebuilds each page's pre-rendered HTML from its template
tools/seo-head.mjs   Writes each page's SEO head block and the sitemap
test/            node:test suites (Stagera is mocked; nothing calls the live API)
wrangler.jsonc   Cloudflare Worker config (name: evo-live-pro-website)
```

Each page ships pre-rendered HTML for a fast first paint, plus the design template and
logic, which `evo-dc.js` uses to keep the page live. Pages are generated from the design
canvas files, so edit the design first and rebuild rather than editing the HTML by hand.

## Motion layer

`evo-fx.js` runs on every page after the runtime. It adds the scroll-driven gradient backdrop
(WebGL, with a CSS fallback), masked heading reveals, fade-ups, image parallax, the word-by-word
color fill (`data-fx="fill"`), the marquee, the header that tucks away on scroll, and the mega
dropdown for Rentals and Events. Mark elements in a template with `data-fx="up"`, `"media"`,
`"stagger"`, `"fill"` or `"magnet"` to opt them in. Section colors are set in `PAGE_TONES`, or per
section with `data-fx-tone="ember|night|aurora|champagne|mono"`. Visitors who prefer reduced motion
get the static site.

An inline boot script at the top of each page's `<head>` adds `html.fx-pre` before first paint, and
`evo-fx.css` holds everything the motion layer animates in its starting state until `evo-fx.js`
adds `html.fx`. That keeps content from appearing, vanishing and animating back in. When you add a
new animated element type, add its starting state to the `fx-pre` rules too.

The runtime re-renders pages with morphdom, so `evo-dc.js` keeps the styles GSAP owns and leaves
split headings alone while their text is unchanged.

After editing a page's template (`dc-tpl`) or logic, run `node tools/prerender.mjs` so the first
paint matches, and `node tools/prerender.mjs --check` to confirm nothing is stale.

### Stagera embed forms

The home page's "Host my event" and "Rent equipment" tabs each have an embed slot. Paste the
Stagera embed URLs into `STAGERA` at the top of `public/assets/evo-fx.js`; until then the site's
own forms are shown (the event form already posts to Stagera through `/api/inquiry`).

### 3D stage builder

The builder is its own page at `/stage-builder/` (see `public/stage-builder/README.md`). The home
hero, the rentals hero, the Rentals mega menu and the `/rentals#stage-builder` preview all link to
it. Opened from the Rentals page it shows a "Rentals" back button.

## SEO

- Titles, descriptions, canonical URLs, social cards and structured data (JSON-LD) live in
  `PAGES` in `tools/seo-head.mjs`. Edit there, then run `node tools/seo-head.mjs`; it rewrites the
  block between `<!-- seo -->` markers in each page and regenerates `public/sitemap.xml`.
  `node tools/seo-head.mjs --check` fails if anything is stale.
- The canonical domain is `https://evolivepro.com` (`SITE` in that file). Change it there if the
  site goes live on `www.` instead.
- Pages are indexable. `public/_headers` sends `X-Robots-Tag: noindex` on `*.workers.dev`, so the
  staging and preview URLs stay out of search results while the real domain does not.
- Share images (`assets/img/og-*.jpg`) are 1200x630 JPGs; icons are `favicon.ico`,
  `assets/img/icon-*.png` and `apple-touch-icon.png`.
- Fonts are self-hosted in `assets/fonts/` (Latin subset, variable weights) and preloaded, so text
  does not reflow when they arrive.

## Hosting

The site runs on a Cloudflare Worker named `evo-live-pro-website`, serving `public/` as static assets. Pushes to `main` deploy automatically through Cloudflare Workers Builds once the repo is connected in the dashboard.

## Booking form and Stagera

The "Tell us about your event" form on Home and Contact posts to `/api/inquiry`. The Worker checks
it (required fields, formats, a hidden honeypot field and a minimum fill time), then creates the
client in Stagera with `POST /clients` and an inquiry job with `POST /events`, passing the new
`client_id`. Each call carries an `Idempotency-Key` built from a per-form submission id, so a
resend of the same form can't create a second client or job.

Settings:

- `STAGERA_API_KEY` (secret, needs `clients:write` and `events:write`). Set it with
  `npx wrangler secret put STAGERA_API_KEY` or in the Cloudflare dashboard. Never commit it.
  Without it the form shows a message asking people to call, text or email.
- `STAGERA_API_BASE` (plain var in `wrangler.jsonc`), default `https://app.stagera.ai/api/v2`.

For local testing put `STAGERA_API_KEY=...` in a `.dev.vars` file (git-ignored). Use a
`stg_test_` key so test inquiries don't land in the live pipeline.

## Getting started

```bash
npm install
npm run dev      # local preview at http://localhost:8787
npm test         # form and Stagera handler tests (no network)
npm run deploy   # manual deploy (needs a Cloudflare login or API token)
```

## Contributing

This repository is maintained by SWFT Studios. Issues and suggestions are welcome.

## License

All rights reserved by Evo Live Pro and SWFT Studios unless a license file says otherwise.
