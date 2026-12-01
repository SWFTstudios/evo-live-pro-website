"""Build the v3 bespoke mockups into public/v3/.

Run from the repo root:  python3 mockups/v3/extract.py && python3 mockups/v3/build.py
Content (packages, venues, photos, crew Q&A) comes from content.json, pulled from the live pages.
Shared header, menu, footer and scripts live here so every page stays in step.
"""
import json, html, os

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, '..', '..', 'public', 'v3')
D = json.load(open(os.path.join(ROOT, 'content.json')))
e = lambda s: html.escape(s, quote=True)
IMG = '/assets/img/'
WED = '/assets/img/wed/'  # full-resolution originals from Tim's Drive (Past Production Pictures)
GEAR = '/assets/gear/'

PAGES = [('index', 'Home'), ('about', 'About'), ('events', 'Events'), ('rentals', 'Rentals'), ('photos', 'Photos'), ('contact', 'Contact')]
href = lambda p: '/v3/' if p == 'index' else f'/v3/{p}.html'
CUR = ' aria-current="page"'
def amp_i(t):
    """'Concerts & live' -> 'Concerts &amp; <span class="i">live</span>'."""
    if '& ' not in t: return e(t)
    a, b = t.split('& ', 1)
    return e(a) + '&amp; <span class="i">' + e(b) + '</span>'

FEATURED = [('Pleasantdale Chateau', 'West Orange, NJ'), ('The Legacy Castle', 'Pompton Plains, NJ'), ('Park Chateau Estate and Gardens', 'East Brunswick, NJ'),
            ('Liberty House', 'Jersey City, NJ'), ('The Glasshouse', 'Manhattan, NY')]
NIGHT = ['Marquee', 'TAO Uptown', 'TAO Downtown', 'Avenue Sky Lounge', 'Barlume Beach', 'Avenue']
EVENTS = [  # slug, title, type, gear, image
    ('paramus-prom', 'Paramus Prom', 'Prom', '65" TV booth, goal post truss, 8 movers, sparkulars', 'setup-prom.webp'),
    ('nba-tip-off', 'NBA Tip-Off', 'Corporate', 'LED wall content, DJ facade, column speakers', 'install-nba.webp'),
    ('dancing-on-the-clouds', 'Dancing on the clouds', 'Wedding', 'Low fog, spotlight, first dance audio', 'clouds-poster.webp'),
    ('club-night', 'Club night', 'Club', 'CO2 blasters, strobe panels, beams on truss', 'fx-co2.webp'),
    ('festival-main-stage', 'Festival main stage', 'Festival', 'LED video wall, LED booth facade, stage lighting', 'concert-ledwall.webp'),
    ('ballroom-wedding', 'Ballroom wedding', 'Wedding', 'Lit facade, truss uprights, 4 movers, uplighting', 'setup-ballroom.webp'),
    ('kearny-tree-lighting', 'Kearny Tree Lighting', 'Town event', 'Stage deck, PA, backline, uplighting', 'staging-kearny.webp'),
    ('new-years-eve', "New Year's Eve", 'Private', 'DJ, column speakers, mirror balls', 'private-nye.webp'),
]
REVIEWS = [
    ("DJ Tim & Bryan had everyone on the dance floor the whole night and even let me DJ a little and shoot the cannons off!", 'Courtney', 'Wedding'),
    ("Tim stayed calm and professional. He helped coordinate with our photographer, videographer, and bridal party to ensure the night could go as smooth as possible.", 'Ashley Eng', 'Wedding'),
    ("From the moment we opened the dance floor and until the end of the night (about 3 hours) the dance floor was packed.", 'Isabel Villarta', 'Wedding'),
    ("DJ Tim was incredibly professional and made sure all the music matched exactly what my husband and I wanted.", 'Loretta Duarte', 'Wedding'),
    ("Tim and his team are very professional from the get go. We love their attention to details.", 'Roslyn Abad-Labingisa', 'Event'),
]
GEAR_ITEMS = [  # file, name, category
    ('rcf-hdl6-a-line-array', 'RCF HDL6-A Line Array', 'sound'), ('rcf-evox-12', 'RCF EVOX 12 Column Array', 'sound'), ('rcf-sub-8006-as', 'RCF SUB 8006-AS Dual 18" Sub', 'sound'),
    ('rcf-art-915a', 'RCF ART 915-A', 'sound'), ('shure-slxd24d-sm58', 'Shure SLXD24D / SM58 Wireless', 'sound'), ('allen-heath-cq-12t', 'Allen & Heath CQ-12T Mixer', 'sound'),
    ('pioneer-dj-cdj-3000', 'Pioneer DJ CDJ-3000', 'dj'), ('pioneer-dj-djm-a9', 'Pioneer DJ DJM-A9', 'dj'), ('alphatheta-xdj-az', 'AlphaTheta XDJ-AZ', 'dj'),
    ('275w-beam-moving-head', '275W Beam Moving Head', 'lighting'), ('19x15w-led-wash-moving-head', '19x15W LED Wash Moving Head', 'lighting'), ('260w-led-strobe-panel', '260W LED Strobe Panel', 'lighting'),
    ('wireless-uplight', 'Wireless Uplight', 'lighting'), ('led-wash-light-bar', 'LED Wash Light Bar', 'lighting'), ('50-media-screen', '50" Media Screen', 'visuals'),
    ('prox-stageq-4x8', 'ProX StageQ 4x8 Deck', 'staging'), ('prox-f34-truss-towers', 'ProX F34 Truss Towers', 'staging'), ('cold-spark-machine', 'Cold Spark Machine', 'fx'),
    ('co2-stage-blaster-jet', 'CO2 Stage Blaster Jet', 'fx'), ('dancing-on-the-clouds', 'Dancing on the Clouds', 'fx'), ('salsa-digital-photo-booth', 'Digital Photo Booth', 'fx'),
]
GEAR_CATS = [('all', 'All gear'), ('sound', 'Sound'), ('dj', 'DJ equipment'), ('lighting', 'Lighting'), ('visuals', 'Visuals'), ('staging', 'Staging'), ('fx', 'Special FX')]
RENTAL_PKGS = [
    ('Small room', '100 guests', '$1,000+', ['Portable DJ booth', 'RCF EVOX J9 column array', 'AlphaTheta XDJ-AZ', 'Stagehand: setup and breakdown']),
    ('Medium room', '150 guests', '$1,600+', ['Humpter B3 DJ console', '(2) Pioneer DJ CDJ-3000 + DJM-A9', 'Allen & Heath CQ-12T, Shure wireless', 'RCF EVOX 12 column system', 'A1 lead audio engineer']),
    ('Large room', '300 guests', '$2,200+', ['Custom black acrylic facade + StageQ', '(2) RCF NX 945-A + (2) SUB 18-AX', '(2) CDJ-3000 + DJM-A9', '(2) stagehands, A1 lead audio engineer']),
    ('Huge room', '800+ guests', '$3,000+', ['Custom black acrylic facade + StageQ', '(8) RCF HDL6-A line array', '(2) RCF SUB 8006-AS', 'Full DJ and mixing package']),
]


