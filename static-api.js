/* Static demo API: answers the storefront's /api/* calls from local catalogue
   data (window.NOVA_STATIC). No server, no admin, simulated checkout only. */
(() => {
  'use strict';
  const DB = window.NOVA_STATIC || { categories: [], products: [] };
  const publicProducts = DB.products.filter(p => p.public);
  const bySlug = new Map(DB.products.map(p => [p.slug, p]));
  const variantOwner = new Map();
  for (const p of DB.products) for (const v of p.variants) variantOwner.set(v.id, { product: p, variant: v });

  const normalize = s => String(s || '')
    .replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک').replace(/[ة]/g, 'ه')
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[\u200c\u200d]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const haystack = p => normalize([p.title, p.summary, p.brand, p.categoryName,
    ...Object.values(p.attributes || {})].join(' '));
  const matchesQuery = (p, q) => {
    const tokens = normalize(q).split(' ').filter(t => t.length > 1);
    if (!tokens.length) return true;
    const hay = haystack(p);
    return tokens.every(t => hay.includes(t));
  };

  function listProducts(params) {
    let items = publicProducts.slice();
    const q = params.get('q') || '';
    if (q) items = items.filter(p => matchesQuery(p, q));
    const category = params.get('category') || '';
    if (category) items = items.filter(p => p.categorySlug === category);
    const availability = params.get('availability') || 'all';
    if (availability === 'in-stock') items = items.filter(p => p.inStock);
    if (availability === 'out-of-stock') items = items.filter(p => !p.inStock);
    const min = Number(params.get('min')), max = Number(params.get('max'));
    if (min > 0) items = items.filter(p => p.minPrice / 100 >= min);
    if (max > 0) items = items.filter(p => p.minPrice / 100 <= max);
    const colors = (params.get('color') || '').split(',').filter(Boolean);
    if (colors.length) items = items.filter(p => p.variants.some(v =>
      colors.some(c => normalize(v.options?.['رنگ'] || v.label).includes(normalize(c)) ||
                       normalize(c).includes(normalize(v.options?.['رنگ'] || '')))));
    const sort = params.get('sort') || 'featured';
    if (sort === 'newest') items.sort((a, b) => b.id - a.id);
    else if (sort === 'price_asc') items.sort((a, b) => a.minPrice - b.minPrice);
    else if (sort === 'price_desc') items.sort((a, b) => b.minPrice - a.minPrice);
    else if (sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    else items.sort((a, b) => (b.isFeatured - a.isFeatured) || (a.id - b.id));
    return { products: items, total: items.length };
  }

  function cartQuote(body) {
    const lines = [];
    for (const item of body.items || []) {
      const found = variantOwner.get(Number(item.variantId));
      if (!found) continue;
      const quantity = Math.min(10, Math.max(1, Number(item.quantity) || 1));
      const { product, variant } = found;
      lines.push({
        variantId: variant.id, slug: product.slug, title: product.title,
        variant: variant.label, quantity,
        unitPriceMinor: variant.priceMinor,
        lineTotalMinor: variant.priceMinor * quantity,
        currency: variant.currency || 'IRT',
        imageUrl: variant.options?.imageUrl || product.images?.[0]?.url || ''
      });
    }
    return { lines, subtotalMinor: lines.reduce((s, l) => s + l.lineTotalMinor, 0), currency: 'IRT' };
  }

  function assistant(body) {
    const message = String(body.message || '');
    const context = (body.contextProductIds || [])
      .map(id => DB.products.find(p => p.id === Number(id))).filter(Boolean);
    if (/مقایسه|فرق|تفاوت/.test(message) && context.length >= 2) {
      const cols = context.slice(0, 4);
      const attrKeys = [...new Set(cols.flatMap(p => Object.keys(p.attributes || {})))]
        .filter(k => k !== 'نوع داده').slice(0, 6);
      return {
        reply: 'این مقایسه بر اساس داده‌های نمایشی کاتالوگ است.',
        comparison: {
          products: cols,
          rows: [
            { label: 'قیمت نمونه', values: cols.map(p => p.minPrice) },
            { label: 'دسته', values: cols.map(p => p.categoryName || '—') },
            { label: 'برند', values: cols.map(p => p.brand || '—') },
            { label: 'موجودی نمایشی', values: cols.map(p => p.inStock ? 'موجود' : 'ناموجود') },
            ...attrKeys.map(k => ({ label: k, values: cols.map(p => p.attributes?.[k] || '—') }))
          ]
        },
        catalogCount: publicProducts.length
      };
    }
    // Budget like «تا ۴۰ میلیون» / «زیر 5 میلیون»
    let maxToman = 0;
    const budget = normalize(message).match(/(?:تا|زیر|حداکثر)\s*([\d.,]+)\s*(میلیون|هزار)?/);
    if (budget) {
      const n = Number(budget[1].replace(/,/g, ''));
      if (n > 0) maxToman = budget[2] === 'میلیون' ? n * 1e6 : budget[2] === 'هزار' ? n * 1e3 : n;
    }
    const cleaned = message
      .replace(/می‌خوام|میخوام|لطفا|لطفاً|پیشنهاد|برای|چی|چه|تا\s*[\d۰-۹.,]+\s*(میلیون|هزار)?/g, ' ')
      .trim();
    let found = publicProducts.filter(p => matchesQuery(p, cleaned || message));
    if (maxToman > 0) found = found.filter(p => p.minPrice / 100 <= maxToman);
    found.sort((a, b) => (b.isFeatured - a.isFeatured) || (a.id - b.id));
    return {
      reply: found.length
        ? 'این‌ها نزدیک‌ترین انتخاب‌های کاتالوگ نمایشی NOVA هستن؛ قیمت و موجودی نمونه‌اند.'
        : 'محصول دقیقی با این عبارت در کاتالوگ نمایشی پیدا نکردم.',
      products: found.slice(0, 4),
      totalMatched: found.length,
      catalogCount: publicProducts.length
    };
  }

  const json = (payload, status = 200) => new Response(JSON.stringify(payload), {
    status, headers: { 'content-type': 'application/json; charset=utf-8' }
  });

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const raw = typeof input === 'string' ? input : input?.url || '';
    let url;
    try { url = new URL(raw, location.origin); } catch { return realFetch(input, options); }
    if (!url.pathname.startsWith('/api/')) return realFetch(input, options);
    const body = (() => { try { return JSON.parse(options.body || '{}'); } catch { return {}; } })();
    if (url.pathname === '/api/storefront')
      return Promise.resolve(json({ categories: DB.categories }));
    if (url.pathname === '/api/products')
      return Promise.resolve(json(listProducts(url.searchParams)));
    if (url.pathname.startsWith('/api/products/')) {
      const product = bySlug.get(decodeURIComponent(url.pathname.slice('/api/products/'.length)));
      return Promise.resolve(product ? json({ product })
        : json({ error: 'این محصول در کاتالوگ نمایشی پیدا نشد.' }, 404));
    }
    if (url.pathname === '/api/cart/quote') return Promise.resolve(json(cartQuote(body)));
    if (url.pathname === '/api/assistant/chat') return Promise.resolve(json(assistant(body)));
    return Promise.resolve(json({ error: 'این بخش در نسخه نمایشی فعال نیست.' }, 404));
  };
})();
