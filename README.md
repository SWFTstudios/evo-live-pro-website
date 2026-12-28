# Evo Live Pro Website

Website for Evo Live Pro, an audio-visual and live event production company. Designed and built by [SWFT Studios](https://swftstudios.com).

## Status

Staging. The site matches the Layout E design: Home, About Us, Rentals, Events, Photos and Contact Us, with the Evo Ember color treatment. Tim can change words and photos on Home himself with the website editor (below); the other pages come next.

## Goals

- Present Evo Live Pro's services, past events and contact options
- Let the client update copy, images and pages through a CMS
- Fast, responsive and accessible on every device

## Project structure

```
public/
  index.html, about.html, rentals.html,
  events.html, photos.html, contact.html   Pages built from the Layout E design
  search.html                               Site search page (phone menu and header search on phones land here)
  404.html                                  Not-found page
  assets/evo-dc.js                          Small runtime that keeps each page interactive
                                            (search, rentals quote, filters, forms)
  assets/evo-inquiry.js                     Sends the booking form to /api/inquiry
  assets/evo-search.js                      Search page: builds its index in the browser from the live pages
                                            (sections, headings, list items, rental gear, photos, setups)
  assets/morphdom.min.js                    DOM patching used by the runtime
  assets/evo-fx.js, evo-fx.css              Motion layer: gradient backdrop, GSAP scroll reveals,
                                            smooth scroll, mega dropdown, Stagera embed slots
  assets/vendor/                            GSAP, ScrollTrigger, SplitText and Lenis (self-hosted)
  assets/img/, assets/gear/                 Photos (WebP), hero video and gear cutouts
  preview/                                  Older wireframes, not linked from the site
src/worker.mjs   Worker entry: static pages, plus POST /api/inquiry
src/editor.mjs   Website editor: sign-in tickets, publishing, photo uploads, and putting edits on pages
public/assets/evo-editor.js, evo-editor.css  The editor itself, loaded only while editing
migrations/      Tables for the editor's D1 database (evo-site-editor)
src/inquiry.mjs  Booking form -> Stagera (validation, spam checks, the two API calls)
tools/prerender.mjs  Rebuilds each page's pre-rendered HTML from its template
tools/seo.mjs    Writes each page's structured data, sitemap.xml and llms.txt
src/seo.mjs      www/http redirects to https://evolivepro.com, noindex on workers.dev
test/            node:test suites (Stagera is mocked; nothing calls the live API)
wrangler.jsonc   Cloudflare Worker config (name: evo-live-pro-website)
```

Each page ships pre-rendered HTML for a fast first paint, plus the design template and
logic, which `evo-dc.js` uses to keep the page live. Pages are generated from the design
canvas files, so edit the design first and rebuild rather than editing the HTML by hand.

## Website editor

Tim signs in at swftstudios.com and presses **Edit Website**, or types `evolivepro.com/edit`, which takes him through the same login and straight into the editor. The dashboard writes a one-time ticket (hashed,
two minutes) into the `EDITS` database and sends him to `/__edit/enter`, which starts a 12-hour editing session.
He clicks words or a photo, sees the change on the page, and publishes. Every publish is kept in `edit_history`.
The photo library shows everything he has uploaded (`uploads` table) and every photo that came with the site
(`public/assets/photos.json`). `/__edit/view` is the picture of the site in his dashboard, also opened with a ticket.

Edits are laid over the built pages, not written into them. `applyEdits` in `evo-dc.js` runs in the Worker on the
pre-rendered HTML and in the browser on every repaint. A piece of copy is identified by its section plus a hash of
its original words, so templates need no tags. **If you change copy in the code that Tim has also edited, his edit
stops applying and yours shows.** Check the `edits` table before rewriting copy.

- Pages he can edit: `EDIT_PAGES` in `src/editor.mjs`. The header, footer and phone menu are shared by every page.
- Keep something out of the editor with `data-noedit`. Logos and `data-keep` elements are already left out.
- Before opening `/events`: package prices also live in `tools/seo.mjs` and would not follow an edit.
- Previews use their own database and photo bucket, so trying it there never changes the real site.
- Not editable: page titles, the mega menu, the setups pop-up gallery, video, and anything Stagera shows.

Try it locally: `npx wrangler d1 migrations apply evo-site-editor --local`, insert a row into `tickets`
(`hash` is the SHA-256 of a 64-character hex ticket), then open `/__edit/enter?ticket=...` in `npm run dev`.

## Motion layer

`evo-fx.js` runs on every page after the runtime. It adds the scroll-driven gradient backdrop
(WebGL, with a CSS fallback), masked heading reveals, fade-ups, image parallax, the word-by-word
color fill (`data-fx="fill"`), the marquee, the header that tucks away on scroll, and the mega
dropdown for Rentals and Events. Mark elements in a template with `data-fx="up"`, `"media"`,
`"stagger"`, `"fill"` or `"magnet"` to opt them in. Section colors are set in `PAGE_TONES`, or per
section with `data-fx-tone="ember|night|aurora|champagne|mono"`. Visitors who prefer reduced motion
get the static site.

The runtime re-renders pages with morphdom, so `evo-dc.js` keeps the styles GSAP owns and leaves
split headings alone while their text is unchanged.

After editing a page's template (`dc-tpl`) or logic, run `node tools/prerender.mjs` so the first
paint matches, and `node tools/prerender.mjs --check` to confirm nothing is stale.

## Search engines and AI answers

Titles, descriptions and share cards are edited in each page's `<head>`. The structured data (JSON-LD),
`sitemap.xml` and `llms.txt` come from `tools/seo.mjs`. After changing a page, a wedding package or a rental
category, run `node tools/prerender.mjs`, then `node tools/seo.mjs`; `npm test` fails if either is stale.
After adding or removing a photo, run `node tools/photos.mjs` so it shows in the editor's photo library.
Only state what the pages show: town only, no Reserve price, and no review markup (the reviews on Home are
from Tim's Flare Entertainment days).

While `COMING_SOON` is "on", crawlers get the Coming Soon page and none of this is visible to them.

### Stagera embed forms

The Event Inquiry form (Home "Host my event" and Contact) and the Rental Request form (Home "Rent
equipment") are Stagera embeds, built in Stagera under Admin > Forms. Their URLs are in `STAGERA` at
the top of `public/assets/evo-fx.js`. The site's own event form shows until the Stagera one has
loaded, and stays if Stagera can't be reached; it posts to `/api/inquiry`. The gear quote on
`/rentals` and the stage builder also post to `/api/inquiry`, because a Stagera embed can't be
pre-filled with a gear list.

The embed sits in the same ticket design as the site's own form (`.fx-ticket` in `evo-fx.css`). Stagera's
own card border and page padding are trimmed by fixed amounts, so if Stagera changes its form layout,
re-measure them there.

### 3D stage builder

`/rentals#stage-builder` holds a wireframe preview. When `/stage-builder/` is deployed, `evo-fx.js`
swaps the preview for an iframe of it (lazy-loaded, about 80vh tall) inside `#stage-builder-mount`
(marked `data-keep`, so page re-renders leave it alone).

## Hosting

The site runs on a Cloudflare Worker named `evo-live-pro-website`, serving `public/` as static assets. Workers Builds is connected to this repo (Dec 2026): every merge to `main` builds and deploys to
https://evo-live-pro-website.elombe.workers.dev with `npx wrangler deploy`. Vercel is not used (`vercel.json` turns its automatic builds off).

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