def head(title, theme, side, desc):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="noindex">
<link rel="icon" href="/assets/img/logo-wordmark.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300..700&family=Instrument+Serif:ital@0;1&family=Big+Shoulders+Display:wght@700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/evo-ask.css?v=3">
<link rel="stylesheet" href="/v3/v3.css?v=2">
</head>
<body data-theme="{theme}" data-side="{side}">
<a class="sr" href="#main">Skip to content</a>
'''


def header(cur):
    nav = ''.join(f'<a href="{href(p)}"{CUR if p == cur else ""}>{n}</a>' for p, n in PAGES if p != 'index')
    items = ''.join(f'<li><a href="{href(p)}">{n} <i>0{i + 1}</i></a></li>' for i, (p, n) in enumerate(PAGES))
    return f'''<header class="hdr"><div class="hdr-in">
  <a class="logo" href="/v3/" aria-label="Evo Live Pro home"><img src="/assets/img/logo-wordmark.png" alt="Evo Live Pro"></a>
  <nav aria-label="Pages">{nav}</nav>
  <a class="btn btn-accent" href="/v3/contact.html">Book a date</a>
  <button class="menu-btn" type="button" data-menu="open" aria-expanded="false" aria-controls="menu" aria-label="Open menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg></button>
</div></header>
<div class="menu" id="menu" role="dialog" aria-label="Site menu">
  <button class="close" type="button" data-menu="close" aria-label="Close menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
  <ul>{items}</ul>
  <p class="small" style="color:var(--bone-muted)">info@evolivepro.com · Lyndhurst, NJ · @evolivepro</p>
</div>
<main id="main">
'''


def footer():
    links = ''.join(f'<li><a href="{href(p)}">{n}</a></li>' for p, n in PAGES)
    return f'''</main>
<footer class="ftr" data-theme-section="dark">
  <div class="wrap">
    <div class="ftr-grid">
      <div><img src="/assets/img/logo-wordmark.png" alt="Evo Live Pro" style="height:22px;width:auto;margin-bottom:16px"><p class="small" style="max-width:34ch;margin:0">Event hosting, curation and rentals. DJ, production and audio/video across NYC, NJ and beyond.</p></div>
      <div><h4>Pages</h4><ul>{links}</ul></div>
      <div><h4>Contact</h4><ul><li><a href="mailto:info@evolivepro.com">info@evolivepro.com</a></li><li>Lyndhurst, NJ 07071</li><li><a href="https://www.instagram.com/evolivepro/">@evolivepro</a></li></ul></div>
      <div><h4>Two ways</h4><ul><li><a href="/v3/events.html">Host it with Evo</a></li><li><a href="/v3/rentals.html">Build your own</a></li></ul></div>
    </div>
    <p class="outline-word" aria-hidden="true">Evo Live Pro</p>
    <p class="small" style="margin:24px 0 0">© 2026 Evo Live Pro</p>
  </div>
</footer>
<div class="hover-img" aria-hidden="true"><img alt=""></div>
<p class="mock-flag" aria-hidden="true">v3 mockup</p>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" integrity="sha384-g4NTh/Iv5PPU4xPyhEWqPcwtNXOvdaDI8LLnyYfyNZOjKJeYQyjzQ9X5275eBjpt" crossorigin="anonymous"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js" integrity="sha384-Z3REaz79l2IaAZqJsSABtTbhjgOUYyV3p90XNnAPCSHg3EMTz1fouunq9WZRtj3d" crossorigin="anonymous"></script>
<script src="https://unpkg.com/lenis@1.1.13/dist/lenis.min.js" integrity="sha384-B2WBjDzEjJpYvhmi2UyEn7rektqkf5suS6sNoyyrf0EBAwBHdkiXxIlU0V5Ru2ed" crossorigin="anonymous"></script>
<script src="/assets/evo-ask.js?v=3" defer></script>
<script src="/assets/evo-gallery.js?v=2" defer></script>
<script src="/v3/v3.js?v=1" defer></script>
</body>
</html>
'''


def cta(line1, line2, theme='light'):
    return f'''<section class="pad" data-theme-section="{theme}">
  <div class="wrap" style="display:flex;flex-direction:column;gap:36px;align-items:flex-start">
    <span class="eyebrow">Let's talk</span>
    <h2 class="display" data-split>{line1}<br><span class="i">{line2}</span></h2>
    <div style="display:flex;flex-wrap:wrap;gap:12px" data-reveal><a class="btn btn-accent" href="/v3/contact.html">Book a date <span class="arw">↗</span></a><a class="btn btn-line" href="mailto:info@evolivepro.com">info@evolivepro.com</a></div>
  </div>
