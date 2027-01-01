// Admin telefon menyusi mantig'i (sof funksiyalar — tests/adminMenu.test.mjs).
// Bandlar ro'yxati va ruxsatlar Sidebar.jsx'da qoladi; bu yerda faqat guruhlash, qidiruv va saqlash.

export const CATEGORY_DEFS = [
  { id: 'main', title: 'Asosiy', icon: 'ti-stack-2', layout: 'list', routes: ['/', '/orders', '/restaurants'] },
  { id: 'money', title: 'Moliya', icon: 'ti-coins', routes: ['/revenue', '/billing'] },
  { id: 'marketing', title: 'Sotuv va marketing', icon: 'ti-speakerphone', routes: ['/users', '/banners', '/promo-modals', '/gift-bonuses', '/taxi-delivery', '/near-min-rules', '/app-settings', '/app-versions', '/app-icons', '/promo-admin', '/catalog', '/market-categories'] },
  { id: 'ops', title: 'Operatsiyalar', icon: 'ti-package', routes: ['/courier-accounts', '/dine-in-admin', '/bot', '/restaurant-app', '/staff-app-versions', '/groups', '/support'] },
  { id: 'team', title: 'Jamoa', icon: 'ti-users-group', routes: ['/staff'] },
  { id: 'safety', title: 'Xavfsizlik va sozlamalar', icon: 'ti-shield-lock', routes: ['/monitoring', '/security', '/markup-requests', '/incidents', '/morning-checks', '/settings'] },
];

const KEYWORDS = {
  '/': 'dashboard statistika bosh sahifa', '/orders': 'zakaz order jonli', '/restaurants': 'restoran kafe dokon magazin',
  '/revenue': 'tushum pul foyda', '/billing': 'hisob kitob tolov komissiya', '/users': 'klient foydalanuvchi keshbek',
  '/banners': 'rasm reklama', '/promo-modals': 'oyna popup aksiya', '/gift-bonuses': 'promokod keshbek sovga tekin yetkazish',
  '/taxi-delivery': 'taksi mashina dostavka', '/near-min-rules': 'minimal buyurtma masofa', '/app-settings': 'majburiy yangilash ios android',
  '/app-versions': 'update versiya mijoz', '/app-icons': 'logo ikonka', '/promo-admin': 'marketing push', '/catalog': 'taom mahsulot menyu',
  '/market-categories': 'market bolim', '/courier-accounts': 'kuryer dostavka', '/dine-in-admin': 'zal stol', '/bot': 'telegram xabar',
  '/restaurant-app': 'apk android lgo business', '/staff-app-versions': 'xodim kuryer ilovasi google play versiya', '/groups': 'telegram guruh kanal',
  '/support': 'chat yordam murojaat', '/staff': 'xodim ruxsat admin', '/monitoring': 'server jonli holat', '/security': 'api himoya hujum',
  '/markup-requests': 'ustama foiz narx', '/incidents': 'bloklash voz kechish mijoz', '/morning-checks': 'ochilish nazorat', '/settings': 'sozlash',
};

/** Ruxsat bo'yicha filtrlangan bandlardan bo'limlar. Ro'yxatda yo'q band «Boshqa»ga tushadi — hech biri yo'qolmaydi. */
export function menuCategories(items, domain = 'lokma') {
  if (domain === 'wedding') return items.length ? [{ id: 'wedding', title: 'To‘yxona', icon: 'ti-building-castle', items }] : [];
  const by = new Map(items.map((i) => [i.to, i]));
  const used = new Set();
  const out = CATEGORY_DEFS.map((c) => ({ ...c, items: c.routes.filter((to) => by.has(to)).map((to) => { used.add(to); return by.get(to); }) }))
    .filter((c) => c.items.length);
  const rest = items.filter((i) => !used.has(i.to));
  if (rest.length) out.push({ id: 'other', title: 'Boshqa', icon: 'ti-dots', items: rest });
  return out;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[‘’ʻʼ`´'-]/g, '').trim();

export function searchMenu(categories, query) {
  const q = norm(query);
  if (!q) return [];
  return categories.flatMap((c) => c.items
    .filter((i) => norm(`${i.label} ${c.title} ${KEYWORDS[i.to] || ''}`).includes(q))
    .map((item) => ({ item, category: c.title })));
}

export const DEFAULT_QUICK = { lokma: ['/', '/orders', '/restaurants', '/revenue'], wedding: ['/weddings', '/weddings/venues', '/weddings/bookings', '/weddings/payments'] };

/** Saqlangan tartib; ruxsati olib tashlangan bandlar ko'rsatilmaydi. */
export const quickItems = (routes, items) => routes.map((to) => items.find((i) => i.to === to)).filter(Boolean);

export function moveRoute(routes, to, step) {
  const i = routes.indexOf(to);
  const j = i + step;
  if (i < 0 || j < 0 || j >= routes.length) return routes;
  const next = [...routes];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

const key = (userId) => `lk_admin_menu_v1:${userId || 'me'}`;

export function loadMenuPrefs(userId) {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(key(userId))) || {}; } catch { /* buzuq yoki bloklangan */ }
  const list = (v, fallback) => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : fallback);
  return {
    domain: s.domain === 'wedding' ? 'wedding' : s.domain === 'lokma' ? 'lokma' : '',
    quick: { lokma: list(s.quick?.lokma, DEFAULT_QUICK.lokma), wedding: list(s.quick?.wedding, DEFAULT_QUICK.wedding) },
    closed: list(s.closed, []),
    view: s.view === 'list' ? 'list' : 'grid',
    q: typeof s.q === 'string' ? s.q : '',
  };
}

export function saveMenuPrefs(userId, prefs) {
  try { localStorage.setItem(key(userId), JSON.stringify(prefs)); } catch { /* bloklangan */ }
}

// GET /admin/support javobi: { chats, totalUnread }
export const unreadTotal = (res) => Number(res?.totalUnread) || 0;
