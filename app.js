(function () {
      const root = document.documentElement;
      const themeToggle = document.getElementById('theme-toggle');
      const tramSprite = document.getElementById('tram-sprite');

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

      const heroSection = document.getElementById('home');
      const heroLayers = document.querySelectorAll('.hero-layer');
      const PARALLAX_SPEED = 0.35;
      const PARALLAX_SLACK = 0.15;
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function updateHeroParallax() {
        if (prefersReducedMotion || !heroSection || !heroLayers.length) return;

        const rect = heroSection.getBoundingClientRect();
        const heroHeight = heroSection.offsetHeight;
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

      const translationsCache = {};
      window.pragueTranslations = {};

      const langCzBtn = document.getElementById('lang-cz');
      const langEnBtn = document.getElementById('lang-en');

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
          console.error(err);
        }
      }

      const savedLang = localStorage.getItem('prague-lang');
      const browserLang = (navigator.language || 'en').toLowerCase().startsWith('cs') ? 'cs' : 'en';
      applyLanguage(savedLang || browserLang);

      langCzBtn.addEventListener('click', function () { applyLanguage('cs'); });
      langEnBtn.addEventListener('click', function () { applyLanguage('en'); });

      const siteNav = document.getElementById('site-nav');
      function updateNavScrollState() {
        siteNav.classList.toggle('scrolled', window.scrollY > 40);
      }
      window.addEventListener('scroll', updateNavScrollState, { passive: true });
      updateNavScrollState();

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

      const journey = document.getElementById('tram-journey');
      const svg = document.getElementById('tram-track-svg');
      const railBed = document.getElementById('rail-bed');
      const railEdgeA = document.getElementById('rail-edge-a');
      const railEdgeB = document.getElementById('rail-edge-b');
      const tiesGroup = document.getElementById('rail-ties');
      const tramPos = document.getElementById('tram-pos');

      const TRAM_W = 205;
      const RAIL_GAP = 9;
      const TIE_EVERY = 4;
      const SAMPLES = 90;
      const TANGENT_EPS = 6;

      const spine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      let pathLength = 0;
      let tramAspect = 95 / 150;

      let returning = false;

      function buildTrack() {
        const W = journey.offsetWidth;
        const H = journey.offsetHeight;
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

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

        if (progress >= 1) returning = true;
        if (progress <= 0) returning = false;

        const eased = easeInOut(progress);
        const len = pathLength * eased;
        const pt = spine.getPointAtLength(len);
        const tramH = TRAM_W * tramAspect;

        tramPos.style.transform = 'translate(' + (pt.x - TRAM_W / 2) + 'px,' + (pt.y - tramH / 2) + 'px)';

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