</section>
'''


def reviews_block():
    slides = ''.join(f'<div class="rv-slide{" on" if i == 0 else ""}"><blockquote class="quote">“{e(q)}”</blockquote><p class="small" style="margin:28px 0 0">{e(n)} · {e(k)} · Google review</p></div>' for i, (q, n, k) in enumerate(REVIEWS))
    return f'''<section class="pad" data-theme-section="dark">
  <div class="wrap" data-reviews>
    <div class="hs-head"><div style="display:flex;flex-direction:column;gap:18px"><span class="eyebrow">Their words</span><h2 class="h2" data-split>See what they <span class="i">said about us</span></h2></div>
      <div style="display:flex;align-items:center;gap:20px"><span class="small" data-count>01 / {len(REVIEWS):02d}</span><div class="rv-nav"><button type="button" data-prev aria-label="Previous review">←</button><button type="button" data-next aria-label="Next review">→</button></div></div></div>
    <div class="split2" style="align-items:start">
      <div aria-live="polite">{slides}</div>
      <div class="media ratio-45" data-mask><img src="{WED}bride-singing.webp" alt="Bride and friend singing on a packed wedding dance floor" data-parallax="10"></div>
    </div>
    <p class="small" style="margin:36px 0 0;max-width:60ch">From couples and hosts Tim DJed for during his years with Flare Entertainment, on Google.</p>
  </div>
</section>
'''


def journeys():
    rows = ''.join(f'''<li class="jrow"><div class="bg" aria-hidden="true" style="background:radial-gradient(120% 140% at 85% 10%,rgba(201,163,107,.55),rgba(11,10,9,.95) 60%)"></div>
  <button class="jrow-btn" type="button" aria-expanded="false"><span><h3>{e(n)}</h3><span class="meta"><span>{e(t)}</span><span aria-hidden="true">·</span><span class="tag">{'Manhattan' if 'NY' in t else 'New Jersey'}</span></span></span><span class="when">0{i + 1}</span></button>
  <div class="more"><p>A room we've produced in. Ask us about past layouts, load-in notes and what works there. Venue photos coming from Tim.</p></div></li>''' for i, (n, t) in enumerate(FEATURED))
    return f'<ul class="jlist">{rows}</ul>'


def page(name, title, theme, side, desc, content):
    html_ = head(title, theme, side, desc) + header(name) + content + footer()
    open(os.path.join(OUT, ('index' if name == 'index' else name) + '.html'), 'w').write(html_)
    print('wrote', name)


