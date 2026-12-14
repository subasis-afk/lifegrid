(function () {
  'use strict';

  /* LIFEGRID advanced layer: command palette, scroll-spy, reading progress,
     connectivity awareness and relative timestamps. Self-contained and
     defensive: every feature fails silently rather than breaking the page. */

  var doc = document;
  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function store(key, val) {
    try {
      if (val === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, val);
    } catch (e) { /* storage blocked: ignore */ }
    return null;
  }

  var NAV = $$('.main-nav .nav-link[href^="#"]').map(function (a) {
    return { label: (a.textContent || '').trim(), href: a.getAttribute('href') };
  });

  var EXTRA = [
    { label: 'Check my area', href: '#world', hint: 'Situation' },
    { label: 'Find nearest help', href: '#help', hint: 'Services' },
    { label: 'I am safe', href: '#community', hint: 'Check-in' },
    { label: 'Safety pack', href: '#pack', hint: 'Offline' },
    { label: 'How verification works', href: '#trust', hint: 'Trust' }
  ];

  var SECTIONS = NAV.map(function (n) { return n.href.slice(1); })
    .filter(function (id, i, arr) { return id && arr.indexOf(id) === i; });

  /* ---------- reading progress ---------- */
  function initProgress() {
    var bar = doc.createElement('div');
    bar.className = 'lg-progress';
    bar.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(bar);
    var ticking = false;
    function update() {
      var h = doc.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      var pct = max > 0 ? (h.scrollTop || doc.body.scrollTop) / max : 0;
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, pct)) + ')';
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- scroll-spy ---------- */
  function initSpy() {
    if (!('IntersectionObserver' in window) || !SECTIONS.length) return;
    var links = {};
    NAV.forEach(function (n) { links[n.href.slice(1)] = n; });
    var visible = {};
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        visible[e.target.id] = e.isIntersecting ? e.intersectionRatio : 0;
      });
      var best = null, bestVal = 0;
      Object.keys(visible).forEach(function (id) {
        if (visible[id] > bestVal) { bestVal = visible[id]; best = id; }
      });
      if (!best) return;
      $$('.main-nav .nav-link').forEach(function (a) {
        a.classList.toggle('active', a.getAttribute('href') === '#' + best);
        if (a.getAttribute('href') === '#' + best) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -45% 0px', threshold: [0, 0.25, 0.5, 1] });
    SECTIONS.forEach(function (id) {
      var el = doc.getElementById(id);
      if (el) obs.observe(el);
    });
  }

  /* ---------- connectivity ---------- */
  function initConnectivity() {
    var el = doc.createElement('div');
    el.className = 'lg-conn';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;
    doc.body.appendChild(el);

    function render() {
      var offline = !navigator.onLine;
      el.hidden = !offline;
      el.textContent = offline
        ? 'You are offline — showing the last information loaded on this device.'
        : '';
    }
    window.addEventListener('online', render);
    window.addEventListener('offline', render);
    render();
  }

  /* ---------- relative timestamps ---------- */
  function initTime() {
    var nodes = $$('time[datetime], [data-timestamp]');
    if (!nodes.length) return;
    function label(d) {
      var s = Math.round((Date.now() - d.getTime()) / 1000);
      if (isNaN(s)) return '';
      if (s < 45) return 'just now';
      if (s < 90) return '1 minute ago';
      if (s < 3600) return Math.round(s / 60) + ' minutes ago';
      if (s < 7200) return '1 hour ago';
      if (s < 86400) return Math.round(s / 3600) + ' hours ago';
      return Math.round(s / 86400) + ' days ago';
    }
    function refresh() {
      nodes.forEach(function (n) {
        var raw = n.getAttribute('datetime') || n.getAttribute('data-timestamp');
        if (!raw) return;
        var d = new Date(raw);
        if (isNaN(d.getTime())) return;
        var text = label(d);
        if (!text) return;
        if (n.tagName === 'TIME') n.textContent = text;
        else n.setAttribute('title', d.toLocaleString());
      });
    }
    refresh();
    window.setInterval(refresh, 30000);
  }

  /* ---------- command palette ---------- */
  function initPalette() {
    var items = NAV.concat(EXTRA);
    if (!items.length) return;

    var overlay = doc.createElement('div');
    overlay.className = 'lg-palette';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="lg-palette__scrim" data-close></div>' +
      '<div class="lg-palette__dialog" role="dialog" aria-modal="true" aria-label="Jump to a section">' +
      '  <div class="lg-palette__field">' +
      '    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '    <input type="text" id="lgPaletteInput" placeholder="Jump to a section…" autocomplete="off" ' +
      '      role="combobox" aria-expanded="true" aria-controls="lgPaletteList" aria-autocomplete="list">' +
      '    <kbd>Esc</kbd>' +
      '  </div>' +
      '  <ul class="lg-palette__list" id="lgPaletteList" role="listbox" aria-label="Sections"></ul>' +
      '  <div class="lg-palette__foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> go</span></div>' +
      '</div>';
    doc.body.appendChild(overlay);

    var input = $('#lgPaletteInput', overlay);
    var list = $('#lgPaletteList', overlay);
    var filtered = items.slice();
    var cursor = 0;
    var lastFocus = null;

    function renderList() {
      list.innerHTML = '';
      if (!filtered.length) {
        var empty = doc.createElement('li');
        empty.className = 'lg-palette__empty';
        empty.textContent = 'No matching section';
        list.appendChild(empty);
        return;
      }
      filtered.forEach(function (item, i) {
        var li = doc.createElement('li');
        li.className = 'lg-palette__item' + (i === cursor ? ' is-active' : '');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', i === cursor ? 'true' : 'false');
        li.innerHTML = '<span>' + item.label + '</span>' +
          '<small>' + (item.hint || 'Section') + '</small>';
        li.addEventListener('click', function () { go(item); });
        li.addEventListener('mousemove', function () {
          if (cursor !== i) { cursor = i; renderList(); }
        });
        list.appendChild(li);
      });
      var active = list.children[cursor];
      if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
    }

    function filter(q) {
      var needle = q.trim().toLowerCase();
      filtered = items.filter(function (i) {
        if (!needle) return true;
        return (i.label + ' ' + (i.hint || '')).toLowerCase().indexOf(needle) !== -1;
      });
      cursor = 0;
      renderList();
    }

    function open() {
      if (!overlay.hidden) return;
      lastFocus = doc.activeElement;
      overlay.hidden = false;
      doc.documentElement.classList.add('lg-palette-open');
      input.value = '';
      filter('');
      window.setTimeout(function () { input.focus(); }, 10);
    }

    function close() {
      overlay.hidden = true;
      doc.documentElement.classList.remove('lg-palette-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function go(item) {
      close();
      var target = doc.getElementById(item.href.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (target.hasAttribute('tabindex') === false) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        if (history.replaceState) history.replaceState(null, '', item.href);
      } else {
        window.location.hash = item.href;
      }
    }

    input.addEventListener('input', function () { filter(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        cursor = Math.min(cursor + 1, Math.max(0, filtered.length - 1));
        renderList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        cursor = Math.max(cursor - 1, 0);
        renderList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[cursor]) go(filtered[cursor]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });
    overlay.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close')) close();
    });

    doc.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((doc.activeElement || {}).tagName || '');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        overlay.hidden ? open() : close();
        return;
      }
      if (e.key === '/' && !typing && overlay.hidden) {
        e.preventDefault();
        open();
      }
    });

    var trigger = doc.createElement('button');
    trigger.type = 'button';
    trigger.className = 'lg-palette__trigger';
    trigger.setAttribute('aria-label', 'Search and jump to a section (Ctrl K)');
    trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<span>Jump to</span><kbd>Ctrl K</kbd>';
    trigger.addEventListener('click', open);
    doc.body.appendChild(trigger);
  }

  function boot() {
    [initProgress, initSpy, initConnectivity, initTime, initPalette].forEach(function (fn) {
      try { fn(); } catch (e) { if (window.console) console.warn('[lifegrid]', e); }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
