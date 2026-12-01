/* Evo Live Pro v3 mockups: motion and interaction layer.
   GSAP + ScrollTrigger for reveals, pins and theme changes; Lenis for smooth scrolling.
   Everything degrades to static, fully visible content without JS or with reduced motion. */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var body = document.body;
  if (reduce || !hasGsap) document.documentElement.classList.add('no-motion');
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  /* ---------- Smooth scroll ---------- */
  var lenis = null;
  if (!reduce && window.Lenis && hasGsap) {
    lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        if (id.length > 1 && document.querySelector(id)) { e.preventDefault(); lenis.scrollTo(id, { offset: -40 }); }
      });
    });
  }

  /* ---------- Header: solid after scroll, hides on the way down ---------- */
  var hdr = document.querySelector('.hdr'), lastY = 0;
  function onScroll() {
    var y = window.scrollY;
    if (hdr) {
      hdr.classList.toggle('scrolled', y > 40);
      hdr.classList.toggle('hidden', y > 400 && y > lastY + 4);
      if (y < lastY - 4) hdr.classList.remove('hidden');
    }
    lastY = y;
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- Menu ---------- */
  var menu = document.querySelector('.menu');
  document.querySelectorAll('[data-menu]').forEach(function (b) {
    b.addEventListener('click', function () {
      var open = !menu.classList.contains('open');
      menu.classList.toggle('open', open);
      document.querySelectorAll('[data-menu="open"]').forEach(function (x) { x.setAttribute('aria-expanded', open); });
      if (lenis) open ? lenis.stop() : lenis.start();
      if (open) menu.querySelector('.close').focus();
    });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu && menu.classList.contains('open')) menu.querySelector('.close').click(); });

  /* ---------- Theme follows the section in view ---------- */
  var themed = [].slice.call(document.querySelectorAll('[data-theme-section]'));
  function setTheme(t) { if (t && body.dataset.theme !== t) body.dataset.theme = t; }
  if (hasGsap) {
    themed.forEach(function (s) {
      ScrollTrigger.create({
        trigger: s, start: 'top 55%', end: 'bottom 55%',
        onEnter: function () { setTheme(s.dataset.themeSection); },
        onEnterBack: function () { setTheme(s.dataset.themeSection); }
      });
    });
  }

  /* ---------- Split words for line reveals ---------- */
  document.querySelectorAll('[data-split]').forEach(function (el) {
    el.classList.add('split');
    var walk = function (node) {
      [].slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement('span'); w.className = 'w';
            var wi = document.createElement('span'); wi.className = 'wi'; wi.textContent = part;
            w.appendChild(wi); frag.appendChild(w);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !n.classList.contains('pic') && n.tagName !== 'BR') { walk(n); }
      });
    };
    walk(el);
  });

  if (hasGsap && !reduce) {
    /* Words rise into place */
    document.querySelectorAll('[data-split]').forEach(function (el) {
      var words = el.querySelectorAll('.wi, .pic');
      var now = el.hasAttribute('data-now');
      gsap.from(words, {
        yPercent: 110, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.045, delay: now ? 0.25 : 0,
        scrollTrigger: now ? null : { trigger: el, start: 'top 85%' }
      });
    });
    /* Fade and rise */
    gsap.utils.toArray('[data-reveal]').forEach(function (el) {
      gsap.from(el, { y: 40, opacity: 0, duration: 1.1, ease: 'expo.out', delay: +(el.dataset.delay || 0), scrollTrigger: { trigger: el, start: 'top 88%' } });
    });
    /* Images unmask from the bottom */
    gsap.utils.toArray('[data-mask]').forEach(function (el) {
      var img = el.querySelector('img,video');
      var tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%' } });
      tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0% round 24px)' }, { clipPath: 'inset(0% 0% 0% 0% round 24px)', duration: 1.4, ease: 'expo.inOut' });
      if (img) tl.from(img, { scale: 1.25, duration: 1.8, ease: 'expo.out' }, 0);
    });
    /* Parallax */
    gsap.utils.toArray('[data-parallax]').forEach(function (el) {
      var amt = +(el.dataset.parallax || 12);
      gsap.fromTo(el, { yPercent: -amt / 2 }, { yPercent: amt / 2, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    /* Horizontal anthology pinned on desktop */
    ScrollTrigger.matchMedia({
      '(min-width: 861px)': function () {
        gsap.utils.toArray('.hs').forEach(function (sec) {
          var track = sec.querySelector('.hs-track');
          var dist = function () { return Math.max(0, track.scrollWidth - window.innerWidth); };
          gsap.to(track, {
            x: function () { return -dist(); }, ease: 'none',
            scrollTrigger: { trigger: sec, start: 'top top', end: function () { return '+=' + dist(); }, scrub: 0.6, pin: true, invalidateOnRefresh: true, anticipatePin: 1 }
          });
        });
      }
    });
    /* Outline words drift */
    gsap.utils.toArray('.outline-word').forEach(function (el) {
      gsap.fromTo(el, { xPercent: 4 }, { xPercent: -8, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  }

  /* ---------- Hero: Host / Build ---------- */
  var hero = document.querySelector('[data-hero]');
  if (hero) {
    var slides = hero.querySelectorAll('.hero-slide'), tabs = hero.querySelectorAll('[data-path]'), cur = 0, auto = null;
    var show = function (i, user) {
      if (user && auto) { clearInterval(auto); auto = null; }
      if (i === cur) return;
      var from = slides[cur], to = slides[i]; cur = i;
      tabs.forEach(function (t, k) { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); t.tabIndex = k === i ? 0 : -1; });
      body.dataset.side = to.dataset.side;
      to.classList.add('on');
      var v = to.querySelector('video'); if (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      if (hasGsap && !reduce) {
        gsap.fromTo(to, { opacity: 0 }, { opacity: 1, duration: 1, ease: 'power2.out' });
        gsap.fromTo(to.querySelector('.hero-media'), { scale: 1.12 }, { scale: 1, duration: 2.2, ease: 'expo.out' });
        gsap.from(to.querySelectorAll('.wi'), { yPercent: 110, duration: 1, ease: 'expo.out', stagger: 0.04, delay: 0.15 });
        gsap.to(from, { opacity: 0, duration: 1, ease: 'power2.out', onComplete: function () { from.classList.remove('on'); } });
      } else { from.classList.remove('on'); }
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { show(i, true); });
      t.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); var n = (i + 1) % tabs.length; show(n, true); tabs[n].focus(); } });
    });
    if (!reduce) auto = setInterval(function () { if (!document.hidden) show((cur + 1) % slides.length); }, 9000);
    var x0 = null;
    hero.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    hero.addEventListener('touchend', function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) show(dx < 0 ? Math.min(cur + 1, slides.length - 1) : Math.max(cur - 1, 0), true); });
    if (hasGsap && !reduce) gsap.to(hero.querySelectorAll('.hero-media'), { yPercent: 8, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
  }

  /* ---------- Hover image for numbered lists ---------- */
  var hov = document.querySelector('.hover-img');
  if (hov && window.matchMedia('(hover: hover)').matches) {
    var hi = hov.querySelector('img'), mx = 0, my = 0, hx = 0, hy = 0;
    document.querySelectorAll('[data-hover-img]').forEach(function (a) {
      a.addEventListener('mouseenter', function () { hi.src = a.dataset.hoverImg; hov.classList.add('on'); });
      a.addEventListener('mouseleave', function () { hov.classList.remove('on'); });
    });
    window.addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; });
    (function loop() { hx += (mx - hx) * 0.14; hy += (my - hy) * 0.14; hov.style.left = hx + 'px'; hov.style.top = hy + 'px'; requestAnimationFrame(loop); })();
  }

  /* ---------- Journeys rows open on tap (hover handles desktop) ---------- */
  document.querySelectorAll('.jrow-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var row = b.closest('.jrow'), open = !row.classList.contains('open');
      document.querySelectorAll('.jrow.open').forEach(function (r) { r.classList.remove('open'); r.querySelector('.jrow-btn').setAttribute('aria-expanded', 'false'); });
      row.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
    });
  });

  /* ---------- Reviews ---------- */
  document.querySelectorAll('[data-reviews]').forEach(function (box) {
    var s = box.querySelectorAll('.rv-slide'), i = 0, count = box.querySelector('[data-count]');
    var go = function (d) { s[i].classList.remove('on'); i = (i + d + s.length) % s.length; s[i].classList.add('on'); if (count) count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(s.length).padStart(2, '0'); };
    box.querySelector('[data-prev]').addEventListener('click', function () { go(-1); });
    box.querySelector('[data-next]').addEventListener('click', function () { go(1); });
  });

  /* ---------- Filters (photos, rentals) ---------- */
  document.querySelectorAll('[data-filter-group]').forEach(function (g) {
    var target = document.querySelector(g.dataset.filterGroup);
    g.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        g.querySelectorAll('.chip').forEach(function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
        var f = c.dataset.filter;
        target.querySelectorAll('[data-cat]').forEach(function (it) { it.classList.toggle('hide', f !== 'all' && it.dataset.cat !== f); it.style.display = (f !== 'all' && it.dataset.cat !== f) ? 'none' : ''; });
        if (hasGsap) ScrollTrigger.refresh();
      });
    });
  });

  /* ---------- Rentals quote (mockup) ---------- */
  var qbar = document.querySelector('.quote-bar');
  if (qbar) {
    var n = 0, label = qbar.querySelector('[data-qcount]');
    document.querySelectorAll('[data-add]').forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', on); b.textContent = on ? 'Added' : 'Add to quote';
        n += on ? 1 : -1; label.textContent = n + (n === 1 ? ' item' : ' items'); qbar.classList.toggle('on', n > 0);
      });
    });
  }

  /* ---------- Photos open in the shared lightbox ---------- */
  document.querySelectorAll('.masonry figure').forEach(function (f) {
    f.addEventListener('click', function () {
      if (!window.EvoGallery) return;
      var img = f.querySelector('img');
      var ev = { slug: 'photo', title: f.dataset.title || '', type: f.dataset.cat || '', gear: img.alt, media: [{ src: img.src, alt: img.alt }] };
      var list = window.EvoGallery.events; var idx = list.findIndex(function (e) { return e.slug === 'photo'; });
      if (idx >= 0) list.splice(idx, 1); list.push(ev); window.EvoGallery.open('photo', f);
    });
  });

  if (hasGsap) window.addEventListener('load', function () { ScrollTrigger.refresh(); });
})();