# ---------------------------------------------------------------- HOME
def home():
    venues = ''.join(f'<li>{e(n)} — {e(t.split(",")[0])}</li>' for n, t in FEATURED)
    services = [('01', 'Weddings', 'Ceremony, cocktail hour and a reception that never empties the floor.', 'wed/grand-entrance-sm.webp', '/v3/events.html'),
                ('02', 'Corporate', 'Brand activations, launches, galas and holiday parties.', 'install-nba.webp', '/v3/events.html'),
                ('03', 'Concerts & live', 'Outdoor stages, club nights, town events and festivals.', 'concert-ledwall.webp', '/v3/events.html'),
                ('04', 'Private parties', 'Birthdays, proms, sweet 16s and milestone celebrations.', 'private-nye.webp', '/v3/events.html'),
                ('05', 'Rentals', 'The sound, lights, LED walls and FX we run every weekend.', '../gear/scene-rentals-card.webp', '/v3/rentals.html'),
                ('06', 'AV installs', 'LED walls, screens and sound for activations and venues.', 'production-strobes.webp', '/v3/events.html')]
    srv = ''.join(f'<li><a href="{h}" data-hover-img="{IMG}{img}"><span class="n">({n})</span><span class="t">{amp_i(t)}</span><span class="d">{e(d)}</span></a></li>' for n, t, d, img, h in services)
    cards = ''.join(f'<a class="hs-card" href="/v3/photos.html" data-event="{s}" aria-haspopup="dialog"><div class="media"><img src="{IMG}{img}" alt="{e(t)}: {e(g)}" loading="lazy"></div><h3>{e(t)}</h3><p>{e(typ)} · {e(g)}</p></a>' for s, t, typ, g, img in EVENTS)
    mq = ''.join(f'<span>{w}</span><span class="i">✦</span>' for w in ['Weddings', 'Brand activations', 'Club nights', 'Festivals', 'Galas', 'Proms', 'Town events']) * 2
    content = f'''
<section class="hero" data-hero data-theme-section="dark" aria-roledescription="carousel" aria-label="Two ways to work with Evo">
  <h1 class="sr">Evo Live Pro: event hosting and curation, and rentals, across NYC, NJ and beyond</h1>
  <div class="hero-tabs" role="tablist" aria-label="Choose your path">
    <button type="button" role="tab" data-path="host" aria-selected="true" aria-controls="slide-host">Host it with Evo</button>
    <button type="button" role="tab" data-path="build" aria-selected="false" aria-controls="slide-build" tabindex="-1">Build your own</button>
  </div>
  <div class="hero-slide on" id="slide-host" data-side="host" role="tabpanel">
    <video class="hero-media" src="{IMG}clouds.mp4" poster="{IMG}clouds-poster.webp" autoplay muted loop playsinline aria-hidden="true"></video>
    <div class="hero-shade" aria-hidden="true"></div>
    <div class="hero-body">
      <div style="display:flex;flex-direction:column;gap:22px">
        <span class="eyebrow" style="color:rgba(237,235,230,.75)">Event hosting &amp; curation</span>
        <p class="display" data-split data-now>Let Evo host<br><span class="i">your celebration.</span></p>
        <p class="lede">Weddings, corporate nights and private parties. Tim, Dom and the crew plan it, curate it and run it, so you get to enjoy your own event.</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px"><a class="btn" style="background:var(--paper);color:var(--ink)" href="/v3/events.html">Plan my event <span class="arw">↗</span></a><a class="btn btn-line" style="color:var(--bone);border-color:rgba(237,235,230,.4)" href="/v3/events.html#types">Explore weddings</a></div>
      </div>
      <ul class="hero-index" aria-label="Featured venues">{venues}</ul>
    </div>
  </div>
  <div class="hero-slide" id="slide-build" data-side="build" role="tabpanel">
    <img class="hero-media" src="{GEAR}scene-rentals-rig.webp" alt="" aria-hidden="true">
    <div class="hero-shade" aria-hidden="true"></div>
    <div class="hero-body">
      <div style="display:flex;flex-direction:column;gap:22px">
        <span class="eyebrow" style="color:rgba(237,235,230,.75)">Rentals · build your own</span>
        <p class="night" data-split>Build your<br><span style="color:var(--ember)">own night.</span></p>
        <p class="lede">Have a DJ or a planner already? Rent the same sound, lights, LED walls, staging and FX we run every weekend.</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px"><a class="btn" style="background:var(--ember);color:var(--night)" href="/v3/rentals.html">Browse rentals <span class="arw">↗</span></a><a class="btn btn-line" style="color:var(--bone);border-color:rgba(237,235,230,.4)" href="/v3/rentals.html#gear">Build a quote</a></div>
      </div>
      <span class="scroll-cue" style="justify-self:end"><span></span>Scroll</span>
    </div>
  </div>
  <span class="hero-count" aria-hidden="true">NYC + NJ + Beyond</span>
</section>

<section class="pad" data-theme-section="light">
  <div class="wrap">
    <span class="eyebrow" data-reveal>Evo Live Pro · NYC + NJ + Beyond</span>
    <p class="statement" data-split style="margin-top:32px">We build the <span class="i">nights</span> <span class="pic"><img src="{IMG}dom-red.webp" alt=""></span> people talk about <span class="i">for years</span> <span class="pic"><img src="{WED}bride-singing-sm.webp" alt=""></span> after.</p>
    <div class="statement-grid">
      <div class="media ratio-169" data-mask><img src="{IMG}duo-hero.webp" alt="Dom and Tim, the founders of Evo Live Pro" data-parallax="12"></div>
      <div style="display:flex;flex-direction:column;gap:24px" data-reveal>
        <p class="lede">Hi, we're Evo Live Pro. Two friends who turned a love for loud speakers and good lights into the crew New York City, New Jersey and beyond call when the night has to be perfect.</p>
        <a class="link" href="/v3/about.html">Our story <span>↗</span></a>
      </div>
    </div>
  </div>
</section>

<section class="pad-sm" data-theme-section="light">
  <div class="wrap">
    <div class="hs-head"><span class="eyebrow">What we do</span><p class="small" style="margin:0">Hover a line to see it in the room.</p></div>
    <ul class="nlist">{srv}</ul>
  </div>
</section>

<div class="marquee" aria-hidden="true"><div class="marquee-in">{mq}</div></div>

<section class="hs pad" data-theme-section="dark" style="padding-bottom:clamp(40px,6vw,80px)">
  <div class="wrap hs-head"><div style="display:flex;flex-direction:column;gap:18px"><span class="eyebrow">The index</span><h2 class="h2" data-split>Real rooms, <span class="i">real rigs</span></h2></div><p class="lede" style="max-width:36ch">Every event and the gear behind it. Tap one to open its photos and video.</p></div>
  <div class="hs-track">{cards}</div>
</section>

<section class="pad" data-theme-section="dark">
  <div class="wrap">
    <div class="hs-head"><h2 class="h2" data-split>Two ways <span class="i">to work with us</span></h2></div>
    <div class="paths">
      <a class="path host" href="/v3/events.html" data-reveal><img src="{WED}grand-entrance.webp" alt="Newlyweds making their grand entrance" loading="lazy"><div><span class="eyebrow tagline" style="color:var(--champagne)">Host it with Evo</span><span class="h2">We plan, curate <span class="i">and run it.</span></span><span class="link" style="align-self:flex-start;border-color:rgba(237,235,230,.4)">See events ↗</span></div></a>
      <a class="path build" href="/v3/rentals.html" data-reveal data-delay=".12"><img src="{IMG}hero-crowd.webp" alt="Packed dance floor under a truss rig" loading="lazy"><div><span class="eyebrow tagline" style="color:var(--ember)">Build your own</span><span class="night" style="font-size:clamp(48px,6vw,96px)">Rent the rig.</span><span class="link" style="align-self:flex-start;border-color:rgba(237,235,230,.4)">Browse rentals ↗</span></div></a>
    </div>
  </div>
</section>

<section class="pad" data-theme-section="light">
  <div class="wrap">
    <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:20px;margin-bottom:clamp(48px,6vw,88px)">
      <span class="eyebrow">Where we've played</span>
      <h2 class="h1" data-split>From estate ballrooms<br><span class="i">to Manhattan rooftops</span></h2>
      <p class="lede" style="text-align:center">78 venues across New Jersey, New York and beyond.</p>
    </div>
    {journeys()}
    <div style="margin-top:40px" data-reveal><a class="link" href="/v3/events.html#venues">Every venue we've played ↗</a></div>
  </div>
</section>

{reviews_block()}
{cta("Let's plan", "your night.")}
'''
    page('index', 'Evo Live Pro · v3 mockup', 'dark', 'host', 'Event hosting, curation and rentals across NYC, NJ and beyond.', content)


