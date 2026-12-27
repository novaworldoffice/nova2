/* NOVA final UI corrections: category routing, title state, and consistent navigation. */
(() => {
  'use strict';

  const CATEGORY_LABELS = {
    fashion: 'پوشاک و اکسسوری',
    'home-living': 'خانه و زندگی',
    technology: 'تکنولوژی',
    travel: 'لوازم سفر',
    desk: 'فضای کار و میزهای کامپیوتر',
    personal: 'لوازم شخصی'
  };
  const CATEGORY_MATCHERS = [
    { slug: 'fashion', test: /پوشاک|اکسسوری/ },
    { slug: 'home-living', test: /خانه\s*(?:و|،)?\s*(?:سبک\s*زندگی|زندگی)|دکوراسیون|لوازم\s*خانه/ },
    { slug: 'technology', test: /تکنولوژی|دیجیتال|گجت/ },
    { slug: 'travel', test: /لوازم\s*سفر|سفر\s*و|مسافرت/ },
    { slug: 'desk', test: /فضای\s*کار|میز\s*(?:کار|کامپیوتر|تحریر)/ },
    { slug: 'personal', test: /لوازم\s*شخصی/ }
  ];

  const clean = value => String(value || '').replace(/[\s\u200c]+/g, ' ').trim();
  const currentUrl = () => new URL(window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : '/', window.location.origin);
  const routeValue = () => {
    const url = currentUrl();
    const hash = url.hash || '';
    return `${url.pathname}${url.search}${hash}`.toLowerCase();
  };

  function inferredCategory(link) {
    const label = clean(link.innerText || link.getAttribute('aria-label') || link.title);
    return CATEGORY_MATCHERS.find(item => item.test.test(label))?.slug || '';
  }

  function normalizeCategoryLinks() {
    const candidates = document.querySelectorAll(
      'a[href*="category="], a[data-category], .home-category-card a, .category-card a, .mega-menu a, .shop-category a'
    );
    candidates.forEach(link => {
      const slug = inferredCategory(link);
      if (!slug) return;
      const href = link.getAttribute('href') || '';
      if (!/shop|category=|collection/i.test(href) && !link.matches('.home-category-card a, .category-card a, .mega-menu a, .shop-category a')) return;
      const url = new URL(href || '/shop', window.location.origin);
      url.pathname = '/shop';
      url.searchParams.set('category', slug);
      link.setAttribute('href', `${url.pathname}${url.search}`);
      link.dataset.novaCategory = slug;
    });
  }

  function activeNavigationKey() {
    const url = currentUrl();
    const path = url.pathname;
    if (path === '/' || path === '/index.html') return 'home';
    if (path === '/compare') return 'compare';
    if (path === '/sets') return 'sets';
    if (path === '/bestsellers') return 'bestsellers';
    if (path === '/promotions') return 'promotions';
    if (path === '/contact') return 'contact';
    if (path === '/about') return 'about';
    if (path === '/account') return 'account';
    if (path === '/shop') {
      if (url.hash === '#shop-categories' || url.searchParams.has('category')) return 'categories';
      if (url.searchParams.get('sort') === 'newest') return 'latest';
      return 'shop';
    }
    if (path === '/cart' || path === '/checkout' || path === '/wishlist' || path === '/admin' || path.startsWith('/product/')) return 'shop';
    return '';
  }

  function navKeyForElement(element) {
    if (element.dataset.nav) return element.dataset.nav;
    const href = (element.getAttribute('href') || '').toLowerCase();
    if (/\/compare(?:[?#]|$)/.test(href)) return 'compare';
    if (/\/sets(?:[?#]|$)/.test(href)) return 'sets';
    if (/\/bestsellers(?:[?#]|$)/.test(href)) return 'bestsellers';
    if (/\/promotions(?:[?#]|$)/.test(href)) return 'promotions';
    if (/\/contact(?:[?#]|$)/.test(href)) return 'contact';
    if (/\/about(?:[?#]|$)/.test(href)) return 'about';
    if (/\/account(?:[?#]|$)/.test(href)) return 'account';
    if (/shop-categories|category=/.test(href)) return 'categories';
    if (/sort=newest/.test(href)) return 'latest';
    if (/\/shop(?:[?#]|$)/.test(href)) return 'shop';
    if (href === '/' || /home/.test(href)) return 'home';
    return '';
  }

  function syncActiveNavigation() {
    const key = activeNavigationKey();
    document.querySelectorAll('.site-header .primary-nav a, .site-header .primary-nav button[data-nav], .site-header [data-nav]').forEach(element => {
      const navKey = navKeyForElement(element);
      if (navKey && navKey === key) {
        element.setAttribute('aria-current', 'page');
        element.classList.add('is-active');
      } else {
        element.removeAttribute('aria-current');
        element.classList.remove('is-active');
      }
    });
  }

  function syncCategoryHeading() {
    const url = currentUrl();
    let slug = url.searchParams.get('category');
    if (!slug && url.hash.includes('category=')) {
      try { slug = new URLSearchParams(url.hash.split('?')[1] || '').get('category'); } catch (_) {}
    }
    const heading = document.querySelector('.shop-intro h1, .shop-page h1, .shop-header h1');
    if (heading && slug && CATEGORY_LABELS[slug]) heading.textContent = CATEGORY_LABELS[slug];
  }

  function sync() {
    normalizeCategoryLinks();
    syncActiveNavigation();
    syncCategoryHeading();
  }

  // Capture before the application's delegated navigation listener so a mislabelled
  // category URL is corrected before the router reads it.
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    const slug = inferredCategory(link);
    if (slug && (/category=/.test(link.getAttribute('href') || '') || link.dataset.novaCategory)) {
      const url = new URL(link.getAttribute('href') || '/shop', window.location.origin);
      url.pathname = '/shop';
      url.searchParams.set('category', slug);
      link.setAttribute('href', `${url.pathname}${url.search}`);
    }
    const nav = link.closest('.site-header .nav-link, .site-header .primary-nav a');
    if (nav) {
      document.querySelectorAll('.site-header .nav-link[aria-current], .site-header .primary-nav a[aria-current]').forEach(x => {
        x.removeAttribute('aria-current'); x.classList.remove('is-active');
      });
      nav.setAttribute('aria-current', 'page');
      nav.classList.add('is-active');
    }
    window.setTimeout(sync, 80);
  }, true);

  window.addEventListener('popstate', sync);
  window.addEventListener('hashchange', sync);
  window.addEventListener('pageshow', sync);
  document.addEventListener('DOMContentLoaded', sync, { once: true });

  const app = document.getElementById('app');
  if (app && 'MutationObserver' in window) {
    const observer = new MutationObserver(() => {
      window.requestAnimationFrame(sync);
    });
    observer.observe(app, { childList: true, subtree: true });
  }

  sync();
})();
