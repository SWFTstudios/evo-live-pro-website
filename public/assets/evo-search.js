/* Evo Live Pro: the search page (/search).
   The index is built in the browser from the live pages, so anything added to the site shows up here
   without a separate list to maintain:
   - every page, every section with an id, and the headings, cards and list items inside them
   - every rental item (rentals logic), every photo (photos logic) and every home setup (home logic)
   - the Rentals and Events groups of the mega menu (EvoMega, from evo-fx.js)
   Each result is a row: the item's title, the breadcrumbs to reach it, and a thumbnail when it has an image.
   The built index is kept in sessionStorage for the visit. */
(function () {
  'use strict';
  var VERSION = 'evo-search-v3';
  var PAGES = [
    { path: '/', file: '/', name: 'Home' },
    { path: '/about', file: '/about', name: 'About Us' },
    { path: '/rentals', file: '/rentals', name: 'Rentals' },
    { path: '/events', file: '/events', name: 'Events' },
    { path: '/photos', file: '/photos', name: 'Photos' },
    { path: '/contact', file: '/contact', name: 'Contact Us' }
  ];
  // Pages and tools that aren't built from a dc template.
  var EXTRA = [
    { t: 'Build Your Stage in 3D', c: ['Rentals'], h: '/stage-builder/', i: '/assets/gear/scene-rentals-rig.webp', k: 'stage builder 3d design layout truss plan' }
  ];
  // Words people type that the page copy doesn't use.
  var SYNONYMS = { speaker: 'sound audio pa', speakers: 'sound audio pa', mic: 'microphone', mics: 'microphone', dj: 'disc jockey', lights: 'lighting', light: 'lighting', led: 'screen video wall', screen: 'led visuals', tv: 'screen visuals', smoke: 'fog haze', sparklers: 'cold spark sparkular', price: 'quote packages pricing', cost: 'quote packages pricing', wedding: 'weddings', party: 'parties private', venue: 'venues', hall: 'venues ballroom' };

  var app = document.getElementById('es-app');
  if (!app) return;
  var input = document.getElementById('es-q'), list = document.getElementById('es-list'), count = document.getElementById('es-count');
  var clear = app.querySelector('.es-clear'), form = app.querySelector('form');

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  var SMALL = { a: 1, an: 1, and: 1, as: 1, at: 1, by: 1, 'for': 1, 'in': 1, of: 1, on: 1, or: 1, the: 1, to: 1, 'with': 1, we: 0 };
  // Title Case for row titles (site copy style); words that already have capitals keep them (RCF, CDJ-3000, DJM-A9).
  function title(s) {
    s = clean(s).replace(/[.:]+$/, '');
    return s.split(' ').map(function (w, i) {
      if (/[A-Z0-9]/.test(w.slice(1)) || /^[^a-z]/.test(w) && w !== w.toLowerCase()) return w;
      if (i > 0 && SMALL[w.toLowerCase()]) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  // The page runtime's components, run with a stand-in window so they only hand back their data.
  var stub = typeof Proxy === 'function' ? new Proxy(function () {}, { get: function (t, k) { return k === Symbol.toPrimitive ? function () { return ''; } : stub; }, apply: function () { return stub; }, construct: function () { return stub; } }) : {};
  function component(doc, page) {
    var el = doc.getElementById('dc-logic'), mount = /EvoDC\.mount\([^)]*?,\s*(\{[^)]*\})\);/.exec(doc.documentElement.innerHTML);
    if (!el || !window.EvoDC) return null;
    try { return window.EvoDC.makeComponent(el.textContent, mount ? JSON.parse(mount[1]) : {}, { window: stub, document: stub, setTimeout: function () { return 0; } }); }
    catch (e) { return null; }
  }

  function imgOf(el) {
    if (!el) return '';
    var im = el.tagName === 'IMG' ? el : el.querySelector('img[src]');
    var src = im && im.getAttribute('src');
    if (!src) { var v = el.querySelector('video[poster]'); src = v && v.getAttribute('poster'); }
    return src || '';
  }
  // The smallest box around a heading that holds no other heading: its card.
  function cardOf(h, stop) {
    var n = h, best = h;
    while (n.parentElement && n.parentElement !== stop) {
      n = n.parentElement;
      if (n.querySelectorAll('h2,h3').length > 1) break;
      best = n;
    }
    return best;
  }

  function crawl(doc, pg, out) {
    var root = doc.getElementById('dc-root');
    if (!root) return;
    [].forEach.call(root.querySelectorAll('br'), function (b) { b.replaceWith(' '); });
    [].forEach.call(root.querySelectorAll('header, footer, #e-menu, [role="dialog"], .e-sr, [aria-hidden="true"]:not(img)'), function (n) { n.remove(); });
    var og = doc.querySelector('meta[property="og:image"]'), h1 = root.querySelector('h1');
    out.push({ t: pg.name, c: pg.path === '/' ? [] : ['Home'], h: pg.path, i: og ? og.getAttribute('content') : '', k: h1 ? clean(h1.textContent) : '', r: 3 });

    var skip = { hero: 1, catalog: pg.path === '/rentals', quote: 1 };
    [].forEach.call(root.querySelectorAll('[id]'), function (sec) {
      var id = sec.id;
      if (skip[id] || id === 'top' || id === 'main-content' || /^(e-|es-|r-|c-)/.test(id)) return;
      if (sec.closest('[id]') !== sec && sec.parentElement.closest('[id]:not(#top):not(#dc-root)')) return; // nested ids belong to their section
      var head = sec.querySelector('h1, h2, h3');
      if (!head) return;
      var secTitle = title(head.textContent);
      if (!secTitle) return;
      var href = pg.path + '#' + id;
      out.push({ t: secTitle, c: crumbs(pg), h: href, i: imgOf(sec), k: clean(sec.querySelector('p') ? sec.querySelector('p').textContent : ''), r: 2 });

      // Cards and blocks with their own heading inside the section.
      [].forEach.call(sec.querySelectorAll('h3, [id] h2'), function (h) {
        if (h === head) return;
        var t = title(h.textContent);
        if (!t || t.length > 60) return;
        var inner = h.closest('[id]'), ih = inner && inner !== sec ? pg.path + '#' + inner.id : href;
        var card = cardOf(h, sec);
        var p = card.querySelector('p');
        out.push({ t: t, c: crumbs(pg, secTitle), h: ih, i: imgOf(card), k: clean((p ? p.textContent : '') + ' ' + listText(card)), r: 1 });
        // Short list items under that heading (venue names, à la carte add-ons, what's included).
        [].forEach.call(card.querySelectorAll('li'), function (li) {
          if (li.querySelector('li')) return;
          var lp = liParts(li);
          if (lp.t.length < 3 || lp.t.length > 70) return;
          out.push({ t: title(lp.t), c: crumbs(pg, secTitle, t), h: ih, i: imgOf(li), k: lp.k, r: 0 });
        });
      });
      // List items in a section that has no sub-headings.
      if (!sec.querySelector('h3')) {
        [].forEach.call(sec.querySelectorAll('li'), function (li) {
          if (li.querySelector('li')) return;
          var lp = liParts(li);
          if (lp.t.length < 3 || lp.t.length > 70) return;
          out.push({ t: title(lp.t), c: crumbs(pg, secTitle), h: href, i: imgOf(li), k: lp.k, r: 0 });
        });
      }
    });
  }
  // A list item's title is its first piece of text; the rest (a town, a price) goes into its keywords.
  function liParts(li) {
    var parts = [];
    (function walk(n) {
      [].forEach.call(n.childNodes, function (c) {
        if (c.nodeType === 3) { var s = clean(c.textContent); if (s) parts.push(s); }
        else if (c.nodeType === 1) walk(c);
      });
    })(li);
    parts = parts.map(function (s) { return s.replace(/^[✦•·\-–]\s*/, ''); }).filter(function (s) { return s && !/^[✦•·\-–]$/.test(s); });
    return { t: parts[0] || '', k: parts.slice(1).join(' ') };
  }
  function listText(el) { return [].map.call(el.querySelectorAll('li'), function (l) { return l.textContent; }).join(' '); }
  function crumbs(pg) {
    var c = pg.path === '/' ? ['Home'] : [pg.name];
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) c.push(arguments[i]);
    return c;
  }

  // Structured data straight from each page's logic.
  function fromLogic(doc, pg, out) {
    var c = component(doc, pg);
    if (!c) return;
    var vals = {};
    try { vals = c.renderVals() || {}; } catch (e) {}
    if (pg.path === '/rentals' && c.items) {
      var cats = {}; (vals.cats || []).forEach(function (x) { cats[x.key] = x.label; });
      var items = c.items(), firstImg = {};
      items.forEach(function (g) {
        if (g[4] && !firstImg[g[1]]) firstImg[g[1]] = g[4];
        out.push({ t: g[0], c: ['Rentals', cats[g[1]] || title(g[1])], h: '/rentals?q=' + encodeURIComponent(g[0]) + '#catalog', i: g[4] || '', k: clean(g[2] + ' ' + (g[3] || '')), r: 1 });
      });
      Object.keys(cats).forEach(function (k) {
        if (k === 'all') return;
        out.push({ t: cats[k], c: ['Rentals'], h: '/rentals#cat-' + k, i: firstImg[k] || '', k: 'gear equipment rent', r: 2 });
      });
    }
    if (pg.path === '/photos' && c.photos) {
      var labels = { weddings: 'Weddings', corporate: 'Corporate Events', live: 'Concerts & Live Events', private: 'Private Parties', bts: 'Behind the Scenes' };
      c.photos().forEach(function (p) {
        if (!p[3]) return;
        out.push({ t: p[3], c: ['Photos', labels[p[2]] || title(p[2])], h: '/photos?photo=' + encodeURIComponent(p[0].split('/').pop()), i: p[0], k: p[1], r: 1 });
      });
    }
    if (pg.path === '/' && vals.works) {
      var work = doc.getElementById('work'), wh = work && work.querySelector('h2');
      var imgs = work ? [].map.call(work.querySelectorAll('img[src]'), function (im) { return im.getAttribute('src'); }) : [];
      var secT = wh ? title(wh.textContent) : 'Our Setups';
      vals.works.forEach(function (w, i) {
        out.push({ t: w.title, c: ['Home', secT], h: '/?setup=' + w.slug + '#work', i: imgs[i] || '', k: clean(w.type + ' ' + w.gear), r: 1 });
      });
    }
  }

  function fromMega(out) {
    var M = window.EvoMega;
    if (!M) return;
    Object.keys(M).forEach(function (k) {
      M[k].tiles.forEach(function (t) { out.push({ t: t[0], c: [M[k].label], h: t[2], i: t[3], k: t[1], r: 2 }); });
    });
  }

  function dedupe(items) {
    var seen = {}, res = [];
    items.forEach(function (x) {
      var key = x.t.toLowerCase() + '|' + x.h.split('#')[0] + '|' + x.c.join('>').toLowerCase();
      var key2 = x.t.toLowerCase() + '|' + x.h;
      if (seen[key] || seen[key2]) {
        var prev = seen[key] || seen[key2];
        if (!prev.i && x.i) prev.i = x.i;
        prev.r = Math.max(prev.r, x.r);
        return;
      }
      seen[key] = seen[key2] = x;
      res.push(x);
    });
    return res;
  }

  function build() {
    try { var cached = JSON.parse(sessionStorage.getItem(VERSION) || 'null'); if (cached && cached.length) return Promise.resolve(cached); } catch (e) {}
    var out = [];
    return Promise.all(PAGES.map(function (pg) {
      return fetch(pg.file, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
        if (!html) return;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var found = [];
        fromLogic(doc, pg, found);
        crawl(doc, pg, found);
        out.push.apply(out, found.map(function (x) { x.o = PAGES.indexOf(pg); return x; }));
      }).catch(function () {});
    })).then(function () {
      fromMega(out);
      EXTRA.forEach(function (x) { out.push(Object.assign({ r: 2 }, x)); });
      out = dedupe(out.filter(function (x) { return x.t && x.h; }));
      var pics = {};
      out.forEach(function (x) { if (x.i && !pics[x.t.toLowerCase()]) pics[x.t.toLowerCase()] = x.i; });
      out.forEach(function (x) { if (!x.i && pics[x.t.toLowerCase()]) x.i = pics[x.t.toLowerCase()]; });
      try { sessionStorage.setItem(VERSION, JSON.stringify(out)); } catch (e) {}
      return out;
    });
  }

  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim(); }
  function stem(w) { return w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '') : w; }
  function has(text, w) { return (' ' + text).indexOf(' ' + w) !== -1; } // word starts with w
  function search(idx, q) {
    var words = norm(q).split(' ').filter(Boolean);
    if (!words.length) return [];
    var res = [];
    idx.forEach(function (x) {
      var t = norm(x.t), crumb = norm(x.c.join(' ')), hay = t + ' ' + crumb + ' ' + norm(x.k || '');
      var score = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i], s = stem(w), syn = SYNONYMS[w] ? norm(SYNONYMS[w]).split(' ') : [];
        if (has(t, s)) score += 6;
        else if (has(crumb, s)) score += 3;
        else if (has(hay, s)) score += 1.5;
        else if (syn.some(function (y) { return has(hay, stem(y)); })) score += 0.5;
        else return;
      }
      if (t === norm(q)) score += 10;
      score += x.r * 0.4 + (x.i ? 0.3 : 0);
      res.push({ x: x, s: score });
    });
    res.sort(function (a, b) { return b.s - a.s || a.x.t.length - b.x.t.length; });
    return res.map(function (r) { return r.x; });
  }

  var ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>';
  function row(x) {
    var thumb = x.i ? '<span class="es-thumb' + (/\/gear\//.test(x.i) ? ' es-thumb-gear' : '') + '"><img src="' + esc(x.i) + '" alt="" loading="lazy" decoding="async"></span>' : '';
    var crumb = x.c.length ? x.c.map(esc).join('<i aria-hidden="true">›</i>') : 'Evo Live Pro';
    return '<li><a class="es-row' + (x.i ? '' : ' es-row-noimg') + '" href="' + esc(x.h) + '">' + thumb +
      '<span class="es-txt"><b>' + esc(x.t) + '</b><small>' + crumb + '</small></span><span class="es-go">' + ARROW + '</span></a></li>';
  }

  var idx = null, ready = build().then(function (i) { idx = i; return i; });
  var BROWSE = ['Sound Systems', 'Lighting', 'Special FX', 'Weddings', 'Wedding Packages', 'Venues & Brands We\'ve Worked With', 'Book Your Date'];

  function render() {
    var q = input.value.trim();
    clear.hidden = !q;
    if (!idx) { count.textContent = q ? 'Searching…' : ''; return; }
    var hits;
    if (!q) {
      hits = [];
      BROWSE.forEach(function (b) { var f = idx.filter(function (x) { return x.t.toLowerCase() === b.toLowerCase(); }).sort(function (a, b2) { return b2.r - a.r; })[0]; if (f) hits.push(f); });
      count.textContent = 'Popular';
    } else {
      hits = search(idx, q);
      count.textContent = hits.length + (hits.length === 1 ? ' result' : ' results') + ' for “' + q + '”';
    }
    list.innerHTML = hits.length ? hits.slice(0, 80).map(row).join('') :
      '<li class="es-none"><p>Nothing on the site matches that yet, but we may still have it.</p><a href="/contact" class="es-ask">Ask Us About It</a></li>';
  }

  function sync() {
    var q = input.value.trim(), u = new URL(location.href);
    if (q) u.searchParams.set('q', q); else u.searchParams.delete('q');
    history.replaceState(null, '', u.pathname + u.search);
  }

  var initial = new URLSearchParams(location.search).get('q') || '';
  input.value = initial;
  var t = 0;
  input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { render(); sync(); }, 90); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    render(); sync();
    input.blur(); // hides the phone keyboard so the results are in view
  });
  clear.addEventListener('click', function () { input.value = ''; render(); sync(); input.focus(); });
  // On this page the header search icon just puts the cursor in the field.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('header button[aria-label="Search the site"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    input.focus();
  }, true);
  if (!initial && window.matchMedia && window.matchMedia('(pointer: fine)').matches) input.focus();
  render();
  ready.then(render);

  window.EvoSearch = { ready: ready, search: function (q) { return ready.then(function (i) { return search(i, q); }); } };
})();
