const app = document.querySelector('#app');
const searchDialog = document.querySelector('#search-dialog');
const searchInput = document.querySelector('#search-input');
const searchResults = document.querySelector('#search-results');
const cartCount = document.querySelector('#cart-count');
const toastRegion = document.querySelector('#toast-region');
const drawer = document.querySelector('#cart-drawer');
const CART_KEY = 'nova-store-cart-v2';
const WISHLIST_KEY = 'nova-store-wishlist-v1';
const THEME_KEY = 'nova-store-theme-v1';
const DEMO_ACCOUNT_KEY = 'nova-store-demo-account-v1';
const COMPARE_KEY = 'nova-store-compare-v1';
const RECENT_KEY = 'nova-store-recent-v1';
const CONTACT_TELEGRAM = 'https://t.me/The_Mohamadreza1';
const CONTACT_EMAIL = 'novaworld.office@gmail.com';
let storefront = null;
let searchTimer = null;
let activeProduct = null;
let navOpenTimer = null;
let lastCartFocus = null;
let heroAutoplayTimer = null;
let heroVisibilityHandler = null;
let heroCurrentIndex = 0;
let novaWorldController = null;
/* Static demo: hash routing so the SPA works under the /nova2/ Pages subpath. */
const routeFull = () => location.hash.startsWith('#/') ? location.hash.slice(1) : '/';
const routeUrl = () => new URL(routeFull(), location.origin);
const routePath = () => routeUrl().pathname;
const routeSearch = () => routeUrl().search;
const routeHash = () => routeUrl().hash;

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const numberFa = value => new Intl.NumberFormat('fa-IR').format(Number(value) || 0);
const money = (minor, currency = 'IRT') => {
  const amount = (Number(minor) || 0) / 100;
  if (currency === 'IRT') return `${numberFa(Math.round(amount))} تومان`;
  try { return new Intl.NumberFormat('fa-IR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount); }
  catch { return `${numberFa(amount)} ${currency}`; }
};
function displayVariantLabel(value = '') {
  return String(value)
    .replace(/\bSet of 3\b/gi, 'بسته ۳ عددی')
    .replace(/\bTactile\b/gi, 'لمسی')
    .replace(/\bLinear\b/gi, 'خطی')
    .replace(/\bStandard\b/gi, 'معمولی')
    .replace(/\bCompact\b/gi, 'جمع‌وجور')
    .replace(/\bSlim\b/gi, 'باریک')
    .replace(/\bLarge\b/gi, 'بزرگ')
    .replace(/\bClassic\b/gi, 'کلاسیک')
    .replace(/\bWide\b/gi, 'عریض')
    .replace(/(\d+(?:\.\d+)?)\s*mm\b/gi, (_, n) => `${numberFa(n)} میلی‌متر`)
    .replace(/(\d+)\s*ml\b/gi, (_, n) => `${numberFa(n)} میلی‌لیتر`)
    .replace(/(\d+)\s*L\b/g, (_, n) => `${numberFa(n)} لیتر`)
    .replace(/(\d+)\s*pcs\b/gi, (_, n) => `بسته ${numberFa(n)} عددی`)
    .replace(/([·\s])M$/i, '$1سایز متوسط');
}
const readList = key => { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
const writeList = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { toast('مرورگر نتوانست این تغییر را ذخیره کند.'); } };
const getCart = () => readList(CART_KEY).filter(item => Number.isSafeInteger(item?.variantId) && item.variantId > 0 && Number.isSafeInteger(item?.quantity) && item.quantity > 0 && item.quantity <= 10);
const getWishlist = () => readList(WISHLIST_KEY).filter(id => Number.isSafeInteger(id) && id > 0);
const getCompareIds = () => readList(COMPARE_KEY).map(Number).filter(id => Number.isSafeInteger(id) && id > 0).slice(0,4);
const getRecentIds = () => readList(RECENT_KEY).map(Number).filter(id => Number.isSafeInteger(id) && id > 0).slice(0,8);
function getDemoAccount(){try{const value=JSON.parse(localStorage.getItem(DEMO_ACCOUNT_KEY)||'null');return value&&typeof value.email==='string'?value:null;}catch{return null;}}
const safeUrl = value => { try { const url = new URL(value, location.origin); return ['http:','https:'].includes(url.protocol) ? url.href : (String(value).startsWith('data:image/') ? String(value) : ''); } catch { return ''; } };

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...(options.body ? {'content-type':'application/json'} : {}), ...(options.headers || {}) } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `خطا در ارتباط با سرور (${response.status})`);
  return payload;
}
function toast(message) {
  const item = document.createElement('div'); item.className = 'toast'; item.textContent = message;
  toastRegion.append(item); window.setTimeout(() => item.remove(), 2800);
}
function updateCartBadge() {
  const count = getCart().reduce((sum,item) => sum + item.quantity,0);
  cartCount.textContent = numberFa(count); cartCount.setAttribute('aria-label',`${numberFa(count)} کالا در سبد خرید`);
}
function productFallback(product,index=0) {
  const image=product?.images?.[index]||product?.images?.[0];
  const fallback=image?.fallbackUrl||image?.localFallbackUrl||'';
  return fallback?safeUrl(fallback):'';
}
function productMedia(url,alt,className='') {
  const clean=safeUrl(url||'');
  if(!clean)return `<span class="product-placeholder ${className}" role="img" aria-label="تصویر اختصاصی این کالا هنوز ثبت نشده"><strong>N</strong><small>تصویر در حال تأمین</small></span>`;
  return `<img class="${escapeHtml(className)}" src="${escapeHtml(clean)}" alt="${escapeHtml(alt||'تصویر محصول NOVA')}" loading="lazy" decoding="async">`;
}
function productImage(product,index=0,overrideUrl='') {
  const image=product.images?.[index]||product.images?.[0];
  const url=overrideUrl||image?.url;
  const fallback=productFallback(product,index);
  const primary=safeUrl(url||'');
  if(!primary)return `<span class="product-placeholder" role="img" aria-label="تصویر اختصاصی این کالا هنوز ثبت نشده"><strong>N</strong><small>تصویر در حال تأمین</small></span>`;
  return `<img src="${escapeHtml(primary)}" ${fallback?`data-fallback="${escapeHtml(fallback)}"`:''} alt="${escapeHtml(image?.alt||product.title)}" loading="lazy" decoding="async">`;
}
function favoriteButton(product) {
  const saved = getWishlist().includes(product.id);
  return `<button class="product-favorite" type="button" data-wishlist="${product.id}" aria-label="${saved?'حذف از علاقه‌مندی‌ها':'افزودن به علاقه‌مندی‌ها'}" aria-pressed="${saved}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 8.8c0 5.2-8.5 10.1-8.5 10.1S3.5 14 3.5 8.8A4.3 4.3 0 0 1 12 6.7a4.3 4.3 0 0 1 8.5 2.1Z"/></svg></button>`;
}
function card(product,presentation={}) {
  const quickVariant = product.variants?.find(v => v.available);
  const price = product.minPrice ?? quickVariant?.priceMinor ?? 0;
  const cardClass = presentation.className ? ` ${escapeHtml(presentation.className)}` : '';
  return `<article class="product-card${cardClass}">
    <a class="product-image" href="/product/${encodeURIComponent(product.slug)}" aria-label="مشاهده ${escapeHtml(product.title)}">${productImage(product,0,presentation.imageUrl||'')}
      <span class="product-badges"><span class="product-badge">نمونه نمایشی</span>${product.isFeatured?'<span class="product-badge is-muted">منتخب NOVA</span>':''}</span>
    </a>${favoriteButton(product)}
    <div class="product-card-info"><h3><a href="/product/${encodeURIComponent(product.slug)}">${escapeHtml(product.title)}</a></h3><span class="product-price">${escapeHtml(money(price,product.variants?.[0]?.currency||'IRT'))}</span><p class="product-description">${escapeHtml(product.summary||'')}</p>
      <div class="product-card-meta"><span>${product.inStock?'موجود در انبار':'ناموجود'}</span>${quickVariant?`<button class="quick-add" type="button" data-add-variant="${quickVariant.id}">افزودن به سبد خرید +</button>`:`<a class="quick-add" href="/product/${encodeURIComponent(product.slug)}">مشاهده جزئیات</a>`}<button class="compare-mini" type="button" data-compare-id="${product.id}" aria-pressed="${getCompareIds().includes(product.id)}">${getCompareIds().includes(product.id)?'✓ در مقایسه':'مقایسه +'}</button></div>
    </div>
  </article>`;
}
function emptyState(title='هنوز چیزی اینجا نیست',message='برای شروع، محصولات فروشگاه را ببینید.') {
  return `<div class="empty-page"><div class="empty-symbol">N</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><a class="button" href="/shop">رفتن به فروشگاه <span>←</span></a></div>`;
}
function productGrid(products,options={}) { return products.length ? `<div class="product-grid ${escapeHtml(options.className||'')}">${products.map(product=>card(product,options.presentation?.[product.slug]||{})).join('')}</div>` : `<div class="shop-empty"><h3>محصولی پیدا نشد</h3><p>عبارت جست‌وجو یا فیلترها را تغییر دهید.</p><button class="text-link" type="button" data-clear-filters>پاک‌کردن فیلترها</button></div>`; }

