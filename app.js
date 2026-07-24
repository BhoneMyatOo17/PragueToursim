(function () {
      // ---------- THEME TOGGLE ----------
      const root = document.documentElement;
      const themeToggle = document.getElementById('theme-toggle');
      const tramSprite = document.getElementById('tram-sprite');

      // Every image that should swap between a light-mode and dark-mode version
      // just needs data-light="..." and data-dark="..." attributes — no per-image code needed.
      function updateThemedImages(isDark) {
        document.querySelectorAll('[data-light][data-dark]').forEach(function (img) {
          const target = isDark ? img.getAttribute('data-dark') : img.getAttribute('data-light');
          if (img.getAttribute('src') !== target) img.setAttribute('src', target);
        });
      }

      function applyTheme(isDark) {
        root.classList.toggle('dark', isDark);
        updateThemedImages(isDark);
        localStorage.setItem('prague-theme', isDark ? 'dark' : 'light');
      }

      const saved = localStorage.getItem('prague-theme');
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      applyTheme(saved ? saved === 'dark' : prefersDark);

      themeToggle.addEventListener('click', function () {
        applyTheme(!root.classList.contains('dark'));
      });

      // Press "T" to toggle light/dark instantly — handy for quickly checking the
      // design in both modes without hunting for the toggle button. Ignored while
      // typing in an input/textarea/select or a contenteditable area.
      window.addEventListener('keydown', function (e) {
        if (e.key !== 't' && e.key !== 'T') return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;

        const target = e.target;
        const tag = target && target.tagName;
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
          (target && target.isContentEditable);
        if (isTyping) return;

        applyTheme(!root.classList.contains('dark'));
      });

      // ---------- HERO PARALLAX ----------
      // The hero background layers (#hero-light / #hero-dark) are sized taller
      // than the hero section in CSS (130% height, -15% top) so there's spare
      // image to reveal as we shift it — no gaps at the edges. As the user
      // scrolls down through the hero, the background moves upward at a
      // fraction of the scroll speed (PARALLAX_SPEED), giving the classic
      // "background drifts slower than the page" effect rather than moving
      // 1:1 with the scrollbar.
      const heroSection = document.getElementById('home');
      const heroLayers = document.querySelectorAll('.hero-layer');
      const PARALLAX_SPEED = 0.35; // 0 = no movement, 1 = moves with scroll
      const PARALLAX_SLACK = 0.15; // must match the hero-layer's spare height/top % in app.css
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function updateHeroParallax() {
        if (prefersReducedMotion || !heroSection || !heroLayers.length) return;

        const rect = heroSection.getBoundingClientRect();
        const heroHeight = heroSection.offsetHeight;
        // How far we've scrolled into the hero, clamped so it never moves past
        // the "spare" image built into the CSS (avoids revealing empty edges).
        const scrolledInto = Math.min(Math.max(-rect.top, 0), heroHeight);
        const maxTranslate = heroHeight * PARALLAX_SLACK;
        const translateY = -Math.min(scrolledInto * PARALLAX_SPEED, maxTranslate);

        heroLayers.forEach(function (layer) {
          layer.style.transform = 'translateY(' + translateY + 'px)';
        });
      }

      let heroTicking = false;
      window.addEventListener('scroll', function () {
        if (!heroTicking) {
          requestAnimationFrame(function () { updateHeroParallax(); heroTicking = false; });
          heroTicking = true;
        }
      }, { passive: true });
      window.addEventListener('resize', updateHeroParallax);
      updateHeroParallax();

      // ---------- LANGUAGE TOGGLE (CZ | EN) ----------
      // Scalable pattern: every translatable string lives in /lang/<code>.json
      // (e.g. lang/en.json, lang/cs.json), keyed by dotted paths that match the
      // data-i18n attribute on the element in HTML (e.g. <h1 data-i18n="hero.title">).
      // Adding a new language later means dropping in another lang/<code>.json
      // file and a matching toggle button — no JS here needs to change.
      // window.pragueTranslations exposes the active strings so other scripts
      // (like the newsletter handler below) can look up a translated string too.
      const translationsCache = {};
      window.pragueTranslations = {};

      const langCzBtn = document.getElementById('lang-cz');
      const langEnBtn = document.getElementById('lang-en');

      // Resolves a dotted path like "see.card1.title" against a nested object.
      function resolveKey(obj, path) {
        return path.split('.').reduce(function (acc, part) {
          return acc && typeof acc === 'object' ? acc[part] : undefined;
        }, obj);
      }

      async function loadTranslations(lang) {
        if (translationsCache[lang]) return translationsCache[lang];
        const res = await fetch('lang/' + lang + '.json');
        if (!res.ok) throw new Error('Failed to load lang/' + lang + '.json');
        const data = await res.json();
        translationsCache[lang] = data;
        return data;
      }

      function translatePage(strings) {
        document.querySelectorAll('[data-i18n]').forEach(function (el) {
          const value = resolveKey(strings, el.getAttribute('data-i18n'));
          if (typeof value === 'string') el.textContent = value;
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
          const value = resolveKey(strings, el.getAttribute('data-i18n-placeholder'));
          if (typeof value === 'string') el.setAttribute('placeholder', value);
        });
      }

      async function applyLanguage(lang) {
        const isCzech = lang === 'cs';
        langCzBtn.setAttribute('aria-pressed', String(isCzech));
        langEnBtn.setAttribute('aria-pressed', String(!isCzech));
        document.documentElement.setAttribute('lang', lang);
        localStorage.setItem('prague-lang', lang);
        try {
          const strings = await loadTranslations(lang);
          window.pragueTranslations = strings;
          translatePage(strings);
        } catch (err) {
          // If the JSON file can't be fetched (e.g. opened as a local file://
          // page without a server), the page just stays in its current text
          // instead of breaking.
          console.error(err);
        }
      }

      const savedLang = localStorage.getItem('prague-lang');
      const browserLang = (navigator.language || 'en').toLowerCase().startsWith('cs') ? 'cs' : 'en';
      applyLanguage(savedLang || browserLang);

      langCzBtn.addEventListener('click', function () { applyLanguage('cs'); });
      langEnBtn.addEventListener('click', function () { applyLanguage('en'); });

      // ---------- NAV SCROLL STATE (transparent over hero, red once scrolled) ----------
      const siteNav = document.getElementById('site-nav');
      function updateNavScrollState() {
        siteNav.classList.toggle('scrolled', window.scrollY > 40);
      }
      window.addEventListener('scroll', updateNavScrollState, { passive: true });
      updateNavScrollState();

      // ---------- MOBILE MENU ----------
      const menuBtn = document.getElementById('mobile-menu-btn');
      const menu = document.getElementById('mobile-menu');
      menuBtn.addEventListener('click', function () {
        const isOpen = !menu.classList.contains('hidden');
        menu.classList.toggle('hidden');
        menuBtn.setAttribute('aria-expanded', String(!isOpen));
      });
      menu.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () { menu.classList.add('hidden'); });
      });

      // ---------- TRAM TRACK (reverse-S, scroll-scrubbed) ----------
      const journey = document.getElementById('tram-journey');
      const svg = document.getElementById('tram-track-svg');
      const railBed = document.getElementById('rail-bed');
      const railEdgeA = document.getElementById('rail-edge-a');
      const railEdgeB = document.getElementById('rail-edge-b');
      const tiesGroup = document.getElementById('rail-ties');
      const tramPos = document.getElementById('tram-pos');

      const TRAM_W = 205; // a little bigger again
      const RAIL_GAP = 9;      // distance between the two rails
      const TIE_EVERY = 4;     // draw a sleeper every Nth sample
      const SAMPLES = 90;      // resolution of the curve
      const TANGENT_EPS = 6;   // how far to look on each side when finding the curve's direction

      // A hidden spine path used only for sampling — not rendered directly.
      const spine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      let pathLength = 0;
      let tramAspect = 95 / 150;

      // Which way the tram is currently "assigned" to face at the terminus. It starts
      // outbound (top -> bottom). Once it reaches the bottom it turns around and stays
      // turned around — even while scrolling back up — until it reaches the top again,
      // like a real tram reversing at the end of the line instead of driving backward.
      let returning = false;

      function buildTrack() {
        const W = journey.offsetWidth;
        const H = journey.offsetHeight;
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

        // Waypoints for a reverse-S: right -> left (Things to See), then left -> right (Getting Around)
        const p0 = { x: W * 0.85, y: H * 0.05 };
        const pm = { x: W * 0.13, y: H * 0.50 };
        const p2 = { x: W * 0.85, y: H * 0.96 };

        const bend1 = (pm.y - p0.y) * 0.62;
        const bend2 = (p2.y - pm.y) * 0.62;

        const d = 'M ' + p0.x + ',' + p0.y +
          ' C ' + p0.x + ',' + (p0.y + bend1) + ' ' + pm.x + ',' + (pm.y - bend1) + ' ' + pm.x + ',' + pm.y +
          ' C ' + pm.x + ',' + (pm.y + bend2) + ' ' + p2.x + ',' + (p2.y - bend2) + ' ' + p2.x + ',' + p2.y;

        spine.setAttribute('d', d);
        pathLength = spine.getTotalLength();
        railBed.setAttribute('d', d);

        // Sample the spine and offset perpendicular to it to build two real rails + sleepers.
        // Tangent is taken as a *centered* difference (a point before AND after, both clamped to
        // the path's real range) so it never collapses to a zero-length vector at the very ends —
        // that collapse was what pinched the rails into a sharp triangle at the track's tips.
        const left = [];
        const right = [];
        const ties = [];
        for (let i = 0; i <= SAMPLES; i++) {
          const t = (i / SAMPLES) * pathLength;
          const tBefore = Math.max(0, t - TANGENT_EPS);
          const tAfter = Math.min(pathLength, t + TANGENT_EPS);
          const pt = spine.getPointAtLength(t);
          const before = spine.getPointAtLength(tBefore);
          const after = spine.getPointAtLength(tAfter);

          let nx = -(after.y - before.y);
          let ny = (after.x - before.x);
          const len = Math.hypot(nx, ny) || 1;
          nx = (nx / len) * RAIL_GAP;
          ny = (ny / len) * RAIL_GAP;

          const lx = pt.x + nx, ly = pt.y + ny;
          const rx = pt.x - nx, ry = pt.y - ny;
          left.push(lx + ',' + ly);
          right.push(rx + ',' + ry);

          if (i % TIE_EVERY === 0) {
            ties.push({ lx: lx, ly: ly, rx: rx, ry: ry });
          }
        }

        railEdgeA.setAttribute('d', 'M ' + left.join(' L '));
        railEdgeB.setAttribute('d', 'M ' + right.join(' L '));

        tiesGroup.innerHTML = ties.map(function (t) {
          return '<line class="rail-tie" x1="' + t.lx + '" y1="' + t.ly + '" x2="' + t.rx + '" y2="' + t.ry + '"></line>';
        }).join('');
      }

      // Eases the tram's motion so it decelerates approaching either end of the
      // track (a classic smoothstep curve) instead of moving at a constant rate
      // tied 1:1 to scroll and just stopping dead. Motion stays fastest through
      // the middle of the curve and eases out near both termini.
      function easeInOut(t) {
        return t * t * (3 - 2 * t);
      }

      function updateTramPosition() {
        if (!pathLength) return;
        const rect = journey.getBoundingClientRect();
        const wrapperTop = rect.top + window.scrollY;
        const wrapperHeight = journey.offsetHeight;
        const viewportCenter = window.scrollY + window.innerHeight / 2;

        let progress = (viewportCenter - wrapperTop) / wrapperHeight;
        progress = Math.min(1, Math.max(0, progress));

        // Flip the "returning" state only at the two termini, so ordinary scroll jitter
        // mid-curve can never cause a flicker — only actually reaching an end can.
        if (progress >= 1) returning = true;
        if (progress <= 0) returning = false;

        const eased = easeInOut(progress);
        const len = pathLength * eased;
        const pt = spine.getPointAtLength(len);
        const tramH = TRAM_W * tramAspect;

        tramPos.style.transform = 'translate(' + (pt.x - TRAM_W / 2) + 'px,' + (pt.y - tramH / 2) + 'px)';

        // Native artwork faces left. Outbound: faces left for the first half (moving
        // right -> left), then right for the second half (moving left -> right). Once it
        // has turned around at the bottom terminus, that whole mapping is mirrored so the
        // return trip up the same curve reads correctly instead of looking like it's
        // reversing.
        const half = eased <= 0.5 ? 1 : -1;
        const flip = returning ? -half : half;
        tramSprite.style.transform = 'scaleX(' + flip + ')';
      }

      tramSprite.addEventListener('load', function () {
        if (tramSprite.naturalWidth && tramSprite.naturalHeight) {
          tramAspect = tramSprite.naturalHeight / tramSprite.naturalWidth;
        }
        updateTramPosition();
      });

      let ticking = false;
      function onScroll() {
        if (!ticking) {
          requestAnimationFrame(function () { updateTramPosition(); ticking = false; });
          ticking = true;
        }
      }

      function onResize() {
        buildTrack();
        updateTramPosition();
      }
      let resizeTimer;
      window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(onResize, 150);
      });

      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('load', function () { buildTrack(); updateTramPosition(); });
      buildTrack();
      updateTramPosition();

      // ---------- NEWSLETTER FORM ----------
      const form = document.getElementById('newsletter-form');
      const emailInput = document.getElementById('newsletter-email');
      const message = document.getElementById('newsletter-message');
      let hideTimer;

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!emailInput.value) return;
        const sentText = (window.pragueTranslations && window.pragueTranslations.guide && window.pragueTranslations.guide.sentMessage) || 'Sent to email!';
        message.textContent = sentText;
        message.classList.remove('invisible', 'opacity-0');
        emailInput.value = '';
        clearTimeout(hideTimer);
        hideTimer = setTimeout(function () { message.classList.add('opacity-0'); }, 4000);
      });
    })();