/* Evo Live Pro motion layer.
   - Animated gradient backdrop (WebGL, CSS fallback) whose colors follow the section in view
   - Smooth scrolling (Lenis) wired to GSAP ScrollTrigger
   - Scroll reveals: masked line headings, fade-ups, image parallax, word-by-word color fill
   - Header that hides on scroll and sits transparent over the home hero
   - Mega dropdown for Rentals and Events
   - Stagera embed slots (set the URLs in STAGERA below)
   Pages are kept live by evo-dc.js + morphdom, so this file never adds classes or attributes
   inside #dc-root that a re-render would need to keep: state lives on <html>, new UI lives
   outside #dc-root, and evo-dc.js keeps the GSAP-owned styles (see keepFxStyle there). */
(function () {
  'use strict';

  // Stagera embed forms (Stagera > Admin > Forms > Embed): the iframe src for each form.
  // Empty means the site keeps using its own form.
  var STAGERA = {
    host: 'https://app.stagera.ai/form/event-inquiry-z1vir1',     // "Event Inquiry" form
    rentals: 'https://app.stagera.ai/form/rental-request-7vp1x6'  // "Rental Request" form
  };

  var html = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduce = mq.matches;
  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var gsap = window.gsap, ST = window.ScrollTrigger, Split = window.SplitText;
  var page = (location.pathname.replace(/\/+$/, '').split('/').pop() || 'home').replace(/\.html$/, '') || 'home';
  if (page === 'index') page = 'home';
  html.setAttribute('data-page', page);

  /* ------------------------------------------------------------------ tones */
  // Each tone is three colors. Blue to orange comes from Tim's card; weddings use mono now (no gold, Dec 2026).
  var TONES = {
    aurora:    [[0.13, 0.78, 1.00], [0.91, 0.31, 0.12], [0.17, 0.27, 1.00]],
    ember:     [[0.91, 0.31, 0.12], [1.00, 0.55, 0.20], [0.45, 0.10, 0.04]],
    night:     [[0.17, 0.27, 1.00], [0.13, 0.78, 1.00], [0.06, 0.08, 0.40]],
    champagne: [[0.79, 0.64, 0.42], [0.95, 0.85, 0.68], [0.42, 0.30, 0.18]],
    mono:      [[0.35, 0.35, 0.38], [0.20, 0.22, 0.30], [0.12, 0.12, 0.14]]
  };
  var PAGE_TONES = {
    home: { hero: 'aurora', intro: 'aurora', services: 'night', work: 'ember', events: 'mono', reviews: 'night', book: 'ember' },
    events: { weddings: 'mono', corporate: 'night', live: 'night', private: 'aurora', packages: 'mono', alacarte: 'mono', venues: 'night' },
    rentals: { 'stage-builder': 'night', catalog: 'ember', packages: 'aurora' },
    about: { origins: 'ember', crew: 'aurora', capabilities: 'night' }
  };
  var CYCLE = ['ember', 'night', 'aurora', 'ember'];
  var cur = TONES.aurora.map(function (c) { return c.slice(); });
  var target = TONES.aurora;
  function setTone(name) { if (TONES[name]) { target = TONES[name]; bgKick(); } }

  /* ------------------------------------------------------------- backdrop */
  var bg = document.createElement('div');
  bg.className = 'fx-bg';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = '<div class="fx-bg-css"></div><canvas></canvas>';
  var grain = document.createElement('div');
  grain.className = 'fx-grain';
  grain.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(bg, document.body.firstChild);
  document.body.appendChild(grain);
  var progress = document.createElement('div');
  progress.className = 'fx-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progress);

  var gl, prog, uni = {}, canvas = bg.querySelector('canvas'), t0 = performance.now(), scrollN = 0, bgFrame = 0, bgLast = 0, bgStill = reduce;
  var FRAG = [
    'precision mediump float;',
    'uniform vec2 r;uniform float t,s;uniform vec3 c1,c2,c3;',
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}',
    'void main(){',
    ' vec2 uv=gl_FragCoord.xy/r;vec2 p=uv*vec2(r.x/r.y,1.);float tt=t*.035;',
    ' vec2 q=vec2(fbm(p*1.3+vec2(tt,-s*.35)),fbm(p*1.3-vec2(tt*.8,s*.25)+3.1));',
    ' float f=fbm(p*1.1+q*1.6+vec2(0.,s*.5));',
    ' vec2 o=(q-.5)*.55;',
    ' float b1=smoothstep(.95,0.,distance(uv,vec2(.95,.92)+o));',
    ' float b2=smoothstep(1.05,0.,distance(uv,vec2(.02,.06)-o));',
    ' float b3=smoothstep(.75,0.,distance(uv,vec2(.55+.25*sin(tt*2.+s*3.),.5+.2*cos(tt*1.7))+o*1.2));',
    ' vec3 col=c2*b1*f*1.25+c1*b2*f*1.25+c3*b3*f*f*1.1;',
    ' float v=smoothstep(.0,.9,distance(uv,vec2(.45,.5)));',
    ' col*=.42+.58*v;',
    ' gl_FragColor=vec4(col*.78,1.);',
    '}'
  ].join('\n');
  function initGL() {
    try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return false;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    var vs = sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['r', 't', 's', 'c1', 'c2', 'c3'].forEach(function (k) { uni[k] = gl.getUniformLocation(prog, k); });
    bg.classList.add('is-gl');
    return true;
  }
  function bgSize() {
    if (!gl) return;
    var k = 0.28; // render small and let CSS scale it: soft, cheap
    var w = Math.max(64, Math.round(innerWidth * k)), h = Math.max(64, Math.round(innerHeight * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  function lerpTone(a) {
    var moved = false;
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) {
      var d = target[i][j] - cur[i][j];
      if (Math.abs(d) > 0.002) { cur[i][j] += d * a; moved = true; } else cur[i][j] = target[i][j];
    }
    return moved;
  }
  function bgDraw(now) {
    bgFrame = 0;
    if (document.hidden) return;
    var moved = lerpTone(bgStill ? 1 : 0.045);
    if (gl) {
      if (!bgStill && now - bgLast < 33) { bgFrame = requestAnimationFrame(bgDraw); return; } // ~30fps is plenty
      bgLast = now;
      gl.uniform2f(uni.r, canvas.width, canvas.height);
      gl.uniform1f(uni.t, bgStill ? 12 : (now - t0) / 1000);
      gl.uniform1f(uni.s, scrollN);
      gl.uniform3fv(uni.c1, cur[0]); gl.uniform3fv(uni.c2, cur[1]); gl.uniform3fv(uni.c3, cur[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      var css = function (c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')'; };
      bg.style.setProperty('--fx-c1', css(cur[0], 0.32)); bg.style.setProperty('--fx-c2', css(cur[1], 0.3)); bg.style.setProperty('--fx-c3', css(cur[2], 0.2));
    }
    if (!bgStill || moved) bgFrame = requestAnimationFrame(bgDraw);
  }
  function bgKick() { if (!bgFrame) bgFrame = requestAnimationFrame(bgDraw); }
  initGL(); bgSize(); bg.classList.add('is-on'); bgKick();
  addEventListener('resize', function () { bgSize(); bgKick(); });
  document.addEventListener('visibilitychange', bgKick);

  /* ------------------------------------------------------- header + scroll */
  var lastY = scrollY, hdrH = 65;
  function measureHdr() {
    var h = document.querySelector('#dc-root > #top > header');
    if (h) { hdrH = Math.round(h.getBoundingClientRect().height) || 65; html.style.setProperty('--fx-hdr', hdrH + 'px'); }
  }
  function onScroll() {
    var y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    scrollN = y / innerHeight;
    progress.style.transform = 'scaleX(' + Math.min(1, y / max).toFixed(4) + ')';
    html.classList.toggle('fx-at-top', y < 40);
    if (!html.classList.contains('fx-mega-open')) {
      if (y > lastY + 6 && y > 240) html.classList.add('fx-hdr-hide');
      else if (y < lastY - 6 || y < 120) html.classList.remove('fx-hdr-hide');
    }
    lastY = y;
    if (bgStill) return;
    bgKick();
  }
  if (document.getElementById('hero') && document.querySelector('#hero.e-hero')) html.classList.add('fx-overlay-hdr');
  measureHdr();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measureHdr);
  onScroll();

  /* ------------------------------------------------------------ mega menu */
  var MEGA = {
    '/rentals': {
      label: 'Rentals', all: 'All Gear', allHref: '/rentals#catalog', glow: 'rgba(232,80,30,.4)',
      tiles: [
        ['Sound Systems', 'RCF tops, columns, line arrays, subs, mics', '/rentals#cat-sound', '/assets/gear/rcf-evox-12.webp'],
        ['Visuals', 'LED video walls, media screens, projectors', '/rentals#cat-visuals', '/assets/gear/50-media-screen.webp'],
        ['Lighting', 'Movers, beams, strobes, uplights, lasers', '/rentals#cat-lighting', '/assets/gear/19x15w-led-wash-moving-head.webp'],
        ['Staging', 'Decks, risers, truss towers', '/rentals#cat-staging', '/assets/gear/prox-f34-truss-towers.webp'],
        ['DJ Equipment', 'CDJ-3000s, DJM-A9, booths, facades', '/rentals#cat-dj', '/assets/gear/pioneer-dj-cdj-3000.webp'],
        ['Special FX', 'Cold sparks, CO2, low fog, confetti', '/rentals#cat-fx', '/assets/gear/cold-spark-machine.webp'],
        ['Power & Cable', 'Distro, power stations, cable ramps', '/rentals#cat-power', '/assets/gear/weighted-base-plates.webp'],
        ['Packages', 'Ready-to-go rigs, priced together', '/rentals#packages', '/assets/gear/scene-rentals-card.webp']
      ],
      feature: ['/stage-builder/', '/assets/gear/scene-rentals-rig.webp', 'New', 'Build Your Stage in 3D', 'Lay out Evo’s real truss, speakers and lights and see it before you book.']
    },
    '/events': {
      label: 'Events', all: 'All Events', allHref: '/events', glow: 'rgba(201,162,107,.4)',
      tiles: [
        ['Weddings', 'Ceremony to last dance, planned with you', '/events#weddings', '/assets/img/wedding-dancefloor.webp'],
        ['Corporate', 'Galas, launches, brand activations', '/events#corporate', '/assets/img/install-nba.webp'],
        ['Concerts & Live', 'Stages, line arrays, LED, lighting', '/events#live', '/assets/img/concert-ledwall.webp'],
        ['Private Parties', 'Birthdays, proms, milestone nights', '/events#private', '/assets/img/private-nye.webp'],
        ['Packages', 'Wedding and event packages', '/events#packages', '/assets/img/setup-ballroom.webp'],
        ['Venues', 'Where we’ve worked across NY and NJ', '/events#venues', '/assets/img/wedding-entrance.webp']
      ],
      feature: ['/contact', '/assets/img/wedding-dancefloor.webp', 'Host It With Evo', 'Let Us Run the Night', 'Tim, Dom and the crew plan it, curate it and run it.']
    }
  };
  window.EvoMega = MEGA; // the search page indexes these groups too
  var mega, megaKey = null, megaCloseT = 0;
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function buildMega() {
    mega = document.createElement('div');
    mega.className = 'fx-mega';
    mega.setAttribute('aria-hidden', 'true');
    var h = '<div class="fx-mega-scrim"></div><div class="fx-mega-panel"><div class="fx-mega-card">';
    Object.keys(MEGA).forEach(function (k) {
      var m = MEGA[k];
      h += '<div class="fx-mega-grp" data-k="' + k + '" style="--fx-glow:' + m.glow + '" role="menu" aria-label="' + esc(m.label) + '">';
      h += '<div class="fx-mega-label"><span>' + esc(m.label) + '</span><a href="' + m.allHref + '">' + esc(m.all) + ' →</a></div><div class="fx-mega-tiles">';
      m.tiles.forEach(function (t) {
        h += '<a class="fx-tile" role="menuitem" href="' + t[2] + '"><img src="' + t[3] + '" alt="" loading="lazy" decoding="async"><span><b>' + esc(t[0]) + '</b><small>' + esc(t[1]) + '</small></span><i class="fx-tile-dot" aria-hidden="true"></i></a>';
      });
      var f = m.feature;
      h += '</div><a class="fx-feature" role="menuitem" href="' + f[0] + '"><img src="' + f[1] + '" alt="" loading="lazy" decoding="async"><em>' + esc(f[2]) + '</em><strong>' + esc(f[3]) + '</strong><span>' + esc(f[4]) + '</span></a></div>';
    });
    h += '</div></div>';
    mega.innerHTML = h;
    document.body.appendChild(mega);
    mega.addEventListener('mouseenter', function () { clearTimeout(megaCloseT); });
    mega.addEventListener('mouseleave', function () { megaCloseSoon(); });
    mega.querySelector('.fx-mega-scrim').addEventListener('click', megaClose);
    mega.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { var k = megaKey; megaClose(); var l = navLink(k); if (l) l.focus(); }
    });
    mega.addEventListener('focusout', function (e) { if (!mega.contains(e.relatedTarget)) megaCloseSoon(); });
  }
  function navLink(k) { return k && document.querySelector('.e-pnav a[href="' + k + '"]'); }
  function decorateNav() {
    Object.keys(MEGA).forEach(function (k) {
      var a = navLink(k);
      if (!a) return;
      a.setAttribute('aria-haspopup', 'true');
      a.setAttribute('aria-expanded', megaKey === k ? 'true' : 'false');
      if (!a.querySelector('.fx-nav-caret')) { var c = document.createElement('i'); c.className = 'fx-nav-caret'; c.setAttribute('aria-hidden', 'true'); a.appendChild(c); }
    });
  }
  function megaOpen(k) {
    if (!mega || innerWidth < 1180) return;
    clearTimeout(megaCloseT);
    if (megaKey === k) return;
    var first = !megaKey;
    megaKey = k;
    measureHdr();
    [].forEach.call(mega.querySelectorAll('.fx-mega-grp'), function (g) { g.classList.toggle('is-on', g.getAttribute('data-k') === k); });
    mega.classList.add('is-open'); mega.removeAttribute('aria-hidden');
    html.classList.add('fx-mega-open'); html.classList.remove('fx-hdr-hide');
    decorateNav();
    var card = mega.querySelector('.fx-mega-card'), grp = mega.querySelector('.fx-mega-grp.is-on');
    if (gsap && !reduce) {
      if (first) gsap.fromTo(card, { clipPath: 'inset(0 0 100% 0 round 0 0 28px 28px)' }, { clipPath: 'inset(0 0 0% 0 round 0 0 28px 28px)', duration: 0.55, ease: 'expo.out' });
      gsap.fromTo(grp.querySelectorAll('.fx-tile, .fx-feature, .fx-mega-label'), { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.025, ease: 'power3.out', overwrite: true });
    } else card.style.clipPath = 'none';
  }
  function megaClose() {
    clearTimeout(megaCloseT);
    if (!megaKey) return;
    megaKey = null;
    var card = mega.querySelector('.fx-mega-card');
    var done = function () { if (megaKey) return; mega.classList.remove('is-open'); mega.setAttribute('aria-hidden', 'true'); };
    html.classList.remove('fx-mega-open');
    decorateNav();
    if (gsap && !reduce) gsap.to(card, { clipPath: 'inset(0 0 100% 0 round 0 0 28px 28px)', duration: 0.35, ease: 'power3.in', onComplete: done });
    else done();
  }
  function megaCloseSoon() { clearTimeout(megaCloseT); megaCloseT = setTimeout(megaClose, 160); }
  if (document.querySelector('.e-pnav')) {
    buildMega();
    decorateNav();
    document.addEventListener('mouseover', function (e) {
      var a = e.target.closest && e.target.closest('.e-pnav a');
      if (a) { var k = a.getAttribute('href'); if (MEGA[k]) megaOpen(k); else megaCloseSoon(); }
      else if (megaKey && e.target.closest && e.target.closest('header') && !mega.contains(e.target)) megaCloseSoon();
    });
    document.addEventListener('mouseout', function (e) {
      var a = e.target.closest && e.target.closest('.e-pnav a');
      if (a && MEGA[a.getAttribute('href')] && !(e.relatedTarget && (mega.contains(e.relatedTarget) || a.contains(e.relatedTarget)))) megaCloseSoon();
    });
    document.addEventListener('keydown', function (e) {
      var a = e.target.closest && e.target.closest('.e-pnav a');
      if (!a || !MEGA[a.getAttribute('href')]) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); megaOpen(a.getAttribute('href')); var t = mega.querySelector('.fx-mega-grp.is-on .fx-tile'); if (t) t.focus(); }
      if (e.key === 'Escape') megaClose();
    });
    var megaY = scrollY;
    addEventListener('scroll', function () { if (megaKey && Math.abs(scrollY - megaY) > 24) megaClose(); if (!megaKey) megaY = scrollY; }, { passive: true });
  }

  /* ------------------------------------------------- phone menu dropdowns */
  // The full-screen menu (#e-menu) gets the same Rentals and Events groups as the desktop mega menu.
  // Their <li> rows are marked data-keep in the templates, so re-renders leave what we build here alone.
  function buildPhoneMenu() {
    [].forEach.call(document.querySelectorAll('#e-menu li[data-mm]'), function (li) {
      var m = MEGA[li.getAttribute('data-mm')];
      if (!m || li.__fxMenu) return;
      li.__fxMenu = true;
      var link = li.querySelector('a.e-mlink'), id = 'e-mm-' + m.label.toLowerCase();
      var cur = link && link.getAttribute('aria-current') === 'page';
      var h = '<button type="button" class="e-mlink e-mm-btn" aria-expanded="false" aria-controls="' + id + '"' + (cur ? ' data-current' : '') + '>' + esc(m.label) +
        '<svg class="e-mm-chev" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></button>' +
        '<div class="e-mm-panel" id="' + id + '"><div class="e-mm-inner"><div class="e-mm-tiles">';
      m.tiles.forEach(function (t) {
        h += '<a class="e-mm-tile" href="' + t[2] + '"><img src="' + t[3] + '" alt="" loading="lazy" decoding="async"><b>' + esc(t[0]) + '</b><small>' + esc(t[1]) + '</small></a>';
      });
      var f = m.feature;
      h += '</div><a class="e-mm-feature" href="' + f[0] + '"><img src="' + f[1] + '" alt="" loading="lazy" decoding="async"><span><em>' + esc(f[2]) + '</em><strong>' + esc(f[3]) + '</strong></span></a>' +
        '<a class="e-mm-all" href="' + m.allHref + '">' + esc(m.all) + ' <span aria-hidden="true">→</span></a></div></div>';
      li.innerHTML = h;
      var btn = li.querySelector('.e-mm-btn');
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') !== 'true';
        [].forEach.call(document.querySelectorAll('#e-menu .e-mm-btn[aria-expanded="true"]'), function (b) { if (b !== btn) b.setAttribute('aria-expanded', 'false'); });
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
    // A link inside the menu that points at this page only changes the hash, so close the menu for it.
    var menu = document.getElementById('e-menu');
    if (menu && !menu.__fxClose) {
      menu.__fxClose = true;
      menu.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a) return;
        var u = new URL(a.href, location.href);
        if (u.pathname.replace(/\.html$/, '') === location.pathname.replace(/\.html$/, '') && menu.hidePopover) { try { menu.hidePopover(); } catch (_) {} }
      });
    }
  }
  buildPhoneMenu();
  document.addEventListener('evo:paint', buildPhoneMenu);

  /* ------------------------------------------- photo color on touch screens */
  // Black-and-white photos fade to color on hover (evo-fx.css). Touch screens have no hover, so there a
  // photo colors in while it is in the middle of the screen. Web animations need no attributes in #dc-root.
  if (window.matchMedia && !window.matchMedia('(hover: hover)').matches && window.IntersectionObserver && Element.prototype.animate) {
    var colorAnims = new WeakMap(), colorSeen = new WeakSet(), colorT = 0;
    var colorIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var el = e.target, an = colorAnims.get(el);
        if (!an) {
          if (!e.isIntersecting) return;
          an = el.animate([{ filter: getComputedStyle(el).filter }, { filter: 'grayscale(0) contrast(1) brightness(1)' }], { duration: 700, easing: 'ease', fill: 'both' });
          colorAnims.set(el, an);
          return;
        }
        an.playbackRate = e.isIntersecting ? 1 : -1;
        an.play();
      });
    }, { rootMargin: '-25% -12% -25% -12%' });
    var colorScan = function () {
      [].forEach.call(document.querySelectorAll('img, video'), function (el) {
        if (colorSeen.has(el) || !/grayscale\(1\)/.test(getComputedStyle(el).filter)) return;
        colorSeen.add(el);
        colorIO.observe(el);
      });
    };
    colorScan();
    new MutationObserver(function () { clearTimeout(colorT); colorT = setTimeout(colorScan, 200); }).observe(document.body, { childList: true, subtree: true });
  }

  // On phones and tablets (the same widths that get the menu button) the header search icon opens
  // the search page, which has room for every result. Capture runs before the page's own handlers.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('header button[aria-label="Search the site"]');
    if (!b || innerWidth >= 1180 || page === 'search') return;
    e.preventDefault(); e.stopPropagation();
    location.href = '/search';
  }, true);

  /* ---------------------------------------------------------- Stagera slots */
  function fillStagera() {
    [].forEach.call(document.querySelectorAll('[data-stagera-slot]'), function (slot) {
      var k = slot.getAttribute('data-stagera-slot'), url = STAGERA[k];
      if (!url || slot.__fxFilled) return;
      slot.__fxFilled = true;
      var rent = k === 'rentals', t = document.createElement('div');
      // The same ticket as the site's own form: an orange stub, then the form on cream.
      t.className = 'fx-ticket';
      t.innerHTML = '<div class="fx-ticket-stub">' +
        '<div><span class="fx-ticket-tag">Admit one</span><span class="e-disp fx-ticket-name">Your<br>' + (rent ? 'gear' : 'event') + '</span></div>' +
        '<img src="/assets/img/' + (rent ? 'stage-truss' : 'party-co2') + '.webp" alt="" loading="lazy">' +
        '<div class="fx-ticket-info"><span>Evo Live Pro</span><a href="mailto:info@evolivepro.com">info@evolivepro.com</a><span>North Arlington, NJ</span></div></div>' +
        '<div class="fx-ticket-body"><div class="fx-embed-crop"></div></div>';
      var f = document.createElement('iframe');
      f.className = 'fx-embed-frame'; f.scrolling = 'no'; f.src = url; f.loading = 'lazy'; f.title = rent ? 'Rental request form' : 'Event inquiry form';
      t.querySelector('.fx-embed-crop').appendChild(f);
      slot.appendChild(t);
    });
  }
  // The visitor already started on the site's own form: leave it in place.
  function fallbackInUse(k) {
    var fb = document.querySelector('[data-stagera-fallback="' + k + '"]');
    return !!fb && (fb.contains(document.activeElement) ||
      [].some.call(fb.querySelectorAll('input,textarea'), function (el) { return !!el.value; }));
  }
  var PROBE = 200;
  // Stagera posts its height once the form has rendered, and again when it changes. The embed stays
  // collapsed until then, so if Stagera is down or blocked the site's own form is still there.
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'stagera-form-height' || !(d.height > 0)) return;
    [].forEach.call(document.querySelectorAll('[data-stagera-slot] iframe'), function (f) {
      if (f.contentWindow !== e.source || new URL(f.src).origin !== e.origin) return;
      var slot = f.closest('[data-stagera-slot]'), k = slot.getAttribute('data-stagera-slot');
      if (!html.classList.contains('fx-stagera-' + k)) {
        if (fallbackInUse(k)) return;
        html.classList.add('fx-stagera-' + k);
      }
      var h = Math.min(Math.ceil(d.height), 6000), box = f.parentNode, was = f.__was || f.offsetHeight;
      // Stagera never reports less than the frame's own height, so a screen that got shorter (the
      // "thank you" after sending) looks unchanged. The frame is kept 8px short of its content, so a
      // height that fits inside it means the content shrank: shrink the frame for a moment to get the
      // real height. Browsers pause frames that are off screen, and the visitor is down by the Submit
      // button, so also move it to where they are looking. The 1px narrower width makes Stagera
      // report again.
      if (f.__was && h === was) return; // sent before the frame shrank
      if (!f.__was && f.__sized && h <= was && was > PROBE && (f.__missed || 0) < 3) {
        f.__was = was;
        box.style.minHeight = box.offsetHeight + 'px';
        f.style.width = f.offsetWidth - 1 + 'px';
        f.style.height = PROBE + 'px';
        f.style.transform = 'translateY(' + Math.max(0, Math.min(was - PROBE,
          (innerHeight - PROBE) / 2 - box.getBoundingClientRect().top)) + 'px)';
        f.__timer = setTimeout(function () { f.__missed = (f.__missed || 0) + 1; size(was + 8); }, 1000);
        return;
      }
      if (f.__was) f.__missed = 0;
      size(h);
      if (was > 700 && h <= 700) {
        slot.scrollIntoView({ block: 'center' });
        // Read from the form shrinking to its thank-you screen; Stagera doesn't tell us it was sent.
        if (window.evoTrack) window.evoTrack('stagera_form_sent', 'stagera-' + k);
      }
      function size(h) {
        clearTimeout(f.__timer);
        f.__was = 0; f.__sized = true;
        f.style.height = h - 8 + 'px';
        f.style.width = f.style.transform = box.style.minHeight = '';
        // The full form has a tall empty footer to trim. The short "thank you" screen doesn't, so
        // show all of it, and bring it into view: the visitor was at the bottom of a much taller form.
        box.classList.toggle('is-form', h > 700);
      }
      if (ST) ST.refresh();
    });
  });
  fillStagera();

  /* --------------------------------------------------- 3D stage builder */
  // The builder is its own full page at /stage-builder/; /rentals#stage-builder shows a preview that links to it.

  /* ------------------------------------------------------------- rentals */
  // /rentals#cat-lighting opens the catalog on that category (used by the mega menu).
  function rentalsHash() {
    var m = /^#cat-([a-z]+)$/.exec(location.hash);
    if (!m) return;
    var btn = document.querySelector('[data-cat="' + m[1] + '"]');
    if (btn) btn.click();
    var cat = document.getElementById('catalog');
    if (cat) setTimeout(function () { scrollToEl(cat); }, 60);
  }

  /* --------------------------------------------------------- no GSAP path */
  if (!gsap || !ST) { document.addEventListener('evo:paint', function () { decorateNav(); fillStagera(); }); rentalsHash(); addEventListener('hashchange', rentalsHash); return; }

  gsap.registerPlugin(ST);
  if (Split) gsap.registerPlugin(Split);
  html.classList.add('fx');

  /* --------------------------------------------------------- smooth scroll */
  var lenis = null;
  function scrollToEl(el) {
    var off = -Math.min(hdrH, 80);
    if (lenis) lenis.scrollTo(el, { offset: off, duration: 1.2 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + off, behavior: reduce ? 'auto' : 'smooth' });
  }
  if (window.Lenis && !reduce) {
    lenis = new window.Lenis({ lerp: 0.11, smoothWheel: true, anchors: false, allowNestedScroll: true, prevent: function (n) { return n.closest && (n.closest('#e-menu') || n.closest('.e-slides') || n.closest('[data-lenis-prevent]') || n.closest('[role="dialog"]')); } });
    html.style.scrollBehavior = 'auto';
    window.EvoLenis = lenis;
    lenis.on('scroll', ST.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    // Pause smooth scrolling while something locks the page (menu, search, lightbox, help modal).
    var lockCheck = function () {
      var locked = getComputedStyle(document.body).overflow === 'hidden' || getComputedStyle(html).overflow === 'hidden' || !!document.querySelector('.e-menu:popover-open');
      if (locked && !lenis.isStopped) lenis.stop(); else if (!locked && lenis.isStopped) lenis.start();
    };
    new MutationObserver(lockCheck).observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
    new MutationObserver(lockCheck).observe(html, { attributes: true, attributeFilter: ['style'] });
    document.addEventListener('toggle', function () { setTimeout(lockCheck, 0); }, true);
    // In-page anchors glide; the header offset keeps titles visible.
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="#"]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      var u = new URL(a.href, location.href);
      if (u.pathname !== location.pathname || !u.hash || u.hash === '#') return;
      var el = null; try { el = document.querySelector(u.hash); } catch (_) {}
      if (!el) return;
      e.preventDefault();
      if (/^#cat-/.test(u.hash)) { history.pushState(null, '', u.hash); rentalsHash(); return; }
      history.pushState(null, '', u.hash);
      scrollToEl(el);
    });
  }

  /* ------------------------------------------------------------- reveals */
  var seen = typeof WeakSet === 'function' ? new WeakSet() : { has: function (e) { return e.__fxSeen; }, add: function (e) { e.__fxSeen = 1; } };
  function own(el) { el.__fxStyle = true; return el; }
  function once(el) { if (seen.has(el)) return false; seen.add(el); return true; }
  function inHero(el) { return !!(el.closest && el.closest('#hero')); }

  function splitHeading(h) {
    if (!Split || window.EVO_EDIT || !once(h)) return; // the website editor needs headings in one piece
    if (h.querySelector('video,img,.e-line,input') || h.getAttribute('aria-hidden') === 'true') return;
    var text = (h.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    var s = new Split(h, { type: 'lines', linesClass: 'fx-line', aria: 'auto' });
    var lines = s.lines.map(function (l) { return own(l); });
    h.__fxLock = text;
    h.__fxRevert = function () { try { s.revert(); } catch (e) {} };
    if (reduce) return;
    // Clip-path instead of an overflow mask, so glowing words keep their glow.
    gsap.fromTo(lines, { yPercent: 70, opacity: 0, clipPath: 'inset(0% 0% 100% 0%)' },
      { yPercent: 0, opacity: 1, clipPath: 'inset(-60% -12% -60% -12%)', duration: 1.2, ease: 'expo.out', stagger: 0.1,
        scrollTrigger: { trigger: h, start: 'top 88%', once: true },
        onComplete: function () { gsap.set(lines, { clearProps: 'clipPath' }); } });
  }

  function fillText(p) {
    if (!Split || window.EVO_EDIT || !once(p)) return;
    var text = (p.textContent || '').replace(/\s+/g, ' ').trim();
    var s = new Split(p, { type: 'words', wordsClass: 'fx-word', aria: 'none' }); // words stay readable to screen readers
    p.__fxLock = text;
    p.__fxRevert = function () { try { s.revert(); } catch (e) {} };
    var words = s.words.map(own);
    if (reduce) return;
    var bright = getComputedStyle(p).getPropertyValue('--fx-fill-to') || '#F4F2EC';
    gsap.fromTo(words, { color: '#3A3A38' }, { color: bright.trim() || '#F4F2EC', ease: 'none', stagger: 0.08,
      scrollTrigger: { trigger: p, start: 'top 85%', end: 'bottom 45%', scrub: 0.6 } });
  }

  function fadeUp(els) {
    els = els.filter(once).map(own);
    if (!els.length || reduce) return;
    gsap.set(els, { y: 48, opacity: 0 });
    ST.batch(els, { start: 'top 90%', once: true, onEnter: function (b) { gsap.to(b, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true }); } });
  }

  function mediaReveal(fig) {
    if (!once(fig)) return;
    var img = fig.querySelector('img,video');
    if (!img || reduce) return;
    own(fig); own(img);
    gsap.fromTo(fig, { clipPath: 'inset(12% 6% 12% 6% round 20px)' }, { clipPath: 'inset(0% 0% 0% 0% round 20px)', duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: fig, start: 'top 88%', once: true } });
    gsap.fromTo(img, { scale: 1.18, yPercent: -4 }, { scale: 1.02, yPercent: 4, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
  }

  function staggerKids(wrap, sel) {
    if (!once(wrap)) return;
    var kids = [].slice.call(wrap.querySelectorAll(sel)).map(own);
    if (!kids.length || reduce) return;
    gsap.from(kids, { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.07, scrollTrigger: { trigger: wrap, start: 'top 85%', once: true } });
  }

  function magnetic(el) {
    if (!fine || reduce || !once(el)) return;
    own(el);
    var xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' }), yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * 0.25); yTo((e.clientY - r.top - r.height / 2) * 0.35); });
    el.addEventListener('pointerleave', function () { xTo(0); yTo(0); });
  }

  function marquee(tk) {
    if (!once(tk)) return;
    own(tk);
    if (reduce) return;
    var tween = gsap.to(tk, { xPercent: -50, duration: 60, ease: 'none', repeat: -1 });
    var wrap = tk.parentNode;
    wrap.addEventListener('mouseenter', function () { gsap.to(tween, { timeScale: 0.2, duration: 0.6 }); });
    wrap.addEventListener('mouseleave', function () { gsap.to(tween, { timeScale: 1, duration: 0.6 }); });
    ST.create({ trigger: wrap, start: 'top bottom', end: 'bottom top', onUpdate: function (self) {
      var v = self.getVelocity() / 300;
      gsap.to(tween, { timeScale: (self.direction < 0 ? -1 : 1) * Math.min(6, 1 + Math.abs(v)), duration: 0.2, overwrite: true });
      gsap.to(tween, { timeScale: self.direction < 0 ? -1 : 1, duration: 1.2, delay: 0.2, overwrite: false });
    } });
  }

  function tones() {
    var map = PAGE_TONES[page] || {}, i = 0;
    var secs = [].slice.call(document.querySelectorAll('#dc-root section, #dc-root footer'));
    secs.forEach(function (sec) {
      if (!once(sec)) return;
      var name = sec.getAttribute('data-fx-tone') || map[sec.id] || (sec.tagName === 'FOOTER' ? 'mono' : CYCLE[i++ % CYCLE.length]);
      ST.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: function (s) { if (s.isActive) setTone(name); } });
    });
  }

  // Wireframes that draw themselves as they scroll in, with light beams sweeping once they're up.
  function draw(svg) {
    if (!once(svg) || reduce) return;
    var strokes = [].slice.call(svg.querySelectorAll('line, polygon:not(.fx-beam), rect, circle'));
    strokes.forEach(function (el) {
      var len = 0; try { len = el.getTotalLength(); } catch (e) { len = 400; }
      el.style.strokeDasharray = len; el.style.strokeDashoffset = len;
    });
    var beams = [].slice.call(svg.querySelectorAll('.fx-beam'));
    gsap.set(beams, { opacity: 0 });
    var tl = gsap.timeline({ scrollTrigger: { trigger: svg, start: 'top 80%', once: true } });
    tl.to(strokes, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', stagger: { amount: 1.4, from: 'end' } })
      .to(beams, { opacity: 1, duration: 0.8, stagger: 0.1 }, '-=0.4')
      .add(function () {
        beams.forEach(function (b, i) {
          gsap.fromTo(b, { rotate: (i % 2 ? 1 : -1) * 16 }, { rotate: (i % 2 ? -1 : 1) * 16, duration: 2.6 + i * 0.3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
        });
      });
  }

  /* ---------------------------------------------------------------- hero */
  var heroMode = null;
  function hero() {
    var h = document.querySelector('#hero.e-hero');
    if (!h) return;
    var mode = h.getAttribute('data-mode');
    if (once(h)) {
      heroMode = mode;
      var slide = h.querySelector('.e-slide-' + (mode || 'host'));
      var media = [].slice.call(h.querySelectorAll('.e-slide-media')).map(own);
      var body = [].slice.call(h.querySelectorAll('.e-slide-body')).map(own);
      var bgword = h.querySelector('.fx-hero-word');
      if (bgword) own(bgword);
      if (!reduce) {
        // With the logo intro playing, start as its panels lift (about 1.5s after first paint).
        var introOn = document.documentElement.classList.contains('fx-intro');
        var tl = gsap.timeline({ delay: introOn ? Math.max(0.2, 1.5 - performance.now() / 1000) : 0.6 });
        tl.from(media, { scale: 1.25, duration: 2.4, ease: 'expo.out' }, 0);
        if (bgword) tl.from(bgword, { yPercent: 40, opacity: 0, duration: 1.8, ease: 'expo.out' }, 0.2);
        if (slide) tl.add(heroText(slide), 0.35);
        var sw = h.querySelector('.e-switch'); if (sw) { own(sw); tl.from(sw, { y: 30, opacity: 0, duration: 1, ease: 'expo.out' }, 0.9); }
        var cue = h.querySelector('.fx-cue'); if (cue) { own(cue); tl.from(cue, { opacity: 0, duration: 1 }, 1.4); }
        // Scroll away: the photos drift and the copy lifts out.
        gsap.to(media, { yPercent: 12, scale: 1.08, ease: 'none', scrollTrigger: { trigger: h, start: 'top top', end: 'bottom top', scrub: true } });
        // Hold the copy fully opaque until the hero is half scrolled away, so it never reads washed out.
        gsap.to(body, { yPercent: -18, opacity: 0, ease: 'none', scrollTrigger: { trigger: h, start: 'center top', end: 'bottom top', scrub: true } });
        if (bgword) gsap.to(bgword, { xPercent: -12, ease: 'none', scrollTrigger: { trigger: h, start: 'top top', end: 'bottom top', scrub: true } });
      }
    } else if (mode !== heroMode) {
      heroMode = mode;
      var s2 = h.querySelector('.e-slide-' + mode);
      if (s2 && !reduce) heroText(s2);
      setTone(mode === 'build' ? 'ember' : 'aurora');
    }
  }
  function heroText(slide) {
    var parts = [].slice.call(slide.querySelectorAll('.e-slide-eyebrow, .e-slide-title, .e-slide-copy, .e-slide-ctas > *')).map(own);
    return gsap.fromTo(parts, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true });
  }

  /* --------------------------------------------------------------- scan */
  function scan() {
    hero();
    [].forEach.call(document.querySelectorAll('#dc-root h2.e-disp, #dc-root h1.e-disp'), function (h) { if (!inHero(h) && !h.closest('.e-tk-wrap')) splitHeading(h); });
    [].forEach.call(document.querySelectorAll('#dc-root [data-fx="fill"]'), fillText);
    fadeUp([].slice.call(document.querySelectorAll('#dc-root .rv, #dc-root [data-fx="up"]')).filter(function (el) { return !el.matches('h2.e-disp') && !inHero(el); }));
    [].forEach.call(document.querySelectorAll('#dc-root [data-fx="media"]'), mediaReveal);
    [].forEach.call(document.querySelectorAll('#dc-root [data-fx="stagger"]'), function (w) { staggerKids(w, w.getAttribute('data-fx-items') || ':scope > *'); });
    [].forEach.call(document.querySelectorAll('#dc-root .e-btn, #dc-root .e-slide-cta, #dc-root [data-fx="magnet"]'), function (b) { if (!b.closest('header')) magnetic(b); });
    [].forEach.call(document.querySelectorAll('#dc-root .e-tk'), marquee);
    [].forEach.call(document.querySelectorAll('#dc-root svg[data-fx="draw"]'), draw);
    tones();
    decorateNav();
    fillStagera();
  }

  var refreshT = 0;
  document.addEventListener('evo:paint', function () {
    scan();
    clearTimeout(refreshT);
    refreshT = setTimeout(function () { ST.refresh(); }, 250);
  });
  function start() {
    scan();
    rentalsHash();
    addEventListener('hashchange', rentalsHash);
    addEventListener('load', function () { ST.refresh(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ST.refresh(); });
  }
  start();

  mq.addEventListener && mq.addEventListener('change', function () { location.reload(); });
})();