# ---------------------------------------------------------------- ABOUT
def about():
    tim_qa, dom_qa = (D['crew_qa'] + [[], []])[:2]
    qa = lambda rows: ''.join(f'<li><span>{e(q)}</span><span>{e(a)}</span></li>' for q, a in rows)
    caps = D['capabilities']
    prod = ''.join(f'<li><a href="/v3/rentals.html"><span class="n">({i + 1:02d})</span><span class="t" style="font-size:clamp(28px,3.4vw,52px)">{e(t)}</span><span class="d">{e(d)}</span></a></li>' for i, (t, d) in enumerate(caps[:6]))
    serv = ''.join(f'<li><a href="/v3/events.html"><span class="n">({i + 1:02d})</span><span class="t" style="font-size:clamp(28px,3.4vw,52px)">{e(t)}</span><span class="d">{e(d)}</span></a></li>' for i, (t, d) in enumerate(caps[6:]))
    roles = [('Audio engineering', 'Sound technicians, A1 and A2 operators'), ('Lighting & FX design', 'Lighting directors and laser operators'), ('Stage & logistics', 'Stagehands and rigging crew'), ('Media', 'On-site content creators: photo, video, recap reels')]
    rl = ''.join(f'<li><span class="h3">{e(a)}</span><span>{e(b)}</span></li>' for a, b in roles)
    content = f'''
<section style="padding:clamp(130px,16vw,200px) 0 clamp(64px,8vw,120px)" data-theme-section="light">
  <div class="wrap split2" style="align-items:end">
    <div style="display:flex;flex-direction:column;gap:28px">
      <span class="eyebrow" data-reveal>About Evo Live Pro</span>
      <h1 class="display" data-split data-now>We make <span class="i">nights</span><br>last a <span class="i">lifetime.</span></h1>
      <p class="lede" data-reveal>Evo Live Pro is Tim and Dom: a DJ and live production company out of Lyndhurst, NJ, running weddings, brand activations, club nights and festivals across NYC, NJ and beyond.</p>
    </div>
    <div class="media ratio-45" data-mask><img src="{IMG}duo-bw.webp" alt="Tim and Dom in black and white" data-parallax="10"></div>
  </div>
</section>

<section class="pad" data-theme-section="light">
  <div class="wrap" style="display:grid;grid-template-columns:minmax(0,.4fr) minmax(0,1fr);gap:40px">
    <span class="eyebrow">Our origins</span>
    <p class="statement" style="font-size:clamp(30px,4vw,64px)" data-split>[Origin story from Tim and Dom: how Evo started, why they do it, and what they promise <span class="i">every client.</span>]</p>
  </div>
</section>

<section class="pad" data-theme-section="dark" style="overflow:hidden">
  <div class="wrap" style="display:flex;flex-direction:column;gap:clamp(80px,10vw,160px)">
    <div class="crew" style="position:relative">
      <div class="media ratio-45" data-mask><img src="{IMG}tim-portrait.webp" alt="Tim, co-founder of Evo Live Pro" data-parallax="10"></div>
      <div style="display:flex;flex-direction:column;gap:22px" data-reveal>
        <span class="eyebrow">Co-Founder &amp; Creative Director</span>
        <h2 class="h1">Tim<span class="i">othy</span></h2>
        <ul class="qa">{qa(tim_qa)}</ul>
      </div>
      <p class="ghost" aria-hidden="true">Timothy</p>
    </div>
    <div class="crew rev" style="position:relative">
      <div class="media ratio-45" data-mask><img src="{IMG}dom-portrait.webp" alt="Dom, co-founder of Evo Live Pro" data-parallax="10"></div>
      <div style="display:flex;flex-direction:column;gap:22px" data-reveal>
        <span class="eyebrow">Co-Founder &amp; Technical Operations</span>
        <h2 class="h1">Dom<span class="i">inick</span></h2>
        <ul class="qa">{qa(dom_qa)}</ul>
      </div>
      <p class="ghost" aria-hidden="true" style="text-align:right">Dominick</p>
    </div>
  </div>
</section>

<section class="pad" data-theme-section="light">
  <div class="wrap" style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:28px">
    <span class="eyebrow">In three words</span>
    <p class="display" data-split><span class="i">[word]</span> · <span class="i">[word]</span> · <span class="i">[word]</span></p>
    <p class="small">What Evo brings that others don't, from Tim &amp; Dom.</p>
  </div>
</section>

<section class="pad-sm" data-theme-section="light">
  <div class="wrap" style="display:flex;flex-direction:column;gap:clamp(56px,7vw,96px)">
    <div><div class="hs-head"><h2 class="h2" data-split>What we bring <span class="i">to the room</span></h2><span class="eyebrow">Production &amp; gear</span></div><ul class="nlist">{prod}</ul></div>
    <div><div class="hs-head"><span></span><span class="eyebrow">Event services</span></div><ul class="nlist">{serv}</ul></div>
  </div>
</section>

<section class="pad" data-theme-section="dark">
  <div class="wrap split2" style="align-items:start">
    <div style="display:flex;flex-direction:column;gap:20px"><span class="eyebrow">The crew</span><h2 class="h2" data-split>Specialists <span class="i">on every show</span></h2></div>
    <ul class="qa" data-reveal>{rl}</ul>
  </div>
</section>
{cta("Let's build", "something together.")}
'''
    page('about', 'About · Evo Live Pro · v3 mockup', 'light', 'host', 'Tim and Dom, the crew behind Evo Live Pro.', content)


