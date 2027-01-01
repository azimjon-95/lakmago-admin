// Muassasalar ro'yxati mantig'i (sof funksiyalar — tests/restaurantView.test.mjs).

const STORE_CATEGORIES = ['magazin_oziq', 'magazin_meva', 'magazin']; // server services/storeRules.js bilan bir xil
export const isStoreRow = (r) => r.kind === 'shop' || STORE_CATEGORIES.includes(r.category);

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const toMin = (s) => {
  const m = typeof s === 'string' && s.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

function zoneNow(timeZone, date) {
  let parts;
  const opts = { hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false };
  try { parts = new Intl.DateTimeFormat('en-US', { ...opts, timeZone }).formatToParts(date); }
  catch { parts = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'Asia/Tashkent' }).formatToParts(date); }
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  return { minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')), day: get('weekday').toLowerCase().slice(0, 3) };
}

/**
 * Hozirgi holat: 'open' | 'manual' (admin yopgan) | 'dayoff' (dam olish kuni) | 'hours' (ish vaqtidan tashqari).
 * Qoida server services/restaurantTime.js isRestaurantOpen bilan AYNAN bir xil.
 */
export function openState(r, date = new Date()) {
  if (r?.manualClosed === true) return 'manual';
  const open = toMin(r?.openTime);
  const close = toMin(r?.closeTime);
  const hasHours = open !== null && close !== null;
  const { minutes, day } = zoneNow(r?.timezone || 'Asia/Tashkent', date);
  const days = r?.workingDays;
  if (Array.isArray(days) && days.length) {
    const overnight = hasHours && open > close && minutes < close;
    if (!days.includes(overnight ? DAYS[(DAYS.indexOf(day) + 6) % 7] : day)) return 'dayoff';
  }
  if (!hasHours || open === close) return 'open';
  const inside = open < close ? minutes >= open && minutes < close : minutes >= open || minutes < close;
  return inside ? 'open' : 'hours';
}

/** Statistika guruhi. Har muassasa FAQAT bittasiga kiradi: jami = faol + yopiq + muammo. */
export const bucketOf = (r) => (r.isBlocked || !r.isActive ? 'problem' : r.manualClosed ? 'closed' : 'active');

export function countStats(list) {
  const c = { all: list.length, active: 0, closed: 0, problem: 0 };
  list.forEach((r) => { c[bucketOf(r)] += 1; });
  return c;
}

export const SORTS = [
  { id: 'new', label: 'Oxirgi qo‘shilgan' },
  { id: 'old', label: 'Eng avval qo‘shilgan' },
  { id: 'name', label: 'Nomi bo‘yicha (A–Z)' },
  { id: 'orders', label: 'Faol buyurtmasi ko‘p' },
];

// Apostrofning har xil ko'rinishi (G'ij, G‘ij, Gʻij) qidiruvda bir xil hisoblanadi
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’ʻʼ`´]/g, "'").trim();

export function filterAndSort(list, { q = '', district = '', status = 'all', type = 'all', sort = 'new' } = {}, orderCounts = {}) {
  const query = norm(q);
  const out = list.filter((r) => (!district || (r.district || 'pop') === district)
    && (status === 'all' || bucketOf(r) === status)
    && (type === 'all' || (type === 'market') === isStoreRow(r))
    && (!query || [r.name, r.ownerLogin, r.address].some((v) => norm(v).includes(query))));
  const time = (r) => Date.parse(r.createdAt) || 0;
  const by = {
    new: (a, b) => time(b) - time(a),
    old: (a, b) => time(a) - time(b),
    name: (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'uz'),
    orders: (a, b) => (orderCounts[b._id] || 0) - (orderCounts[a._id] || 0) || time(b) - time(a),
  };
  return out.sort(by[sort] || by.new);
}

/** Faol buyurtmalar soni muassasa bo'yicha. To'lanmagan (awaiting_payment) hisoblanmaydi. */
export function countOrders(orders) {
  const c = {};
  (Array.isArray(orders) ? orders : []).forEach((o) => {
    if (o.status === 'awaiting_payment') return;
    const id = String(o.restaurantId?._id || o.restaurantId || '');
    if (id) c[id] = (c[id] || 0) + 1;
  });
  return c;
}

export const DEFAULT_PREFS = { q: '', district: '', status: 'all', type: 'all', sort: 'new', view: 'grid' };
const PREF_KEY = 'lk_admin_restaurants_v1';

export function loadPrefs(params) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { /* buzuq yoki bloklangan */ }
  const p = { ...DEFAULT_PREFS };
  Object.keys(p).forEach((k) => { if (typeof saved[k] === 'string') p[k] = saved[k]; });
  // Eski havolalar (?district=pop, ?tab=market) ustun turadi
  if (params?.get('district')) p.district = params.get('district');
  if (params?.get('tab') === 'market') p.type = 'market';
  return p;
}

export function savePrefs(prefs) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* bloklangan */ }
}