function homeTemplate(data,allProducts=[]) {
  const categoryBySlug=new Map((data.categories||[]).map(category=>[category.slug,category]));
  const categoryPresentation=[
    {slug:'fashion',title:'پوشاک و اکسسوری',description:'جزئیات کوچک، استایل متمایز',image:NOVA_IMAGES['home-category-fashion.webp'],fallback:NOVA_IMAGES['home-category-fashion.webp'],source:'تصویر محلی NOVA'},
    {slug:'home-living',title:'خانه و زندگی',description:'گرمای خانه در جزئیات',image:NOVA_IMAGES['home-category-home.webp'],fallback:NOVA_IMAGES['home-category-home.webp'],source:'تصویر محلی NOVA'},
    {slug:'technology',title:'تکنولوژی',description:'ابزارهای هوشمند روزمره',image:NOVA_IMAGES['home-category-tech.webp'],fallback:NOVA_IMAGES['home-category-tech.webp'],source:'تصویر محلی NOVA'},
    {slug:'travel',title:'لوازم سفر',description:'همراه مطمئن مسیرهای تازه',image:NOVA_IMAGES['home-category-travel.webp'],fallback:NOVA_IMAGES['home-category-travel.webp'],source:'تصویر محلی NOVA'}
  ].filter(item=>categoryBySlug.has(item.slug));
  const productBySlug=new Map(allProducts.map(product=>[product.slug,product]));
  const preferredSlugs=['jbl-tune-520bt','bluetooth-speaker','desk-lamp','laptop-backpack','wireless-mouse','smart-watch'];
  const selectedProducts=preferredSlugs.map(slug=>productBySlug.get(slug)).filter(Boolean);
  for(const product of allProducts){if(selectedProducts.length>=6)break;if(!selectedProducts.some(item=>item.id===product.id))selectedProducts.push(product);}
  const categoryCards=categoryPresentation.map(item=>{
    const category=categoryBySlug.get(item.slug);
    return `<a class="home-category-card" href="/shop?category=${encodeURIComponent(item.slug)}" aria-label="مشاهده دسته ${escapeHtml(item.title)}">
      <img class="home-category-image" src="${item.image}" data-fallback="${item.fallback}" alt="" loading="lazy" decoding="async">
      <span class="home-category-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.description)}</small></span>
      <span class="home-category-arrow" aria-hidden="true">←</span>
    </a>`;
  }).join('');
  const slides=[
    {id:'headphones',slug:'wireless-headphones',photo:NOVA_IMAGES['home-hero-headphones.webp'],mobilePhoto:NOVA_IMAGES['home-headphones.webp'],fallback:NOVA_IMAGES['home-headphones.webp'],alt:'هدفون بی‌سیم مشکی با طراحی مینیمال در چیدمان استودیویی گرم',label:'مجموعه محصولات منتخب',title:'انتخاب‌هایی فراتر از انتظار',description:'کیفیت بی‌نظیر، طراحی مدرن، تجربه‌ای متفاوت'},
    {id:'playstation',slug:'playstation-5-console',photo:NOVA_IMAGES['home-hero-playstation-wide.webp'],mobilePhoto:NOVA_IMAGES['home-hero-playstation-tight.webp'],fallback:NOVA_IMAGES['home-hero-playstation.webp'],alt:'کنسول پلی‌استیشن ۵ اسلیم به همراه دسته دوال‌سنس؛ تصویر محلی با قاب کامل',label:'محصول منتخب NOVA',title:'قدرت بازی، فراتر از انتظار',description:'تجربه‌ای متفاوت از سرگرمی و فناوری'}
  ];
  const heroSlides=slides.map((slide,index)=>`<article class="home-hero-slide ${index===0?'is-active':''}" data-hero-slide="${index}" data-hero-product="${escapeHtml(slide.slug)}" aria-roledescription="اسلاید" aria-label="${numberFa(index+1)} از ${numberFa(slides.length)}" aria-hidden="${index!==0}" ${index!==0?'inert':''}>
      <picture class="home-hero-picture">${slide.mobilePhoto?`<source media="(max-width:760px)" srcset="${slide.mobilePhoto}">`:''}<img class="home-hero-photo" src="${slide.photo}" ${slide.fallback?`data-fallback="${slide.fallback}"`:""} alt="${escapeHtml(slide.alt)}" decoding="async" ${index===0?'fetchpriority="high"':'loading="lazy"'}></picture>
      <div class="home-hero-overlay" aria-hidden="true"></div>
      <div class="home-hero-content">
        <span class="home-hero-label">${escapeHtml(slide.label)}</span>
        <h1>${escapeHtml(slide.title)}</h1>
        <p>${escapeHtml(slide.description)}</p>
        <div class="home-hero-actions"><a class="home-primary-button" href="/product/${encodeURIComponent(slide.slug)}">مشاهده محصول <span aria-hidden="true">←</span></a><a class="home-secondary-button" href="/shop">مشاهده فروشگاه</a></div>
      </div>
    </article>`).join('');
  const heroDots=slides.map((slide,index)=>`<button class="home-hero-dot ${index===0?'is-active':''}" type="button" data-hero-go="${index}" aria-label="نمایش ${index===0?'هدفون NOVA':'پلی‌استیشن ۵'}" aria-pressed="${index===0}"><span>${index===0?'هدفون':'PS5'}</span></button>`).join('');
  return `<section class="home-hero" data-hero-carousel aria-roledescription="چرخانه محصولات" aria-label="محصولات منتخب NOVA" tabindex="0">
      <div class="home-hero-slides">${heroSlides}</div>
      <button class="home-hero-arrow home-hero-arrow-prev" type="button" data-hero-prev aria-label="اسلاید قبلی">‹</button>
      <button class="home-hero-arrow home-hero-arrow-next" type="button" data-hero-next aria-label="اسلاید بعدی">›</button>
      <div class="home-hero-pagination" role="group" aria-label="انتخاب اسلاید">${heroDots}</div><span class="sr-only" data-hero-status aria-live="polite">در حال نمایش هدفون NOVA</span>
    </section>
    <section class="nova-scroll-world" data-nova-scroll-world aria-label="تجربه تعاملی و سه‌بعدی NOVA">
      <div class="nova-world-sticky">
        <div class="nova-world-atmosphere" aria-hidden="true"><span></span><span></span><span></span></div>
        <div class="nova-world-topline"><span>NOVA / THE OBJECT EXPERIENCE</span><span data-world-counter>۰۱ — ۰۴</span></div>
        <div class="nova-world-copy" aria-live="polite">
          <article class="nova-world-copy-step is-active" data-world-copy="0"><span class="nova-world-kicker">01 / SOUND, REIMAGINED</span><h2>جزئیات را<br><em>از نزدیک</em> تجربه کن.</h2><p>از یک نگاه ساده فراتر برو؛ طراحی، فرم و حس هر انتخاب را در یک صحنه زنده کشف کن.</p><a class="nova-world-link" href="/product/jbl-tune-520bt">کشف تجربه صوتی <span>←</span></a></article>
          <article class="nova-world-copy-step" data-world-copy="1"><span class="nova-world-kicker">02 / PLAY WITHOUT LIMITS</span><h2>قدرتی که<br><em>دیده می‌شود.</em></h2><p>فناوری را فقط در فهرست مشخصات نبین؛ با یک روایت تصویری وارد دنیای محصول شو.</p><a class="nova-world-link" href="/product/playstation-5-console">مشاهده محصول <span>←</span></a></article>
          <article class="nova-world-copy-step" data-world-copy="2"><span class="nova-world-kicker">03 / OBJECTS FOR LIVING</span><h2>برای هر فضا،<br><em>انتخابی دقیق.</em></h2><p>از تکنولوژی تا خانه و سفر؛ مجموعه‌ها را با نگاهی تازه مرور کن.</p><a class="nova-world-link" href="/shop">مرور مجموعه‌ها <span>←</span></a></article>
          <article class="nova-world-copy-step" data-world-copy="3"><span class="nova-world-kicker">04 / YOUR NEXT DISCOVERY</span><h2>انتخاب بعدی<br><em>از اینجا شروع می‌شود.</em></h2><p>در کاتالوگ NOVA بگرد و محصولی را پیدا کن که با نیازت هماهنگ است.</p><a class="nova-world-link" href="/shop">ورود به فروشگاه <span>←</span></a></article>
        </div>
        <div class="nova-world-stage" data-world-stage aria-hidden="true">
          <canvas class="nova-world-webgl" data-world-webgl aria-hidden="true"></canvas>
          <div class="nova-world-orbit nova-world-orbit-a"></div><div class="nova-world-orbit nova-world-orbit-b"></div>
          <div class="nova-world-platform"><span></span><i></i></div>
          <figure class="nova-world-object is-active" data-world-object="0"><div class="nova-world-object-frame"><img src="${NOVA_IMAGES['home-hero-headphones.webp']}" alt="" loading="lazy" decoding="async"></div><figcaption>PURE SOUND / 01</figcaption></figure>
          <figure class="nova-world-object" data-world-object="1"><div class="nova-world-object-frame"><img src="${NOVA_IMAGES['home-hero-playstation-wide.webp']}" alt="" loading="lazy" decoding="async"></div><figcaption>PLAY / 02</figcaption></figure>
          <figure class="nova-world-object nova-world-object-categories" data-world-object="2"><div class="nova-world-category-stack"><img src="${NOVA_IMAGES['home-category-tech.webp']}" alt="" loading="lazy" decoding="async"><img src="${NOVA_IMAGES['home-category-home.webp']}" alt="" loading="lazy" decoding="async"><img src="${NOVA_IMAGES['home-category-travel.webp']}" alt="" loading="lazy" decoding="async"></div><figcaption>DISCOVER / 03</figcaption></figure>
          <div class="nova-world-final-mark" data-world-object="3"><span>N</span><small>MAKE ROOM FOR BETTER CHOICES</small></div>
        </div>
        <div class="nova-world-footer"><span>برای ادامه، اسکرول کن</span><div class="nova-world-progress"><i data-world-progress></i></div><span>SCROLL TO EXPLORE ↓</span></div>
      </div>
      <div class="nova-world-scroll-space" aria-hidden="true"></div>
    </section>
    <section class="home-benefits" aria-label="اطلاعات خدمات فروشگاه">
      <div class="home-benefit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/></svg><span><strong>اطلاعات ارسال</strong><small>پس از راه‌اندازی اعلام می‌شود</small></span></div>
      <div class="home-benefit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/></svg><span><strong>بازگشت کالا</strong><small>سیاست هنوز تعریف نشده است</small></span></div>
      <div class="home-benefit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 8.7 8 11 4.6-2.3 8-6 8-11V5l-8-3Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/></svg><span><strong>پرداخت آزمایشی</strong><small>بدون تراکنش واقعی</small></span></div>
      <div class="home-benefit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13v-2a8 8 0 0 1 16 0v2"/><path d="M4 13h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4Z"/><path d="M17 19c-1 2-3 3-5 3"/></svg><span><strong>پشتیبانی مشتریان</strong><small>از طریق تلگرام و ایمیل</small></span></div>
    </section>
    <section class="home-section home-categories" id="home-categories">
      <div class="home-section-heading"><h2><i aria-hidden="true"></i>مجموعه‌های ویژه</h2><a href="/shop#shop-categories">مشاهده همه <span aria-hidden="true">←</span></a></div>
      <div class="home-category-grid">${categoryCards}</div>
    </section>
    <section class="home-section home-products" id="home-products">
      <div class="home-section-heading"><h2><i aria-hidden="true"></i>محصولات منتخب</h2><a href="/shop?sort=featured">مشاهده همه <span aria-hidden="true">←</span></a></div>
      ${productGrid(selectedProducts,{className:'home-product-grid'})}
    </section>
    <section class="home-section home-popular" aria-labelledby="home-popular-title">
      <div class="home-section-heading"><div><h2 id="home-popular-title"><i aria-hidden="true"></i>محبوب‌های منتخب NOVA</h2><p>انتخاب تحریریه برای مرور سریع؛ نه رتبه‌بندی فروش واقعی.</p></div><a href="/bestsellers">مشاهده مجموعه <span aria-hidden="true">←</span></a></div>
      ${productGrid(['playstation-5-console','jbl-tune-520bt','logitech-g102','smart-watch'].map(slug=>productBySlug.get(slug)).filter(Boolean),{className:'home-popular-grid'})}
    </section>
    <section class="home-section home-curation" aria-labelledby="home-curation-title">
      <div class="home-section-heading"><div><h2 id="home-curation-title"><i aria-hidden="true"></i>پیشنهادهای ویژه NOVA</h2><p>انتخاب‌های موضوعی برای الهام گرفتن؛ بدون تخفیف یا ادعای فروش ساختگی.</p></div><a href="/promotions">دیدن همه انتخاب‌ها <span aria-hidden="true">←</span></a></div>
      <div class="home-curation-grid">
        <a class="home-curation-card home-curation-audio" href="/product/jbl-tune-520bt"><img class="home-curation-image" src="${NOVA_IMAGES['home-hero-headphones.webp']}" data-fallback="${NOVA_IMAGES['home-headphones.webp']}" alt="" loading="lazy" decoding="async"><span class="home-curation-kicker">SOUND & FOCUS</span><strong>لحظه‌ای برای خودت</strong><small>انتخاب‌های صوتی برای موسیقی، تمرکز و استراحت</small><span class="home-curation-arrow" aria-hidden="true">←</span></a>
        <a class="home-curation-card home-curation-play" href="/product/playstation-5-console"><img class="home-curation-image" src="${NOVA_IMAGES['home-hero-playstation-wide.webp']}" data-fallback="${NOVA_IMAGES['playstation-5-console.webp']}" alt="" loading="lazy" decoding="async"><span class="home-curation-kicker">PLAY & EXPLORE</span><strong>وقت تجربه‌های تازه</strong><small>فناوری و سرگرمی برای لحظه‌های متفاوت</small><span class="home-curation-arrow" aria-hidden="true">←</span></a>
        <a class="home-curation-card home-curation-travel" href="/product/laptop-backpack"><img class="home-curation-image" src="https://lilianmode.ir/storage/uploads/2024/09/img/%DA%A9%D9%88%D9%84%D9%87-%D9%BE%D8%B4%D8%AA%DB%8C-%D9%84%D9%BE-%D8%AA%D8%A7%D9%BE-%D8%AF%D9%84%D8%B3%DB%8C-%D9%85%D8%AF%D9%84-%D8%B3%DA%A9%D9%88%D8%B1%D9%81%D9%84%D9%BE-%D8%B2%D8%B1%D8%AF-7.webp" alt="" loading="lazy" decoding="async"><span class="home-curation-kicker">READY TO GO</span><strong>همراه مسیرهای تازه</strong><small>انتخاب‌هایی برای جابه‌جایی و سفر روزمره</small><span class="home-curation-arrow" aria-hidden="true">←</span></a>
        <a class="home-curation-card home-curation-living" href="/product/desk-lamp"><img class="home-curation-image" src="https://www.technolife.com/image/color_image_TLP-41577_ffffff_e92831c9-dca5-424a-8c99-f9960a3916d1.png" alt="" loading="lazy" decoding="async"><span class="home-curation-kicker">HOME & DETAILS</span><strong>آرامش در جزئیات</strong><small>نور و اکسسوری‌هایی برای فضای شخصی</small><span class="home-curation-arrow" aria-hidden="true">←</span></a>
      </div>
    </section>`;
}
function populateNavigationMenu(categories = []) {
  const menu = document.querySelector('#mega-menu-links');
  if (!menu) return;
  const available = new Map(categories.map(category=>[category.slug,category]));
  const columns = [
    {slug:'fashion',title:'پوشاک و اکسسوری',description:'پوشیدنی‌ها و جزئیات روزمره',image:NOVA_IMAGES['home-category-fashion.webp'],fallback:NOVA_IMAGES['home-category-fashion.webp'],links:[['همه پوشاک و اکسسوری','/shop?category=fashion'],['کیف و اکسسوری شخصی','/shop?category=personal'],['عینک و اکسسوری','/shop?q='+encodeURIComponent('عینک')]]},
    {slug:'home-living',title:'خانه و زندگی',description:'نور، دکور و فضای کار',image:NOVA_IMAGES['home-category-home.webp'],fallback:NOVA_IMAGES['home-category-home.webp'],links:[['همه خانه و زندگی','/shop?category=home-living'],['چراغ و روشنایی','/shop?q='+encodeURIComponent('چراغ')],['دکور و گلدان','/shop?q='+encodeURIComponent('گلدان')],['لوازم میز کار','/shop?category=desk']]},
    {slug:'technology',title:'تکنولوژی',description:'ابزارهای هوشمند و دیجیتال',image:NOVA_IMAGES['home-category-tech.webp'],fallback:NOVA_IMAGES['home-category-tech.webp'],links:[['همه محصولات تکنولوژی','/shop?category=technology'],['هدفون و صدا','/shop?q='+encodeURIComponent('هدفون')],['اسپیکر','/shop?q='+encodeURIComponent('اسپیکر')],['کنسول پلی‌استیشن ۵','/product/playstation-5-console']]},
    {slug:'travel',title:'لوازم سفر',description:'همراهان مسیرهای تازه',image:NOVA_IMAGES['home-category-travel.webp'],fallback:NOVA_IMAGES['home-category-travel.webp'],links:[['همه لوازم سفر','/shop?category=travel'],['کوله‌پشتی','/shop?q='+encodeURIComponent('کوله')],['نظم‌دهنده‌های سفر','/shop?q='+encodeURIComponent('سفر')]]}
  ].filter(column=>available.has(column.slug));
  const quickLinks = `<div class="mega-menu-primary"><a href="/shop">همه محصولات <span>مشاهده کاتالوگ</span></a><a href="/shop?sort=newest">تازه‌رسیده‌ها <span>محصولات جدید</span></a><a href="/shop?sort=featured">منتخب‌های NOVA <span>انتخاب‌های نمایشی</span></a><a href="/bestsellers">پرفروش‌ها <span>پس از ثبت فروش واقعی</span></a><a href="/promotions">پیشنهادهای ویژه <span>انتخاب‌های موضوعی NOVA</span></a></div>`;
  const categoryCards = columns.map(column=>`<section class="mega-menu-category">
    <a class="mega-menu-category-head" href="/shop?category=${encodeURIComponent(column.slug)}"><img src="${column.image}" data-fallback="${column.fallback}" alt="" loading="lazy" decoding="async"><span><strong>${escapeHtml(column.title)}</strong><small>${escapeHtml(column.description)}</small></span><i aria-hidden="true">←</i></a>
    <div class="mega-menu-subcategory-links">${column.links.map(([label,href])=>`<a href="${href}">${escapeHtml(label)}</a>`).join('')}</div>
  </section>`).join('');
  menu.innerHTML = `${quickLinks}<div class="mega-menu-category-grid">${categoryCards}</div>`;
}
async function hydrateNavigation() {
  if (!storefront) storefront = await api('/api/storefront');
  populateNavigationMenu(storefront.categories || []);
}
function destroyHeroCarousel(){
  if(heroAutoplayTimer){clearInterval(heroAutoplayTimer);heroAutoplayTimer=null;}
  if(window.novaHeroResumeTimer){clearTimeout(window.novaHeroResumeTimer);window.novaHeroResumeTimer=null;}
  if(heroVisibilityHandler){document.removeEventListener('visibilitychange',heroVisibilityHandler);heroVisibilityHandler=null;}
}
function initHeroCarousel(){
  destroyHeroCarousel();
  const root=document.querySelector('[data-hero-carousel]');
  if(!root)return;
  const slides=[...root.querySelectorAll('[data-hero-slide]')];
  const controls=[...root.querySelectorAll('[data-hero-go]')];
  if(slides.length<2)return;
  let current=0,pointerStart=null,hovered=false,focused=false,manualPause=false,resumeTimer=null;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile=window.matchMedia('(max-width: 700px)').matches;
  const announce= root.querySelector('[data-hero-status]');
  const clearAutoplay=()=>{if(heroAutoplayTimer){clearInterval(heroAutoplayTimer);heroAutoplayTimer=null;}};
  const show=(next)=>{
    current=(next+slides.length)%slides.length;heroCurrentIndex=current;
    slides.forEach((slide,index)=>{const active=index===current;slide.classList.toggle('is-active',active);slide.setAttribute('aria-hidden',String(!active));slide.inert=!active;});
    controls.forEach((button,index)=>{const active=index===current;button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));});
    if(announce)announce.textContent=current===0?'در حال نمایش هدفون NOVA':'در حال نمایش پلی‌استیشن ۵';
  };
  const start=()=>{
    if(reduced||mobile||hovered||focused||manualPause||document.hidden||heroAutoplayTimer)return;
    heroAutoplayTimer=window.setInterval(()=>show(current+1),7600);
  };
  const stop=()=>clearAutoplay();
  const interact=(next)=>{
    show(next);manualPause=true;stop();clearTimeout(resumeTimer);
    resumeTimer=window.setTimeout(()=>{manualPause=false;start();},9000);window.novaHeroResumeTimer=resumeTimer;
  };
  root.querySelector('[data-hero-prev]')?.addEventListener('click',()=>interact(current-1));
  root.querySelector('[data-hero-next]')?.addEventListener('click',()=>interact(current+1));
  controls.forEach(button=>button.addEventListener('click',()=>interact(Number(button.dataset.heroGo))));
  root.addEventListener('pointerenter',()=>{hovered=true;stop();});
  root.addEventListener('pointerleave',()=>{hovered=false;start();});
  root.addEventListener('focusin',()=>{focused=true;stop();});
  root.addEventListener('focusout',event=>{if(!root.contains(event.relatedTarget)){focused=false;window.setTimeout(start,0);}});
  root.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'){event.preventDefault();interact(current+1);}
    else if(event.key==='ArrowRight'){event.preventDefault();interact(current-1);}
  });
  root.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')pointerStart=event.clientX;},{passive:true});
  root.addEventListener('pointerup',event=>{if(pointerStart===null)return;const delta=event.clientX-pointerStart;pointerStart=null;if(Math.abs(delta)>48)interact(current+(delta<0?1:-1));},{passive:true});
  heroVisibilityHandler=()=>{if(document.hidden)stop();else start();};
  document.addEventListener('visibilitychange',heroVisibilityHandler);
  show(0);start();
  root.dataset.autoplay='enabled';
  root.dataset.mobileAutoplay='disabled';
}
async function renderHome() {
  const data = storefront || await api('/api/storefront'); storefront = data;
  const catalog = await api('/api/products?sort=featured');
  populateNavigationMenu(data.categories || []);
  app.innerHTML = homeTemplate(data,catalog.products||[]);
  initHeroCarousel();
  initNOVAScrollWorld();
  document.title = 'NOVA — انتخاب‌هایی فراتر از انتظار';
}
function getCurrentFilters() {
  const url = routeUrl(), params = url.searchParams;
  return { q:params.get('q')||'', category:params.get('category')||'', sort:params.get('sort')||'featured', availability:params.get('availability')||'all', min:params.get('min')||'', max:params.get('max')||'', colors:(params.get('color')||'').split(',').filter(Boolean) };
}
function filterParams(filters) {
  const p = new URLSearchParams();
  for (const key of ['q','category','sort','availability','min','max']) if (filters[key]!==undefined && String(filters[key]).trim() && !(key==='availability'&&filters[key]==='all') && !(key==='sort'&&filters[key]==='featured')) p.set(key,String(filters[key]).trim());
  if (filters.colors?.length) p.set('color',filters.colors.join(','));
  return p;
}
const colorOptions=[['مشکی','#252722'],['کرم','#e6ddc9'],['زیتونی','#747a4a'],['قهوه‌ای','#75533d'],['خاکی','#b5a386'],['سنگی','#98988b'],['نقره‌ای','#b6bbb7'],['آبی خاکستری','#73858a']];
function activeChips(f) {
  const chips=[];
  if (f.q) chips.push(['q',`جست‌وجو: ${f.q}`]);
  if (f.category) chips.push(['category',storefront?.categories?.find(c=>c.slug===f.category)?.name||f.category]);
  if (f.min) chips.push(['min',`از ${f.min} تومان`]);
  if (f.max) chips.push(['max',`تا ${f.max} تومان`]);
  if (f.availability!=='all') chips.push(['availability',f.availability==='in-stock'?'فقط کالاهای موجود':'کالاهای ناموجود']);
  for (const c of f.colors) chips.push([`color:${c}`,`رنگ: ${c}`]);
  return chips.length?`<div class="active-filters">${chips.map(([key,label])=>`<span class="filter-chip">${escapeHtml(label)}<button type="button" data-remove-filter="${escapeHtml(key)}" aria-label="حذف فیلتر">×</button></span>`).join('')}<button class="filter-reset" type="button" data-clear-filters>پاک‌کردن همه</button></div>`:'';
}
async function renderShop() {
  const f=getCurrentFilters();
  const params=filterParams(f); const data=await api(`/api/products?${params}`);
  if (!storefront) storefront=await api('/api/storefront');
  const cats=storefront.categories||[];
  app.innerHTML=`<section class="content-section">
    <div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><span>فروشگاه</span></div>
    <div class="shop-intro"><span class="section-kicker">NOVA · مجموعه منتخب</span><h1>محصولات منتخب</h1><p>منتخبی از محصولات نمایشی NOVA را بر اساس دسته، رنگ، قیمت و وضعیت موجودی بررسی کنید. اطلاعات این کاتالوگ آزمایشی است.</p></div>
    <div class="shop-category-rail" id="shop-categories"><a class="category-chip ${!f.category?'is-active':''}" href="/shop">همه دسته‌ها</a>${cats.map(c=>`<a class="category-chip ${f.category===c.slug?'is-active':''}" href="/shop?category=${encodeURIComponent(c.slug)}">${escapeHtml(c.name)}</a>`).join('')}</div>
    <div class="shop-layout"><aside class="filter-panel"><div class="filter-head"><strong>فیلتر محصولات</strong><div class="filter-head-actions"><button class="filter-toggle" type="button" aria-expanded="true">بستن فیلترها</button><button class="filter-reset" type="button" data-clear-filters>حذف همه</button></div></div><form id="filter-form" class="filter-body">
      <div class="filter-group"><h3>بازه قیمت (تومان)</h3><div class="price-fields"><label>حداقل<input name="min" type="number" min="0" step="1" placeholder="۰" value="${escapeHtml(f.min)}"></label><label>حداکثر<input name="max" type="number" min="0" step="1" placeholder="۵٬۰۰۰٬۰۰۰" value="${escapeHtml(f.max)}"></label></div></div>
      <div class="filter-group"><h3>موجودی</h3><div class="check-list"><label class="check-row"><input type="radio" name="availability" value="all" ${f.availability==='all'?'checked':''}> همه کالاها</label><label class="check-row"><input type="radio" name="availability" value="in-stock" ${f.availability==='in-stock'?'checked':''}> فقط موجودها</label><label class="check-row"><input type="radio" name="availability" value="out-of-stock" ${f.availability==='out-of-stock'?'checked':''}> ناموجودها</label></div></div>
      <div class="filter-group"><h3>رنگ</h3><div class="color-list">${colorOptions.map(([name,color])=>`<label class="color-filter" title="${name}"><input type="checkbox" name="color" value="${name}" ${f.colors.includes(name)?'checked':''}><span class="color-swatch" style="background:${color}"></span></label>`).join('')}</div></div>
      <button class="button filter-apply" type="submit">اعمال فیلترها</button></form></aside>
      <div class="shop-results"><form id="shop-search-form" class="shop-toolbar"><input type="search" name="q" class="shop-search" value="${escapeHtml(f.q)}" placeholder="جست‌وجوی محصول…" aria-label="جست‌وجوی محصول"><select class="sort-select" name="sort" aria-label="مرتب‌سازی"><option value="featured" ${f.sort==='featured'?'selected':''}>پیشنهاد NOVA</option><option value="newest" ${f.sort==='newest'?'selected':''}>جدیدترین</option><option value="price_asc" ${f.sort==='price_asc'?'selected':''}>قیمت: کم به زیاد</option><option value="price_desc" ${f.sort==='price_desc'?'selected':''}>قیمت: زیاد به کم</option><option value="title" ${f.sort==='title'?'selected':''}>نام محصول</option></select><span class="result-count">${numberFa(data.total)} محصول</span></form>
      ${activeChips(f)}${productGrid(data.products)}</div></div></section>`;
  const filterPanel=document.querySelector('.filter-panel'),filterToggle=document.querySelector('.filter-toggle');
  if(matchMedia('(max-width: 820px)').matches){filterPanel.classList.add('is-collapsed');filterToggle.setAttribute('aria-expanded','false');filterToggle.textContent='نمایش فیلترها';}
  filterToggle.addEventListener('click',()=>{const collapsed=filterPanel.classList.toggle('is-collapsed');filterToggle.setAttribute('aria-expanded',String(!collapsed));filterToggle.textContent=collapsed?'نمایش فیلترها':'بستن فیلترها';});
  document.querySelector('#filter-form').addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(e.currentTarget);const next={...f,min:String(fd.get('min')||''),max:String(fd.get('max')||''),availability:String(fd.get('availability')||'all'),colors:fd.getAll('color').map(String)};const p=filterParams(next);navigate(`/shop${p.size?'?'+p:''}`);});
  document.querySelector('#shop-search-form').addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(e.currentTarget);const next={...f,q:String(fd.get('q')||''),sort:String(fd.get('sort')||'featured')};const p=filterParams(next);navigate(`/shop${p.size?'?'+p:''}`);});
  document.querySelector('#shop-search-form select').addEventListener('change',()=>document.querySelector('#shop-search-form').requestSubmit());
  document.title='فروشگاه — NOVA';
}
function removeFilter(key) {
  const f=getCurrentFilters();
  if (key.startsWith('color:')) f.colors=f.colors.filter(c=>c!==key.slice(6));
  else if (key==='availability') f.availability='all'; else if (key==='category') f.category=''; else if (key==='q') f.q=''; else if (key==='min'||key==='max') f[key]='';
  const p=filterParams(f); navigate(`/shop${p.size?'?'+p:''}`);
}

