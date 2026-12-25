/* WhiteLakeViz shared script: mobile menu, scroll reveals, contact form,
   hero tile-render intro, language suggestion banner. One file for every page. */
(function () {
  'use strict';
  window.__wl = 1; // tells the failsafe in <head> that this script is alive

  var doc = document;
  var html = doc.documentElement;
  var lang = html.lang === 'uk' ? 'uk' : 'en';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* private mode */ }
  }
  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  /* ---------- 0. visit counter (GoatCounter: no cookies, no personal data) ----------
     Create a free account at goatcounter.com, then put the site code here, e.g. 'whitelakeviz'.
     While it is empty nothing is loaded and nothing is counted. */
  var GOATCOUNTER = 'whitelakeviz';
  if (GOATCOUNTER && !/^(localhost|127\.)/.test(location.hostname)) {
    var gc = doc.createElement('script');
    gc.async = true;
    gc.src = 'https://gc.zgo.at/count.js';
    gc.setAttribute('data-goatcounter', 'https://' + GOATCOUNTER + '.goatcounter.com/count');
    doc.head.appendChild(gc);
  }

  /* ---------- 1. mobile menu ---------- */
  var toggle = doc.querySelector('.toggle_btn');
  var menu = doc.querySelector('.dropdown_menu');
  if (toggle && menu) {
    var setMenu = function (open) {
      menu.classList.toggle('open', open);
      toggle.classList.toggle('is_open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    toggle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle.click(); }
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) setMenu(false);
    });
  }

  /* ---------- 2. scroll reveals ---------- */
  var revealTargets = doc.querySelectorAll('.slogan, .img_container figure, h1.page_title, h2');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        if (el.classList.contains('slogan')) {
          Array.prototype.forEach.call(el.children, function (child, i) {
            setTimeout(function () { child.classList.add('visible'); }, reduce ? 0 : i * 300);
          });
        } else {
          el.classList.add('visible');
        }
        obs.unobserve(el);
      });
    }, { threshold: 0.1 });
    Array.prototype.forEach.call(revealTargets, function (el) { io.observe(el); });
  } else {
    html.classList.remove('js'); // very old browser: just show everything
  }

  /* ---------- 3. remember the language the visitor picked ---------- */
  Array.prototype.forEach.call(doc.querySelectorAll('.lang-btn'), function (btn) {
    btn.addEventListener('click', function () { store('user_lang', btn.getAttribute('data-lang')); });
  });

  /* ---------- 4. contact form (Formspree) ---------- */
  var form = doc.getElementById('my-form');
  if (form) {
    var text = {
      en: {
        ok: 'Thank you! We will get back to you soon.',
        err: 'Something went wrong. Please try again or email us directly.'
      },
      uk: {
        ok: "Дякуємо! Ми незабаром зв'яжемося з вами.",
        err: 'Щось пішло не так. Спробуйте ще раз або напишіть нам на пошту.'
      }
    }[lang];
    var status = doc.getElementById('my-form-status');
    var button = doc.getElementById('my-form-button');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (button) button.disabled = true;
      status.textContent = '';
      fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' }
      }).then(function (res) {
        if (res.ok) {
          status.textContent = text.ok;
          form.reset();
          return;
        }
        return res.json().then(function (data) {
          status.textContent = data && data.errors
            ? data.errors.map(function (x) { return x.message; }).join(', ')
            : text.err;
        }, function () { status.textContent = text.err; });
      }).catch(function () {
        status.textContent = text.err;
      }).then(function () {
        if (button) button.disabled = false;
      });
    });
  }

  /* ---------- 5. hero: "render bucket" intro ----------
     A dark canvas covers the picture and is cleared in random 32x32 px tiles, like a
     renderer filling its frame buffer. No JS or reduced motion: the picture is just there. */
  (function () {
    var hero = doc.querySelector('.hero_visual .hero_reveal');
    if (!hero || reduce || !hero.getBoundingClientRect) return;
    var img = hero.querySelector('.hero_img');
    var TILE = 32, TOTAL = 2800, ACTIVE = 6;
    var cv = doc.createElement('canvas');
    cv.className = 'hero_tiles';
    cv.setAttribute('aria-hidden', 'true');
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    var w, h, cols, rows, order, n, t0, started = false, done = false;
    var T = lang === 'uk' ? { r: 'Рендер', l: 'Залишилось' } : { r: 'Rendering', l: 'Time left' };
    var bar = doc.createElement('div');
    bar.className = 'hero_progress';
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<div class="hp_row"><span class="hp_pct"></span><span class="hp_left"></span></div><div class="hp_line"><i></i></div>';
    var pct = bar.querySelector('.hp_pct'), left = bar.querySelector('.hp_left'), fill = bar.querySelector('i');

    var finish = function () {
      if (done) return;
      done = true;
      if (cv.parentNode) cv.parentNode.removeChild(cv);
      bar.classList.add('is_done');
      setTimeout(function () { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 900);
      window.removeEventListener('resize', finish);
    };
    var size = function () {
      var r = hero.getBoundingClientRect();
      w = Math.ceil(r.width); h = Math.ceil(r.height);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / TILE); rows = Math.ceil(h / TILE);
    };
    var draw = function (now) {
      if (done) return;
      var p = Math.min(1, (now - t0) / TOTAL);
      var e = p * p * (3 - 2 * p);   // slow start, fast middle, slow finish like a real render
      var shown = Math.floor(e * n);
      var pc = Math.floor(e * 100), sec = Math.max(0, Math.ceil((TOTAL - (now - t0)) / 1000));
      pct.textContent = T.r + '... ' + pc + '%';
      left.textContent = T.l + ': 00:00:0' + sec;
      fill.style.transform = 'scaleX(' + e.toFixed(3) + ')';
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#1b1b1b';
      ctx.beginPath();
      for (var i = shown; i < n; i++) {
        var k = order[i];
        ctx.rect((k % cols) * TILE, Math.floor(k / cols) * TILE, TILE, TILE);
      }
      ctx.fill();
      // the next few tiles are "being rendered": still empty, but outlined like a render bucket
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (var j = shown; j < Math.min(n, shown + ACTIVE); j++) {
        var m = order[j];
        ctx.strokeRect((m % cols) * TILE + 0.5, Math.floor(m / cols) * TILE + 0.5, TILE - 1, TILE - 1);
      }
      if (p < 1) requestAnimationFrame(draw); else finish();
    };
    var start = function () {
      if (started) return;
      started = true;
      size();
      n = cols * rows;
      order = [];
      for (var i = 0; i < n; i++) order.push(i);
      for (var a = n - 1; a > 0; a--) {            // Fisher-Yates shuffle
        var b = Math.floor(Math.random() * (a + 1)), t = order[a]; order[a] = order[b]; order[b] = t;
      }
      hero.insertBefore(cv, hero.firstChild);
      hero.parentNode.appendChild(bar);
      window.addEventListener('resize', finish);
      t0 = performance.now();
      requestAnimationFrame(draw);
    };
    // wait for the picture (up to 1.5 s) so the tiles reveal something real
    if (img && !(img.complete && img.naturalWidth)) {
      img.addEventListener('load', start);
      img.addEventListener('error', finish);
      setTimeout(start, 1500);
    } else start();
  })();

  /* ---------- 5b. winter mode (home page): falling snow that settles on buttons and cards ----------
     Switched on from the admin panel (Проєкти → «Зимовий режим»), which publishes /site-settings.json.
     Skipped for prefers-reduced-motion. */
  (function () {
    if (reduce || !doc.querySelector('.hero_visual')) return;
    var cv = null, ctx = null, W = 0, H = 0, dpr = 1, flakes = [], surfaces = [], raf = 0, tSurf = 0;
    var SEL = '.hero_cta .btn, .links a, .project_link, .services_more, .cta_big, #my-form-button';
    var piles = typeof WeakMap === 'function' ? new WeakMap() : null;
    var COL = 3, mx = -999, my = -999, mvx = 0, lastX = 0, parts = [];                                   // pile resolution in px

    function count() { return Math.round(Math.min(150, Math.max(50, (W * H) / 14000))); }
    function spawn(f, top) {
      f.x = Math.random() * W; f.y = top ? -10 - Math.random() * 40 : Math.random() * H;
      f.r = 1 + Math.random() * 2.2; f.vy = 0.5 + f.r * 0.35 + Math.random() * 0.4;
      f.ph = Math.random() * 6.28; f.sw = 0.3 + Math.random() * 0.7;
      return f;
    }
    var els = [], tEls = 0;
    function measure(now) {
      // the element list is refreshed once a second; positions are read on every frame so the
      // snow on buttons and cards moves exactly with the page while scrolling
      if (!els.length || now - tEls > 1000) { tEls = now; els = Array.prototype.slice.call(doc.querySelectorAll(SEL)); }
      surfaces = [];
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect();
        if (r.width < 24 || r.height < 12 || r.bottom < -20 || r.top > H + 20) continue;
        var p = piles && piles.get(els[i]);
        var n = Math.ceil(r.width / COL);
        if (!p || p.length !== n) { p = new Float32Array(n); if (piles) piles.set(els[i], p); }
        surfaces.push({ l: r.left, r: r.right, t: r.top, b: r.bottom, p: p, cap: els[i].closest('.links') ? 3.5 : Math.min(13, Math.max(6, r.height * 0.3)) });
      }
    }
    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      while (flakes.length < count()) flakes.push(spawn({}, false));
      flakes.length = count();
      measure(performance.now());
    }
    function land(s, x) {
      var c = Math.floor((x - s.l) / COL), p = s.p;
      for (var k = -3; k <= 3; k++) {
        var i = c + k;
        if (i < 0 || i >= p.length) continue;
        var add = 1.6 / (1 + Math.abs(k) * 1.1);
        if (p[i] < s.cap) p[i] = Math.min(s.cap, p[i] + add);
      }
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      measure(now);
      ctx.clearRect(0, 0, W, H);
      // pointer over a button or card sweeps its snow off
      if (mx > -900) {
        for (var h = 0; h < surfaces.length; h++) {
          var Z = surfaces[h];
          if (mx < Z.l || mx > Z.r || my < Z.t - 18 || my > Z.b) continue;
          var c0 = Math.floor((mx - Z.l) / COL);
          for (var d = -16; d <= 16; d++) {
            var ix = c0 + d;
            if (ix < 0 || ix >= Z.p.length || Z.p[ix] < 0.08) continue;
            if (d % 3 === 0) puff(Z.l + ix * COL, Z.t - Z.p[ix], Z.p[ix]);
            Z.p[ix] = Math.max(0, Z.p[ix] * 0.45 - 0.15);
          }
        }
      }
      mvx *= 0.9;
      // piles
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      for (var s = 0; s < surfaces.length; s++) {
        var S = surfaces[s], p = S.p, any = false;
        ctx.beginPath();
        ctx.moveTo(S.l, S.t + 1);
        for (var i = 0; i < p.length; i++) { if (p[i] > 0.2) any = true; ctx.lineTo(S.l + i * COL, S.t - p[i]); }
        ctx.lineTo(S.r, S.t + 1);
        ctx.closePath();
        if (any) ctx.fill();
      }
      // flakes
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      for (var n = 0; n < flakes.length; n++) {
        var f = flakes[n], py = f.y;
        if (mx > -900) {
          var ddx = f.x - mx, ddy = f.y - my;
          if (ddx * ddx + ddy * ddy < 12100) f.vx = (f.vx || 0) + mvx * 0.05 + (ddx > 0 ? 0.06 : -0.06);
        }
        f.vx = (f.vx || 0) * 0.94;
        f.y += f.vy; f.ph += 0.02; f.x += Math.sin(f.ph) * f.sw + f.vx;
        var hit = false;
        for (var q = 0; q < surfaces.length; q++) {
          var T = surfaces[q];
          if (f.x > T.l && f.x < T.r) {
            var c = Math.floor((f.x - T.l) / COL), top = T.t - (T.p[c] || 0);
            if (py <= top && f.y >= top - 0.5 && f.r < 3.2) { land(T, f.x); hit = true; break; }
          }
        }
        if (hit || f.y > H + 6 || f.x < -10 || f.x > W + 10) { spawn(f, true); continue; }
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, 6.2832);
      }
      ctx.fill();
      // puffs of snow thrown up by the sweep
      for (var u = parts.length - 1; u >= 0; u--) {
        var P = parts[u];
        P.x += P.vx; P.y += P.vy; P.vy += 0.12; P.vx *= 0.98; P.life -= 0.025;
        if (P.life <= 0) { parts.splice(u, 1); continue; }
        ctx.fillStyle = 'rgba(255,255,255,' + (P.life * 0.9).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(P.x, P.y, P.r, 0, 6.2832); ctx.fill();
      }
    }
    window.addEventListener('pointermove', function (e) {
      mvx = Math.max(-30, Math.min(30, e.clientX - lastX)); lastX = e.clientX; mx = e.clientX; my = e.clientY;
    }, { passive: true });
    doc.addEventListener('pointerleave', function () { mx = my = -999; });
    function puff(x, y, h) {
      var n = Math.min(8, Math.ceil(h * 1.5));
      for (var i = 0; i < n && parts.length < 280; i++) {
        parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 3 + mvx * 0.15, vy: -Math.random() * 2.4 - 0.4, r: 0.8 + Math.random() * 1.6, life: 1 });
      }
    }
    var decorated = false;
    var HAT = '<svg class="w_hat" width="32" height="29" viewBox="0 0 44 40" aria-hidden="true"><path d="M6 30 C8 14 18 5 31 9 C35 11 37 16 38 30 Z" fill="#d6262f"/><path d="M4 28 Q22 34 40 28 L41 35 Q22 41 3 35 Z" fill="#fff"/><circle cx="33" cy="8" r="5" fill="#fff"/></svg>';
    var MAN = '<svg class="w_snowman" width="92" height="132" viewBox="0 0 92 132" aria-hidden="true"><ellipse cx="46" cy="128" rx="40" ry="5" fill="#fff" opacity=".95"/><circle cx="46" cy="100" r="26" fill="#f4f7fb"/><circle cx="46" cy="64" r="20" fill="#f4f7fb"/><circle cx="46" cy="34" r="15" fill="#fafcff"/><circle cx="41" cy="31" r="1.8" fill="#222"/><circle cx="51" cy="31" r="1.8" fill="#222"/><path d="M46 35 L58 38 L46 40 Z" fill="#ff8a2a"/><path d="M32 46 Q46 56 60 46 L60 53 Q46 63 32 53 Z" fill="#7700ff"/><path d="M54 52 L60 70 L52 70 Z" fill="#7700ff"/><circle cx="46" cy="70" r="2" fill="#333"/><circle cx="46" cy="82" r="2" fill="#333"/><circle cx="46" cy="94" r="2" fill="#333"/><rect x="34" y="14" width="24" height="5" rx="2" fill="#222"/><rect x="38" y="2" width="16" height="14" rx="2" fill="#222"/><rect x="38" y="11" width="16" height="3" fill="#7700ff"/><path d="M26 66 L8 54 M66 66 L84 56" stroke="#5b4630" stroke-width="3" stroke-linecap="round"/></svg>';
    function placeHat() {
      var a = doc.querySelector('.logo a'), hat = doc.querySelector('.w_hat');
      var img = a && a.querySelector('img');
      if (!a || !img || !hat || !img.offsetWidth) return;
      var ir = img.getBoundingClientRect(), ar = a.getBoundingClientRect();
      hat.style.left = (ir.left - ar.left + ir.width * 0.285 - 15) + 'px';
      hat.style.top = (ir.top - ar.top + 3) + 'px';
    }
    function decorate() {
      if (decorated) return;
      decorated = true;
      html.classList.add('winter_on');
      var logo = doc.querySelector('.logo a');
      if (logo) {
        logo.style.position = 'relative';
        logo.insertAdjacentHTML('beforeend', HAT);
        var img = logo.querySelector('img');
        if (img && !img.complete) img.addEventListener('load', placeHat);
        placeHat();
        window.addEventListener('resize', placeHat);
      }
      doc.body.insertAdjacentHTML('beforeend', MAN + '<div class="w_garland" aria-hidden="true"></div>');
    }
    function start() {
      decorate();
      if (!cv) {
        cv = doc.createElement('canvas');
        cv.className = 'snow_canvas';
        cv.setAttribute('aria-hidden', 'true');
        ctx = cv.getContext && cv.getContext('2d');
        if (!ctx) { cv = null; return; }
        doc.body.appendChild(cv);
        window.addEventListener('resize', resize);
      }
      cv.style.display = '';
      resize();
      if (!raf) raf = requestAnimationFrame(frame);
    }
    doc.addEventListener('visibilitychange', function () {
      if (!cv) return;
      if (doc.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } } else if (!raf) raf = requestAnimationFrame(frame);
    });
    if (window.fetch) {
      fetch('/site-settings.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (s) { if (s && s.winter === true) start(); })
        .catch(function () { /* no settings file: no snow */ });
    }
  })();

  /* ---------- 6. language suggestion (instead of an automatic redirect) ---------- */
  (function () {
    if (lang !== 'en') return;
    var wantsUk = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''])
      .some(function (l) { return /^uk\b/i.test(l || ''); });
    if (!wantsUk) return;
    var alt = doc.querySelector('link[rel="alternate"][hreflang="uk"]');
    if (!alt) return;
    if (read('lang_banner_dismissed') || read('user_lang') === 'en') return;

    var bar = doc.createElement('div');
    bar.className = 'lang_banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Мова сайту');
    var label = doc.createElement('span');
    label.textContent = 'Переглянути сайт українською?';
    var yes = doc.createElement('a');
    yes.className = 'btn';
    yes.href = alt.getAttribute('href');
    yes.textContent = 'Так, українською';
    yes.addEventListener('click', function () { store('user_lang', 'ua'); });
    var no = doc.createElement('button');
    no.type = 'button';
    no.textContent = 'Ні, English';
    no.addEventListener('click', function () {
      store('lang_banner_dismissed', '1');
      store('user_lang', 'en');
      bar.parentNode.removeChild(bar);
    });
    bar.appendChild(label);
    bar.appendChild(yes);
    bar.appendChild(no);
    doc.body.appendChild(bar);
  })();
})();
