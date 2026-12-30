import { apiFetch, setToken, clearToken, getToken, getRefreshToken, setRefreshToken, ensureFreshToken, downloadFile, uploadForm, uploadVideoChunked, uploadApkChunked } from './client.js';

// ===== Autentifikatsiya =====
export const auth = {
  login: (login, password) =>
    apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) }),
  me: () => apiFetch('/auth/me'),
  logout: () => {
    // Serverdagi panel sessiyasi ham yopiladi (refresh token boshqa joyda ishlatilmasin); xato — jim
    const rt = getRefreshToken();
    if (rt) apiFetch('/auth/panel/logout', { method: 'POST', body: JSON.stringify({ refreshToken: rt }) }).catch(() => {});
    clearToken();
  },
  saveToken: (t, refreshToken) => { setToken(t); if (refreshToken !== undefined) setRefreshToken(refreshToken || ''); },
  token: getToken,
};

// ===== Restoran paneli API (role: restaurant) =====
export const panelApi = {
  // Yetkazish ustamasi — restoran o'zi belgilaydi
  getAgreement: () => apiFetch('/panel/agreement'),

  // Kuryer tizimi (2026-08, BOSQICH 1 — ulashish orqali)
  createDeliveryLink: (orderId) => apiFetch(`/panel/orders/${orderId}/create-delivery-link`, { method: 'POST' }),
  getDispatchStatus: (orderId) => apiFetch(`/panel/orders/${orderId}/dispatch-status`),
  // Yetkazish rejimi (LokmaGo belgilaydi) va 'both' rejimida buyurtma bo'yicha tanlov
  getCourierSettings: () => apiFetch('/panel/courier-settings'),
  setCourierParty: (orderId, party) => apiFetch(`/panel/orders/${orderId}/courier-party`, { method: 'POST', body: JSON.stringify({ party }) }),
  // Ustama endi faqat admin tasdig'i bilan o'zgaradi: so'rov yuboriladi (server: /panel/markup-request)
  getMarkupRequest: () => apiFetch('/panel/markup-request'),
  sendMarkupRequest: (percent) => apiFetch('/panel/markup-request', { method: 'POST', body: JSON.stringify({ percent }) }),
  cancelMarkupRequest: () => apiFetch('/panel/markup-request', { method: 'DELETE' }),

  // Reklama (banner) so'rovlari — ikki tur: restoran yoki taom
  getAds: () => apiFetch('/panel/ads'),
  getAdPrice: () => apiFetch('/panel/ads/price'),
  getAdImages: () => apiFetch('/panel/ads/images'),
  createAd: (data) => apiFetch('/panel/ads', { method: 'POST', body: JSON.stringify(data) }),
  cancelAd: (id) => apiFetch(`/panel/ads/${id}`, { method: 'DELETE' }),

  getProfile: () => apiFetch('/panel/me'),
  // Lokma Market — do'kon mahsulot kategoriyalari (server: constants/marketCategories.js)
  getMarketCategories: () => apiFetch('/market/categories'),
  // Do'kon uchun unikal shtrix-kod (hech narsa saqlanmaydi)
  generateBarcode: () => apiFetch('/panel/barcode', { method: 'POST' }),
  // Dine-in
  downloadFile,
  getDineInConfig: () => apiFetch('/panel/dine-in'),
  requestDineIn: () => apiFetch('/panel/dine-in/request', { method: 'POST' }),
  updateDineInSettings: (d) => apiFetch('/panel/dine-in/settings', { method: 'PATCH', body: JSON.stringify(d) }),
  updateQrTheme: (d) => apiFetch('/panel/dine-in/theme', { method: 'PATCH', body: JSON.stringify(d) }),
  getTables: () => apiFetch('/panel/tables'),
  createTable: (d) => apiFetch('/panel/tables', { method: 'POST', body: JSON.stringify(d) }),
  createTablesBulk: (d) => apiFetch('/panel/tables/bulk', { method: 'POST', body: JSON.stringify(d) }),
  updateTable: (id, d) => apiFetch(`/panel/tables/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteTable: (id) => apiFetch(`/panel/tables/${id}`, { method: 'DELETE' }),
  regenerateQr: (id) => apiFetch(`/panel/tables/${id}/regenerate`, { method: 'POST' }),

  /*
   * Stol boshqaruvi — restoran admini o'zi mehmon qabul qilib,
   * taom kiritib, chekni yopa oladi (ofitsiant kabi, 2026-08).
   */
  getTableDetail: (id) => apiFetch(`/panel/dinein/tables/${id}`),
  setTableGuests: (id, count) => apiFetch(`/panel/dinein/tables/${id}/guests`, {
    method: 'PATCH', body: JSON.stringify({ count }),
  }),
  createDineInOrder: (d) => apiFetch('/panel/dinein/orders', { method: 'POST', body: JSON.stringify(d) }),
  updateDineInOrderStatus: (id, status) => apiFetch(`/panel/dinein/orders/${id}/status`, {
    method: 'PATCH', body: JSON.stringify({ status }),
  }),
  closeDineInTable: (tableId, opts = {}) => apiFetch(`/panel/dinein/tables/${tableId}/close`, {
    method: 'POST', body: JSON.stringify(opts),
  }),
  getDineInMenu: (restaurantId) => apiFetch(`/panel/dinein/menu/${restaurantId}`),

  // Ofitsiantlar
  getWaiters: () => apiFetch('/panel/waiters'),
  createWaiter: (d) => apiFetch('/panel/waiters', { method: 'POST', body: JSON.stringify(d) }),
  updateWaiter: (id, d) => apiFetch(`/panel/waiters/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  resetWaiterDevice: (id) => apiFetch(`/panel/waiters/${id}/reset-device`, { method: 'POST' }),
  deleteWaiter: (id) => apiFetch(`/panel/waiters/${id}`, { method: 'DELETE' }),

  // Dine-in jonli
  getDineInDashboard: () => apiFetch('/panel/dine-in/dashboard'),
  getTableRequests: () => apiFetch('/panel/dine-in/requests'),
  updateTableRequest: (id, status) => apiFetch(`/panel/dine-in/requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  closeTable: (tableId, force) => apiFetch(`/panel/dine-in/tables/${tableId}/close`, { method: 'POST', body: JSON.stringify({ force }) }),
  getReceipt: (sessionId) => apiFetch(`/dine-in/receipt/${sessionId}`),
  getWaiterEarnings: (period) => apiFetch(`/panel/waiters/earnings?period=${period}`),
  payWaiter: (id, amount, note) => apiFetch(`/panel/waiters/${id}/payout`, { method: 'POST', body: JSON.stringify({ amount, note }) }),

  // Dine-in buyurtmalar
  getDineInOrders: (active) => apiFetch(`/panel/dine-in/orders${active ? '?active=1' : ''}`),
  getDineInHistory: (q) => apiFetch(`/panel/dine-in/orders?${new URLSearchParams(q)}`),
  getWaiterEarningsRange: (from, to) => apiFetch(`/panel/waiters/earnings?period=custom&from=${from}&to=${to}`),
  setDineInOrderStatus: (id, status) => apiFetch(`/panel/dine-in/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  getStoppedDishes: () => apiFetch('/panel/dishes/stopped'),

  // Ertalabki ochilish tekshiruvi (banner): status 'pending' bo'lsa ko'rsatiladi
  getMorningCheck: () => apiFetch('/panel/morning-check'),
  morningCheckAllOk: () => apiFetch('/panel/morning-check/all-ok', { method: 'POST' }),

  /** Keyingi kursni (podacha) oshxonaga yuborish. */
  fireDineInCourse: (orderId, course) =>
    apiFetch(`/panel/dinein/orders/${orderId}/fire`, {
      method: 'PATCH',
      body: JSON.stringify({ course }),
    }),

  /*
   * Kiosk linklar — zaldagi planshet uchun.
   *
   * To'liq havola ATAYLAB ro'yxatda kelmaydi: `getKioskLinks`
   * faqat qisqartirilgan tokenni qaytaradi, to'lig'i esa
   * `revealKioskLink` orqali so'ralganda. Panel ekrani zalda
   * ochiq turgan bo'lishi mumkin.
   */
  getKioskLinks: () => apiFetch('/panel/kiosk'),
  createKioskLink: (d) => apiFetch('/panel/kiosk', { method: 'POST', body: JSON.stringify(d) }),
  revealKioskLink: (id) => apiFetch(`/panel/kiosk/${id}/reveal`),
  updateKioskLink: (id, d) => apiFetch(`/panel/kiosk/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  rotateKioskLink: (id) => apiFetch(`/panel/kiosk/${id}/rotate`, { method: 'POST' }),
  resetKioskDevices: (id) => apiFetch(`/panel/kiosk/${id}/reset-devices`, { method: 'POST' }),
  deleteKioskLink: (id) => apiFetch(`/panel/kiosk/${id}`, { method: 'DELETE' }),
  kioskQrPath: (id) => `/panel/kiosk/${id}/qr`,

  // Mijozlarni jalb qilish — Super Admin
  // Dine-in — Super Admin
  // Продвижение
  getPromoOverview: () => apiFetch('/panel/promo/overview'),
  getPromotions: () => apiFetch('/panel/promotions'),
  createPromotion: (d) => apiFetch('/panel/promotions', { method: 'POST', body: JSON.stringify(d) }),
  updatePromotion: (id, d) => apiFetch(`/panel/promotions/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deletePromotion: (id) => apiFetch(`/panel/promotions/${id}`, { method: 'DELETE' }),

  getBonuses: () => apiFetch('/panel/bonuses'),
  createBonus: (d) => apiFetch('/panel/bonuses', { method: 'POST', body: JSON.stringify(d) }),
  updateBonus: (id, d) => apiFetch(`/panel/bonuses/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteBonus: (id) => apiFetch(`/panel/bonuses/${id}`, { method: 'DELETE' }),

  getAds: () => apiFetch('/panel/ads'),
  createAd: (d) => apiFetch('/panel/ads', { method: 'POST', body: JSON.stringify(d) }),
  updateAd: (id, d) => apiFetch(`/panel/ads/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteAd: (id) => apiFetch(`/panel/ads/${id}`, { method: 'DELETE' }),

  // Menyu ko'chirish
  searchBranches: (q) => apiFetch(`/panel/restaurants/search?q=${encodeURIComponent(q)}`),
  createTransfer: (d) => apiFetch('/panel/menu-transfers', { method: 'POST', body: JSON.stringify(d) }),
  getTransfers: (box) => apiFetch(`/panel/menu-transfers?box=${box}`),
  getTransfer: (id) => apiFetch(`/panel/menu-transfers/${id}`),
  respondTransfer: (id, action, reason) => apiFetch(`/panel/menu-transfers/${id}/respond`, { method: 'PATCH', body: JSON.stringify({ action, reason }) }),
  getPendingTransfers: () => apiFetch('/panel/menu-transfers/pending/count'),
  getStoppedCount: () => apiFetch('/panel/dishes/stopped/count'),
  getPanelCatalog: (q = '') => apiFetch(`/panel/catalog${q}`),
  // Guruhli katalog (restoran/do'kon): kategoriya sonlari va sahifalab mahsulotlar. ESKI serverda 404 → ilova eski ro'yxatga qaytadi
  getPanelCatalogCounts: () => apiFetch('/panel/catalog/counts'),
  getPanelCatalogPage: (qs) => apiFetch(`/panel/catalog/page?${qs}`),
  addFromCatalog: (id, data) => apiFetch(`/panel/catalog/${id}/add`, { method: 'POST', body: JSON.stringify(data) }),
  updateProfile: (data) => apiFetch('/panel/me', { method: 'PATCH', body: JSON.stringify(data) }),
  profile: () => apiFetch('/panel/me'),
  toggleActive: (isActive) =>
    apiFetch('/panel/me/active', { method: 'PATCH', body: JSON.stringify({ isActive }) }),

  getDishes: () => apiFetch('/panel/dishes'),
  createDish: (data) => apiFetch('/panel/dishes', { method: 'POST', body: JSON.stringify(data) }),
  updateDish: (id, data) => apiFetch(`/panel/dishes/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  // Bildirishnomalar (yangi buyurtma push sozlamalari, qurilmalar, jurnal)
  getNotifySettings: () => apiFetch('/panel/notification-settings'),
  saveNotifySettings: (body) => apiFetch('/panel/notification-settings', { method: 'PUT', body: JSON.stringify(body) }),
  getDevices: () => apiFetch('/panel/devices'),
  testPush: () => apiFetch('/panel/devices/test', { method: 'POST' }),
  getNotificationLog: () => apiFetch('/panel/notifications/recent?limit=50'),
  toggleStop: (id, stop) => apiFetch(`/panel/dishes/${id}/stop`, { method: 'PATCH', body: JSON.stringify({ stop }) }),
  deleteDish: (id) => apiFetch(`/panel/dishes/${id}`, { method: 'DELETE' }),

  getOrders: (status) => apiFetch(`/panel/orders${status ? `?status=${status}` : ''}`),

  /*
   * Restoranning o'z moliyaviy hisoboti.
   * from/to berilmasa server standart qiymat qo'yadi
   * (summary -> bugun, daily -> shu oy).
   */
  getBillingSummary: (from, to) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return apiFetch(`/panel/billing/summary${qs ? `?${qs}` : ''}`);
  },
  getBillingDaily: (from, to) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return apiFetch(`/panel/billing/daily${qs ? `?${qs}` : ''}`);
  },
  // Davrdagi har bir buyurtma pul tasviri bilan (from/to — YYYY-MM-DD, Toshkent kuni)
  getBillingOrders: (from, to) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return apiFetch(`/panel/billing/orders${qs ? `?${qs}` : ''}`);
  },
  getBillingLedger: (params = {}) => {
    const q = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v != null && v !== ''),
    );
    const qs = q.toString();
    return apiFetch(`/panel/billing/ledger${qs ? `?${qs}` : ''}`);
  },
  // reason — faqat rad etishda (kutilayotgan buyurtma): constants/rejectReasons kodi
  updateOrderStatus: (id, status, reason) =>
    apiFetch(`/panel/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(reason ? { status, reason } : { status }) }),
  rejectReasons: () => apiFetch('/panel/reject-reasons'),
  // "Mijoz rad etdi" — qabul qilingan buyurtmani bekor qilish so'rovi (LokmaGo admini hal qiladi)
  refusalReasons: () => apiFetch('/panel/refusal-reasons'),
  cancelRequest: (id, d) => apiFetch(`/panel/orders/${id}/cancel-request`, { method: 'POST', body: JSON.stringify(d) }),

  getReservations: () => apiFetch('/panel/reservations'),
  getAppReservations: () => apiFetch('/panel/reservations/app'),   // ixcham: kutayotgan + tasdiqlangan
  getLokmaPromos: () => apiFetch('/panel/lokma-promos'),          // hozirgi LokmaGo aksiyalari
  updateReservationStatus: (id, status, reason = '') =>
    apiFetch(`/panel/reservations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }),

  // O'z banneri
  markOrderPaid: (id, paid = true) => apiFetch(`/panel/orders/${id}/paid`, { method: 'PATCH', body: JSON.stringify({ paid }) }),

  // ═══ Sozlamalar → Telegram (restoran xodimlari) ═══
  telegramStaffList: () => apiFetch('/panel/telegram-staff'),
  telegramStaffAdd: (username) => apiFetch('/panel/telegram-staff', {
    method: 'POST', body: JSON.stringify({ username }),
  }),
  telegramStaffLink: (id) => apiFetch(`/panel/telegram-staff/${id}/link`, { method: 'POST' }),
  telegramStaffRemove: (id) => apiFetch(`/panel/telegram-staff/${id}`, { method: 'DELETE' }),
  telegramStaffPurge: (id) => apiFetch(`/panel/telegram-staff/${id}/purge`, { method: 'DELETE' }),
  getBanner: () => apiFetch('/panel/banner'),
  setBanner: (data) => apiFetch('/panel/banner', { method: 'PUT', body: JSON.stringify(data) }),
  deleteBanner: () => apiFetch('/panel/banner', { method: 'DELETE' }),
  // Ichki sahifa muqovasi (slayder, ≤6 rasm)
  getCoverImages: () => apiFetch('/panel/cover-images'),
  setCoverImages: (images) => apiFetch('/panel/cover-images', { method: 'PUT', body: JSON.stringify({ images }) }),
};

// ===== Admin paneli API (role: admin) =====
// So'rov parametrlari: bo'sh qiymatlar tashlanadi
const toQuery = (params) => {
  const q = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined)).toString();
  return q ? `?${q}` : '';
};

export const adminApi = {
  // Markaziy market kategoriyalari (admin boshqaradi)
  // Yaqin manzil minimalkasi (faqat bosh admin)
  getNearMinRules: () => apiFetch('/admin/near-min-rules'),
  createNearMinRule: (data) => apiFetch('/admin/near-min-rules', { method: 'POST', body: JSON.stringify(data) }),
  updateNearMinRule: (id, data) => apiFetch(`/admin/near-min-rules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteNearMinRule: (id) => apiFetch(`/admin/near-min-rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getTaxiRules: () => apiFetch('/admin/taxi-delivery'),
  createTaxiRule: (data) => apiFetch('/admin/taxi-delivery', { method: 'POST', body: JSON.stringify(data) }),
  updateTaxiRule: (id, data) => apiFetch(`/admin/taxi-delivery/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTaxiRule: (id) => apiFetch(`/admin/taxi-delivery/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getMarketCategoryList: () => apiFetch('/admin/market-categories'),
  createMarketCategory: (data) => apiFetch('/admin/market-categories', { method: 'POST', body: JSON.stringify(data) }),
  updateMarketCategory: (key, data) => apiFetch(`/admin/market-categories/${encodeURIComponent(key)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteMarketCategory: (key) => apiFetch(`/admin/market-categories/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  // ── Muammoli mijozlar (mijoz buyurtmadan voz kechdi) ──
  // API xavfsizlik monitori (faqat bosh admin) — server docs/API-XAVFSIZLIK.md
  securitySummary: (hours = 24) => apiFetch(`/admin/security/summary?hours=${hours}`),
  // Jonli monitoring: tezlik, yuk, xatolar + xavfsizlik hodisalari (kim, qachon, qayerdan, nima oldi)
  monitoringLive: (minutes = 15) => apiFetch(`/admin/monitoring/live?minutes=${minutes}`),
  monitoringHistory: (hours = 24) => apiFetch(`/admin/monitoring/history?hours=${hours}`),
  securityIncidents: (status = 'open') => apiFetch(`/admin/security/incidents?status=${status}&limit=100`),
  updateSecurityIncident: (id, d) => apiFetch(`/admin/security/incidents/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  // Yetkazish narx ustamasi so'rovlari (restoran yuboradi, admin hal qiladi)
  markupRequests: (status = 'pending') => apiFetch(`/admin/markup-requests?status=${status}`),
  approveMarkup: (id) => apiFetch(`/admin/markup-requests/${id}/approve`, { method: 'POST' }),
  rejectMarkup: (id, reason) => apiFetch(`/admin/markup-requests/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  incidents: (status) => apiFetch(`/admin/incidents${status ? `?status=${status}` : ''}`),
  incident: (id) => apiFetch(`/admin/incidents/${id}`),
  decideIncident: (id, d) => apiFetch(`/admin/incidents/${id}/decide`, { method: 'POST', body: JSON.stringify(d) }),
  // Rasm token bilan olinadi (<img src> sarlavha yubora olmaydi) → blob URL
  incidentPhotoUrl: async (id) => {
    await ensureFreshToken();
    const res = await fetch(`${import.meta.env.VITE_API_URL ?? '/api'}/admin/incidents/${id}/photo`, { headers: { Authorization: `Bearer ${getToken()}`, 'X-Lokma-Client': 'admin' } });
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  },
  restrictedCustomers: () => apiFetch('/admin/restricted-customers'),
  cancellationStats: (days = 30, min = 2) => apiFetch(`/admin/cancellation-stats?days=${days}&min=${min}`),
  setCustomerRestrictions: (id, d) => apiFetch(`/admin/customers/${id}/restrictions`, { method: 'PATCH', body: JSON.stringify(d) }),

  // ===== Dine-in =====
  getDineInRequests: () => apiFetch('/admin/dine-in'),
  setDineInStatus: (id, status, reason) => apiFetch(`/admin/dine-in/${id}`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }),

  getDineInTariff: () => apiFetch('/admin/dine-in/tariff'),
  updateDineInTariff: (d) => apiFetch('/admin/dine-in/tariff', { method: 'PATCH', body: JSON.stringify(d) }),
  getDineInBilling: (id) => apiFetch(`/admin/dine-in/billing/${id}`),
  markDineInPaid: (id) => apiFetch(`/admin/dine-in/billing/${id}/pay`, { method: 'POST' }),

  getPromoAdminOverview: () => apiFetch('/admin/promo/overview'),
  getPromoRestaurants: (q = '') => apiFetch(`/admin/promo/restaurants${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getPromoBilling: (id) => apiFetch(`/admin/promo/billing/${id}`),
  markPromoPaid: (id) => apiFetch(`/admin/promo/billing/${id}/pay`, { method: 'POST' }),
  setPromoStatus: (id, status, reason) => apiFetch(`/admin/promo/subscription/${id}`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }),
  getPromoTariff: () => apiFetch('/admin/promo/tariff'),
  updatePromoTariff: (d) => apiFetch('/admin/promo/tariff', { method: 'PATCH', body: JSON.stringify(d) }),

  getStats: () => apiFetch('/admin/stats'),
  getRestaurants: (status) => apiFetch(`/admin/restaurants${status ? `?status=${status}` : ''}`),
  createRestaurant: (data) => apiFetch('/admin/restaurants', { method: 'POST', body: JSON.stringify(data) }),
  updateRestaurant: (id, data) => apiFetch(`/admin/restaurants/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  setClosure: (id, closed, reason = '') => apiFetch(`/admin/restaurants/${id}/closure`, { method: 'PATCH', body: JSON.stringify({ closed, reason }) }),
  setPaymentMode: (data) => apiFetch('/admin/payment-mode', { method: 'PATCH', body: JSON.stringify(data) }),
  toggleBlock: (id, blocked) => apiFetch(`/admin/restaurants/${id}/block`, { method: 'PATCH', body: JSON.stringify({ blocked }) }),
  resetPassword: (id, password) =>
    apiFetch(`/admin/restaurants/${id}/password`, { method: 'PATCH', body: JSON.stringify({ password }) }),
  deleteRestaurant: (id) => apiFetch(`/admin/restaurants/${id}`, { method: 'DELETE' }),
  getOrders: (status) => apiFetch(`/admin/orders${status ? `?status=${status}` : ''}`),
  getUsers: (params = {}) => apiFetch(`/admin/users${toQuery(params)}`),

  // Komissiya sozlamasi
  // ===== Umumiy katalog =====
  getCatalog: (q = '') => apiFetch(`/admin/catalog${q}`),
  // Kategoriya bo'yicha sonlar (server yangilangach); eski serverda 404 — panel ro'yxatdan o'zi hisoblaydi
  getCatalogCounts: () => apiFetch('/admin/catalog/counts'),
  // Bir nechta kategoriya BIR so'rovda (yangi server: Redis keshidan, 500 kesishsiz)
  // Sahifalab berish: tasodifiy-barqaror, qidiruv/filtr/saralash serverda (yangi server)
  getCatalogPage: (qs) => apiFetch(`/admin/catalog/page?${qs}`),
  getCatalogGroup: (cats) => apiFetch(`/admin/catalog?categories=${encodeURIComponent(cats.join(','))}`),
  createCatalogProduct: (d) => apiFetch('/admin/catalog', { method: 'POST', body: JSON.stringify(d) }),
  updateCatalogProduct: (id, d) => apiFetch(`/admin/catalog/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteCatalogProduct: (id) => apiFetch(`/admin/catalog/${id}`, { method: 'DELETE' }),

  // ===== Xarita =====
  getMapsConfig: () => apiFetch('/maps/config'),
  geocode: (q) => apiFetch(`/maps/geocode?q=${encodeURIComponent(q)}`),
  reverseGeocode: (lat, lng) => apiFetch(`/maps/reverse?lat=${lat}&lng=${lng}`),

  getSettings: () => apiFetch('/admin/settings'),

  // ===== Moliya =====
  getBillingOverview: (q = '') => apiFetch(`/admin/billing/overview${q}`),
  // q: '?from=YYYY-MM-DD&to=YYYY-MM-DD' (Toshkent kunlari) — lib/billingPeriod.js
  getBillingByRestaurant: (q = '') => apiFetch(`/admin/billing/restaurants${q}`),
  // "Naqd: N ta / Karta: N ta" ortidagi buyurtmalar: '?method=cash&from=..&to=..'
  getRestaurantBillingOrders: (id, q = '') => apiFetch(`/admin/billing/restaurant/${id}/orders${q}`),
  getLedger: (q = '') => apiFetch(`/admin/billing/ledger${q}`),
  /*
   * `idempotencyKey` chaqiruvchi tomonidan berilishi kerak —
   * agar tarmoq uzilib javob kelmasa va qayta urinilsa, AYNAN
   * O'SHA kalit qayta yuborilishi shart (shunda server buni
   * "qayta urinish" deb tanib, ikkinchi marta pul o'tkazmaydi —
   * TZ 16-band). Chaqiruvchi bermasa, faqat SHU BIR MARTALIK
   * so'rov uchun zaxira sifatida shu yerda yaratiladi — lekin bu
   * holatda qayta urinish HIMOYALANMAYDI, shuning uchun chaqiruvchi
   * (masalan BillingPage.jsx dagi doPayout) o'zi generatsiya
   * qilib berishi tavsiya etiladi.
   */
  payout: ({ idempotencyKey, ...data }) => apiFetch('/admin/billing/payout', {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey: idempotencyKey || crypto.randomUUID(), ...data }),
  }),

  // ===== RESTORAN BOTLARI (alohida bo'lim) =====
  botRestaurants: () => apiFetch('/admin/bot/restaurants'),
  botBroadcasts: () => apiFetch('/admin/bot/broadcasts'),
  botBroadcastDetail: (id) => apiFetch(`/admin/bot/broadcasts/${id}`),
  createBotBroadcast: (data) => apiFetch('/admin/bot/broadcasts', { method: 'POST', body: JSON.stringify(data) }),
  deleteBotBroadcast: (id) => apiFetch(`/admin/bot/broadcasts/${id}`, { method: 'DELETE' }),

  // Kunlik hisob-kitob — Click/Paynet ajratilgan, qo'lda tasdiqlash
  getDailySettlement: (date) => apiFetch(`/admin/settlement/daily${date ? `?date=${date}` : ''}`),
  confirmSettlement: (data) => apiFetch('/admin/settlement/confirm', { method: 'POST', body: JSON.stringify(data) }),

  // ═══ Restoran to'lov rekviziti (Moliya) ═══
  getRestaurantPayout: (id) => apiFetch(`/admin/restaurants/${id}/payout`),
  updateRestaurantPayout: (id, data) => apiFetch(`/admin/restaurants/${id}/payout`, {
    method: 'PATCH', body: JSON.stringify(data),
  }),
  getRestaurantPayoutAudit: (id) => apiFetch(`/admin/restaurants/${id}/payout/audit`),
  // TO'LIQ rekvizit (bank hisob / karta raqami) — har ko'rish serverda audit'ga yoziladi
  revealRestaurantPayout: (id) => apiFetch(`/admin/restaurants/${id}/payout/reveal`),

  // ═══ Payme fiskal sozlamalari (IKPU/MXIK, package_code, QQS) — faqat 'billing' huquqi ═══
  getRestaurantFiscal: (id) => apiFetch(`/admin/restaurants/${id}/fiscal`),
  setRestaurantFiscalDefaults: (id, data) => apiFetch(`/admin/restaurants/${id}/fiscal`, { method: 'PATCH', body: JSON.stringify(data) }),
  setDishFiscal: (dishId, data) => apiFetch(`/admin/dishes/${dishId}/fiscal`, { method: 'PATCH', body: JSON.stringify(data) }),
  bulkDishFiscal: (id, data) => apiFetch(`/admin/restaurants/${id}/fiscal/bulk`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Kirim-chiqim (platformaning o'z xarajatlari)
  getExpenses: (q = '') => apiFetch(`/admin/expenses${q}`),
  createExpense: (data) => apiFetch('/admin/expenses', { method: 'POST', body: JSON.stringify(data) }),
  deleteExpense: (id) => apiFetch(`/admin/expenses/${id}`, { method: 'DELETE' }),

  // Xodimlar (LokmaGo jamoasi) — faqat admin
  getStaff: () => apiFetch('/admin/staff'),
  getStaffDepartments: () => apiFetch('/admin/staff/departments'),
  createStaff: (data) => apiFetch('/admin/staff', { method: 'POST', body: JSON.stringify(data) }),
  updateStaff: (id, data) => apiFetch(`/admin/staff/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteStaff: (id) => apiFetch(`/admin/staff/${id}`, { method: 'DELETE' }),

  // Kuryer akkauntlari (mobil ilova, login/parol)
  getCourierAccounts: () => apiFetch('/admin/courier-accounts'),
  removeCourierAccount: (id) => apiFetch(`/admin/courier-accounts/${id}`, { method: 'DELETE' }),
  createCourierAccount: (data) => apiFetch('/admin/courier-accounts', { method: 'POST', body: JSON.stringify(data) }),
  updateCourierAccount: (id, data) => apiFetch(`/admin/courier-accounts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // LokmaGo kuryerlari va yetkazish rejimi (2026-11) — server: controllers/delivery.js
  getDistricts: () => apiFetch('/districts'),
  // Katalog hududi (kuryer tumanidan alohida) — server koordinatadan aniqlaydi; override faqat bosh admin, sabab bilan
  districtPreview: (lat, lng) => apiFetch(`/admin/district-preview?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`),
  setServiceDistrictOverride: (id, districtId, reason) => apiFetch(`/admin/restaurants/${id}/service-district`, { method: 'PATCH', body: JSON.stringify({ districtId, reason }) }),
  // Moliya qulfi (4 xonali PIN) va restoran balansini tuzatish — server: controllers/financeLock.js
  financeLockStatus: () => apiFetch('/admin/finance-lock/status'),
  financeLockSetup: (pin) => apiFetch('/admin/finance-lock/setup', { method: 'POST', body: JSON.stringify({ pin }) }),
  financeLockUnlock: (pin) => apiFetch('/admin/finance-lock/unlock', { method: 'POST', body: JSON.stringify({ pin }) }),
  financeAudit: (q = '') => apiFetch(`/admin/finance-lock/audit${q}`),
  adjustRestaurantBalance: (id, data, unlockToken) => apiFetch(`/admin/finance/restaurants/${id}/balance-adjust`, { method: 'POST', body: JSON.stringify(data), headers: { 'X-Finance-Unlock': unlockToken || '' } }),
  getCourierLedger: (id) => apiFetch(`/admin/courier-accounts/${id}/ledger`),
  addCourierLedger: (id, data) => apiFetch(`/admin/courier-accounts/${id}/ledger`, { method: 'POST', body: JSON.stringify(data) }),
  getCourierPool: (district) => apiFetch(`/admin/courier-pool${district ? `?district=${encodeURIComponent(district)}` : ''}`),
  assignCourier: (orderId, courierId) => apiFetch(`/admin/orders/${orderId}/courier-assign`, { method: 'POST', body: JSON.stringify({ courierId }) }),
  releaseCourier: (orderId) => apiFetch(`/admin/orders/${orderId}/courier-release`, { method: 'POST' }),
  // Nazorat: jonli joylashuv, kuryer yo'li, buyurtma izi, shubhali voqealar; restoranga kuryer biriktirish
  getCourierLive: () => apiFetch('/admin/courier-accounts/live'),
  // Kuryerlar bo'limi: nechta yetkazdi, yetkazish pullari (naqd — kuryerda, karta — LokmaGo'da)
  getCourierDeliveryStats: (from, to) => apiFetch(`/admin/courier-accounts/delivery-stats?from=${from}&to=${to}`),
  getCourierTrack: (id, from, to) => apiFetch(`/admin/courier-accounts/${id}/track?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  getCourierTrace: (orderId) => apiFetch(`/admin/orders/${orderId}/courier-trace`),
  getCourierEvents: (since) => apiFetch(`/admin/courier-events${since ? `?since=${encodeURIComponent(since)}` : ''}`),
  getCourierRestaurants: () => apiFetch('/admin/courier-accounts/restaurants'),
  getCourierSettings: () => apiFetch('/admin/courier-settings'),
  updateCourierSettings: (data) => apiFetch('/admin/courier-settings', { method: 'PATCH', body: JSON.stringify(data) }),
  // Kuryerga qanday haq to'lanadi (har yetkazishdan / kunlik / oylik; haqni ko'rsatish) — FAQAT bosh admin
  setCourierPay: (id, data) => apiFetch(`/admin/courier-accounts/${id}/pay`, { method: 'PATCH', body: JSON.stringify(data) }),
  // LokmaGo yetkazish daromadi: from/to — YYYY-MM-DD (Toshkent kunlari, ikkalasi ham kiradi)
  getDeliveryIncome: (from, to, courierId) => apiFetch(`/admin/delivery-income?from=${from}&to=${to}${courierId ? `&courierId=${courierId}` : ''}`),
  // Rejim, tekin yetkazish, foiz — FAQAT bosh admin; tuman — restoranlar bo'limi xodimi ham
  updateRestaurantCourierSettings: (id, data) => apiFetch(`/admin/restaurants/${id}/courier-settings`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateRestaurantDistrict: (id, district) => apiFetch(`/admin/restaurants/${id}/district`, { method: 'PATCH', body: JSON.stringify({ district }) }),

  // Reklama (banner) so'rovlari — tasdiqlash/rad etish
  getAllAds: (status) => apiFetch(`/admin/ads${status ? `?status=${status}` : ''}`),
  approveAd: (id) => apiFetch(`/admin/ads/${id}/approve`, { method: 'PATCH' }),
  rejectAd: (id, reason) => apiFetch(`/admin/ads/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason }) }),

  // Komissiya shartnomalari (restoran bo'yicha alohida kelishuv)
  getAgreements: () => apiFetch('/admin/agreements'),
  setAgreement: (restaurantId, data) => apiFetch(`/admin/agreements/${restaurantId}`, {
    method: 'PUT', body: JSON.stringify(data),
  }),
  agreementHistory: (restaurantId) => apiFetch(`/admin/agreements/${restaurantId}/history`),
  updateSettings: (data) => apiFetch('/admin/settings', { method: 'PATCH', body: JSON.stringify(data) }),

  // Daromad hisobi
  getRevenue: (month) => apiFetch(month && month !== 'all' ? `/admin/revenue?month=${encodeURIComponent(month)}` : '/admin/revenue'),

  // LokmaGo sovg'a-bonusi (masalan 100 000 so'mdan 1 l Coca-Cola; puli restoranga qoplanadi)
  // Baza zaxirasi: holat (xato sabablari bilan) va "hozir zaxira olish"
  getBackupStatus: () => apiFetch('/admin/backup/status'),
  runBackup: () => apiFetch('/admin/backup/run', { method: 'POST', body: JSON.stringify({}), timeoutMs: 120_000 }),
  getGiftBonuses: () => apiFetch('/admin/gift-bonuses'),
  createGiftBonus: (d) => apiFetch('/admin/gift-bonuses', { method: 'POST', body: JSON.stringify(d) }),
  updateGiftBonus: (id, d) => apiFetch(`/admin/gift-bonuses/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteGiftBonus: (id) => apiFetch(`/admin/gift-bonuses/${id}`, { method: 'DELETE' }),
  // ═══ Sovg'alar va Bonuslar: promokodlar, keshbek, bonus balansi (server: controllers/bonusRewards.js) ═══
  bonusOverview: (params = {}) => apiFetch(`/admin/bonus/overview${toQuery(params)}`),
  bonusSettings: () => apiFetch('/admin/bonus/settings'),
  updateBonusSettings: (d) => apiFetch('/admin/bonus/settings', { method: 'PATCH', body: JSON.stringify(d) }),
  promoBatches: (params = {}) => apiFetch(`/admin/promo-batches${toQuery(params)}`),
  promoBatch: (id) => apiFetch(`/admin/promo-batches/${id}`),
  createPromoBatch: (d) => apiFetch('/admin/promo-batches', { method: 'POST', body: JSON.stringify(d) }),
  setPromoBatchStatus: (id, status) => apiFetch(`/admin/promo-batches/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  promoCodes: (params = {}) => apiFetch(`/admin/promo-codes${toQuery(params)}`),
  cancelPromoCode: (id) => apiFetch(`/admin/promo-codes/${id}/cancel`, { method: 'PATCH' }),
  exportPromoCodes: (params = {}) => downloadFile(`/admin/promo-codes/export${toQuery(params)}`),
  bonusWallets: (params = {}) => apiFetch(`/admin/bonus/wallets${toQuery(params)}`),
  bonusTransactions: (params = {}) => apiFetch(`/admin/bonus/transactions${toQuery(params)}`),
  adjustBonus: (d) => apiFetch('/admin/bonus/adjust', { method: 'POST', body: JSON.stringify(d) }),
  // Tekin yetkazish aksiyasi — batafsil hisobot (faqat o'qiydi): params { from, to, tab, page, restaurantId, reason, state }
  getFreeDeliveryReport: (id, params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return apiFetch(`/admin/gift-bonuses/${id}/report${q ? `?${q}` : ''}`);
  },

  // Mijoz ilovasi: versiyalar (majburiy yangilash), do'kon havolalari; buyurtmalar kanal kesimida
  getAppConfig: () => apiFetch('/admin/app-config'),
  // Restoran Android ilovasi (LGO Business): APK versiyalari, restoranlar holati, yangilanish xabari
  getAppReleases: () => apiFetch('/admin/app-releases'),
  uploadApk: (file, opts) => uploadApkChunked(file, opts),
  checkApk: (uploadId) => apiFetch(`/admin/app-releases/uploads/${uploadId}/check`, { method: 'POST', body: '{}' }),
  createAppRelease: (body) => apiFetch('/admin/app-releases', { method: 'POST', body: JSON.stringify(body) }),
  setAppReleaseActive: (id, active) => apiFetch(`/admin/app-releases/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  notifyAppRelease: (id, audience) => apiFetch(`/admin/app-releases/${id}/notify`, { method: 'POST', body: JSON.stringify({ audience }) }),
  // Restoran + kuryer ilovasi (Google Play): yangi versiya e'loni, push, kim yangiladi
  getStaffReleases: () => apiFetch('/admin/staff-app/releases'),
  createStaffRelease: (body) => apiFetch('/admin/staff-app/releases', { method: 'POST', body: JSON.stringify(body) }),
  getStaffReleaseStatus: (id, role = 'all') => apiFetch(`/admin/staff-app/releases/${id}/status?role=${role}`),
  notifyStaffRelease: (id, body) => apiFetch(`/admin/staff-app/releases/${id}/notify`, { method: 'POST', body: JSON.stringify(body) }),
  updateAppConfig: (d) => apiFetch('/admin/app-config', { method: 'PATCH', body: JSON.stringify(d) }),
  getAppVersions: () => apiFetch('/admin/app-versions'),
  // Ilova ikonkasi (bayram / fasl): katalog, fasllar, rejim, "Yuborish"
  getAppIcons: () => apiFetch('/admin/app-icons'),
  updateAppIconConfig: (d) => apiFetch('/admin/app-icons/config', { method: 'PATCH', body: JSON.stringify(d) }),
  publishAppIcon: () => apiFetch('/admin/app-icons/publish', { method: 'POST', body: '{}' }),
  createAppIconSeason: (d) => apiFetch('/admin/app-icons/seasons', { method: 'POST', body: JSON.stringify(d) }),
  updateAppIconSeason: (id, d) => apiFetch(`/admin/app-icons/seasons/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  deleteAppIconSeason: (id) => apiFetch(`/admin/app-icons/seasons/${id}`, { method: 'DELETE' }),
  createAppIconTheme: (d) => apiFetch('/admin/app-icons/themes', { method: 'POST', body: JSON.stringify(d) }),
  updateAppIconTheme: (key, d) => apiFetch(`/admin/app-icons/themes/${key}`, { method: 'PATCH', body: JSON.stringify(d) }),
  // Asl 1024×1024 PNG: xom bayt (JSON limiti 100 KB), iOS/Android paketlarini keyin qayta yig'ish uchun
  putAppIconMaster: (key, bytes) => apiFetch(`/admin/app-icons/themes/${key}/master`, { method: 'PUT', body: bytes, headers: { 'Content-Type': 'image/png' } }),
  getAppIconMaster: (key) => downloadFile(`/admin/app-icons/themes/${key}/master`),
  saveAppVersion: (platform, d) => apiFetch(`/admin/app-versions/${platform}`, { method: 'PUT', body: JSON.stringify(d) }),
  verifyAppVersion: (platform, d) => apiFetch(`/admin/app-versions/${platform}/verify`, { method: 'POST', body: JSON.stringify(d || {}) }),
  // Jonli kuzatuv (server services/storeWatch.js): do'kon holati, qurilmalar, qayta ko'rsatish / eslatma push'i
  getAppVersionsLive: () => apiFetch('/admin/app-versions/live'),
  checkAppStore: (platform) => apiFetch(`/admin/app-versions/${platform}/check-store`, { method: 'POST' }),
  promptAppUpdate: (platform, d) => apiFetch(`/admin/app-versions/${platform}/prompt`, { method: 'POST', body: JSON.stringify(d || {}) }),
  getChannelStats: (from, to) => apiFetch(`/admin/stats/channels?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  // Taom takliflari push'i (mijoz ilovasi): sozlama + statistika, namuna, sinov
  getPromoPush: () => apiFetch('/admin/promo-push'),
  updatePromoPush: (d) => apiFetch('/admin/promo-push', { method: 'PATCH', body: JSON.stringify(d) }),
  previewPromoPush: (d) => apiFetch('/admin/promo-push/preview', { method: 'POST', body: JSON.stringify(d) }),
  testPromoPush: (d) => apiFetch('/admin/promo-push/test', { method: 'POST', body: JSON.stringify(d) }),

  // Reklama oynalari (mijoz ilovasi ochilganda navbat bilan)
  getPromoModals: () => apiFetch('/admin/promo-modals'),
  createPromoModal: (d) => apiFetch('/admin/promo-modals', { method: 'POST', body: JSON.stringify(d) }),
  updatePromoModal: (id, d) => apiFetch(`/admin/promo-modals/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  reshowPromoModal: (id) => apiFetch(`/admin/promo-modals/${id}/reshow`, { method: 'POST' }),
  reorderPromoModals: (ids) => apiFetch('/admin/promo-modals/reorder', { method: 'POST', body: JSON.stringify({ ids }) }),
  deletePromoModal: (id) => apiFetch(`/admin/promo-modals/${id}`, { method: 'DELETE' }),

  // Banner boshqaruvi
  getBanners: () => apiFetch('/admin/banners'),
  createBanner: (data) => apiFetch('/admin/banners', { method: 'POST', body: JSON.stringify(data) }),
  updateBanner: (id, data) => apiFetch(`/admin/banners/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteBanner: (id) => apiFetch(`/admin/banners/${id}`, { method: 'DELETE' }),

  // Telegram guruhlar
  getGroups: () => apiFetch('/admin/groups'),
  addGroup: (chatId) => apiFetch('/admin/groups/add', { method: 'POST', body: JSON.stringify({ chatId }) }),
  resendGroupPromo: (chatId) => apiFetch(`/admin/groups/${chatId}/resend`, { method: 'POST' }),
  runGroupCheck: () => apiFetch('/admin/groups/check', { method: 'POST' }),
  // Restoran guruhi/kanali: restoran biriktirish (null — ajratish), pinni yangilash, umumiy reklamani yoqish/o'chirish
  setGroupRestaurant: (chatId, restaurantId) => apiFetch(`/admin/groups/${chatId}/restaurant`, { method: 'PUT', body: JSON.stringify({ restaurantId }) }),
  repinGroupRestaurant: (chatId) => apiFetch(`/admin/groups/${chatId}/restaurant/repin`, { method: 'POST' }),
  setGroupAds: (chatId, adsEnabled) => apiFetch(`/admin/groups/${chatId}/ads`, { method: 'PATCH', body: JSON.stringify({ adsEnabled }) }),
  // Moslashuvchan reklama (rasm/matn/tugma)
  broadcastToGroup: (chatId, data) => apiFetch(`/admin/groups/${chatId}/broadcast`, { method: 'POST', body: JSON.stringify(data) }),
  broadcastToAll: (data) => apiFetch('/admin/groups/broadcast-all', { method: 'POST', body: JSON.stringify(data) }),
  // VIDEO bilan reklama: multipart (fayl serverga xotiraga tushadi, bazaga yozilmaydi)
  broadcastToGroupForm: (chatId, formData, opts) => uploadForm(`/admin/groups/${chatId}/broadcast`, formData, opts),
  broadcastToAllForm: (formData, opts) => uploadForm('/admin/groups/broadcast-all', formData, opts),
  /*
   * Video reklama — bo'laklab yuklash (nginx 1 MB chegarasi / beqaror internetga chidamli).
   * Avval video bo'laklarda serverga, keyin reklama kichik JSON so'rov bilan (uploadId).
   * Telegram'ga yuklash vaqt olishi mumkin — so'rov chegarasi 5 daqiqa (POST takrorlanmaydi).
   */
  uploadAdVideo: (file, opts) => uploadVideoChunked(file, opts),

  // Asosiy bot — /start bosgan mijozlarga reklama (server: controllers/botCampaign.js). Fonda yuboriladi.
  botCampaignAudience: () => apiFetch('/admin/bot-campaigns/audience'),
  botCampaigns: () => apiFetch('/admin/bot-campaigns'),
  botCampaign: (id) => apiFetch(`/admin/bot-campaigns/${id}`),
  testBotCampaign: (data) => apiFetch('/admin/bot-campaigns/test', { method: 'POST', body: JSON.stringify(data), timeoutMs: 5 * 60_000 }),
  createBotCampaign: (data) => apiFetch('/admin/bot-campaigns', { method: 'POST', body: JSON.stringify(data), timeoutMs: 2 * 60_000 }),
  cancelBotCampaign: (id) => apiFetch(`/admin/bot-campaigns/${id}/cancel`, { method: 'POST' }),
  recallBotCampaign: (id) => apiFetch(`/admin/bot-campaigns/${id}/recall`, { method: 'POST' }),
  deleteBotCampaign: (id) => apiFetch(`/admin/bot-campaigns/${id}`, { method: 'DELETE' }),
  broadcastVideoToGroup: (chatId, data) => apiFetch(`/admin/groups/${chatId}/broadcast`, { method: 'POST', body: JSON.stringify(data), timeoutMs: 5 * 60_000 }),
  broadcastVideoToAll: (data) => apiFetch('/admin/groups/broadcast-all', { method: 'POST', body: JSON.stringify(data), timeoutMs: 10 * 60_000 }),

  // Top joylar: "Barcha restoranlar"da 1/2/3-o'ringa PIN (muddat bilan) — Mijoz jalb qilish
  // Ertalabki ochilish tekshiruvi — barcha restoranlar bo'yicha jadval
  getMorningChecks: (date) => apiFetch(`/admin/morning-checks${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  getPins: (history) => apiFetch(`/admin/pins${history ? '?history=1' : ''}`),
  getPinRestaurants: (q) => apiFetch(`/admin/pins/restaurants${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createPin: (d) => apiFetch('/admin/pins', { method: 'POST', body: JSON.stringify(d) }),
  updatePin: (id, d) => apiFetch(`/admin/pins/${id}`, { method: 'PATCH', body: JSON.stringify(d) }),
  cancelPin: (id) => apiFetch(`/admin/pins/${id}`, { method: 'DELETE' }),

  // Muassasa ichi — menyu va bronlar (admin nazorati)
  getRestaurantDishes: (id) => apiFetch(`/admin/restaurants/${id}/dishes`),
  getRestaurantReservations: (id) => apiFetch(`/admin/restaurants/${id}/reservations`),

  // Qo'llab-quvvatlash chati
  getSupportChats: (resolved = false) => apiFetch(`/admin/support?resolved=${resolved}`),
  getSupportChat: (id) => apiFetch(`/admin/support/${id}`),
  replySupport: (id, text) => apiFetch(`/admin/support/${id}/reply`, { method: 'POST', body: JSON.stringify({ text }) }),
  resolveSupport: (id, resolved = true) => apiFetch(`/admin/support/${id}/resolve`, { method: 'PATCH', body: JSON.stringify({ resolved }) }),
  // Admin o'z javobini tahrirlash / o'chirish (mijoz ilovasi va bot xabari ham yangilanadi)
  editSupportMessage: (id, msgId, text) => apiFetch(`/admin/support/${id}/messages/${msgId}`, { method: 'PATCH', body: JSON.stringify({ text }) }),
  deleteSupportMessage: (id, msgId) => apiFetch(`/admin/support/${id}/messages/${msgId}`, { method: 'DELETE' }),

  // Buyurtmalar nazorati (kim → qaysi restoran → nima)
  getOrders: (params = '') => apiFetch(`/admin/orders${params}`),
  getLiveOrders: () => apiFetch('/admin/orders/live'),
};


/*
 * ═══ LOKMA TO'YXONALARI — ALOHIDA SERVER (lokma-toyxonalar-server) ═══
 * So'rovlar lakmago-server orqali proksilanadi: /api/admin/wedding/* →
 * to'yxona serveri /api/admin/* (admin kaliti brauzerga chiqmaydi).
 * LokmaGo ma'lumotlari bilan hech qachon aralashmaydi.
 */
const W = '/admin/wedding';
const wq = (params = {}) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return qs.toString() ? `?${qs}` : '';
};
const wjson = (method, body) => ({ method, body: JSON.stringify(body ?? {}) });

export const weddingApi = {
  stats: () => apiFetch(`${W}/stats`),
  // To'yxonalar
  venues: (params) => apiFetch(`${W}/venues${wq(params)}`),
  venue: (id) => apiFetch(`${W}/venues/${id}`),
  createVenue: (d) => apiFetch(`${W}/venues`, wjson('POST', d)),
  updateVenue: (id, d) => apiFetch(`${W}/venues/${id}`, wjson('PATCH', d)),
  blockVenue: (id, reason) => apiFetch(`${W}/venues/${id}/block`, wjson('POST', { reason })),
  unblockVenue: (id) => apiFetch(`${W}/venues/${id}/unblock`, wjson('POST')),
  // Oylik to'lovlar
  subscriptions: () => apiFetch(`${W}/subscriptions`),
  payments: (params) => apiFetch(`${W}/payments${wq(params)}`),
  addPayment: (d) => apiFetch(`${W}/payments`, wjson('POST', d)),
  deletePayment: (id) => apiFetch(`${W}/payments/${id}`, { method: 'DELETE' }),
  // Bronlar
  bookings: (params) => apiFetch(`${W}/bookings${wq(params)}`),
  confirmBooking: (id) => apiFetch(`${W}/bookings/${id}/confirm`, wjson('POST')),
  cancelBooking: (id, reason) => apiFetch(`${W}/bookings/${id}/cancel`, wjson('POST', { reason })),
  // Videochilar / Kortejlar
  vendors: (type) => apiFetch(`${W}/vendors${wq({ type })}`),
  createVendor: (d) => apiFetch(`${W}/vendors`, wjson('POST', d)),
  updateVendor: (id, d) => apiFetch(`${W}/vendors/${id}`, wjson('PATCH', d)),
  blockVendor: (id, reason) => apiFetch(`${W}/vendors/${id}/block`, wjson('POST', { reason })),
  unblockVendor: (id) => apiFetch(`${W}/vendors/${id}/unblock`, wjson('POST')),
  deleteVendor: (id) => apiFetch(`${W}/vendors/${id}`, { method: 'DELETE' }),
  // To'yxona egasi akkaunti (login/parol)
  venueAccount: (id) => apiFetch(`${W}/venues/${id}/account`),
  setVenueAccount: (id, d) => apiFetch(`${W}/venues/${id}/account`, wjson('PUT', d)),
};

/*
 * ═══ TO'YXONA EGASI (CRM) ═══ — role 'venue_owner'.
 * /api/owner/wedding/* → to'yxona serveri /api/owner/* (to'yxona ID tokendan).
 */
const O = '/owner/wedding';
export const ownerApi = {
  me: () => apiFetch(`${O}/me`),
  calendar: (month) => apiFetch(`${O}/calendar${wq({ month })}`),
  reservations: (params) => apiFetch(`${O}/reservations${wq(params)}`),
  reservation: (id) => apiFetch(`${O}/reservations/${id}`),
  booking: (id) => apiFetch(`${O}/bookings/${id}`),
  createReservation: (d) => apiFetch(`${O}/reservations`, wjson('POST', d)),
  updateReservation: (id, d) => apiFetch(`${O}/reservations/${id}`, wjson('PATCH', d)),
  deleteReservation: (id) => apiFetch(`${O}/reservations/${id}`, { method: 'DELETE' }),
  financeSummary: (month) => apiFetch(`${O}/finance/summary${wq({ month })}`),
  transactions: (params) => apiFetch(`${O}/transactions${wq(params)}`),
  addTransaction: (d) => apiFetch(`${O}/transactions`, wjson('POST', d)),
  deleteTransaction: (id) => apiFetch(`${O}/transactions/${id}`, { method: 'DELETE' }),
  employees: () => apiFetch(`${O}/employees`),
  addEmployee: (d) => apiFetch(`${O}/employees`, wjson('POST', d)),
  updateEmployee: (id, d) => apiFetch(`${O}/employees/${id}`, wjson('PATCH', d)),

  // ── Mijoz bronlari: so'rovlar qutisi (kelishildi / rad etish / avans / tasdiqlash) ──
  inboxSummary: () => apiFetch(`${O}/inbox/summary`),
  inbox: (state) => apiFetch(`${O}/inbox${wq({ state })}`),
  inboxBooking: (id) => apiFetch(`${O}/inbox/${id}`),
  inboxSeen: (id) => apiFetch(`${O}/inbox/${id}/seen`, wjson('POST', {})),
  inboxAgree: (id, d) => apiFetch(`${O}/inbox/${id}/agree`, wjson('POST', d)),
  inboxReject: (id, d) => apiFetch(`${O}/inbox/${id}/reject`, wjson('POST', d)),
  inboxAdvance: (id, d) => apiFetch(`${O}/inbox/${id}/advance`, wjson('POST', d)),
  inboxConfirm: (id, d) => apiFetch(`${O}/inbox/${id}/confirm`, wjson('POST', d)),
  inboxCancel: (id, d) => apiFetch(`${O}/inbox/${id}/cancel`, wjson('POST', d)),
  notifications: () => apiFetch(`${O}/notifications`),
  readNotifications: (ids) => apiFetch(`${O}/notifications/read`, wjson('POST', ids ? { ids } : {})),
};
