/* Evo Live Pro page runtime: renders the design's .dc templates ({{ }}, <sc-if>, <sc-for>)
   and keeps them live with morphdom. Shared by the Node build (pre-render), the Worker (site edits) and the browser. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EvoDC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var EVENTS = { onClick: 'click', onChange: 'change', onSubmit: 'submit', onKeyDown: 'keydown', onFocus: 'focus', onMouseEnter: 'mouseenter', onInput: 'input' };
  var BOOL = { autoPlay: 'autoplay', muted: 'muted', loop: 'loop', playsInline: 'playsinline', checked: 'checked', disabled: 'disabled', selected: 'selected', autoFocus: 'data-autofocus' };

  function look(ctx, e) {
    e = e.trim();
    if (e === 'true') return true;
    if (e === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(e)) return Number(e);
    var v = ctx, ks = e.split('.');
    for (var i = 0; i < ks.length; i++) { if (v == null) return undefined; v = v[ks[i]]; }
    return v;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function subst(s, ctx, H) {
    // event handlers and refs -> data attributes pointing into the handler table
    s = s.replace(/\s(on[A-Z]\w*|ref)="\{\{([^}]*)\}\}"/g, function (_, name, ex) {
      var fn = look(ctx, ex);
      if (typeof fn !== 'function' || !H) return '';
      H.push(fn);
      if (name === 'ref') return ' data-ref="' + (H.length - 1) + '"';
      var ev = EVENTS[name] || name.slice(2).toLowerCase();
      return ' data-ev-' + ev + '="' + (H.length - 1) + '"';
    });
    // boolean attributes
    s = s.replace(/\s(autoPlay|muted|loop|playsInline|checked|disabled|selected|autoFocus)="\{\{([^}]*)\}\}"/g, function (_, name, ex) {
      return look(ctx, ex) ? ' ' + BOOL[name] : '';
    });
    s = s.replace(/\s(autoPlay|muted|loop|playsInline|autoFocus)="(true|false)"/g, function (_, name, v) { return v === 'true' ? ' ' + BOOL[name] : ''; });
    s = s.replace(/\shint-placeholder-(val|count)="[^"]*"/g, '');
    return s.replace(/\{\{([^}]*)\}\}/g, function (_, e) {
      var v = look(ctx, e);
      if (v === undefined || v === null || typeof v === 'function') return '';
      if (typeof v === 'boolean') return v ? 'true' : 'false';
      return esc(v);
    });
  }

  function render(tpl, ctx, H) {
    var out = '', i = 0;
    while (i < tpl.length) {
      var a = tpl.indexOf('<sc-', i);
      if (a < 0) { out += subst(tpl.slice(i), ctx, H); break; }
      out += subst(tpl.slice(i, a), ctx, H);
      var tag = tpl.indexOf('<sc-if', a) === a ? 'sc-if' : 'sc-for';
      var close = tpl.indexOf('>', a), open = tpl.slice(a, close + 1);
      var depth = 1, re = new RegExp('<' + tag + '[\\s>]|</' + tag + '>', 'g'), mm;
      re.lastIndex = close + 1;
      while ((mm = re.exec(tpl))) { if (mm[0][1] === '/') { depth--; if (!depth) break; } else depth++; }
      var inner = tpl.slice(close + 1, mm.index);
      i = mm.index + tag.length + 3;
      if (tag === 'sc-if') {
        if (look(ctx, open.match(/value="\{\{([^}]*)\}\}"/)[1])) out += render(inner, ctx, H);
      } else {
        var list = look(ctx, open.match(/list="\{\{([^}]*)\}\}"/)[1]) || [];
        var as = open.match(/as="(\w+)"/)[1];
        for (var k = 0; k < list.length; k++) { var c = Object.create(ctx); c[as] = list[k]; out += render(inner, c, H); }
      }
    }
    return out;
  }

  /* ------------------------------------------------------------- site edits
     Tim's changes from the website editor (src/editor.mjs, assets/evo-editor.js), laid over the rendered
     HTML. The Worker runs this on the pre-rendered page and the browser runs it on every repaint, so both
     always agree. A piece of copy is found by where it sits (its section) and a hash of the original words,
     so nothing in the templates needs tagging, and if the original copy is later changed in the code the
     old edit simply stops applying. The header, footer and phone menu share one scope across all pages. */
  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1, track: 1, wbr: 1 };
  var OPAQUE = { svg: 1, script: 1, style: 1, textarea: 1, title: 1, select: 1, noscript: 1, iframe: 1 };
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', middot: '·', rarr: '→', larr: '←', copy: '©', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
  function decode(s) {
    return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, function (m, h, d, n) {
      if (n) return Object.prototype.hasOwnProperty.call(ENT, n) ? ENT[n] : m;
      var c = h ? parseInt(h, 16) : +d;
      return c <= 0x10ffff ? String.fromCodePoint(c) : m;
    });
  }
  function squash(s) { return s.replace(/\s+/g, ' ').trim(); }
  function hash(s) { // cyrb53
    var a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function attr(tag, name) {
    var m = new RegExp('\\s' + name + '=(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(tag);
    return m ? decode(m[1] != null ? m[1] : m[2]) : null;
  }
  function setAttr(tag, name, value) {
    var out = tag.replace(new RegExp('\\s' + name + '=(?:"[^"]*"|\'[^\']*\')', 'i'), '');
    return value == null ? out : out.replace(/^<[\w-]+/, function (m) { return m + ' ' + name + '="' + esc(value) + '"'; });
  }
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function pageOf(pathname) { return pathname.replace(/\/+$/, '').split('/').pop().replace(/\.html$/, '').replace(/^index$/, '') || 'home'; }

  // edits: { key: 'new words' } or { key: { src, alt } } for a photo.
  // editing (only in the editor): { fields: {}, changed: {} }. Collects every editable piece and marks it in the HTML.
  function applyEdits(html, page, edits, editing) {
    var out = '', stack = [], m;
    var re = /<!--[\s\S]*?-->|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g;
    var top = function () { return stack.length ? stack[stack.length - 1] : { scope: page, off: false }; };
    var has = function (k) { return Object.prototype.hasOwnProperty.call(edits, k); };
    var mark = function (k) { return editing.changed && editing.changed[k] ? ' data-ed-changed' : ''; };
    while ((m = re.exec(html))) {
      var t = m[0], at = top();
      if (t[0] !== '<') {
        var words = squash(decode(t));
        if (at.off || !/[\p{L}\p{N}.!?]/u.test(words)) { out += t; continue; }
        var key = at.scope + ':' + hash(words);
        var next = has(key) && typeof edits[key] === 'string' ? edits[key] : null;
        var body = next == null ? t : /^\s*/.exec(t)[0] + esc(next) + /\s*$/.exec(t)[0];
        if (editing) {
          editing.fields[key] = { kind: 'text', original: words };
          body = '<evo-t data-ed="' + key + '"' + mark(key) + '>' + body + '</evo-t>';
        }
        out += body;
        continue;
      }
      var tag = /^<(\/?)([a-zA-Z][\w-]*)/.exec(t);
      if (!tag) { out += t; continue; }
      var name = tag[2].toLowerCase();
      if (tag[1]) {
        for (var i = stack.length - 1; i >= 0; i--) if (stack[i].name === name) { stack.length = i; break; }
      } else if (!VOID[name] && !/\/>$/.test(t)) {
        var id = attr(t, 'id'), scope = at.scope;
        if (scope === page && (name === 'header' || name === 'footer' || id === 'e-menu')) scope = 'site';
        else if (scope === page && name === 'section') scope = page + '/' + (id || slug(attr(t, 'aria-label') || '') || 'section');
        stack.push({ name: name, scope: scope, off: at.off || !!OPAQUE[name] || /\sdata-(keep|noedit)[\s=>]/.test(t) });
      } else if (name === 'img' && !at.off) {
        var src = attr(t, 'src');
        if (src && !/\/logo-/.test(src)) {
          var ik = at.scope + ':' + hash('img ' + src), v = has(ik) && edits[ik] && edits[ik].src ? edits[ik] : null, alt = attr(t, 'alt') || '';
          if (v) {
            t = setAttr(setAttr(setAttr(t, 'srcset', null), 'sizes', null), 'src', v.src);
            if (alt && v.alt) t = setAttr(t, 'alt', v.alt);
          }
          if (editing) {
            if (!editing.fields[ik] || alt) editing.fields[ik] = { kind: 'image', original: src, alt: alt };
            t = t.replace(/^<img/i, '<img data-ed-img="' + ik + '"' + mark(ik));
          }
        }
      }
      out += t;
    }
    return out;
  }

  function makeComponent(logicSrc, props, env) {
    var DCLogic = function (p) { this.props = p || {}; this.state = {}; };
    DCLogic.prototype.setState = function (patch) {
      var s = typeof patch === 'function' ? patch(this.state) : patch;
      this.state = Object.assign({}, this.state, s);
      if (this._schedule) this._schedule();
    };
    DCLogic.prototype.forceUpdate = function () { if (this._schedule) this._schedule(); };
    var f = new Function('DCLogic', 'window', 'document', 'setTimeout', logicSrc + '\n;return Component;');
    var C = f(DCLogic, env.window, env.document, env.setTimeout);
    return new C(props);
  }

  var FX_PROPS = ['transform', 'opacity', 'clip-path', 'visibility', 'translate', 'rotate', 'scale', 'filter', 'will-change'];
  function keepFxStyle(from, to) {
    for (var i = 0; i < FX_PROPS.length; i++) {
      var v = from.style.getPropertyValue(FX_PROPS[i]);
      if (v) to.style.setProperty(FX_PROPS[i], v);
    }
  }
  // Copy the template's attributes (except style) onto an element whose children we leave alone.
  function syncAttrs(from, to) {
    for (var i = 0; i < to.attributes.length; i++) {
      var a = to.attributes[i];
      if (a.name !== 'style' && from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
    }
  }

  function mount(el, tpl, logicSrc, props) {
    var morphdom = window.morphdom, H = [];
    var c = makeComponent(logicSrc, props, { window: window, document: document, setTimeout: window.setTimeout.bind(window) });
    var queued = false, first = true;
    function paint() {
      queued = false;
      H = [];
      var html = render(tpl, c.renderVals(), H);
      if (window.EVO_EDIT || window.EVO_EDITS) html = applyEdits(html, pageOf(location.pathname), window.EVO_EDITS || {}, window.EVO_EDIT);
      var next = document.createElement(el.tagName);
      next.innerHTML = html;
      morphdom(el, next, {
        childrenOnly: true,
        onBeforeElUpdated: function (from, to) {
          if (from === document.activeElement && (from.tagName === 'INPUT' || from.tagName === 'TEXTAREA') && from.type !== 'checkbox') {
            to.value = from.value;
          }
          if (from.tagName === 'VIDEO' && from.isEqualNode(to)) return false;
          // Form fields marked data-keep hold what the visitor typed; re-renders leave them alone.
          if (from.hasAttribute && from.hasAttribute('data-keep')) return false;
          // Motion layer (evo-fx.js): a heading split into animated lines stays split while its
          // text is unchanged, and styles GSAP owns (transform, opacity, clip-path) survive re-renders.
          if (from.__fxLock) {
            if ((to.textContent || '').replace(/\s+/g, ' ').trim() === from.__fxLock) { syncAttrs(from, to); return false; }
            from.__fxLock = null;
            if (from.__fxRevert) from.__fxRevert();
          }
          if (from.__fxStyle) keepFxStyle(from, to);
          return true;
        }
      });
      el.__handlers = H;
      var refs = el.querySelectorAll('[data-ref]');
      for (var i = 0; i < refs.length; i++) { var fn = H[+refs[i].getAttribute('data-ref')]; if (fn) fn(refs[i]); }
      var af = el.querySelector('[data-autofocus]');
      if (af && af !== document.activeElement && af.offsetParent !== null) af.focus();
      if (first) { first = false; if (c.componentDidMount) c.componentDidMount(); }
      try { document.dispatchEvent(new CustomEvent('evo:paint', { detail: { root: el } })); } catch (e) {}
    }
    c._schedule = function () { if (!queued) { queued = true; (window.queueMicrotask || setTimeout)(paint); } };
    function handler(type) {
      return function (e) {
        var attr = 'data-ev-' + type, n = e.target;
        while (n && n !== el.parentNode) {
          if (n.getAttribute && n.hasAttribute(attr)) {
            if (type === 'mouseenter' && e.relatedTarget && n.contains(e.relatedTarget)) return;
            var fn = el.__handlers[+n.getAttribute(attr)];
            if (fn) fn.call(n, e);
            if (type !== 'mouseenter' && type !== 'focus') return;
            return;
          }
          n = n.parentNode;
        }
      };
    }
    el.addEventListener('click', handler('click'));
    el.addEventListener('submit', handler('submit'));
    el.addEventListener('keydown', handler('keydown'));
    el.addEventListener('focusin', handler('focus'));
    el.addEventListener('mouseover', handler('mouseenter'));
    // React-style onChange fires on every keystroke for text fields
    el.addEventListener('input', function (e) {
      var t = e.target;
      if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') return;
      handler('change')(e);
    });
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') handler('change')(e);
    });
    paint();
    if (window.EVO_EDIT) window.EVO_EDIT.repaint = paint;
    return c;
  }

  return { render: render, makeComponent: makeComponent, mount: mount, applyEdits: applyEdits, pageOf: pageOf };
});
