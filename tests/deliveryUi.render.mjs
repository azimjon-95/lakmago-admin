/*
 * Yetkazish rejimi va LokmaGo kuryerlari interfeysi: Vite SSR orqali turli holatlarda chizib ko'rish (brauzer kerak emas).
 * npm run test:delivery-ui
 */
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let failed = 0;
const check = (name, cond) => { console.log((cond ? '  ✓ ' : '  ✗ FAIL: ') + name); if (!cond) failed += 1; };
try {
  const { LokmaCourierBar } = await server.ssrLoadModule('/src/components/restaurant/LokmaCourierBar.jsx');
  const { RestaurantDeliverySection } = await server.ssrLoadModule('/src/pages/admin/RestaurantDeliverySection.jsx');
  const { DistrictPicker } = await server.ssrLoadModule('/src/components/delivery/DistrictPicker.jsx');
  const { CourierAccountsPage: CouriersPage } = await server.ssrLoadModule('/src/pages/admin/CourierAccountsPage.jsx');
  const { CourierLiveMap } = await server.ssrLoadModule('/src/components/delivery/CourierLiveMap.jsx');
  const { useAuth } = await server.ssrLoadModule('/src/store/auth.js');
  /*
   * Zustand SSR'da (getServerSnapshot) BOSHLANG'ICH holatni o'qiydi — setState ko'rinmaydi. Testda rolni ikkalasiga yozamiz:
   * boshlang'ich holat obyektining o'zini yangilaymiz (ichki api shu obyektga havola qiladi).
   */
  const setRole = (role) => { useAuth.setState({ user: { role } }); Object.assign(useAuth.getInitialState(), { user: { role } }); };
  const h = React.createElement;
  const r = (C, p) => renderToString(h(StaticRouter, { location: '/' }, h(C, p)));
  const base = { _id: 'o1', fulfillment: 'delivery', status: 'ready', finance: {} };

  // ── Buyurtma kartasi: kim yetkazadi ──
  check('o‘z kuryeri (own) — blok chiqmaydi', r(LokmaCourierBar, { order: { ...base, courierParty: 'restaurant' }, courierMode: 'own' }) === '');
  check('olib ketish — blok chiqmaydi', r(LokmaCourierBar, { order: { ...base, fulfillment: 'pickup', courierParty: 'lokma' }, courierMode: 'lokma' }) === '');
  const fs0 = await import('node:fs');
  let html = r(LokmaCourierBar, { order: { ...base, courierParty: 'lokma', lokmaCourier: { assigned: false } }, courierMode: 'lokma' });
  check('lokma, qutida — "kuryer qidirilmoqda", tanlov YO‘Q', html.includes('qidirilmoqda') && !html.includes('O‘zim yetkazaman'));
  html = r(LokmaCourierBar, { order: { ...base, courierParty: 'lokma', lokmaCourier: { assigned: true, name: 'Vali', phone: '+998901234567' } }, courierMode: 'both' });
  check('kuryer oldi — ismi va telefoni; both bo‘lsa ham tanlov YO‘Q (o‘zgartirib bo‘lmaydi)', html.includes('Vali') && html.includes('tel:+998901234567') && !html.includes('O‘zim yetkazaman'));
  html = r(LokmaCourierBar, { order: { ...base, status: 'delivering', courierParty: 'lokma', lokmaCourier: { assigned: true, name: 'Vali' } }, courierMode: 'lokma' });
  check('yo‘lda', html.includes('yo‘lda'));
  html = r(LokmaCourierBar, { order: { ...base, status: 'accepted', courierParty: null }, courierMode: 'both' });
  check('both, tanlanmagan — ikki tugma va eslatma', html.includes('O‘zim yetkazaman') && html.includes('LokmaGo kuryeri') && html.includes('Tanlang'));
  html = r(LokmaCourierBar, { order: { ...base, courierParty: 'lokma', lokmaCourier: { assigned: false }, finance: { freeDeliveryByLokma: true } }, courierMode: 'lokma' });
  check('tekin yetkazish yozuvi', html.includes('tekin'));
  // Naqd, LokmaGo kuryeri (2026-12-18): kuryer taomni olganda restoranga taom pulini naqd beradi
  html = r(LokmaCourierBar, { order: { ...base, courierParty: 'lokma', paymentMethod: 'cash', lokmaCourier: { assigned: true, name: 'Vali', cashFromCourierSom: 100000 } }, courierMode: 'lokma' });
  check('naqd: «kuryer taomni olganda sizga beradi: 100 000» + qarz izohi', html.includes('taomni olganda sizga beradi') && html.includes('100 000') && html.includes('qarz'));
  html = r(LokmaCourierBar, { order: { ...base, status: 'delivering', courierParty: 'lokma', paymentMethod: 'cash', lokmaCourier: { assigned: true, cashFromCourierSom: 100000 } }, courierMode: 'lokma' });
  check('naqd, yo‘lda: «kuryer sizga berdi»', html.includes('Kuryer sizga berdi'));
  html = r(LokmaCourierBar, { order: { ...base, courierParty: 'lokma', paymentMethod: 'click', lokmaCourier: { assigned: true, cashFromCourierSom: null } }, courierMode: 'lokma' });
  check('karta: naqd yozuvi YO‘Q', !html.includes('cash-from-courier') && html.includes('taom ulushi tushadi'));
  check('yakunlangan — blok chiqmaydi', r(LokmaCourierBar, { order: { ...base, status: 'delivered', courierParty: 'lokma' }, courierMode: 'lokma' }) === '');

  // ── Restoran sozlamalari: bosh admin vs xodim ──
  const rest = { _id: 'r1', district: 'chust', courierMode: 'lokma', lokmaFreeDelivery: true, lokmaCourierPercent: 12 };
  setRole('admin');
  html = r(RestaurantDeliverySection, { restaurant: rest });
  check('admin: tuman, 3 rejim, tekin va foiz maydoni', html.includes('Chust tumani') && html.includes('Ikkalasi') && html.includes('Tekin yetkazish') && html.includes('value="12"'));
  check('admin: rejim tugmalari yoqilgan', !/aria-pressed="true"[^>]*disabled|disabled=""[^>]*aria-pressed/.test(html));
  setRole('staff');
  html = r(RestaurantDeliverySection, { restaurant: rest });
  check('xodim: "faqat bosh admin" yozuvi, rejim tugmalari o‘chirilgan', html.includes('faqat bosh admin') && (html.match(/disabled=""/g) || []).length >= 3);
  setRole('admin');
  html = r(RestaurantDeliverySection, { restaurant: { ...rest, courierMode: 'own' } });
  check('own rejimida tekin/foiz bloki ko‘rinmaydi', !html.includes('Tekin yetkazish'));
  check('restoran sozlamasida kuryer biriktirish YO‘Q, faqat kuryerlar bo‘limiga havola', !html.includes('bound-couriers') && !html.includes('Kuryerlarni saqlash') && html.includes('href="/courier-accounts"'));

  // ── Kuryer formasi: zakaz qayerdan keladi ──
  const { CoveragePicker, coverageSummary } = await server.ssrLoadModule('/src/components/delivery/CoveragePicker.jsx');
  const list = [
    { id: 'a', name: 'Osh markazi', district: 'pop', courierMode: 'own', couriers: ['c2'] },
    { id: 'b', name: 'Somsa', district: 'chust', courierMode: 'lokma', couriers: [] },
    { id: 'c', name: 'Lavash', district: 'chust', courierMode: 'own', couriers: [] },
  ];
  const sum = coverageSummary(list, ['pop'], ['b']);
  check('hisob: tuman + alohida restoran = 2 ta, 1 tasi o‘tadi', sum.total === 2 && sum.switching === 1);
  const pick = (p) => r(CoveragePicker, { restaurants: list, coverDistricts: ['pop'], restaurantIds: ['b'], onDistricts() {}, onRestaurants() {}, couriers: [{ id: 'c2', name: 'Vali' }], selfId: 'c1', ...p });
  html = pick({});
  check('picker: tuman orqali belgisi, boshqa kuryer ismi, o‘tish ogohlantirishi', html.includes('tuman orqali') && html.includes('Vali') && html.includes('LokmaGo kuryeriga o‘tadi') && html.includes('coverage-summary'));
  html = pick({ coverDistricts: [], restaurantIds: [] });
  check('picker: hech narsa — «zakaz kelmaydi»', html.includes('zakaz kelmaydi'));
  html = pick({ disabled: true });
  check('picker xodim uchun: faqat o‘qish', html.includes('faqat bosh admin') && !/type="checkbox"(?![^>]*disabled)/.test(html));
  check('picker yuklanmoqda holati', pick({ restaurants: null }).includes('yuklanmoqda'));

  // ── Tuman tanlagich ──
  html = r(DistrictPicker, { multiple: true, value: ['pop', 'chust'], onChange() {} });
  check('14 ta tuman, 2 ta tanlangan, "Hammasi" tugmasi', (html.match(/<button/g) || []).length === 16 && (html.match(/aria-pressed="true"/g) || []).length === 2 && html.includes('Hammasi'));

  // ── Kuryerlar sahifasi ──
  html = r(CouriersPage, {});
  check('kuryerlar sahifasi: admin uchun 5 bo‘lim (Jonli, Quti, Nazorat, Sozlamalar)', ['Kuryerlar', 'Jonli', 'Quti', 'Nazorat', 'Sozlamalar'].every((t) => html.includes(t)));
  check('jonli xarita komponenti chiziladi (yuklanmoqda holati)', r(CourierLiveMap, { couriers: [], selectedId: null }).includes('courier-live-map'));
  setRole('staff');
  check('xodim uchun "Sozlamalar" bo‘limi yo‘q, Jonli va Nazorat bor', !r(CouriersPage, {}).includes('Sozlamalar') && r(CouriersPage, {}).includes('Jonli') && r(CouriersPage, {}).includes('Nazorat'));
  // ── «Mijoz manzildan uzoqda» ogohlantirishi (restoran buyurtma kartasi) ──
  const { DeviceFarNote } = await server.ssrLoadModule('/src/components/restaurant/DeviceFarNote.jsx');
  const { fmtMeters } = await server.ssrLoadModule('/src/lib/distance.js');
  const o0 = { status: 'accepted', fulfillment: 'delivery', phone: '+998901234567', deviceCheck: { status: 'far', distanceM: 8200, confirmedFar: false } };
  html = r(DeviceFarNote, { order: o0 });
  check('uzoq (tasdiqlanmagan): qizil ogohlantirish, masofa, qo‘ng‘iroq tugmasi', html.includes('data-testid="device-far"') && html.includes('8,2 km') && html.includes('tel:+998901234567') && html.includes('Pishirishdan oldin'));
  html = r(DeviceFarNote, { order: { ...o0, deviceCheck: { status: 'far', distanceM: 8200, confirmedFar: true } } });
  check('mijoz o‘zi tasdiqlagan: xotirjam eslatma (qo‘ng‘iroq talab qilinmaydi)', html.includes('data-testid="device-far-confirmed"') && !html.includes('tel:') && html.includes('o‘zi tasdiqlagan'));
  check('olib ketish / yakunlangan / boshqa holat: ko‘rinmaydi', [{ ...o0, fulfillment: 'pickup' }, { ...o0, status: 'delivered' }, { ...o0, deviceCheck: { status: 'near', distanceM: 300 } }, { ...o0, deviceCheck: { status: 'unknown' } }, { ...o0, deviceCheck: undefined }].every((x) => r(DeviceFarNote, { order: x }) === ''));
  check('masofa formati', fmtMeters(8200) === '8,2 km' && fmtMeters(640) === '640 m' && fmtMeters(NaN) === '');
  const mon = fs0.readFileSync('src/pages/admin/OrdersMonitorPage.jsx', 'utf8');
  check('admin monitor: uzoq mijoz belgisi bor', mon.includes('monitor-device-far') && mon.includes("first.deviceCheck?.status === 'far'"));

  // ── Eski «Kuryerlar» (Telegram reyestri) butunlay o'chirilgan: ikkita menyu elementi yo'q ──
  const fs = await import('node:fs');
  check('eski CouriersPage.jsx fayli yo‘q', !fs.existsSync('src/pages/admin/CouriersPage.jsx'));
  const side = fs.readFileSync('src/components/Sidebar.jsx', 'utf8');
  check('menyuda faqat bitta kuryer bandi («LokmaGo kuryerlari»)', (side.match(/to: "\/courier[-\w]*"/g) || []).length === 1 && side.includes('LokmaGo kuryerlari') && !side.includes('label: "Kuryerlar"'));
  const api = fs.readFileSync('src/api/index.js', 'utf8');
  check('eski reyestr API chaqiruvlari yo‘q', !/getCouriers|createCourier\b|updateCourier\b|deleteCourier/.test(api) && !api.includes("'/admin/couriers'"));
  // ── Kuryer smenada yo'q → restoran o'zi, o'z narxida (2026-12-18) ──
  const { CourierNowBanner } = await server.ssrLoadModule('/src/pages/restaurant/OrdersPage.jsx');
  html = r(CourierNowBanner, { cfg: { courierMode: 'lokma', courierNow: { available: false, couriers: [] } } });
  check('panel: kuryer yo‘q — «o‘zingiz, o‘z narxingizda» banneri', html.includes('smenada yo‘q') && html.includes('o‘z yetkazish narxingizda') && html.includes('data-available="false"'));
  html = r(CourierNowBanner, { cfg: { courierMode: 'lokma', courierNow: { available: true, couriers: ['Azimjon'] } } });
  check('panel: kuryer smenada — ismi bilan', html.includes('Azimjon') && html.includes('data-available="true"'));
  check('own rejim (courierNow yo‘q) — banner chiqmaydi', r(CourierNowBanner, { cfg: { courierMode: 'own' } }) === '');
  html = r(LokmaCourierBar, { order: { ...base, status: 'accepted', courierParty: 'restaurant', selfDelivery: true, selfDeliveryReason: 'no_courier' }, courierMode: 'both' });
  check('buyurtma kartasi: kuryer yo‘q edi — o‘zingiz, tanlov tugmalari YO‘Q', html.includes('smenada yo‘q edi') && !html.includes('LokmaGo kuryeri</'));
  html = r(LokmaCourierBar, { order: { ...base, status: 'accepted', courierParty: 'restaurant', selfDelivery: true, selfDeliveryReason: 'threshold' }, courierMode: 'lokma' });
  check('buyurtma kartasi: chegara sababi avvalgidek', html.includes('bepul yetkazish chegarasidan oshdi'));
  // ── LokmaGo kuryeri oqimi (2026-12-18): server bosqich matni, faqat taom puli ──
  const { OrderCard } = await server.ssrLoadModule('/src/pages/restaurant/OrdersPage.jsx');
  const lk = (x = {}) => ({ ...base, _id: 'o9', createdAt: new Date().toISOString(), courierParty: 'lokma', paymentMethod: 'cash', total: 307500, deliveryFee: 0, subtotal: 307500, items: [], customer: { name: 'Mijoz' }, lokmaCourier: { assigned: true, name: 'Azimjon' }, ...x });
  html = r(LokmaCourierBar, { order: lk({ status: 'accepted', lokmaCourier: { assigned: false }, lokmaFlow: { stage: 'notified', title: 'LokmaGo kuryeriga buyurtma haqida xabar berildi', detail: 'Tez orada kuryer yetib keladi', foodMoneySom: 307500, cashSom: 307500 } }), courierMode: 'lokma' });
  check('qabul: «kuryerga xabar berildi», naqd taom puli, yetkazish puli YO‘Q', html.includes('xabar berildi') && html.includes('Kuryerdan olasiz') && html.includes('307 500') && !html.includes('Yetkazish puli kuryerga'));
  html = r(LokmaCourierBar, { order: lk({ status: 'delivering', lokmaFlow: { stage: 'handed', title: 'Kuryerga topshirildi', detail: 'Kuryerdan 307 500 so‘m naqd olindi', cashSom: 307500, cashReceived: true, foodMoneySom: 307500 } }), courierMode: 'lokma' });
  check('kuryer oldi: «Kuryerga topshirildi», «Kuryerdan olindi»', html.includes('Kuryerga topshirildi') && html.includes('Kuryerdan olindi'));
  html = r(LokmaCourierBar, { order: lk({ status: 'ready', paymentMethod: 'click', lokmaFlow: { stage: 'waiting', title: 'Kuryer kutilmoqda · ~5 daqiqada yetib keladi', foodMoneySom: 307500, cashSom: null } }), courierMode: 'lokma' });
  check('karta: «Taom puli: … hisobingizga»', html.includes('Taom puli: 307 500') && html.includes('hisobingizga'));
  html = r(OrderCard, { order: lk({ status: 'ready', lokmaFlow: { stage: 'waiting', title: 'Kuryer kutilmoqda', etaMin: 5, foodMoneySom: 307500, cashSom: 307500 } }), onAdvance() {}, onCancel() {}, onDispatch() {}, courierMode: 'lokma' });
  check('tayyor: o‘chirilgan «Kuryer kutilmoqda · ~5 daq» tugmasi', /data-testid="courier-wait"[^>]*disabled|disabled=""[^>]*data-testid="courier-wait"/.test(html) && html.includes('~<!-- -->5<!-- --> daq') && !html.includes('Kuryerga yuborish'));
  html = r(OrderCard, { order: lk({ status: 'delivering', lokmaFlow: { stage: 'handed', title: 'Kuryerga topshirildi', cashSom: 307500, cashReceived: true, foodMoneySom: 307500 } }), onAdvance() {}, onCancel() {}, onDispatch() {}, courierMode: 'lokma' });
  check('yo‘lda: «Kuryerga topshirildi», «Azimjon mijozga yetkazmoqda», naqd — «kuryerdan olindi»', html.includes('Kuryerga topshirildi') && html.includes('mijozga yetkazmoqda') && html.includes('kuryerdan olindi') && !html.includes('Kuryer yo‘lda'));
  check('karta sarlavhasida faqat taom puli (307 500), yetkazish qatori yo‘q', html.includes('307 500') && !html.includes('>Yetkazish<'));

  // ── Kuryerlar bo'limi: qarz/balans/kassa yo'q, faqat yetkazishlar va yetkazish pullari ──
  const cap = fs.readFileSync('src/pages/admin/CourierAccountsPage.jsx', 'utf8');
  check('kuryer kartasida qarz/qo‘lidagi naqd/balans yo‘q (pul hisobi faqat «Kassa» oynasida)', !/LokmaGo qarzi|Qo‘lidagi naqd|qo‘lida naqd|balanceSom/.test(cap));
  check('kuryer kartasida «Kassa» tugmasi bor (yetkazish puli va kuryer haqi alohida)', cap.includes('>Kassa<'));
  const srcPage = fs0.readFileSync('src/pages/admin/CourierAccountsPage.jsx', 'utf8');
  check('Kassa oynasi ikki ALOHIDA hisob ko‘rsatadi: topshirishi kerak va to‘lanishi kerak', srcPage.includes('cashOnHandSom') && srcPage.includes('earningDueSom') && srcPage.includes('LokmaGo’ga topshirishi kerak') && srcPage.includes('to‘lanishi kerak'));
  check('kuryerlar bo‘limida naqd — kuryerda, karta — LokmaGo’da', cap.includes('Naqd — kuryerda') && cap.includes('Karta — LokmaGo’da') && cap.includes('getCourierDeliveryStats'));
  check('eski /couriers manzili yangi sahifaga yo‘naltiriladi', /path="\/couriers" element=\{<Navigate to="\/courier-accounts"/.test(fs.readFileSync('src/App.jsx', 'utf8')));
} finally {
  await server.close();
}
if (failed) { console.log(`\n${failed} ta xato`); process.exit(1); }
console.log('\nHammasi o‘tdi');