# ---------------------------------------------------------------- EVENTS
def events():
    types = [('weddings', 'Weddings', 'Ceremony audio, cocktail hour and a reception that never empties the floor. We plan the timeline with you, learn your must-plays, and build the room around your first dance.', 'wed/bride-singing.webp'),
             ('corporate', 'Corporate events', 'Brand activations, launches, galas and holiday parties. LED walls, speech and presentation audio, and a DJ who keeps the energy right for the room.', 'install-nba.webp'),
             ('live', 'Concerts & live', 'Outdoor stages, club nights, town events and festivals. Line arrays, truss, lasers and an engineering crew that runs the show.', 'concert-ledwall.webp'),
             ('private', 'Private parties', 'Birthdays, proms, sweet 16s and milestone celebrations. Big production for any size room, with a custom TV booth that shows your graphic.', 'private-nye.webp')]
    rows = ''.join(f'''<div id="{k}" class="split2{" rev" if i % 2 else ""}" style="margin-bottom:clamp(80px,10vw,160px)">
      <div class="media ratio-45" data-mask><img src="{IMG}{img}" alt="" data-parallax="12" loading="lazy"></div>
      <div style="display:flex;flex-direction:column;gap:22px" data-reveal><span class="eyebrow">({i + 1:02d})</span><h3 class="h1">{amp_i(t)}</h3><p class="lede">{e(d)}</p><a class="link" href="/v3/contact.html" style="align-self:flex-start">Plan yours ↗</a></div></div>''' for i, (k, t, d, img) in enumerate(types))
    pk = D['packages']
    li = lambda xs: ''.join(f'<li>{e(x)}</li>' for x in xs)
    cards = ''.join(f'<article class="card" data-reveal data-delay="{i * .08}"><span class="eyebrow">0{i + 1}</span><h3 class="h3">{e(p["name"])}</h3><p class="price">{e(p["price"])}</p><p class="small" style="margin:-8px 0 0">+ applicable state/local tax</p><ul>{li(p["items"])}</ul><p class="small" style="margin:auto 0 0"><strong>Crew:</strong> {e(p["crew"])}</p></article>' for i, p in enumerate(pk[:3]))
    top = pk[3]
    feature = f'''<article class="card feature" data-reveal style="margin-top:clamp(12px,1.6vw,20px);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px">
      <div style="display:flex;flex-direction:column;gap:16px"><span class="eyebrow" style="color:inherit;opacity:.7">Top tier</span><h3 class="h2">The Bespoke <span class="i">Production Reserve</span></h3><p class="price">{e(top["price"])}</p><p class="small">Arena-grade production staging with custom modular LED video wall architecture.</p><a class="btn btn-accent" href="/v3/contact.html" style="align-self:flex-start">Talk to us about the Reserve ↗</a></div>
      <div><ul>{li(top["items"])}</ul><p class="small" style="margin-top:16px"><strong>Crew:</strong> {e(top["crew"])}</p></div></article>'''
    al = ''.join(f'<div data-reveal><h3 class="h3" style="margin-bottom:12px">{e(a["title"])}</h3><ul class="rows">{"".join(f"<li><span>{e(x)}</span><span>{e(y)}</span></li>" for x, y in a["rows"])}</ul></div>' for a in D['alacarte'])
    arch = ''.join(f'<details><summary>{e(r["region"])} <small>{len(r["venues"])} venues +</small></summary><ul>{"".join(f"<li><span>{e(n)}</span><span>{e(t)}</span></li>" for n, t in r["venues"])}</ul></details>' for r in D['venues'])
    night = ''.join(f'<span>{e(n)}</span><span class="i">✦</span>' for n in NIGHT) * 2
    brands = ' · '.join(e(b) for b in D['brands'])
    content = f'''
<section class="hero" data-theme-section="dark" style="height:92svh">
  <img class="hero-media" src="{WED}grand-entrance.webp" alt="" aria-hidden="true" data-parallax="10" style="object-position:center 30%">
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="hero-body"><div style="display:flex;flex-direction:column;gap:22px">
    <span class="eyebrow" style="color:rgba(237,235,230,.75)">Host it with Evo</span>
    <h1 class="display" data-split data-now>Celebrations,<br><span class="i">hosted.</span></h1>
    <p class="lede">Weddings, corporate events, concerts and private parties across NYC, NJ and beyond. Pick yours and we'll take it from there.</p>
  </div><span class="scroll-cue" style="justify-self:end"><span></span>Scroll</span></div>
</section>

<section class="pad" id="types" data-theme-section="light">
  <div class="wrap">{rows}</div>
</section>

<section class="pad" id="packages" data-theme-section="light">
  <div class="wrap">
    <div class="hs-head"><div style="display:flex;flex-direction:column;gap:18px"><span class="eyebrow">Wedding packages</span><h2 class="h1" data-split>Four ways <span class="i">to celebrate</span></h2></div><p class="lede" style="max-width:36ch">Every package includes a 4 hour reception, our online playlist tool and pre-event planning consultations.</p></div>
    <div class="cards">{cards}</div>
    {feature}
  </div>
</section>

<section class="pad-sm" data-theme-section="light">
  <div class="wrap">
    <div class="hs-head"><h2 class="h2" data-split>À la <span class="i">carte</span></h2><p class="lede" style="max-width:36ch">Add to any package, or build your own night piece by piece.</p></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(32px,4vw,56px) clamp(24px,4vw,64px)">{al}</div>
  </div>
</section>

<section class="pad" id="venues" data-theme-section="light">
  <div class="wrap">
    <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:20px;margin-bottom:clamp(48px,6vw,88px)"><span class="eyebrow">Featured venues</span><h2 class="h1" data-split>Rooms we <span class="i">know by heart</span></h2></div>
    {journeys()}
  </div>
</section>

<section class="pad-sm" data-theme-section="dark">
  <div class="wrap" style="display:flex;flex-direction:column;gap:28px"><span class="eyebrow">Beyond the ballroom</span><h2 class="h2" data-split>Nightlife &amp; <span class="i">hospitality residencies</span></h2></div>
  <div class="marquee" style="margin-top:40px" aria-label="Nightlife venues: {e(", ".join(NIGHT))}"><div class="marquee-in" aria-hidden="true">{night}</div></div>
  <div class="wrap"><p class="small" style="margin:32px 0 0">Brands: {brands}</p></div>
</section>

<section class="pad-sm archive" data-theme-section="light">
  <div class="wrap"><div class="hs-head"><h2 class="h2" data-split>Every venue <span class="i">we've played</span></h2></div>{arch}</div>
</section>
{cta("What are", "you planning?")}
'''
    page('events', 'Events · Evo Live Pro · v3 mockup', 'dark', 'host', 'Weddings, corporate, live and private events hosted by Evo Live Pro.', content)


