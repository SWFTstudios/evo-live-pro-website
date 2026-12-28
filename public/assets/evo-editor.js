/* Website editor. Loaded by the Worker (src/editor.mjs) only for a signed-in editor on a page opened with ?edit=1.
   Click words or a photo to change them. Changes show on the page straight away, stay in this browser as a
   draft, and go live only with Publish. evo-dc.js applyEdits() puts them on the page. */
(function () {
  'use strict';
  var ED = window.EVO_EDIT;
  if (!ED || !ED.repaint) return;
  var html = document.documentElement, STORE = 'evo-drafts';
  var live = window.EVO_EDITS || {};
  var drafts = {}; // key -> { kind, original, value }  value null = back to the original
  try { drafts = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) {}

  /* ---------------------------------------------------------------- helpers */
  function h(tag, props) {
    var n = document.createElement(tag);
    for (var k in props || {}) {
      if (k === 'text') n.textContent = props[k];
      else if (k === 'on') for (var ev in props.on) n.addEventListener(ev, props.on[ev]);
      else if (k in n && k !== 'list') n[k] = props[k];
      else n.setAttribute(k, props[k]);
    }
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) n.append(arguments[i]);
    return n;
  }
  function btn(label, fn, cls) { return h('button', { type: 'button', text: label, className: cls || '', on: { click: fn } }); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function originalOf(f) { return f.kind === 'image' ? { src: f.original, alt: f.alt || '' } : f.original; }
  function liveOf(key, f) { return key in live ? live[key] : originalOf(f); }
  function nowOf(key, f) { return drafts[key] ? (drafts[key].value === null ? originalOf(f) : drafts[key].value) : liveOf(key, f); }
  function count() { return Object.keys(drafts).length; }

  function api(path, opts) {
    return fetch('/__edit/' + path, Object.assign({ credentials: 'same-origin' }, opts)).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.ok) throw new Error(d.error || 'That didn’t work. Please try again.');
        return d;
      });
    }, function () { throw new Error('No connection. Check your internet and try again.'); });
  }

  function apply() {
    var all = Object.assign({}, live);
    ED.changed = {};
    Object.keys(drafts).forEach(function (k) {
      ED.changed[k] = true;
      if (drafts[k].value === null) delete all[k]; else all[k] = drafts[k].value;
    });
    window.EVO_EDITS = all;
    ED.fields = {};
    ED.repaint();
    if (review) { review.textContent = count() ? 'Publish (' + count() + ')' : 'Publish'; review.disabled = !count(); }
  }
  function set(key, f, value) {
    if (same(value, liveOf(key, f))) delete drafts[key];
    else drafts[key] = { kind: f.kind, original: f.original, alt: f.alt, value: same(value, originalOf(f)) ? null : value };
    try { localStorage.setItem(STORE, JSON.stringify(drafts)); } catch (e) {}
    apply();
  }

  var noteTimer;
  function note(text, stay) {
    var old = document.querySelector('.edx-note'); if (old) old.remove();
    document.body.append(h('div', { className: 'edx edx-note', role: 'status', text: text }));
    clearTimeout(noteTimer);
    if (!stay) noteTimer = setTimeout(function () { var n = document.querySelector('.edx-note'); if (n) n.remove(); }, 5000);
  }

  /* ---------------------------------------------------------------- toolbar */
  var editing = true, review, modeEdit, modeBrowse;
  function mode(on) {
    editing = on;
    html.classList.toggle('edx-on', on);
    modeEdit.setAttribute('aria-pressed', String(on));
    modeBrowse.setAttribute('aria-pressed', String(!on));
    if (!on) closeCard();
  }
  modeEdit = btn('Edit', function () { mode(true); });
  modeBrowse = btn('Browse', function () { mode(false); note('Browse mode: buttons and links work as usual. Switch back to Edit to make changes.'); });
  review = btn('Publish', function () { openPanel('review'); }, 'edx-main');
  document.body.append(h('div', { className: 'edx edx-bar', role: 'toolbar', 'aria-label': 'Website editor' },
    h('div', { className: 'edx-modes', role: 'group', 'aria-label': 'Mode' }, modeEdit, modeBrowse),
    btn('Photos', function () { openPanel('photos'); }),
    btn('History', function () { openPanel('history'); }),
    h('a', { className: 'edx-btn edx-wide', href: ED.dashboard, text: 'Dashboard' }),
    review));

  /* ------------------------------------------------------------ edit card */
  var card = null, back = null, onKey = null;
  function closeCard() {
    if (card) card.remove();
    card = null;
    [].forEach.call(document.querySelectorAll('.edx-sel'), function (n) { n.classList.remove('edx-sel'); });
    if (back && back.isConnected) back.focus({ preventScroll: true });
    back = null; onKey = null;
  }
  function openCard(title, rect, parts) {
    closeCard();
    back = document.activeElement;
    card = h('div', { className: 'edx edx-card', role: 'dialog', 'aria-label': title }, h('h2', { text: title }));
    parts.forEach(function (p) { if (p) card.append(p); });
    document.body.append(card);
    var w = card.offsetWidth, ht = card.offsetHeight, vw = html.clientWidth, vh = window.innerHeight;
    var top = rect.bottom + 14;
    if (top + ht > vh - 90) top = rect.top - ht - 14;
    if (top < 12) top = Math.max(12, vh - ht - 90);
    card.style.top = top + 'px';
    card.style.left = Math.min(Math.max(12, rect.left), vw - w - 12) + 'px';
  }
  function select(sel) { [].forEach.call(document.querySelectorAll(sel), function (n) { n.classList.add('edx-sel'); }); }

  function editText(node) {
    var key = node.getAttribute('data-ed'), f = ED.fields[key];
    if (!f) return;
    var start = nowOf(key, f), link = node.closest('a'), press = node.closest('button,[role="tab"]');
    var box = h('textarea', { value: start, maxLength: 2000, 'aria-label': 'Words' });
    var hint = h('p', { className: 'edx-soft' });
    var reset = btn('Reset to Original', function () { box.value = f.original; type(); box.focus(); }, 'edx-text');
    function type() {
      var v = box.value.replace(/\s+/g, ' ').trim();
      if (v) set(key, f, v);
      hint.textContent = !v ? 'This can’t be empty. Type something, or reset it.'
        : v.length > 30 && v.length > f.original.length * 1.4 ? 'This is a lot longer than the original. Check that it still fits, on a phone too.'
        : link && /@|\d{3}.*\d{4}/.test(f.original) ? 'This changes the words only. The link still goes to the old address, so ask SWFT to change that too.' : '';
      hint.hidden = !hint.textContent;
      reset.hidden = v === f.original;
      select('[data-ed="' + key + '"]');
    }
    box.addEventListener('input', type);
    function cancel() { set(key, f, start); closeCard(); }
    openCard('Edit Text', node.getBoundingClientRect(), [box, hint,
      h('div', { className: 'edx-row' }, btn('Done', closeCard, 'edx-main'), btn('Cancel', cancel), reset),
      press ? btn('Press This Button Instead', function () { closeCard(); passThrough = true; press.click(); passThrough = false; }, 'edx-text') : null]);
    onKey = function (e) {
      if (e.key === 'Escape') cancel();
      else if (e.key === 'Enter' && !e.shiftKey && e.target === box) { e.preventDefault(); closeCard(); }
    };
    type();
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
  }

  // Phone photos are huge: shrink to 2400px and re-encode before sending. This also drops the photo's location data.
  function shrink(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error('That file couldn’t be read as a photo. Try a JPG or PNG.')); };
      im.onload = function () {
        var s = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight));
        var c = h('canvas', { width: Math.max(1, Math.round(im.naturalWidth * s)), height: Math.max(1, Math.round(im.naturalHeight * s)) });
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          if (b && b.type === 'image/webp') return ok(b);
          c.toBlob(function (b2) { b2 ? ok(b2) : no(new Error('That photo couldn’t be prepared. Try another one.')); }, file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.87);
        }, 'image/webp', 0.85);
      };
      im.src = url;
    });
  }

  function send(blob, name) { return api('upload', { method: 'POST', body: blob, headers: { 'content-type': blob.type, 'x-photo-name': encodeURIComponent(name) } }); }

  function editPhoto(nodes, pick, put) {
    var node = nodes[pick || 0], key = node.getAttribute('data-ed-img'), f = ED.fields[key];
    if (!f) return;
    var rect = node.getBoundingClientRect(), start = nowOf(key, f);
    // Cancel goes back to how this spot was when it was first clicked, also after a visit to the library.
    if (put && put.from) start = put.from;
    function cancel() { set(key, f, start); closeCard(); }
    var shot = h('img', { className: 'edx-photo', src: start.src, alt: '' });
    var err = h('p', { className: 'edx-err', role: 'alert', hidden: true });
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    var choose = btn('Upload New', function () { file.click(); });
    var lib = btn('Photo Library', function () {
      openPanel('photos', { now: nowOf(key, f).src, title: 'Choose a Photo', pick: function (p) { closePanel(); editPhoto(nodes, pick, Object.assign({}, p, { from: start })); } });
    }, 'edx-main');
    var reset = btn('Reset to Original', function () { change(originalOf(f)); }, 'edx-text');
    var alt = f.alt ? h('input', { type: 'text', value: start.alt || '', maxLength: 300 }) : null;
    function change(v) {
      set(key, f, v);
      shot.src = v.src;
      if (alt) alt.value = v.alt || '';
      reset.hidden = same(v, originalOf(f));
      select('[data-ed-img="' + key + '"]');
    }
    // A photo from the library brings its own description. The spot's first photo brings back everything it had.
    function use(p) { change(p.src === f.original ? originalOf(f) : { src: p.src, alt: alt ? (p.at ? alt.value : p.name) : '' }); }
    if (alt) alt.addEventListener('input', function () { set(key, f, { src: nowOf(key, f).src, alt: alt.value }); });
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      err.hidden = true; choose.disabled = true; choose.textContent = 'Uploading…';
      shrink(file.files[0]).then(function (b) { return send(b, file.files[0].name); })
        .then(function (d) { change({ src: d.src, alt: alt ? alt.value : '' }); }, function (e) { err.textContent = e.message; err.hidden = false; })
        .then(function () { choose.disabled = false; choose.textContent = 'Upload New'; file.value = ''; });
    });
    var picks = nodes.length > 1 ? h('div', { className: 'edx-picks', role: 'group', 'aria-label': 'Photos in this spot' }) : null;
    if (picks) nodes.forEach(function (n, i) {
      var b = btn('', function () { editPhoto(nodes, i); });
      b.setAttribute('aria-pressed', String(n === node)); b.setAttribute('aria-label', 'Photo ' + (i + 1));
      b.append(h('img', { src: n.getAttribute('src'), alt: '' }));
      picks.append(b);
    });
    openCard('Change Photo', rect, [picks ? h('p', { className: 'edx-soft', text: 'These ' + nodes.length + ' photos take turns in this spot. Pick the one to change.' }) : null, picks, shot, err, h('div', { className: 'edx-row edx-two' }, lib, choose),
      alt ? h('label', {}, 'What’s in the Photo', alt, h('span', { className: 'edx-soft', style: 'font-weight:400', text: 'Read aloud to visitors who can’t see it, and used by Google.' })) : null,
      h('div', { className: 'edx-row' }, btn('Done', closeCard), btn('Cancel', cancel), reset), file]);
    onKey = function (e) { if (e.key === 'Escape') cancel(); };
    if (put) use(put);
    reset.hidden = same(nowOf(key, f), originalOf(f));
    select('[data-ed-img="' + key + '"]');
    lib.focus({ preventScroll: true });
  }

  /* --------------------------------------------------------- review, history */
  var panel = null;
  function closePanel() { if (panel) panel.remove(); panel = null; if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; }
  function words(s) { return s.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) || []; }
  function diff(a, b) {
    var x = words(a), y = words(b), t = [], i, j, p = h('p', { className: 'edx-diff' });
    for (i = x.length; i >= 0; i--) { t[i] = []; for (j = y.length; j >= 0; j--) t[i][j] = i === x.length || j === y.length ? 0 : x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]); }
    function add(tag, s) { var l = p.lastChild; if (l && l.nodeName.toLowerCase() === tag) l.textContent += s; else p.append(h(tag, { text: s })); }
    for (i = 0, j = 0; i < x.length || j < y.length;) {
      if (i < x.length && j < y.length && x[i] === y[j]) { add('span', x[i]); i++; j++; }
      else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) add('del', x[i++]);
      else add('ins', y[j++]);
    }
    return p;
  }
  function beforeAfter(kind, a, b) {
    if (kind === 'text') return diff(a, b);
    var box = h('div', {}, h('div', { className: 'edx-shots' },
      h('figure', {}, h('img', { src: a.src, alt: 'Before' }), h('figcaption', { text: 'Before' })),
      h('figure', {}, h('img', { src: b.src, alt: 'After' }), h('figcaption', { text: 'After' }))));
    if ((a.alt || '') !== (b.alt || '')) box.append(diff(a.alt || '', b.alt || ''));
    return box;
  }
  var TITLES = { review: 'Review Your Changes', history: 'History', photos: 'Your Photos' };
  function openPanel(which, opts) {
    closeCard(); closePanel();
    back = document.activeElement;
    var list = h('ul', { className: 'edx-list' }), foot = h('footer', { hidden: true });
    var x = btn('Close', closePanel);
    panel = h('section', { className: 'edx edx-panel', role: 'dialog', 'aria-label': opts && opts.title || TITLES[which] },
      h('header', {}, h('h2', { text: opts && opts.title || TITLES[which] }), x), list, foot);
    document.body.append(panel);
    onKey = null; x.focus();
    if (which === 'review') reviewList(list, foot);
    else if (which === 'photos') photoLibrary(list, foot, opts || {});
    else {
      historyList(list);
      foot.hidden = false;
      foot.append(h('a', { className: 'edx-btn', href: ED.dashboard, text: 'Back to Your Dashboard' }));
    }
  }
  function reviewList(list, foot) {
    var err = h('p', { className: 'edx-err', role: 'alert', hidden: true });
    var go = btn('Publish to Website', function () {
      var sent = Object.assign({}, drafts);
      go.disabled = true; go.textContent = 'Publishing…'; err.hidden = true;
      api('publish', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ changes: Object.keys(sent).map(function (k) { return { key: k, kind: sent[k].kind, original: sent[k].original, value: sent[k].value }; }) }) })
        .then(function (d) {
          live = d.edits; drafts = {};
          try { localStorage.removeItem(STORE); } catch (e) {}
          apply(); closePanel(); note('Published. Your changes are live.');
        }, function (e) { err.textContent = e.message; err.hidden = false; go.disabled = false; go.textContent = 'Publish to Website'; });
    }, 'edx-main');
    function draw() {
      list.replaceChildren();
      Object.keys(drafts).forEach(function (k) {
        var d = drafts[k];
        list.append(h('li', {}, beforeAfter(d.kind, liveOf(k, d), nowOf(k, d)),
          h('div', {}, btn('Undo This Change', function () { set(k, d, liveOf(k, d)); draw(); }, 'edx-text'))));
      });
      if (!count()) list.append(h('li', { className: 'edx-soft', text: 'No changes yet. Close this and click any words or photo.' }));
      foot.hidden = !count();
    }
    foot.append(err, h('p', { className: 'edx-soft', text: 'Visitors see these as soon as you publish. You can put anything back from History.' }), go);
    draw();
  }
  /* Every photo: uploads first, then the ones that came with the site. Opened from a photo on the page it puts
     the pick there. Opened from the toolbar, the pick waits for a click on the page. */
  var placing = null;
  function photoLibrary(list, foot, opts) {
    list.classList.add('edx-lib');
    var err = h('p', { className: 'edx-err', role: 'alert', hidden: true });
    var find = h('input', { type: 'text', placeholder: 'Search photos', 'aria-label': 'Search photos' });
    var file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    var up = btn('Upload Photos', function () { file.click(); });
    var all = [];
    list.before(h('div', { className: 'edx-find' }, find));
    foot.hidden = false;
    foot.append(err, up, file);
    function pick(p) {
      if (opts.pick) return opts.pick(p);
      placing = p; closePanel();
      note('Now click the photo on the page you want to replace.', true);
    }
    function draw() {
      var q = find.value.trim().toLowerCase(), group, grid, shown = 0;
      var using = [].map.call(document.querySelectorAll('[data-ed-img]'), function (n) { return n.getAttribute('src'); });
      list.replaceChildren();
      all.forEach(function (p) {
        if (q && (p.name + ' ' + p.group).toLowerCase().indexOf(q) < 0) return;
        shown++;
        if (p.group !== group) { group = p.group; grid = h('div', { className: 'edx-grid' }); list.append(h('li', {}, h('h3', { text: group }), grid)); }
        var tag = p.src === opts.now ? 'In This Spot' : using.indexOf(p.src) >= 0 ? 'On This Page' : '';
        var b = btn('', function () { pick(p); });
        b.title = p.name;
        b.append(h('img', { src: p.src, alt: '', loading: 'lazy' }), h('span', { className: 'edx-name', text: p.name }));
        if (tag) b.append(h('span', { className: 'edx-tag', text: tag }));
        if (p.src === opts.now) b.setAttribute('aria-current', 'true');
        grid.append(b);
      });
      if (!shown) list.append(h('li', { className: 'edx-soft', text: 'No photos match that.' }));
    }
    function load() {
      return api('photos').then(function (d) { all = d.photos; draw(); }, function (e) { list.replaceChildren(h('li', { className: 'edx-err', text: e.message })); });
    }
    find.addEventListener('input', draw);
    file.addEventListener('change', function () {
      var files = [].slice.call(file.files);
      if (!files.length) return;
      err.hidden = true; up.disabled = true;
      files.reduce(function (p, one, i) {
        return p.then(function () {
          up.textContent = files.length > 1 ? 'Uploading ' + (i + 1) + ' of ' + files.length + '…' : 'Uploading…';
          return shrink(one).then(function (b) { return send(b, one.name); });
        });
      }, Promise.resolve()).catch(function (e) { err.textContent = e.message; err.hidden = false; }).then(function () {
        up.disabled = false; up.textContent = 'Upload Photos'; file.value = ''; find.value = '';
        list.scrollTop = 0;
        return load();
      });
    });
    list.append(h('li', { className: 'edx-soft', text: 'Loading…' }));
    load();
  }
  function historyList(list) {
    list.append(h('li', { className: 'edx-soft', text: 'Loading…' }));
    api('history').then(function (d) {
      list.replaceChildren();
      if (!d.items.length) list.append(h('li', { className: 'edx-soft', text: 'Nothing has been published yet.' }));
      d.items.forEach(function (r) {
        var f = ED.fields[r.key] || { kind: r.kind, original: r.original, alt: '' };
        var val = function (v) { return v == null ? originalOf(f) : r.kind === 'image' ? JSON.parse(v) : v; };
        var li = h('li', {}, h('p', { className: 'edx-soft', text: new Date(r.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' · ' + r.by }), beforeAfter(r.kind, val(r.before), val(r.value)));
        if (!ED.fields[r.key]) li.append(h('p', { className: 'edx-soft', text: 'This spot is no longer on the page.' }));
        else if (!same(nowOf(r.key, f), val(r.before))) li.append(h('div', {}, btn('Put the Old Version Back', function () { set(r.key, f, val(r.before)); openPanel('review'); }, 'edx-text')));
        list.append(li);
      });
    }, function (e) { list.replaceChildren(h('li', { className: 'edx-err', text: e.message })); });
  }

  /* ----------------------------------------------------------------- clicks */
  var passThrough = false;
  function inEditor(t) { return !!(t.closest && t.closest('.edx')); }
  window.addEventListener('click', function (e) {
    if (!editing || passThrough || inEditor(e.target)) return;
    if (!e.target.closest('#dc-root')) return; // pop-ups the page itself opened keep working
    e.preventDefault(); e.stopImmediatePropagation();
    if (panel) closePanel();
    var at = document.elementsFromPoint(e.clientX, e.clientY), t = null, photos = [], seen = {};
    t = e.target.closest('evo-t');
    var hit = at.filter(function (n) { return n.matches('[data-ed-img]'); })[0];
    // Beside the words of a button or heading still means the words, unless it is a card and the click landed on its photo.
    if (!t) { var host = e.target.closest('a,button,h1,h2,h3,p,li'), inside = host ? host.querySelectorAll('evo-t') : []; if (inside.length === 1 && !(hit && host.contains(hit))) t = inside[0]; }
    if (t && !placing) return editText(t);
    if (hit) {
      var old = document.querySelector('.edx-note'); if (old) old.remove();
      // Slideshows stack several photos in one spot, most of them see-through: offer them all, the visible one first picked.
      var box = hit.getBoundingClientRect(), pick = 0, most = -1;
      [].forEach.call(hit.parentNode.querySelectorAll(':scope > [data-ed-img]'), function (n) {
        var r = n.getBoundingClientRect(), k = n.getAttribute('data-ed-img');
        if (seen[k] || Math.abs(r.left - box.left) > box.width / 4 || Math.abs(r.top - box.top) > box.height / 4) return;
        seen[k] = 1;
        var o = getComputedStyle(n).visibility === 'hidden' ? 0 : +getComputedStyle(n).opacity;
        if (o > most) { most = o; pick = photos.length; }
        photos.push(n);
      });
      var put = placing; placing = null;
      return editPhoto(photos, pick, put);
    }
    closeCard();
    if (placing) { placing = null; note('That isn’t a photo you can change. Open Photos to pick again.'); }
  }, true);
  window.addEventListener('submit', function (e) { if (editing && !inEditor(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  window.addEventListener('keydown', function (e) {
    if (inEditor(e.target)) e.stopPropagation();
    if (onKey) onKey(e);
    else if (e.key === 'Escape' && panel) closePanel();
  }, true);

  mode(true);
  apply();
  note(count() ? 'Welcome back. You have ' + count() + ' unpublished change' + (count() === 1 ? '' : 's') + '.' : 'Click any words or photo to change them.');
})();