async function renderProduct(slug) {
  const {product}=await api(`/api/products/${encodeURIComponent(slug)}`); activeProduct=product;
  const firstAvailable=product.variants.find(v=>v.available)||product.variants[0];
  const displayPrice=firstAvailable?money(firstAvailable.priceMinor,firstAvailable.currency):'ناموجود';
  const images=product.images||[];
  const selectedImage=firstAvailable?.options?.imageUrl||images[0]?.url;
  const relatedData=product.categorySlug?await api(`/api/products?category=${encodeURIComponent(product.categorySlug)}&sort=featured`):{products:[]};
  const related=relatedData.products.filter(p=>p.id!==product.id).slice(0,4);
  const recentBefore=getRecentIds().filter(id=>id!==product.id);
  writeList(RECENT_KEY,[product.id,...recentBefore].slice(0,8));
  const allForRecent=await api('/api/products?sort=newest');
  const recentlyViewed=(allForRecent.products||[]).filter(p=>recentBefore.includes(p.id)).slice(0,4);
  const saved=getWishlist().includes(product.id);
  const attrEntries=Object.entries(product.attributes||{}).filter(([k,v])=>v && k!=='نوع داده');
  app.innerHTML=`<section class="content-section"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><a href="/shop">فروشگاه</a><span class="sep">/</span><span>${escapeHtml(product.title)}</span></div>
    <div class="product-detail"><div class="product-gallery"><div class="gallery-main" id="gallery-main">${selectedImage?`<img id="main-product-image" src="${escapeHtml(safeUrl(selectedImage))}" alt="${escapeHtml(product.title)}" decoding="async">`:`<div class="product-no-photo"><strong>N</strong><span>تصویر اختصاصی این محصول در حال تأمین است.</span></div>`}</div><div class="gallery-thumbs">${images.length>1?images.map((image,index)=>`<button class="gallery-thumb" type="button" data-gallery-index="${index}" aria-pressed="${index===0}"><img src="${escapeHtml(safeUrl(image.url))}" alt="${escapeHtml(image.alt||product.title)}" loading="lazy" decoding="async"></button>`).join(''):''}</div></div>
    <div class="detail-copy"><span class="section-kicker">${escapeHtml(product.categoryName||'NOVA')} · جزئیات محصول</span><h1>${escapeHtml(product.title)}</h1><p class="detail-summary">${escapeHtml(product.description||product.summary||'')}</p><div class="detail-price-line"><strong class="detail-price" id="detail-price">${escapeHtml(displayPrice)}</strong><span class="detail-demo-label">قیمت نمایشی</span></div><div class="detail-separator"></div>
      <label class="detail-label" for="variant-select">انتخاب رنگ و مدل</label><select class="variant-select" id="variant-select">${product.variants.map(v=>`<option value="${v.id}" ${v.id===firstAvailable?.id?'selected':''} ${!v.available?'disabled':''}>${escapeHtml(displayVariantLabel(v.label))} — ${escapeHtml(money(v.priceMinor,v.currency))}${v.available?'':' · ناموجود'}</option>`).join('')}</select>
      <label class="detail-label" for="detail-quantity">تعداد</label><div class="detail-buy"><input class="quantity-input" id="detail-quantity" type="number" min="1" max="10" value="1" inputmode="numeric" aria-label="تعداد"><button class="button" id="detail-add" type="button" ${!firstAvailable?.available?'disabled':''}>افزودن به سبد <span>←</span></button></div>
      <p class="stock-note ${firstAvailable?.available?'':'is-out'}" id="stock-note">${firstAvailable?.available?'موجود · ارسال در نسخه آزمایشی شبیه‌سازی می‌شود':'در حال حاضر ناموجود'}</p><p class="detail-sku" id="detail-sku">شناسه کالا: ${escapeHtml(firstAvailable?.sku||'—')}</p>
      <div class="detail-save-row"><button class="detail-save" id="detail-save" type="button" aria-pressed="${saved}"><svg viewBox="0 0 24 24"><path d="M20.5 8.8c0 5.2-8.5 10.1-8.5 10.1S3.5 14 3.5 8.8A4.3 4.3 0 0 1 12 6.7a4.3 4.3 0 0 1 8.5 2.1Z"/></svg>${saved?'حذف از علاقه‌مندی‌ها':'افزودن به علاقه‌مندی‌ها'}</button><button class="detail-compare" type="button" data-compare-id="${product.id}" aria-pressed="${getCompareIds().includes(product.id)}">${getCompareIds().includes(product.id)?'✓ در فهرست مقایسه':'افزودن به مقایسه'}</button></div>
      <div class="detail-attributes">${attrEntries.map(([key,value])=>`<div class="attribute-row"><span>${escapeHtml(key)}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}</div><p class="detail-note">این کالا و تمام اطلاعات آن نمایشی است. قیمت و موجودی واقعی نیست و امکان پرداخت یا ثبت سفارش واقعی وجود ندارد.</p>
    </div></div>
    ${related.length?`<div class="related-section"><div class="section-heading"><div><span class="section-kicker">پیشنهادهای مرتبط</span><h2>محصولات هم‌خانواده</h2></div></div>${productGrid(related)}</div>`:''}
    ${recentlyViewed.length?`<div class="related-section recent-products"><div class="section-heading"><div><span class="section-kicker">NOVA · بازدیدهای اخیر</span><h2>ادامه از جایی که بودید</h2></div></div>${productGrid(recentlyViewed)}</div>`:''}</section>`;
  const variantSelect=document.querySelector('#variant-select');
  const updateVariant=()=>{
    const variant=product.variants.find(v=>v.id===Number(variantSelect.value));
    document.querySelector('#detail-price').textContent=variant?money(variant.priceMinor,variant.currency):'ناموجود';
    document.querySelector('#stock-note').textContent=variant?.available?'موجود · ارسال در نسخه آزمایشی شبیه‌سازی می‌شود':'در حال حاضر ناموجود';
    document.querySelector('#stock-note').classList.toggle('is-out',!variant?.available);
    document.querySelector('#detail-sku').textContent=`شناسه کالا: ${variant?.sku||'—'}`;
    document.querySelector('#detail-add').disabled=!variant?.available;
    const imageUrl=variant?.options?.imageUrl;
    if(imageUrl) { const mainImage=document.querySelector('#main-product-image');mainImage.dataset.fallbackApplied='';mainImage.hidden=false;mainImage.src=safeUrl(imageUrl); }
  };
  variantSelect.addEventListener('change',updateVariant);
  document.querySelector('#detail-add').addEventListener('click',()=>{
    const variant=product.variants.find(v=>v.id===Number(variantSelect.value));
    const quantity=Number(document.querySelector('#detail-quantity').value);
    if(!variant?.available||!Number.isInteger(quantity)||quantity<1||quantity>10)return toast('یک گزینه موجود و تعداد بین ۱ تا ۱۰ انتخاب کنید.');
    addToCart(variant.id,quantity);
  });
  document.querySelector('#detail-save').addEventListener('click',()=>toggleWishlist(product.id));
  document.querySelectorAll('[data-gallery-index]').forEach(button=>button.addEventListener('click',()=>{
    const image=images[Number(button.dataset.galleryIndex)];const mainImage=document.querySelector('#main-product-image');mainImage.dataset.fallbackApplied='';mainImage.hidden=false;mainImage.src=safeUrl(image.url);
    document.querySelectorAll('[data-gallery-index]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  }));
  document.title=`${product.title} — NOVA`;
}

function renderCompareBar(){
  let bar=document.querySelector('#nova-compare-bar');
  if(!bar){bar=document.createElement('div');bar.id='nova-compare-bar';bar.className='nova-compare-bar';bar.innerHTML='<span class="compare-bar-count"></span><div><a class="button" href="/compare">مقایسه انتخاب‌ها</a><button type="button" class="compare-clear" data-compare-clear>پاک‌کردن</button></div>';document.body.append(bar);}
  const ids=getCompareIds();bar.classList.toggle('is-visible',ids.length>0);
  bar.querySelector('.compare-bar-count').textContent=`${numberFa(ids.length)} از ۴ محصول انتخاب شده`;
  bar.querySelector('a').textContent=ids.length>=2?'مقایسه محصولات':'افزودن یک محصول دیگر';
  bar.querySelector('a').setAttribute('aria-disabled',String(ids.length<2));
  bar.querySelector('a').classList.toggle('is-disabled',ids.length<2);
}
function toggleCompare(productId){
  const ids=getCompareIds();
  const next=ids.includes(productId)?ids.filter(id=>id!==productId):ids.length>=4?ids:[...ids,productId];
  if(!ids.includes(productId)&&ids.length>=4){toast('حداکثر ۴ محصول را هم‌زمان مقایسه کنید.');return;}
  writeList(COMPARE_KEY,next);renderCompareBar();
  document.querySelectorAll(`[data-compare-id="${productId}"]`).forEach(button=>{const active=next.includes(productId);button.setAttribute('aria-pressed',String(active));button.textContent=button.classList.contains('compare-mini')?(active?'✓ در مقایسه':'مقایسه +'):(active?'✓ در فهرست مقایسه':'افزودن به مقایسه');});
  toast(next.includes(productId)?'محصول به فهرست مقایسه اضافه شد.':'محصول از فهرست مقایسه حذف شد.');
}
async function renderComparePage(){
  const ids=getCompareIds();const data=await api('/api/products?sort=featured');
  const products=data.products.filter(p=>ids.includes(p.id));
  if(!products.length){app.innerHTML=`<section class="content-section"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><span>مقایسه محصولات</span></div><div class="tool-page-hero"><span class="section-kicker">NOVA · مقایسه هوشمند</span><h1>محصولات را کنار هم ببینید.</h1><p>از دکمه «مقایسه» روی کارت هر محصول استفاده کنید و تا چهار گزینه را برای بررسی هم‌زمان انتخاب کنید.</p><a class="button" href="/shop">رفتن به فروشگاه</a></div></section>`;return;}
  const attrKeys=[...new Set(products.flatMap(p=>Object.keys(p.attributes||{})).filter(k=>k!=='وضعیت کاتالوگ'&&k!=='نوع داده'))].slice(0,12);
  const rows=[['دسته‌بندی',p=>p.categoryName||'—'],['برند',p=>p.brand||'—'],['قیمت نمونه',p=>money(p.minPrice,p.variants?.[0]?.currency||'IRT')],['وضعیت نمایشی',p=>p.inStock?'موجود در نسخه آزمایشی':'ناموجود در نسخه آزمایشی'],...attrKeys.map(key=>[key,p=>p.attributes?.[key]||'—'])];
  app.innerHTML=`<section class="content-section compare-page"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><span>مقایسه محصولات</span></div><div class="tool-page-hero"><span class="section-kicker">NOVA · مقایسه هوشمند</span><h1>تصمیم را با جزئیات بگیرید.</h1><p>مشخصات ثبت‌شده، قیمت‌های نمونه و تفاوت‌های قابل‌مشاهده را در یک نگاه بررسی کنید. اطلاعات این کاتالوگ نمایشی است.</p><a class="text-link" href="/shop">افزودن محصولات دیگر ←</a></div><div class="compare-table-wrap"><table class="compare-table"><thead><tr><th>ویژگی</th>${products.map(p=>`<th><div class="compare-product-head">${productMedia(p.images?.[0]?.url,p.title)}<strong>${escapeHtml(p.title)}</strong><a href="/product/${encodeURIComponent(p.slug)}">جزئیات محصول</a><button type="button" data-compare-remove="${p.id}">حذف از مقایسه ×</button></div></th>`).join('')}</tr></thead><tbody>${rows.map(([label,fn])=>`<tr><th>${escapeHtml(label)}</th>${products.map(p=>`<td>${escapeHtml(String(fn(p)))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="compare-footnote">مقایسه بر اساس داده‌های فعلی کاتالوگ انجام می‌شود؛ نبود یک ویژگی به معنی نبود آن در محصول واقعی نیست.</p></section>`;
  document.querySelectorAll('[data-compare-remove]').forEach(button=>button.addEventListener('click',()=>{writeList(COMPARE_KEY,getCompareIds().filter(id=>id!==Number(button.dataset.compareRemove)));renderCompareBar();renderComparePage();}));
}
async function renderSetsPage(){
  const data=await api('/api/products?sort=featured');const products=data.products;
  const defaults=['desk-lamp','wireless-mouse','notebook-set'];
  const optionMarkup=(selected='')=>`<option value="">انتخاب محصول…</option>${products.map(p=>{const v=p.variants.find(x=>x.available)||p.variants[0];return `<option value="${p.id}" data-variant="${v?.id||''}" data-price="${p.minPrice||0}" ${p.slug===selected?'selected':''}>${escapeHtml(p.title)} — ${escapeHtml(money(p.minPrice,p.variants?.[0]?.currency||'IRT'))}</option>`;}).join('')}`;
  app.innerHTML=`<section class="content-section sets-page"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><span>ست‌ساز NOVA</span></div><div class="tool-page-hero"><span class="section-kicker">NOVA · ست‌سازی شخصی</span><h1>چند انتخاب، یک ترکیب هماهنگ.</h1><p>محصولات موردنظرت را کنار هم بگذار، جمع قیمت نمونه را ببین و همه را یک‌جا به سبد آزمایشی اضافه کن.</p></div><div class="set-presets"><button type="button" data-set-preset="desk">ست میز کار</button><button type="button" data-set-preset="travel">ست همراه سفر</button><button type="button" data-set-preset="sound">ست صدا و سرگرمی</button></div><div class="set-builder"><div class="set-builder-slots">${[0,1,2].map(i=>`<label class="set-slot"><span>انتخاب ${numberFa(i+1)}</span><select data-set-slot="${i}">${optionMarkup(defaults[i])}</select></label>`).join('')}</div><div class="set-summary"><span>جمع قیمت نمونه</span><strong id="set-total">—</strong><small>هیچ تخفیف یا قیمت بسته‌ای فرض نشده؛ جمع فقط از قیمت‌های نمایشی اقلام محاسبه می‌شود.</small><button type="button" class="button" id="add-set-to-cart">افزودن ترکیب به سبد</button></div><div class="set-preview" id="set-preview"></div></div><p class="compare-footnote">ست‌ساز یک ابزار انتخاب و ترکیب است؛ قیمت‌ها، موجودی و سبد خرید این نسخه نمایشی هستند.</p></section>`;
  const slots=[...document.querySelectorAll('[data-set-slot]')];
  const update=()=>{let total=0,chosen=[];for(const select of slots){const opt=select.selectedOptions[0];if(!opt?.value)continue;const product=products.find(p=>p.id===Number(opt.value));if(!product)continue;const variant=product.variants.find(v=>v.available)||product.variants[0];if(!variant)continue;total+=variant.priceMinor;chosen.push({product,variant});}document.querySelector('#set-total').textContent=chosen.length?money(total,chosen[0].variant.currency):'—';document.querySelector('#set-preview').innerHTML=chosen.length?chosen.map(item=>`<div class="set-preview-line"><span>${escapeHtml(item.product.title)}</span><strong>${escapeHtml(money(item.variant.priceMinor,item.variant.currency))}</strong></div>`).join(''):'<p>برای شروع، سه محصول را انتخاب کن.</p>';document.querySelector('#add-set-to-cart').disabled=chosen.length===0||chosen.some(x=>!x.variant.available);};
  slots.forEach(s=>s.addEventListener('change',update));
  const presets={desk:['desk-lamp','wireless-mouse','notebook-set'],travel:['laptop-backpack','travel-organizer-set','insulated-travel-mug'],sound:['jbl-tune-520bt','bluetooth-speaker','wireless-headphones']};
  document.querySelectorAll('[data-set-preset]').forEach(button=>button.addEventListener('click',()=>{const slugs=presets[button.dataset.setPreset];slugs.forEach((slug,i)=>{const p=products.find(x=>x.slug===slug);if(p)slots[i].value=String(p.id);});update();}));
  document.querySelector('#add-set-to-cart').addEventListener('click',()=>{let added=0;for(const select of slots){const p=products.find(x=>x.id===Number(select.value));const v=p?.variants.find(x=>x.available);if(v){addToCart(v.id,1);added++;}}if(added)toast(`ترکیب ${numberFa(added)} قلمی به سبد اضافه شد.`);});
  update();document.title='ست‌ساز شخصی — NOVA';
}

function addToCart(variantId,quantity) {
  const cart=getCart(),existing=cart.find(item=>item.variantId===variantId);
  if(existing){if(existing.quantity+quantity>10)return toast('حداکثر تعداد هر گزینه ۱۰ عدد است.');existing.quantity+=quantity;}
  else cart.push({variantId,quantity});
  writeList(CART_KEY,cart);updateCartBadge();toast('به سبد خرید اضافه شد.');
}
function toggleWishlist(productId) {
  const list=getWishlist(),next=list.includes(productId)?list.filter(id=>id!==productId):[...list,productId];
  writeList(WISHLIST_KEY,next);toast(next.includes(productId)?'به علاقه‌مندی‌ها اضافه شد.':'از علاقه‌مندی‌ها حذف شد.');
  document.querySelectorAll(`[data-wishlist="${productId}"]`).forEach(button=>{const active=next.includes(productId);button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',active?'حذف از علاقه‌مندی‌ها':'افزودن به علاقه‌مندی‌ها');});
  const save=document.querySelector('#detail-save');if(save){const active=next.includes(productId);save.setAttribute('aria-pressed',String(active));save.lastChild.textContent=active?'حذف از علاقه‌مندی‌ها':'افزودن به علاقه‌مندی‌ها';}
}
async function renderWishlist() {
  const data=await api('/api/products');const ids=getWishlist();const products=data.products.filter(product=>ids.includes(product.id));
  app.innerHTML=`<section class="content-section"><div class="section-heading"><div><span class="section-kicker">فهرست انتخاب‌های شما</span><h2>علاقه‌مندی‌های شما</h2></div><p>محصولاتی را که می‌خواهید بعداً دوباره ببینید، اینجا نگه دارید.</p></div>${products.length?productGrid(products):emptyState('هنوز محصولی ذخیره نکرده‌اید','با انتخاب نماد قلب روی کارت هر محصول، آن را به این فهرست اضافه کنید.')}</section>`;
  document.title='علاقه‌مندی‌ها — NOVA';
}
async function cartQuote() { const cart=getCart();if(!cart.length)return {lines:[],subtotalMinor:0,currency:'IRT'};return api('/api/cart/quote',{method:'POST',body:JSON.stringify({items:cart})}); }
async function renderCart() {
  const cart=getCart();let quote={lines:[],subtotalMinor:0,currency:'IRT'};let quoteError='';
  if(cart.length){try{quote=await cartQuote();}catch(e){quoteError=e.message;}}
  app.innerHTML=`<section class="content-section"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><span>سبد خرید</span></div><div class="section-heading"><div><span class="section-kicker">انتخاب‌های شما</span><h2>سبد خرید</h2></div><p>قیمت و موجودی از دیتابیس فروشگاه دوباره بررسی می‌شود. این سبد بخشی از نسخه آزمایشی است.</p></div>
    ${!cart.length?emptyState('سبد شما خالی است','برای شروع، از میان محصولات نمایشی انتخاب کنید.'):quoteError?`<div class="empty-catalog"><div><h3>به‌روزرسانی سبد ممکن نشد</h3><p>${escapeHtml(quoteError)}</p><button class="button" id="clear-cart">پاک‌کردن سبد</button></div></div>`:`<div class="cart-list">${quote.lines.map(line=>`<div class="cart-line"><div class="cart-line-image">${productMedia(line.imageUrl,line.title)}</div><div><h3><a href="/product/${encodeURIComponent(line.slug)}">${escapeHtml(line.title)}</a></h3><p>${escapeHtml(displayVariantLabel(line.variant))} · ${escapeHtml(money(line.unitPriceMinor,line.currency))} برای هر عدد</p><div class="cart-controls"><button type="button" data-qty="-1" data-variant="${line.variantId}" aria-label="کم‌کردن تعداد">−</button><span>${numberFa(line.quantity)}</span><button type="button" data-qty="1" data-variant="${line.variantId}" aria-label="زیادکردن تعداد">+</button><button type="button" data-remove="${line.variantId}" aria-label="حذف محصول">×</button></div></div><strong class="cart-line-price">${escapeHtml(money(line.lineTotalMinor,line.currency))}</strong></div>`).join('')}</div>
    <div class="cart-summary"><div class="summary-row"><span>جمع کالاها</span><strong>${escapeHtml(money(quote.subtotalMinor,quote.currency))}</strong></div><p class="checkout-note">هزینه ارسال و مالیات تنظیم نشده‌اند. این مبلغ فقط برای آزمایش محاسبه سبد است.</p><a class="button button-full" href="/checkout">ادامه به تسویه آزمایشی <span>←</span></a><button type="button" class="text-link" id="clear-cart" style="margin-top:14px">خالی‌کردن سبد</button></div>`}</section>`;
  document.querySelectorAll('[data-qty]').forEach(button=>button.addEventListener('click',()=>changeCartLine(Number(button.dataset.variant),Number(button.dataset.qty))));
  document.querySelectorAll('[data-remove]').forEach(button=>button.addEventListener('click',()=>removeCartLine(Number(button.dataset.remove))));
  document.querySelector('#clear-cart')?.addEventListener('click',()=>{writeList(CART_KEY,[]);updateCartBadge();renderCart();});
  document.title='سبد خرید — NOVA';
}
function changeCartLine(variantId,delta) {
  const cart=getCart(),item=cart.find(line=>line.variantId===variantId);if(!item)return;
  if(item.quantity+delta>10)return toast('حداکثر تعداد هر گزینه ۱۰ عدد است.');
  item.quantity=Math.max(0,item.quantity+delta);writeList(CART_KEY,cart.filter(line=>line.quantity>0));updateCartBadge();renderCart();
}
function removeCartLine(variantId){writeList(CART_KEY,getCart().filter(line=>line.variantId!==variantId));updateCartBadge();renderCart();}
async function renderCheckout() {
  const cart=getCart();if(!cart.length){app.innerHTML=`<section class="content-section">${emptyState('سبد خرید خالی است','برای مشاهده تسویه آزمایشی ابتدا محصولی به سبد اضافه کنید.')}</section>`;return;}
  let quote;try{quote=await cartQuote();}catch(e){app.innerHTML=`<section class="content-section">${emptyState('سبد نیاز به بررسی دارد',e.message)}</section>`;return;}
  app.innerHTML=`<section class="content-section"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><a href="/cart">سبد خرید</a><span class="sep">/</span><span>تسویه آزمایشی</span></div><div class="section-heading"><div><span class="section-kicker">تسویه آزمایشی</span><h2>مرور نهایی</h2></div><p>این صفحه فقط جریان خرید را شبیه‌سازی می‌کند. هیچ اطلاعات شخصی ارسال یا ذخیره نمی‌شود.</p></div><div class="checkout-layout"><section class="checkout-panel"><h2>محیط پرداخت آزمایشی</h2><p>برای آزمایش مسیر کاربری، گزینه زیر را تأیید کنید. هیچ درگاه پرداختی متصل نیست و تراکنشی انجام نخواهد شد.</p><label class="checkout-check"><input type="checkbox" id="demo-terms"> می‌دانم این یک سفارش نمایشی است و پرداخت واقعی انجام نمی‌شود.</label><div class="checkout-preview">محصولات این کاتالوگ، قیمت‌ها و موجودی‌ها ساختگی‌اند. تأیید این مرحله فقط پیام موفقیت نمایشی را نشان می‌دهد و سفارش یا سابقه خرید واقعی ایجاد نمی‌کند.</div><button class="button button-full" id="demo-checkout-confirm" type="button" disabled style="margin-top:18px">تأیید و شبیه‌سازی خرید</button><div class="demo-success" id="demo-success" role="status">آزمون مسیر خرید با موفقیت تمام شد. <strong>هیچ سفارش واقعی، پرداخت یا کسر موجودی ثبت نشد.</strong><div style="margin-top:10px"><a class="text-link" href="/shop">بازگشت به فروشگاه</a></div></div></section><aside class="checkout-panel"><h2>خلاصه سبد</h2>${quote.lines.map(line=>`<div class="summary-row" style="padding:11px 0;border-bottom:1px solid var(--line)"><span>${escapeHtml(line.title)} × ${numberFa(line.quantity)}</span><strong>${escapeHtml(money(line.lineTotalMinor,line.currency))}</strong></div>`).join('')}<div class="summary-row" style="padding-top:18px"><span>جمع نمایشی</span><strong>${escapeHtml(money(quote.subtotalMinor,quote.currency))}</strong></div><p>حمل‌ونقل و مالیات در این محیط آزمایشی محاسبه نمی‌شوند.</p></aside></div></section>`;
  document.querySelector('#demo-terms').addEventListener('change',e=>document.querySelector('#demo-checkout-confirm').disabled=!e.currentTarget.checked);
  document.querySelector('#demo-checkout-confirm').addEventListener('click',()=>{document.querySelector('#demo-success').classList.add('is-visible');document.querySelector('#demo-checkout-confirm').disabled=true;});
  document.title='تسویه آزمایشی — NOVA';
}
async function renderAdmin() {
  let data;try{data=await api('/api/admin/overview');}catch(e){app.innerHTML=`<section class="content-section">${emptyState('پنل مدیریت در دسترس نیست','این پنل فقط در نسخه محلی و توسعه فعال است.')}</section>`;return;}
  const t=data.totals;
  app.innerHTML=`<section class="content-section"><div class="breadcrumbs"><a href="/">خانه</a><span class="sep">/</span><span>مدیریت کاتالوگ</span></div><div class="section-heading"><div><span class="section-kicker">NOVA · مدیریت محلی</span><h2>مدیریت کاتالوگ نمایشی</h2></div><p>این داشبورد فقط روی محیط توسعه محلی فعال است. می‌توانید عنوان، توضیح کوتاه، قیمت و موجودی نمونه‌ها را تغییر دهید.</p></div><div class="demo-strip"><strong>حالت آزمایشی فعال است</strong><span>·</span><span>هیچ کالای واقعی در این فهرست ویرایش نمی‌شود.</span></div>
    <div class="admin-summary"><div class="admin-stat"><span>کل محصولات</span><strong>${numberFa(t.products)}</strong></div><div class="admin-stat"><span>محصولات نمایشی</span><strong>${numberFa(t.demoProducts)}</strong></div><div class="admin-stat"><span>محصولات غیرنمایشی</span><strong>${numberFa(t.realProducts)}</strong></div><div class="admin-stat"><span>موجودی نمایشی (واحد)</span><strong>${numberFa(t.inventoryUnits)}</strong></div></div>
    <div class="section-heading"><div><span class="section-kicker">اطلاعات کاتالوگ</span><h2 style="font-size:25px">محصولات و گونه‌ها</h2></div></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>محصول</th><th>دسته</th><th>شناسه کالا</th><th>عنوان نمایشی</th><th>قیمت (تومان)</th><th>موجودی</th><th>ذخیره</th></tr></thead><tbody>${data.products.flatMap(p=>p.variants.map(v=>`<tr><td>${escapeHtml(p.title)} <span class="demo-tag">${p.isDemo?'نمونه':'واقعی'}</span></td><td>${escapeHtml(p.categoryName||'—')}</td><td dir="ltr">${escapeHtml(v.sku||'—')}</td><td><form id="admin-form-${p.id}-${v.id}" data-admin-save="${p.id}" data-variant="${v.id}" class="admin-edit-form"><input name="title" value="${escapeHtml(p.title)}" aria-label="عنوان محصول" style="width:130px"></form></td><td><input form="admin-form-${p.id}-${v.id}" name="price" type="number" step="1" min="0" value="${Math.round(v.priceMinor/100)}" aria-label="قیمت تومان"></td><td><input form="admin-form-${p.id}-${v.id}" name="stock" type="number" min="0" max="100000" value="${v.stockQuantity}" aria-label="موجودی"></td><td><button type="submit" form="admin-form-${p.id}-${v.id}">ذخیره</button></td></tr>`)).join('')}</tbody></table></div><p class="checkout-note">تغییرات فقط روی رکوردهای دارای نشان نمونه اعمال می‌شوند. تصاویر و ساختار اصلی سایت مستقل از اطلاعات محصول هستند.</p></section>`;
  document.querySelectorAll('.admin-edit-form').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(form);const price=Math.round(Number(fd.get('price'))*100);const stock=Number(fd.get('stock'));const title=String(fd.get('title')||'').trim();try{await api(`/api/admin/products/${form.dataset.adminSave}`,{method:'PATCH',body:JSON.stringify({title,variantId:Number(form.dataset.variant),priceMinor:price,stockQuantity:stock})});toast('اطلاعات نمونه ذخیره شد.');renderAdmin();}catch(err){toast(err.message);}}));
  document.title='مدیریت کاتالوگ — NOVA';
}

function renderBestsellersPage(){
  const curated=['playstation-5-console','jbl-tune-520bt','wireless-headphones','logitech-g102','smart-watch','bluetooth-speaker','mechanical-keyboard','laptop-backpack'];
  api('/api/products?sort=featured').then(data=>{
    const bySlug=new Map((data.products||[]).map(product=>[product.slug,product]));
    const products=curated.map(slug=>bySlug.get(slug)).filter(Boolean);
    app.innerHTML=`<section class="bestsellers-page content-section" aria-labelledby="bestsellers-title">
      <div class="bestsellers-hero"><span class="section-kicker">NOVA · EDITOR'S SELECTION</span><span class="bestsellers-index">N° 02 / CURATED</span><h1 id="bestsellers-title">انتخاب‌هایی که ارزش دیدن دارند</h1><p>یک فهرست خوش‌چین از محصولات شاخص کاتالوگ NOVA؛ برای کشف سریع‌تر، نه ادعای رتبه فروش.</p><span class="bestsellers-orbit" aria-hidden="true">N</span></div>
      <div class="bestsellers-note"><strong>شفافیت در انتخاب</strong><span>این فروشگاه در حالت نمایشی است و سفارش واقعی ثبت نمی‌کند؛ بنابراین ترتیب محصولات بر اساس فروش یا نظر مشتریان نیست.</span></div>
      <div class="section-heading"><div><span class="section-kicker">THE NOVA SELECTION</span><h2>محصولات برگزیده</h2></div><p>ترکیبی از تکنولوژی، صدا، میز کار و لوازم روزمره.</p></div>
      ${productGrid(products,{className:'bestsellers-grid'})}
      <div class="bestsellers-cta"><a class="button" href="/shop">مرور همه محصولات <span aria-hidden="true">←</span></a></div>
    </section>`;
    document.title='محصولات منتخب NOVA — انتخاب‌های برگزیده';
  }).catch(error=>{app.innerHTML=`<section class="content-section">${emptyState('بارگذاری مجموعه ممکن نشد',error.message)}</section>`;});
}
function renderAccountPage(){
  const account=getDemoAccount();
  if(account){
    app.innerHTML=`<section class="account-page content-section" aria-labelledby="account-title"><div class="account-hero"><span class="section-kicker">NOVA · DEMO PROFILE</span><span class="account-mark" aria-hidden="true">N</span><h1 id="account-title">خوش آمدی، ${escapeHtml(account.name||'دوست NOVA')}</h1><p>پروفایل نمایشی روی همین مرورگر ذخیره شده است.</p></div><div class="account-panel"><div class="account-avatar">${escapeHtml((account.name||account.email).trim().slice(0,1).toUpperCase())}</div><div class="account-details"><span class="section-kicker">حساب آزمایشی</span><h2>${escapeHtml(account.name||'کاربر NOVA')}</h2><p dir="ltr">${escapeHtml(account.email)}</p><small>این پروفایل به سرور یا حساب Google متصل نیست و برای نمایش تجربه حساب کاربری ساخته شده است.</small></div><div class="account-actions"><a class="button" href="/wishlist">علاقه‌مندی‌ها</a><a class="button button-secondary" href="/cart">سبد خرید</a><button type="button" class="text-link" data-demo-signout>خروج از حساب نمایشی</button></div></div></section>`;
  }else{
    app.innerHTML=`<section class="account-page content-section" aria-labelledby="account-title"><div class="account-hero"><span class="section-kicker">NOVA · YOUR SPACE</span><span class="account-mark" aria-hidden="true">N</span><h1 id="account-title">فضای شخصی تو در NOVA</h1><p>برای تجربه مسیر حساب کاربری، یک پروفایل نمایشی با ایمیل بساز.</p></div><div class="account-panel account-panel-form"><div class="account-form-intro"><span class="section-kicker">DEMO SIGN IN</span><h2>ورود یا ساخت پروفایل نمایشی</h2><p>این فرم برای تست ظاهر و مسیر تجربه کاربری است. رمز عبور دریافت نمی‌کند و احراز هویت واقعی انجام نمی‌دهد.</p></div><form id="demo-account-form" class="account-form"><label>نام نمایشی<input name="name" type="text" autocomplete="name" maxlength="60" placeholder="نام شما" required></label><label>آدرس ایمیل<input name="email" type="email" autocomplete="email" maxlength="160" placeholder="name@example.com" required></label><button class="button button-full" type="submit">ادامه با ایمیل <span aria-hidden="true">←</span></button></form><div class="account-provider-note"><span class="account-google-mark" aria-hidden="true">G</span><div><strong>ورود با Google</strong><p>برای فعال‌سازی واقعی، Client ID و تأیید توکن سمت سرور لازم است. این قابلیت در این نسخه به‌صورت نمایشی غیرفعال است.</p></div><button type="button" disabled aria-disabled="true">نیازمند تنظیم OAuth</button></div><p class="account-privacy-note">ایمیل واردشده فقط در حافظه محلی همین مرورگر ذخیره می‌شود؛ هیچ رمز یا داده حساسی ذخیره یا ارسال نمی‌شود.</p></div></section>`;
    document.querySelector('#demo-account-form')?.addEventListener('submit',event=>{
      event.preventDefault();const form=event.currentTarget;const fd=new FormData(form);const name=String(fd.get('name')||'').trim();const email=String(fd.get('email')||'').trim().toLowerCase();
      if(!name||!/^\S+@\S+\.\S+$/.test(email)){toast('نام و ایمیل معتبر وارد کنید.');return;}
      try{localStorage.setItem(DEMO_ACCOUNT_KEY,JSON.stringify({name,email,createdAt:new Date().toISOString(),mode:'local-demo'}));renderAccountPage();toast('پروفایل نمایشی روی همین مرورگر ساخته شد.');}
      catch{toast('مرورگر اجازه ذخیره پروفایل نمایشی را نداد.');}
    });
  }
  document.title='حساب کاربری — NOVA';
}

const informationPages = {
  '/about': { kicker:'NOVA · داستان تجربه', title:'انتخاب خوب، از جزئیات شروع می‌شود', lead:'NOVA یک تجربهٔ کشف محصول است؛ جایی که طراحی آرام، انتخاب دقیق و جزئیات معنادار کنار هم قرار می‌گیرند.', body:'ما باور داریم یک فروشگاه خوب فقط قفسه‌ای از کالاها نیست. باید مسیر کشف را ساده کند، اطلاعات را شفاف نشان دهد و اجازه دهد هر محصول در قاب درست خودش دیده شود. در NOVA دسته‌بندی‌ها، روایت تصویری، جست‌وجو و جزئیات محصول با یک زبان بصری واحد کنار هم قرار گرفته‌اند تا از اولین نگاه تا انتخاب نهایی، تجربه‌ای منظم و خوش‌ریتم شکل بگیرد. این برند در نسخهٔ حاضر به‌عنوان یک مفهوم فروشگاهی و نمونهٔ محصول دیجیتال ارائه شده است.', note:'شفافیت بخشی از هویت NOVA است: این نسخه نمایشی است؛ قیمت‌ها، موجودی‌ها و برخی داده‌های کاتالوگ برای نمایش تجربه محصول هستند و به معنی فروش، سفارش یا سابقه تجاری واقعی نیستند.' },
  '/contact': { kicker:'NOVA · ارتباط مستقیم', title:'هر گفت‌وگویی، شروع یک تجربه بهتر است', lead:'پیشنهاد، پرسش یا بازخوردت را با ما در میان بگذار.', body:'برای ارتباط با NOVA دو مسیر مستقیم در اختیار داری: تلگرام برای گفت‌وگوی سریع و ایمیل برای پیام‌های مفصل‌تر. هر مسیر با یک کلیک باز می‌شود و این صفحه هیچ پیام یا داده شخصی را در سایت ذخیره نمی‌کند.', note:'این راه‌های ارتباطی برای پرسش و بازخورد دربارهٔ نمونه NOVA هستند. در نسخه نمایشی، مرکز پشتیبانی و سامانه ثبت تیکت فعال نیست.' },
  '/promotions': { kicker:'NOVA · انتخاب‌های ویژه', title:'پیشنهادهای ویژه NOVA', lead:'چند انتخاب موضوعی برای شروع جست‌وجو؛ بدون قیمت‌سازی و تخفیف‌های نمایشی.', body:'این مجموعه‌ها بر اساس کاربرد و حال‌وهوای محصول چیده شده‌اند. برچسب «ویژه» در این نسخه به معنی انتخاب تحریریه است، نه تخفیف، موجودی قطعی یا پیشنهاد فروش فعال.', note:'قیمت‌ها و موجودی کاتالوگ نمایشی‌اند. پیش از هر خرید واقعی باید اطلاعات محصول و شرایط فروش به‌روز و تأیید شوند.' }
};
function renderInformationPage(path) {
  if(path==='/contact') { renderContactPage(); return; }
  if(path==='/about') { renderAboutPage(); return; }
  const page=informationPages[path];
  if(!page){app.innerHTML=emptyState('این صفحه پیدا نشد','نشانی واردشده وجود ندارد یا تغییر کرده است.');return;}
  app.innerHTML=`<section class="content-section info-page"><div class="info-page-inner"><span class="section-kicker">${escapeHtml(page.kicker)}</span><h1>${escapeHtml(page.title)}</h1><p class="info-lead">${escapeHtml(page.lead)}</p><p class="info-body">${escapeHtml(page.body)}</p><div class="info-note">${escapeHtml(page.note)}</div><div class="info-actions"><a class="button" href="/shop">رفتن به فروشگاه <span>←</span></a><a class="text-link" href="/">بازگشت به خانه</a></div></div></section>`;
  document.title=`${page.title} — NOVA`;
}
function renderAboutPage() {
  const page=informationPages['/about'];
  app.innerHTML=`<section class="about-page" aria-labelledby="about-title">
    <div class="about-hero">
      <div class="about-orbit about-orbit-one" aria-hidden="true"></div><div class="about-orbit about-orbit-two" aria-hidden="true"></div>
      <div class="about-hero-content"><span class="section-kicker">${escapeHtml(page.kicker)}</span><span class="about-index">N° 01 / NOVA</span><h1 id="about-title">${escapeHtml(page.title)}</h1><p>${escapeHtml(page.lead)}</p><div class="about-actions"><a class="button" href="/shop">کشف محصولات <span aria-hidden="true">←</span></a><a class="text-link" href="/contact">ارتباط با NOVA</a></div></div>
      <div class="about-mark" aria-hidden="true"><span>N</span><i></i><b></b></div>
      <div class="about-hero-foot"><span>CURATED DISCOVERY</span><span>DESIGNED WITH INTENTION</span></div>
    </div>
    <div class="about-story"><div class="about-story-label"><span class="section-kicker">THE IDEA</span><strong>یک تجربهٔ ساده‌تر، از انتخاب تا کشف</strong></div><div class="about-story-copy"><p>${escapeHtml(page.body)}</p><p class="about-note">${escapeHtml(page.note)}</p></div></div>
    <div class="about-values" aria-label="اصول طراحی NOVA">
      <article class="about-value"><span>01</span><h2>انتخاب شفاف</h2><p>اطلاعات باید خوانا و روشن باشد؛ نه پنهان پشت شلوغی و ادعاهای مبهم.</p></article>
      <article class="about-value"><span>02</span><h2>طراحی با نظم</h2><p>فاصله‌ها، تصویرها و مسیرهای صفحه باید به تصمیم‌گیری کمک کنند.</p></article>
      <article class="about-value"><span>03</span><h2>تجربهٔ روان</h2><p>از دسته‌بندی تا جزئیات محصول، حرکت در فروشگاه باید ساده و قابل‌پیش‌بینی باشد.</p></article>
    </div>
    <div class="about-footer-cta"><div><span class="section-kicker">EXPLORE NOVA</span><h2>برای کشف انتخاب بعدی آماده‌ای؟</h2></div><a class="button" href="/shop">رفتن به فروشگاه <span aria-hidden="true">←</span></a></div>
  </section>`;
  document.title='درباره NOVA — انتخاب خوب از جزئیات شروع می‌شود';
}
async function renderPromotionsPage() {
  const page=informationPages['/promotions'];
  const data=await api('/api/products?sort=featured');
  const products=data.products||[];
  const curatedSlugs=['wireless-headphones','playstation-5-console','bluetooth-speaker','desk-lamp','laptop-backpack','smart-watch'];
  const bySlug=new Map(products.map(product=>[product.slug,product]));
  const picks=curatedSlugs.map(slug=>bySlug.get(slug)).filter(Boolean);
  app.innerHTML=`<section class="promotions-page" aria-labelledby="promotions-title">
    <div class="promotions-hero"><span class="section-kicker">${escapeHtml(page.kicker)}</span><span class="promotions-hero-index">NOVA / EDIT 01</span><h1 id="promotions-title">${escapeHtml(page.title)}</h1><p>${escapeHtml(page.lead)}</p><span class="promotions-hero-line" aria-hidden="true"></span></div>
    <div class="promotions-intro"><span>THE NOVA EDIT</span><p>${escapeHtml(page.body)}</p></div>
    <div class="promotions-tiles">
      <a href="/shop?category=technology" class="promotion-tile promotion-tile-tech"><img class="promotion-image" src="${NOVA_IMAGES['home-category-tech.webp']}" data-fallback="${NOVA_IMAGES['home-category-home.webp']}" alt="" loading="lazy" decoding="async"><span>01 · TECHNOLOGY</span><strong>فناوری برای هر روز</strong><small>ابزارهای کاربردی و هوشمند</small></a>
      <a href="/shop?category=travel" class="promotion-tile promotion-tile-travel"><img class="promotion-image" src="${NOVA_IMAGES['home-category-travel.webp']}" data-fallback="${NOVA_IMAGES['home-category-tech.webp']}" alt="" loading="lazy" decoding="async"><span>02 · ON THE MOVE</span><strong>همراه مسیرهای تازه</strong><small>برای رفت‌وآمد و سفر</small></a>
      <a href="/shop?category=home-living" class="promotion-tile promotion-tile-home"><img class="promotion-image" src="${NOVA_IMAGES['home-category-home.webp']}" data-fallback="${NOVA_IMAGES['home-category-fashion.webp']}" alt="" loading="lazy" decoding="async"><span>03 · HOME & LIVING</span><strong>جزئیات خانه</strong><small>انتخاب‌هایی برای فضای شخصی</small></a>
    </div>
    <section class="content-section promotions-products"><div class="section-heading"><div><span class="section-kicker">CURATED PRODUCTS</span><h2>انتخاب‌های منتخب</h2></div><p>این محصولات برای مرور و الهام انتخاب شده‌اند؛ قیمت و موجودی نمونه‌ای هستند.</p></div>${productGrid(picks,{className:'promotions-product-grid'})}<div class="promotions-note">${escapeHtml(page.note)}</div></section>
    <div class="promotions-backlink"><a class="button" href="/shop">مشاهده همه محصولات <span aria-hidden="true">←</span></a></div>
  </section>`;
  document.title='پیشنهادهای ویژه NOVA — انتخاب‌های موضوعی';
}
function renderContactPage() {
  const page=informationPages['/contact'];
  app.innerHTML=`<section class="content-section contact-page" aria-labelledby="contact-title">
    <div class="contact-hero"><div class="contact-hero-glow contact-hero-glow-one" aria-hidden="true"></div><div class="contact-hero-glow contact-hero-glow-two" aria-hidden="true"></div><div class="contact-page-heading"><span class="section-kicker">${escapeHtml(page.kicker)}</span><span class="contact-hero-index">NOVA / CONNECT</span><h1 id="contact-title">${escapeHtml(page.title)}</h1><p>${escapeHtml(page.lead)}</p><div class="contact-page-intro">${escapeHtml(page.body)}</div></div><div class="contact-hero-symbol" aria-hidden="true"><svg viewBox="0 0 120 90"><path d="M8 16 60 7l52 9-52 67L8 16Z"/><path d="m8 16 52 36 52-36"/></svg></div></div>
    <div class="contact-cards">
      <article class="contact-card contact-card-telegram"><div class="contact-card-backdrop" aria-hidden="true">TELEGRAM</div>
        <div class="contact-card-top"><span class="contact-icon contact-icon-telegram" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg></span><span class="contact-card-kicker">NOVA · TELEGRAM</span></div>
        <h2>پشتیبانی در تلگرام</h2><p>برای گفت‌وگوی مستقیم، پرسش‌ها و پیشنهادها از مسیر تلگرام با NOVA در ارتباط باش.</p>
        <a class="contact-address" href="${CONTACT_TELEGRAM}" target="_blank" rel="noopener noreferrer" dir="ltr">${CONTACT_TELEGRAM}</a>
        <a class="contact-action contact-action-primary" href="${CONTACT_TELEGRAM}" target="_blank" rel="noopener noreferrer">ورود به تلگرام <span aria-hidden="true">↗</span></a>
      </article>
      <article class="contact-card contact-card-email"><div class="contact-card-backdrop" aria-hidden="true">MESSAGE</div>
        <div class="contact-card-top"><span class="contact-icon contact-icon-email" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg></span><span class="contact-card-kicker">NOVA · EMAIL</span></div>
        <h2>ارتباط از طریق ایمیل</h2><p>برای ارسال پرسش یا بازخورد، یک پیام برای ما بنویس.</p>
        <a class="contact-address" href="mailto:${CONTACT_EMAIL}" dir="ltr">${CONTACT_EMAIL}</a>
        <div class="contact-card-actions"><a class="contact-action contact-action-primary" href="mailto:${CONTACT_EMAIL}">نوشتن ایمیل <span aria-hidden="true">↗</span></a><button class="contact-action contact-action-secondary" type="button" data-copy-email>کپی نشانی ایمیل <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></button></div>
      </article>
    </div>
    <div class="contact-page-note"><span class="contact-note-icon" aria-hidden="true">N</span><p>${escapeHtml(page.note)}</p></div>
    <div class="contact-backlinks"><a class="button" href="/shop">رفتن به فروشگاه <span>←</span></a><a class="text-link" href="/">بازگشت به خانه</a></div>
  </section>`;
  document.title='تماس با NOVA — راه‌های ارتباطی';
}
async function copyContactEmail() {
  let copied=false;
  try {
    if(navigator.clipboard?.writeText) { await navigator.clipboard.writeText(CONTACT_EMAIL); copied=true; }
  } catch { copied=false; }
  if(!copied) {
    const field=document.createElement('textarea');
    field.value=CONTACT_EMAIL;field.setAttribute('readonly','');field.setAttribute('aria-hidden','true');
    field.style.position='fixed';field.style.insetInlineStart='-9999px';field.style.opacity='0';
    document.body.append(field);field.select();
    try { copied=Boolean(document.execCommand('copy')); } catch { copied=false; }
    field.remove();
  }
  toast(copied?'نشانی ایمیل کپی شد.':'کپی نشانی ایمیل ممکن نشد؛ نشانی را انتخاب و کپی کنید.');
}
function syncNavigationState() {
  const path=routePath();
  const params=new URLSearchParams(routeSearch());
  let active='';
  if(path==='/'||path==='/index.html')active='home';
  else if(path==='/about')active='about';
  else if(path==='/contact')active='contact';
  else if(path==='/account')active='account';
  else if(path==='/bestsellers')active='bestsellers';
  else if(path==='/promotions')active='promotions';
  else if(path==='/compare')active='compare';
  else if(path==='/sets')active='sets';
  else if(path==='/shop'&&routeHash()==='#shop-categories')active='categories';
  else if(path==='/shop'&&params.has('category'))active='categories';
  else if(path==='/shop'&&params.get('sort')==='newest')active='latest';
  else if(['/shop','/cart','/checkout','/wishlist','/admin'].includes(path)||path.startsWith('/product/'))active='shop';
  document.querySelectorAll('.site-header [data-nav]').forEach(item=>{
    if(item.dataset.nav===active)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  });
}
function scrollToCurrentHash() {
  if(!routeHash())return;
  const target=document.getElementById(decodeURIComponent(routeHash().slice(1)));
  if(target)requestAnimationFrame(()=>target.scrollIntoView({behavior:'smooth',block:'start'}));
}
function navigate(path) {
  const target=new URL(path,location.origin);
  history.pushState({},'', '#'+target.pathname+target.search+target.hash);
  closeMobileNav();
  renderRoute().then(()=>{if(target.hash)scrollToCurrentHash();else window.scrollTo({top:0,behavior:'instant'});});
}
function setShopMenuOpen(open) {
  const dropdown=document.querySelector('#shop-nav-dropdown'),trigger=document.querySelector('#shop-menu-trigger');
  if(!dropdown||!trigger)return;
  dropdown.classList.toggle('is-open',open);
  trigger.setAttribute('aria-expanded',String(open));
}
function closeMobileNav(){
  const nav=document.querySelector('#primary-nav'),button=document.querySelector('.mobile-menu-toggle');
  nav?.classList.remove('is-open');button?.setAttribute('aria-expanded','false');button?.setAttribute('aria-label','باز کردن منو');
  setShopMenuOpen(false);
}
async function renderRoute(){
  destroyHeroCarousel();
  app.innerHTML='<div class="page-loading"><span class="loader" aria-hidden="true"></span><span>در حال آماده‌سازی NOVA…</span></div>';
  try{
    await hydrateNavigation();
    const path=routePath();
    if(path==='/'||path==='/index.html')await renderHome();
    else if(path==='/shop')await renderShop();
    else if(path==='/cart')await renderCart();
    else if(path==='/checkout')await renderCheckout();
    else if(path==='/wishlist')await renderWishlist();
    else if(path==='/admin')await renderAdmin();
    else if(path==='/account')renderAccountPage();
    else if(path==='/bestsellers')renderBestsellersPage();
    else if(path==='/compare')await renderComparePage();
    else if(path==='/sets')await renderSetsPage();
    else if(path.startsWith('/product/'))await renderProduct(decodeURIComponent(path.slice('/product/'.length)));
    else if(path==='/promotions')await renderPromotionsPage();
    else if(informationPages[path])renderInformationPage(path);
    else app.innerHTML=emptyState('این صفحه پیدا نشد','نشانی واردشده وجود ندارد یا تغییر کرده است.');
    syncNavigationState();
  }catch(error){
    app.innerHTML=`<section class="content-section"><div class="empty-page"><span class="section-kicker">NOVA · ارتباط با سرور</span><h1>بارگذاری صفحه ممکن نشد</h1><p>${escapeHtml(error.message)}</p><button class="button" id="retry-page">تلاش دوباره</button></div></section>`;
    document.querySelector('#retry-page')?.addEventListener('click',renderRoute);
  }
}
async function runSearch(query){const clean=query.trim();if(!clean){searchResults.innerHTML='<p class="muted-copy">نام محصول یا دسته‌بندی را بنویسید.</p>';return;}
  try{const data=await api(`/api/products?q=${encodeURIComponent(clean)}`);searchResults.innerHTML=data.products.length?data.products.slice(0,8).map(p=>`<a class="search-result" href="/product/${encodeURIComponent(p.slug)}"><span class="search-result-main">${productMedia(p.images?.[0]?.url,p.title)}<span>${escapeHtml(p.title)}<small>${escapeHtml(p.categoryName||'')}</small></span></span><span>${escapeHtml(money(p.minPrice,p.variants?.[0]?.currency||'IRT'))} ←</span></a>`).join(''):'<p class="muted-copy">محصولی با این عبارت پیدا نشد.</p>';}
  catch(e){searchResults.textContent=e.message;}}
async function openCartDrawer(){lastCartFocus=document.activeElement;drawer.classList.add('is-open');drawer.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';drawer.querySelector('button[data-cart-close]')?.focus();const lines=document.querySelector('#drawer-lines');lines.innerHTML='<div class="page-loading"><span class="loader"></span></div>';
  try{const quote=await cartQuote();document.querySelector('#drawer-count').textContent=numberFa(quote.lines.reduce((a,l)=>a+l.quantity,0));document.querySelector('#drawer-subtotal').textContent=money(quote.subtotalMinor,quote.currency||'IRT');lines.innerHTML=quote.lines.length?quote.lines.map(l=>`<div class="drawer-line">${productMedia(l.imageUrl,l.title)}<span><strong>${escapeHtml(l.title)}</strong><small>${escapeHtml(displayVariantLabel(l.variant))} · ${numberFa(l.quantity)} عدد</small></span><b>${escapeHtml(money(l.lineTotalMinor,l.currency))}</b></div>`).join(''):'<div class="drawer-empty">سبد خرید شما هنوز خالی است.</div>';}
  catch(e){lines.innerHTML=`<div class="drawer-empty">${escapeHtml(e.message)}</div>`;}}
function closeCartDrawer(){drawer.classList.remove('is-open');drawer.setAttribute('aria-hidden','true');document.body.style.overflow='';if(lastCartFocus?.isConnected)lastCartFocus.focus();}
function applyTheme(theme){
  if(!['dark','light','system'].includes(theme))theme='dark';
  localStorage.setItem(THEME_KEY,theme);
  const resolved=theme==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):theme;
  document.documentElement.dataset.theme=resolved;
  document.documentElement.dataset.themeMode=theme;
  const themeColor=document.querySelector('meta[name="theme-color"]');
  if(themeColor)themeColor.content=resolved==='dark'?'#191711':'#F7F5EF';
  const button=document.querySelector('#theme-toggle');
  if(button){
    const label=theme==='system'?'پوسته هماهنگ با دستگاه؛ برای تغییر کلیک کنید':theme==='dark'?'پوسته تیره فعال است؛ برای تغییر کلیک کنید':'پوسته روشن فعال است؛ برای تغییر کلیک کنید';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(resolved==='dark'));
    button.dataset.resolvedTheme=resolved;
  }
}

// Image reliability: time-bound remote images, lazy-load observation, and one-shot local fallback.
const imageFallbackTimers=new WeakMap();
const primaryImageProbes=new WeakSet();
function tryPrimaryImage(image){
  const primary=image?.dataset?.primarySrc;
  if(!primary||primaryImageProbes.has(image))return;
  primaryImageProbes.add(image);
  const probe=new Image();probe.decoding='async';
  probe.onload=()=>{
    if(!image.isConnected||image.dataset.novaFallbackApplied==='true')return;
    image.dataset.novaPrimaryLoaded='true';
    image.dataset.novaManagedSource=primary;
    image.setAttribute('src',primary);
  };
  probe.onerror=()=>{image.dataset.novaPrimaryFailed='true';};
  probe.src=primary;
}
const imageFallbackObserver=('IntersectionObserver' in window)?new IntersectionObserver(entries=>{
  for(const entry of entries){if(entry.isIntersecting){imageFallbackObserver.unobserve(entry.target);tryPrimaryImage(entry.target);armImageFallback(entry.target,true);}}
},{rootMargin:'320px 0px'}):null;
function clearImageTimer(image){const timer=imageFallbackTimers.get(image);if(timer){clearTimeout(timer);imageFallbackTimers.delete(image);}}
function removeImageFailure(image){
  const holder=image.closest('.home-category-card,.home-hero-slide,.home-curation-card,.promotion-tile,.product-image,.assistant-product-media,.gallery-main,.gallery-thumb,.search-result-main,.cart-line-image,.drawer-line,.mega-menu-category-head');
  holder?.querySelector(':scope > .image-load-error')?.remove();
}
function showImageFailure(image){
  const holder=image.closest('.home-category-card,.home-hero-slide,.home-curation-card,.promotion-tile,.product-image,.assistant-product-media,.gallery-main,.gallery-thumb,.search-result-main,.cart-line-image,.drawer-line,.mega-menu-category-head');
  if(!holder)return;
  image.hidden=true;
  if(!holder.querySelector(':scope > .image-load-error')){
    const note=document.createElement('span');note.className='image-load-error';note.setAttribute('role','status');note.innerHTML='<strong>N</strong><small>تصویر فروشنده موقتاً در دسترس نیست</small>';holder.append(note);
  }
}
function setImageSource(image,source,isFallback=false){
  if(!source)return;
  clearImageTimer(image);
  image.dataset.novaManagedSource=source;
  image.dataset.novaFallbackApplied=isFallback?'true':'false';
  image.hidden=false;
  removeImageFailure(image);
  if(image.getAttribute('src')!==source)image.setAttribute('src',source);
  armImageFallback(image,true);
}
function armImageFallback(image,force=false){
  if(!(image instanceof HTMLImageElement)||!image.isConnected)return;
  const source=image.getAttribute('src')||'';
  const fallback=image.dataset.fallback||'';
  if(image.complete&&image.naturalWidth>0){clearImageTimer(image);image.hidden=false;removeImageFailure(image);return;}
  if(!force&&image.loading==='lazy'&&imageFallbackObserver){imageFallbackObserver.observe(image);return;}
  imageFallbackObserver?.unobserve(image);
  clearImageTimer(image);
  const alreadyFallback=image.dataset.novaFallbackApplied==='true'||(fallback&&source===fallback);
  const timer=window.setTimeout(()=>{
    imageFallbackTimers.delete(image);
    if(!image.isConnected||image.complete&&image.naturalWidth>0)return;
    if(!alreadyFallback&&fallback&&fallback!==source){setImageSource(image,fallback,true);return;}
    showImageFailure(image);
  },alreadyFallback?1700:1350);
  imageFallbackTimers.set(image,timer);
}
function registerImages(root=document){
  const selector='img[data-fallback],.home-category-image,.home-hero-photo,.home-curation-image,.promotion-image,.product-image img,.assistant-product-media img,#main-product-image,.gallery-thumb img,.search-result img,.cart-line-image img,.drawer-line img,.mega-menu-category-head img';
  const manage=image=>{armImageFallback(image);if(image.loading!=='lazy'||!imageFallbackObserver)tryPrimaryImage(image);};
  if(root instanceof HTMLImageElement)manage(root);else root.querySelectorAll?.(selector).forEach(manage);
}
document.addEventListener('load',event=>{
  const image=event.target;if(!(image instanceof HTMLImageElement))return;
  clearImageTimer(image);image.hidden=false;removeImageFailure(image);
},true);
document.addEventListener('error',event=>{
  const image=event.target;if(!(image instanceof HTMLImageElement))return;
  clearImageTimer(image);
  const fallback=image.dataset.fallback||'';
  const source=image.getAttribute('src')||'';
  if(fallback&&source!==fallback&&image.dataset.novaFallbackApplied!=='true'){setImageSource(image,fallback,true);return;}
  showImageFailure(image);
},true);
const imageObserver=new MutationObserver(records=>{
  for(const record of records){
    if(record.type==='attributes'&&record.target instanceof HTMLImageElement){
      const image=record.target,source=image.getAttribute('src')||'';
      if(source===image.dataset.novaManagedSource)continue;
      image.dataset.novaManagedSource=source;
      image.dataset.novaFallbackApplied='false';
      image.hidden=false;removeImageFailure(image);armImageFallback(image);
    }
    for(const node of record.addedNodes){
      if(node instanceof HTMLImageElement)armImageFallback(node);
      else if(node instanceof Element)registerImages(node);
    }
  }
});
imageObserver.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
document.addEventListener('DOMContentLoaded',()=>registerImages());
window.addEventListener('pageshow',()=>registerImages());

// NOVA immersive scroll chapter: a single sticky stage with restrained CSS-3D product planes.
// Scroll remains native; the scene only reads scroll progress and never hijacks wheel/touch input.
function initNOVAScrollWorld(){
  if(novaWorldController){novaWorldController();novaWorldController=null;}
  const root=document.querySelector('[data-nova-scroll-world]');
  if(!root)return;
  const stage=root.querySelector('[data-world-stage]');
  const copies=[...root.querySelectorAll('[data-world-copy]')];
  const objects=[...root.querySelectorAll('[data-world-object]')];
  const progressBar=root.querySelector('[data-world-progress]');
  const counter=root.querySelector('[data-world-counter]');
  if(!stage||copies.length!==4||objects.length!==4)return;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf=0,lastStep=-1,destroyed=false,threeRuntime=null,themeObserver=null,visibilityHandler=null;
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const canvas=stage.querySelector('[data-world-webgl]');
  // Progressive enhancement: a real WebGL scene sits behind the editorial product photography.
  // If WebGL or the CDN is unavailable, the CSS-3D scene remains fully functional.
  if(canvas&&!reduce){
    import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js').then(THREE=>{
      if(destroyed||!root.isConnected)return;
      let renderer;
      try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});}catch{return;}
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
      renderer.setSize(Math.max(1,stage.clientWidth),Math.max(1,stage.clientHeight),false);
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      const scene=new THREE.Scene();
      const camera=new THREE.PerspectiveCamera(34,stage.clientWidth/Math.max(1,stage.clientHeight),.1,100);
      camera.position.set(0,.35,9.5);
      scene.add(new THREE.AmbientLight(0xffffff,.8));
      const keyLight=new THREE.PointLight(0xe4b96c,38,26);keyLight.position.set(4,4,6);scene.add(keyLight);
      const rimLight=new THREE.PointLight(0x8b5636,26,24);rimLight.position.set(-5,-2,2);scene.add(rimLight);
      const warmFill=new THREE.PointLight(0x6f482e,18,18);warmFill.position.set(0,-4,4);scene.add(warmFill);
      const world=new THREE.Group();scene.add(world);
      const chapters=[];
      const makeMaterial=(color,metalness=.55,roughness=.24)=>new THREE.MeshStandardMaterial({color,metalness,roughness,transparent:true,opacity:.88});
      const gold=makeMaterial(0xd2a85f,.86,.19),sage=makeMaterial(0x76513a,.78,.26),glass=new THREE.MeshPhysicalMaterial({color:0xe8d8bd,metalness:.24,roughness:.075,transmission:.38,transparent:true,opacity:.76,thickness:.65});
      const addOrbit=(parent,radius,tube,material,rotation)=>{const mesh=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,12,120),material);mesh.rotation.set(...rotation);parent.add(mesh);return mesh;};
      // Chapter 1: sound — concentric acoustic wave rings and a floating crystal core.
      const sound=new THREE.Group();world.add(sound);addOrbit(sound,1.55,.018,gold,[Math.PI/2.5,0,.2]);addOrbit(sound,1.95,.009,sage,[Math.PI/2.1,.4,-.3]);addOrbit(sound,2.35,.012,gold,[.5,.9,.3]);
      const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.72,2),glass);sound.add(core);const coreWire=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(.76,1)),new THREE.LineBasicMaterial({color:0xb9a174,transparent:true,opacity:.55}));sound.add(coreWire);chapters.push(sound);
      // Chapter 2: play — a sculptural orbital gateway, not a fake product model.
      const play=new THREE.Group();world.add(play);const gateway=new THREE.Mesh(new THREE.TorusGeometry(1.55,.13,20,100),sage);gateway.rotation.set(.3,.55,0);play.add(gateway);const inner=new THREE.Mesh(new THREE.TorusGeometry(.92,.035,12,100),gold);inner.rotation.set(1.1,.2,.4);play.add(inner);const prism=new THREE.Mesh(new THREE.OctahedronGeometry(.62,1),glass);prism.position.z=.2;play.add(prism);chapters.push(play);
      // Chapter 3: discovery — three nested dimensional frames.
      const discover=new THREE.Group();world.add(discover);[1.65,1.2,.75].forEach((r,i)=>{const frame=new THREE.Mesh(new THREE.BoxGeometry(r*1.35,r*1.35,.12),i===1?sage:gold);frame.rotation.set(.25+i*.18,.35+i*.25,.2-i*.18);discover.add(frame);});const gem=new THREE.Mesh(new THREE.DodecahedronGeometry(.48,1),glass);gem.position.z=.5;discover.add(gem);chapters.push(discover);
      // Chapter 4: NOVA — a calm, dimensional signature sculpture.
      const signature=new THREE.Group();world.add(signature);const knot=new THREE.Mesh(new THREE.TorusKnotGeometry(1.12,.18,140,18,2,5),gold);knot.rotation.set(.5,.2,0);signature.add(knot);const halo=addOrbit(signature,1.9,.012,sage,[1.15,.25,.4]);chapters.push(signature);
      chapters.forEach((g,i)=>{g.visible=i===0;g.position.set(.35,0,0);});
      const particleCount=420,positions=new Float32Array(particleCount*3);for(let i=0;i<particleCount;i++){const radius=2.2+Math.random()*4.4,angle=Math.random()*Math.PI*2;positions[i*3]=Math.cos(angle)*radius;positions[i*3+1]=(Math.random()-.5)*6;positions[i*3+2]=(Math.random()-.5)*3;}
      const particleGeometry=new THREE.BufferGeometry();particleGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));const particles=new THREE.Points(particleGeometry,new THREE.PointsMaterial({color:0xb9a174,size:.018,transparent:true,opacity:.58,sizeAttenuation:true}));world.add(particles);
      const resize=()=>{if(destroyed)return;const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
      const clock=new THREE.Clock();
      const render=()=>{if(destroyed)return;const elapsed=clock.getElapsedTime(),progress=Number(root.style.getPropertyValue('--world-progress'))||0,step=Math.min(3,Math.floor(progress*4));const px=Number(stage.style.getPropertyValue('--world-pointer-x'))||0,py=Number(stage.style.getPropertyValue('--world-pointer-y'))||0;chapters.forEach((g,i)=>{g.visible=i===step;if(i===step){g.rotation.y+=.0035;g.rotation.x=Math.sin(elapsed*.42)*.045;g.position.y=Math.sin(elapsed*1.25)*.12;g.scale.setScalar(1+Math.sin(elapsed*1.7)*.018);}});world.rotation.y=px*.2+Math.sin(elapsed*.12)*.035;world.rotation.x=-py*.13;world.position.y=Math.sin(elapsed*.8)*.035;particles.rotation.y=progress*.24+elapsed*.012;camera.position.x=.35+Math.sin(progress*Math.PI*2)*.22+px*.22;camera.position.y=.35+py*.35+Math.sin(elapsed*.3)*.035;camera.lookAt(0,0,0);renderer.render(scene,camera);};
      const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);
      let renderRaf=0,sceneVisible=false;const animate=()=>{if(destroyed||!sceneVisible||document.hidden){renderRaf=0;return;}render();renderRaf=requestAnimationFrame(animate);};const sceneObserver=new IntersectionObserver(entries=>{sceneVisible=entries.some(entry=>entry.isIntersecting);if(sceneVisible&&!renderRaf)renderRaf=requestAnimationFrame(animate);else if(!sceneVisible&&renderRaf){cancelAnimationFrame(renderRaf);renderRaf=0;}},{rootMargin:'180px'});sceneObserver.observe(root);visibilityHandler=()=>{if(document.hidden&&renderRaf){cancelAnimationFrame(renderRaf);renderRaf=0;}else if(!document.hidden&&sceneVisible&&!renderRaf)renderRaf=requestAnimationFrame(animate);};document.addEventListener('visibilitychange',visibilityHandler);
      themeObserver=new MutationObserver(()=>{const light=document.documentElement.dataset.theme==='light';keyLight.color.set(light?0xb58a4d:0xe4b96c);rimLight.color.set(light?0x956746:0x8b5636);});themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
      threeRuntime=()=>{resizeObserver.disconnect();sceneObserver.disconnect();themeObserver?.disconnect();cancelAnimationFrame(renderRaf);renderer.dispose();particleGeometry.dispose();gold.dispose();sage.dispose();glass.dispose();};
    }).catch(()=>{canvas.dataset.webglFallback='true';});
  }
  const update=()=>{
    raf=0;if(destroyed||!root.isConnected)return;
    const rect=root.getBoundingClientRect();
    const travel=Math.max(1,root.offsetHeight-stage.offsetHeight);
    const progress=reduce?0:clamp(-rect.top/travel,0,1);
    const step=reduce?-1:Math.min(3,Math.floor(progress*4));
    root.style.setProperty('--world-progress',String(progress));
    root.style.setProperty('--world-local',String(progress*4-step));
    progressBar?.style.setProperty('transform',`scaleX(${progress})`);
    if(step!==lastStep){
      lastStep=step;
      if(!reduce){
        copies.forEach((node,index)=>{node.classList.toggle('is-active',index===step);node.setAttribute('aria-hidden',String(index!==step));});
        objects.forEach((node,index)=>node.classList.toggle('is-active',index===step));
        if(counter)counter.textContent=`${String(step+1).padStart(2,'0')} — ۰۴`;
        stage.dataset.step=String(step);
      }else{
        copies.forEach(node=>{node.classList.add('is-active');node.removeAttribute('aria-hidden');});
        objects.forEach(node=>node.classList.add('is-active'));
      }
    }
  };
  const requestUpdate=()=>{if(!raf)raf=requestAnimationFrame(update);};
  window.addEventListener('scroll',requestUpdate,{passive:true});
  window.addEventListener('resize',requestUpdate,{passive:true});
  if(!reduce){
    stage.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch')return;
      const box=stage.getBoundingClientRect();
      const x=clamp((event.clientX-box.left)/box.width-.5,-.5,.5);
      const y=clamp((event.clientY-box.top)/box.height-.5,-.5,.5);
      stage.style.setProperty('--world-pointer-x',String(x));
      stage.style.setProperty('--world-pointer-y',String(y));
    },{passive:true});
    stage.addEventListener('pointerleave',()=>{stage.style.setProperty('--world-pointer-x','0');stage.style.setProperty('--world-pointer-y','0');},{passive:true});
  }
  update();
  novaWorldController=()=>{destroyed=true;if(raf)cancelAnimationFrame(raf);threeRuntime?.();themeObserver?.disconnect();if(visibilityHandler)document.removeEventListener('visibilitychange',visibilityHandler);window.removeEventListener('scroll',requestUpdate);window.removeEventListener('resize',requestUpdate);};
}

// NOVA editorial motion: reveal only content entering the viewport; use compositor-friendly opacity/transform.
let novaMotionObserver=null;
function initNOVAEditorialMotion(){
  if(!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(novaMotionObserver)return;
  const selector='.home-benefit,.home-section-heading,.home-category-card,.home-products .product-card,.home-popular .product-card,.home-curation-card,.trust-strip,.editorial-band,.tool-page-hero,.about-story,.about-value,.about-footer-cta,.contact-card,.promotion-tile,.compare-table-wrap,.set-builder,.section-heading';
  novaMotionObserver=new IntersectionObserver(entries=>{
    for(const entry of entries){if(!entry.isIntersecting)continue;entry.target.dataset.novaReveal='visible';novaMotionObserver.unobserve(entry.target);}
  },{root:null,rootMargin:'0px 0px -7% 0px',threshold:0.08});
  document.documentElement.classList.add('nova-motion-enabled');
  const scan=root=>{
    if(root.matches?.(selector)&&!root.dataset.novaMotionObserved){root.dataset.novaMotionObserved='1';root.dataset.novaReveal='pending';novaMotionObserver.observe(root);}
    root.querySelectorAll?.(selector).forEach((node,index)=>{if(node.dataset.novaMotionObserved)return;node.dataset.novaMotionObserved='1';node.style.setProperty('--nova-motion-delay',`${Math.min(index%5,4)*55}ms`);node.dataset.novaReveal='pending';novaMotionObserver.observe(node);});
  };
  scan(document.body);
  const appRoot=document.querySelector('#app')||document.body;
  const mutationObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);} )));
  mutationObserver.observe(appRoot,{childList:true,subtree:true});
}

// NOVA tactile object interactions: pointer tilt, depth, light tracking and gentle icon response.
let novaObjectInteractionsReady=false;
function initNOVAObjectInteractions(){
  if(novaObjectInteractionsReady)return;novaObjectInteractionsReady=true;
  const finePointer=window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if(!finePointer||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const cardSelector='.product-card,.home-category-card,.home-curation-card,.home-hero-slide.is-active .home-hero-product';
  const resetCard=card=>{card.style.setProperty('--object-rx','0deg');card.style.setProperty('--object-ry','0deg');card.style.setProperty('--object-lx','50%');card.style.setProperty('--object-ly','50%');card.classList.remove('is-object-hover');};
  document.addEventListener('pointermove',event=>{
    const card=event.target.closest?.(cardSelector);
    if(card){const rect=card.getBoundingClientRect();if(!rect.width||!rect.height)return;const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;card.style.setProperty('--object-rx',`${(0.5-y)*7}deg`);card.style.setProperty('--object-ry',`${(x-0.5)*9}deg`);card.style.setProperty('--object-lx',`${x*100}%`);card.style.setProperty('--object-ly',`${y*100}%`);card.classList.add('is-object-hover');return;}
    const icon=event.target.closest?.('.icon-button,.product-favorite,.home-hero-arrow,.home-hero-dot,.mobile-menu-toggle');
    if(icon){const rect=icon.getBoundingClientRect();icon.style.setProperty('--icon-x',`${event.clientX-rect.left}px`);icon.style.setProperty('--icon-y',`${event.clientY-rect.top}px`);}
  },{passive:true});
  document.addEventListener('pointerout',event=>{const card=event.target.closest?.(cardSelector);if(card&&!card.contains(event.relatedTarget))resetCard(card);},{passive:true});
  document.addEventListener('focusin',event=>{const card=event.target.closest?.(cardSelector);if(card)card.classList.add('is-object-hover');});
  document.addEventListener('focusout',event=>{const card=event.target.closest?.(cardSelector);if(card&&!card.contains(event.relatedTarget))resetCard(card);});
}

// Product discovery assistant: catalog-grounded, deterministic recommendations (no fabricated specs or prices).
let assistantBusy=false;
function ensureShoppingAssistant(){
  if(document.querySelector('#nova-shopping-assistant'))return;
  const root=document.createElement('section');root.id='nova-shopping-assistant';root.className='nova-assistant';root.innerHTML=`<button class="assistant-launcher" id="assistant-launcher" type="button" aria-expanded="false" aria-controls="assistant-panel"><span class="assistant-orbit">N</span><span>مشاور انتخاب NOVA</span><i>✦</i></button><div class="assistant-panel" id="assistant-panel" aria-hidden="true"><header class="assistant-head"><div><span class="eyebrow">NOVA · PRECISE PRODUCT FINDER</span><strong>دقیقاً دنبال چه محصولی هستی؟</strong><small>نام کالا، کاربرد یا سقف بودجه را بنویس.</small></div><button type="button" id="assistant-close" aria-label="بستن راهنما">×</button></header><div class="assistant-messages" id="assistant-messages" aria-live="polite"><div class="assistant-message assistant-bot">سلام! نام دقیق محصول را بگو؛ مثلاً «میز کامپیوتر می‌خوام». فقط همان نوع کالا را از کاتالوگ پیدا می‌کنم و وسایل نامرتبط را جایگزین نمی‌کنم.</div><div class="assistant-suggestion-label">جست‌وجوی سریع</div><div class="assistant-suggestions"><button type="button" data-assistant-prompt="میز کامپیوتر می‌خوام">میز کامپیوتر</button><button type="button" data-assistant-prompt="میز تحریر می‌خوام">میز تحریر</button><button type="button" data-assistant-prompt="صندلی دانش‌آموزی می‌خوام">صندلی</button><button type="button" data-assistant-prompt="پایه مانیتور می‌خوام">پایه مانیتور</button><button type="button" data-assistant-prompt="برای چیدمان میز کار چی پیشنهاد می‌کنی؟">چیدمان میز کار</button></div></div><form class="assistant-form" id="assistant-form"><input id="assistant-input" maxlength="400" type="text" placeholder="مثلاً: میز کامپیوتر تا ۴۰ میلیون" aria-label="پیام به مشاور خرید"><button type="submit" aria-label="جست‌وجوی محصول">جست‌وجو</button></form><p class="assistant-disclaimer">پیشنهادها از داده‌های کاتالوگ NOVA انتخاب می‌شوند؛ قیمت و موجودی این نسخه نمایشی‌اند.</p></div>`;
  document.body.append(root);
  const toggle=document.querySelector('#assistant-launcher'),panel=document.querySelector('#assistant-panel');
  toggle.addEventListener('click',()=>{const open=panel.classList.toggle('is-open');panel.setAttribute('aria-hidden',String(!open));toggle.setAttribute('aria-expanded',String(open));if(open)document.querySelector('#assistant-input').focus();});
  document.querySelector('#assistant-close').addEventListener('click',()=>{panel.classList.remove('is-open');panel.setAttribute('aria-hidden','true');toggle.setAttribute('aria-expanded','false');});
  document.querySelector('#assistant-messages').addEventListener('click',event=>{const button=event.target.closest('[data-assistant-prompt]');if(!button)return;document.querySelector('#assistant-input').value=button.dataset.assistantPrompt;document.querySelector('#assistant-form').requestSubmit();});
  document.querySelector('#assistant-form').addEventListener('submit',sendAssistantMessage);
}
function assistantBubble(text,kind='bot'){
  const messages=document.querySelector('#assistant-messages');const item=document.createElement('div');item.className=`assistant-message assistant-${kind}`;item.textContent=text;messages.append(item);messages.scrollTop=messages.scrollHeight;return item;
}
function scrollAssistantToResults(target){
  const messages=document.querySelector('#assistant-messages');if(!messages||!target)return;
  requestAnimationFrame(()=>{const viewport=messages.getBoundingClientRect();const result=target.getBoundingClientRect();const top=messages.scrollTop+result.top-viewport.top-8;messages.scrollTo({top:Math.max(0,top),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
}
function assistantProductCards(products){
  if(!products?.length)return '';
  return `<div class="assistant-product-list">${products.map(p=>{const variant=p.variants?.find(v=>v.available)||p.variants?.[0];return `<article class="assistant-product"><div class="assistant-product-main"><span class="assistant-product-media">${productImage(p)}</span><div><strong>${escapeHtml(p.title)}</strong><small>${escapeHtml(p.categoryName||'')} · ${escapeHtml(money(p.minPrice,p.variants?.[0]?.currency||'IRT'))}</small><p>${escapeHtml(p.summary||'')}</p></div></div><div class="assistant-product-actions"><a href="/product/${encodeURIComponent(p.slug)}">جزئیات</a><button type="button" data-compare-id="${p.id}">مقایسه</button>${variant?.available?`<button type="button" data-add-variant="${variant.id}">افزودن</button>`:''}</div></article>`;}).join('')}</div>`;
}
function assistantComparisonTable(comparison){
  if(!comparison?.products?.length||!comparison?.rows?.length)return '';
  const columns=comparison.products;
  return `<div class="assistant-inline-compare"><strong>مقایسه در همین گفت‌وگو</strong><div class="assistant-inline-compare-scroll"><table><thead><tr><th>ویژگی</th>${columns.map(p=>`<th>${escapeHtml(p.title)}</th>`).join('')}</tr></thead><tbody>${comparison.rows.map(row=>`<tr><th>${escapeHtml(row.label)}</th>${row.values.map((value)=>`<td>${escapeHtml(String(row.label==='قیمت نمونه'?money(value,'IRT'):value))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><a href="/compare">بازکردن صفحه مقایسه کامل ←</a></div>`;
}
async function sendAssistantMessage(event){
  event.preventDefault();if(assistantBusy)return;const input=document.querySelector('#assistant-input');const message=input.value.trim();if(!message)return;
  input.value='';assistantBubble(message,'user');assistantBusy=true;const submit=document.querySelector('#assistant-form button');submit.disabled=true;const pending=assistantBubble('دارم کاتالوگ را بررسی می‌کنم…','pending');
  try{const isCompareRequest=/مقایسه|فرق|تفاوت|بین .* و /.test(message);const wantsRelated=/مشابه|شبیه|مرتبط|مثل این/.test(message);const context=isCompareRequest?[...getCompareIds(),...getRecentIds()]:(wantsRelated&&activeProduct?[activeProduct.id]:[]);const data=await api('/api/assistant/chat',{method:'POST',body:JSON.stringify({message,contextProductIds:[...new Set(context)].slice(0,4)})});pending.remove();const reply=assistantBubble(data.reply||'نتیجه جست‌وجو آماده شد.','bot');if(data.comparison){reply.insertAdjacentHTML('afterend',assistantComparisonTable(data.comparison));scrollAssistantToResults(reply.nextElementSibling);}else if(data.products?.length){const note=document.createElement('div');note.className='assistant-result-meta';note.textContent=`${numberFa(data.totalMatched??data.products.length)} نتیجه مرتبط از ${numberFa(data.catalogCount)} محصول کاتالوگ`;reply.insertAdjacentElement('afterend',note);note.insertAdjacentHTML('afterend',assistantProductCards(data.products));scrollAssistantToResults(note.nextElementSibling);}else{const empty=document.createElement('div');empty.className='assistant-no-results';empty.innerHTML='<strong>محصول دقیق پیدا نشد</strong><span>کاتالوگ را گسترش می‌دهیم؛ فعلاً کالای نامرتبطی به‌جای آن نمایش نمی‌دهیم.</span>';reply.insertAdjacentElement('afterend',empty);scrollAssistantToResults(empty);}}
  catch(error){pending.textContent='ارتباط با راهنمای خرید برقرار نشد. دوباره تلاش کن.';}
  finally{assistantBusy=false;submit.disabled=false;input.focus();}
}

// Global interactions: same-origin routing, product actions, theme, cart and mobile menus.
document.addEventListener('click',event=>{
  const routeLink=event.target.closest('a[href^="/"]');
  if(routeLink&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&routeLink.target!=='_blank'){
    const url=new URL(routeLink.href);
    if(url.origin===location.origin){
      event.preventDefault();
      if(url.hash&&url.pathname===routePath()&&url.search===routeSearch()){history.pushState({},'','#'+url.pathname+url.search+url.hash);scrollToCurrentHash();}
      else navigate(url.pathname+url.search+url.hash);
    }
  }
  if(!event.target.closest('#shop-nav-dropdown'))setShopMenuOpen(false);
  if(event.target.closest('[data-copy-email]'))copyContactEmail();
  if(event.target.closest('[data-demo-signout]')){localStorage.removeItem(DEMO_ACCOUNT_KEY);renderAccountPage();toast('از پروفایل نمایشی خارج شدید.');}
  const add=event.target.closest('[data-add-variant]');if(add)addToCart(Number(add.dataset.addVariant),1);
  const compare=event.target.closest('[data-compare-id]');if(compare){event.preventDefault();toggleCompare(Number(compare.dataset.compareId));}
  if(event.target.closest('[data-compare-clear]')){writeList(COMPARE_KEY,[]);renderCompareBar();document.querySelectorAll('[data-compare-id]').forEach(button=>{button.setAttribute('aria-pressed','false');button.textContent=button.classList.contains('compare-mini')?'مقایسه +':'افزودن به مقایسه';});}
  const removeCompare=event.target.closest('[data-compare-remove]');if(removeCompare){writeList(COMPARE_KEY,getCompareIds().filter(id=>id!==Number(removeCompare.dataset.compareRemove)));renderCompareBar();}
  const save=event.target.closest('[data-wishlist]');if(save)toggleWishlist(Number(save.dataset.wishlist));
  const remove=event.target.closest('[data-remove-filter]');if(remove)removeFilter(remove.dataset.removeFilter);
  if(event.target.closest('[data-clear-filters]'))navigate('/shop');
  if(event.target.closest('[data-cart-close]'))closeCartDrawer();
});
window.addEventListener('popstate',()=>{renderRoute().then(scrollToCurrentHash);});
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#/'))renderRoute().then(scrollToCurrentHash);});
document.querySelector('#header-search-form').addEventListener('submit',event=>{event.preventDefault();const query=String(new FormData(event.currentTarget).get('q')||'').trim();navigate(query?`/shop?q=${encodeURIComponent(query)}`:'/shop');});
document.querySelector('#search-open').addEventListener('click',()=>{searchDialog.showModal();searchInput.focus();});
searchDialog.addEventListener('click',event=>{if(event.target===searchDialog)searchDialog.close();});
searchInput.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>runSearch(searchInput.value),180);});
searchDialog.addEventListener('close',()=>{searchInput.value='';searchResults.innerHTML='<p class="muted-copy">جست‌وجو در میان محصولات نمایشی.</p>';});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){if(searchDialog.open)searchDialog.close();if(drawer.classList.contains('is-open'))closeCartDrawer();setShopMenuOpen(false);}
  if(event.key==='Tab'&&drawer.classList.contains('is-open')){
    const focusable=[...drawer.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')];
    const first=focusable[0],last=focusable[focusable.length-1];
    if(first&&event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(last&&!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
});
document.querySelector('.mobile-menu-toggle').addEventListener('click',event=>{const nav=document.querySelector('#primary-nav'),open=nav.classList.toggle('is-open');event.currentTarget.setAttribute('aria-expanded',String(open));event.currentTarget.setAttribute('aria-label',open?'بستن منو':'باز کردن منو');if(!open)setShopMenuOpen(false);});
const shopDropdown=document.querySelector('#shop-nav-dropdown'),shopTrigger=document.querySelector('#shop-menu-trigger');
shopTrigger.addEventListener('click',()=>setShopMenuOpen(!shopDropdown.classList.contains('is-open')));
shopDropdown.addEventListener('pointerenter',()=>{if(matchMedia('(hover: hover) and (pointer: fine)').matches){clearTimeout(navOpenTimer);navOpenTimer=window.setTimeout(()=>setShopMenuOpen(true),120);}});
shopDropdown.addEventListener('pointerleave',()=>{clearTimeout(navOpenTimer);navOpenTimer=window.setTimeout(()=>setShopMenuOpen(false),180);});
shopDropdown.addEventListener('pointerover',()=>clearTimeout(navOpenTimer));
shopDropdown.addEventListener('focusout',()=>window.setTimeout(()=>{if(!shopDropdown.contains(document.activeElement))setShopMenuOpen(false);},0));
document.querySelector('#theme-toggle').addEventListener('click',()=>{const current=document.documentElement.dataset.theme==='light'?'light':'dark';applyTheme(current==='dark'?'light':'dark');});
document.querySelector('#cart-open').addEventListener('click',openCartDrawer);
const systemTheme=matchMedia('(prefers-color-scheme: light)');
systemTheme.addEventListener?.('change',()=>{if(localStorage.getItem(THEME_KEY)==='system')applyTheme('system');});
document.querySelector('#year').textContent=String(new Date().getFullYear());
applyTheme(localStorage.getItem(THEME_KEY)||'dark');updateCartBadge();renderCompareBar();ensureShoppingAssistant();renderRoute();initNOVAEditorialMotion();initNOVAObjectInteractions();