# ---------------------------------------------------------------- RENTALS
def rentals():
    cats = [('Sound systems', 'RCF line arrays, columns, subs, wireless mics', 'rcf-hdl6-a-line-array'), ('DJ equipment', 'CDJ-3000s, DJM-A9, XDJ-AZ, booths and facades', 'pioneer-dj-cdj-3000'),
            ('Lighting', 'Hybrid, beam and wash movers, strobes, uplights', '275w-beam-moving-head'), ('Visuals', 'LED video walls, media screens, projectors', '50-media-screen'),
            ('Staging & truss', 'StageQ decks, risers, F34 truss towers', 'prox-f34-truss-towers'), ('Special FX', 'Cold sparks, CO2, low fog, haze', 'cold-spark-machine')]
    nl = ''.join(f'<li><a href="#gear" data-hover-img="{GEAR}{img}.webp"><span class="n">({i + 1:02d})</span><span class="t night" style="font-size:clamp(40px,6.4vw,104px)">{e(t)}</span><span class="d">{e(d)}</span></a></li>' for i, (t, d, img) in enumerate(cats))
    chips = ''.join(f'<button type="button" class="chip" data-filter="{k}" aria-pressed="{"true" if k == "all" else "false"}">{e(n)}</button>' for k, n in GEAR_CATS)
    gear = ''.join(f'<article class="gear-item" data-cat="{c}"><div class="ph"><img src="{GEAR}{f}.webp" alt="{e(n)}" loading="lazy"></div><span class="cat">{dict(GEAR_CATS)[c]}</span><h3>{e(n)}</h3><button type="button" data-add aria-pressed="false">Add to quote</button></article>' for f, n, c in GEAR_ITEMS)
    pk = ''.join(f'<article class="card" data-reveal data-delay="{i * .08}"><span class="eyebrow">{e(g)}</span><h3 class="night" style="font-size:clamp(40px,4vw,60px)">{e(n)}</h3><p class="price" style="color:var(--ember)">{e(p)}</p><ul>{"".join(f"<li>{e(x)}</li>" for x in xs)}</ul><a class="btn btn-line" href="/v3/contact.html" style="margin-top:auto;align-self:flex-start">Reserve this package</a></article>' for i, (n, g, p, xs) in enumerate(RENTAL_PKGS))
    steps = [('Pick your gear', 'Add pieces or a package to your quote. Not sure? Tell us the room and the guest count.'), ('We confirm', 'We check the date, the venue and power, then send a firm quote.'), ('Load-in to load-out', 'Delivery, setup, an engineer where you need one, and breakdown at the end.')]
    st = ''.join(f'<div data-reveal data-delay="{i * .1}" style="display:flex;flex-direction:column;gap:14px;border-top:1px solid var(--line);padding-top:22px"><span class="i" style="font-size:56px;line-height:1;color:var(--accent)">0{i + 1}</span><h3 class="h3">{e(a)}</h3><p class="small" style="margin:0">{e(b)}</p></div>' for i, (a, b) in enumerate(steps))
    content = f'''
<section class="hero" data-theme-section="dark" style="height:92svh">
  <img class="hero-media" src="{GEAR}scene-rentals-rig.webp" alt="" aria-hidden="true" data-parallax="10">
  <div class="hero-shade" aria-hidden="true" style="background:linear-gradient(180deg,rgba(11,10,9,.55) 0%,rgba(11,10,9,.2) 30%,rgba(11,10,9,.9) 100%)"></div>
  <div class="hero-body"><div style="display:flex;flex-direction:column;gap:22px">
    <span class="eyebrow" style="color:rgba(237,235,230,.75)">Build your own</span>
    <h1 class="night" data-split data-now style="font-size:clamp(64px,10vw,164px)">Rent the <span style="color:var(--ember)">rig.</span></h1>
    <p class="lede">Pro audio, DJ backline, lighting, LED walls, staging and FX. The same gear we run every weekend, safety certified and show-ready.</p>
    <div style="display:flex;flex-wrap:wrap;gap:12px"><a class="btn" style="background:var(--ember);color:var(--night)" href="#gear">Browse gear <span class="arw">↗</span></a><a class="btn btn-line" style="color:var(--bone);border-color:rgba(237,235,230,.4)" href="#packages">Packages</a></div>
  </div><span class="scroll-cue" style="justify-self:end"><span></span>Scroll</span></div>
</section>

<section class="pad-sm" data-theme-section="dark">
  <div class="wrap"><div class="hs-head"><span class="eyebrow">The catalog</span><p class="small" style="margin:0">Hover a category to see the gear.</p></div><ul class="nlist">{nl}</ul></div>
</section>

<section class="pad" id="gear" data-theme-section="dark">
  <div class="wrap">
    <div class="hs-head"><h2 class="night" style="font-size:clamp(56px,8vw,128px)" data-split>The <span style="color:var(--ember)">gear</span></h2><div class="chips" data-filter-group="#gear-grid" role="group" aria-label="Filter gear">{chips}</div></div>
    <div class="gear" id="gear-grid">{gear}</div>
  </div>
</section>

<section class="pad" id="packages" data-theme-section="dark">
  <div class="wrap">
    <div class="hs-head"><div style="display:flex;flex-direction:column;gap:18px"><span class="eyebrow">Sound &amp; DJ packages</span><h2 class="night" style="font-size:clamp(56px,8vw,128px)" data-split>Sized to <span style="color:var(--ember)">the room</span></h2></div><p class="lede" style="max-width:36ch">Setup, breakdown and an audio engineer where noted.</p></div>
    <div class="cards">{pk}</div>
  </div>
</section>

<section class="pad" data-theme-section="light">
  <div class="wrap"><div class="hs-head"><h2 class="h1" data-split>How renting <span class="i">works</span></h2></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:32px">{st}</div></div>
</section>
{cta("Got a date", "and a room?", "dark")}
<div class="quote-bar" role="status"><span><strong data-qcount>0 items</strong> in your quote</span><a class="btn" href="/v3/contact.html">Request quote</a></div>
'''
    page('rentals', 'Rentals · Evo Live Pro · v3 mockup', 'dark', 'build', 'Rent pro audio, DJ gear, lighting, LED walls, staging and FX.', content)


# ---------------------------------------------------------------- PHOTOS
def photos():
    cats = [('all', 'All'), ('weddings', 'Weddings'), ('live', 'Live & club'), ('private', 'Private'), ('corporate', 'Corporate'), ('bts', 'Behind the scenes')]
    chips = ''.join(f'<button type="button" class="chip" data-filter="{k}" aria-pressed="{"true" if k == "all" else "false"}">{n}</button>' for k, n in cats)
    upgrade = {'/assets/img/wedding-entrance.webp': WED + 'grand-entrance.webp', '/assets/img/wedding-dancefloor.webp': WED + 'bride-singing.webp',
               '/assets/img/wedding-groomsmen.webp': WED + 'groomsmen-huddle.webp'}
    plist = [[upgrade.get(src, src), a, c, t] for src, a, c, t in D['photos']]
    plist.insert(3, [WED + 'groomsmen-dance.webp', 'Groomsmen dancing under blue light, arms up on a packed floor', 'weddings', 'The groomsmen'])
    figs = ''.join(f'<figure data-cat="{c}" data-title="{e(t)}"><div class="media"><img src="{src}" alt="{e(a)}" loading="lazy"></div><figcaption><span>{e(t)}</span><span>{dict(cats).get(c, "")}</span></figcaption></figure>' for src, a, c, t in plist)
    content = f'''
<section style="padding:clamp(130px,16vw,200px) 0 clamp(40px,5vw,64px)" data-theme-section="light">
  <div class="wrap">
    <div class="hs-head" style="align-items:end"><div style="display:flex;flex-direction:column;gap:22px"><span class="eyebrow">Visual anthology</span><h1 class="display" data-split data-now>Moments,<br><span class="i">in the room.</span></h1></div><p class="lede" style="max-width:34ch">Real Evo setups and the people dancing in front of them. Tap any photo to open it.</p></div>
    <div class="chips" data-filter-group="#photo-grid" role="group" aria-label="Filter photos">{chips}</div>
  </div>
</section>
<section class="pad-sm" data-theme-section="light" style="padding-top:0">
  <div class="wrap masonry" id="photo-grid">{figs}</div>
</section>
<section data-theme-section="dark" style="position:relative;height:90svh;overflow:hidden;color:var(--bone)">
  <video src="{IMG}clouds.mp4" poster="{IMG}clouds-poster.webp" autoplay muted loop playsinline aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="wrap" style="position:absolute;inset:auto 0 clamp(32px,6vh,72px);display:flex;flex-direction:column;gap:18px"><span class="eyebrow" style="color:rgba(237,235,230,.75)">Dancing on the clouds</span><p class="display" data-split>The first dance,<br><span class="i">on air.</span></p></div>
</section>
{cta("Want yours", "in here next?")}
'''
    page('photos', 'Photos · Evo Live Pro · v3 mockup', 'light', 'host', 'Real Evo setups and behind the scenes.', content)


# ---------------------------------------------------------------- CONTACT
def contact():
    opt = lambda xs: ''.join(f'<option>{e(x)}</option>' for x in xs)
    content = f'''
<section style="padding:clamp(130px,16vw,200px) 0 clamp(72px,9vw,128px)" data-theme-section="light">
  <div class="wrap split2" style="align-items:start">
    <div style="display:flex;flex-direction:column;gap:28px;position:sticky;top:120px">
      <span class="eyebrow" data-reveal>Book a date</span>
      <h1 class="display" data-split data-now>Let's plan<br><span class="i">your night.</span></h1>
      <p class="lede" data-reveal>Tell us the date, the room and the vibe. It goes straight to Tim and Dom, and we'll come back with ideas and a quote.</p>
      <ul class="rows" data-reveal style="max-width:420px"><li><span>Email</span><a href="mailto:info@evolivepro.com">info@evolivepro.com</a></li><li><span>Warehouse</span><span>Lyndhurst, NJ 07071</span></li><li><span>Instagram</span><a href="https://www.instagram.com/evolivepro/">@evolivepro</a></li></ul>
    </div>
    <form class="form" data-reveal onsubmit="event.preventDefault()">
      <div><label for="f-name">Name *</label><input id="f-name" autocomplete="name" required></div>
      <div><label for="f-email">Email *</label><input id="f-email" type="email" autocomplete="email" required></div>
      <div><label for="f-type">Type of event</label><select id="f-type">{opt(["Wedding", "Corporate event", "Concert or live event", "Private party", "Rentals only", "Set up rentals only"])}</select></div>
      <div><label for="f-date">Date *</label><input id="f-date" type="date" required></div>
      <div><label for="f-venue">Venue *</label><input id="f-venue" placeholder="Venue, or pickup from the warehouse"></div>
      <div><label for="f-guests">Guests</label><select id="f-guests">{opt(["Under 50", "50 to 150", "150 to 300", "300 to 1,000", "1,000+"])}</select></div>
      <div class="full"><label for="f-budget">Budget range</label><select id="f-budget">{opt(["Not sure yet", "Under $2,500", "$2,500 to $5,500", "$5,500 to $8,500", "$8,500 to $12,500", "$12,500+"])}</select></div>
      <div class="full"><label for="f-vibe">The vibe</label><textarea id="f-vibe" placeholder="Sweet 16 in March, about 150 guests. DJ, lights and a cold spark entrance?"></textarea></div>
      <div class="full" style="display:flex;flex-wrap:wrap;align-items:center;gap:18px"><button class="btn btn-accent" type="submit" disabled aria-disabled="true">Send it ↗</button><span class="small">Mockup preview: this form isn't connected. The live site's form goes to Stagera.</span></div>
    </form>
  </div>
</section>
'''
    page('contact', 'Contact · Evo Live Pro · v3 mockup', 'light', 'host', 'Book a date with Evo Live Pro.', content)


os.makedirs(OUT, exist_ok=True)
for fn in (home, about, events, rentals, photos, contact):
    fn()
