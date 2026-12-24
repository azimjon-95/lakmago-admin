/* Taksi yetkazish sahifasi — node --test tests/taxiDeliveryPage.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('sahifa: marshrut, menyu, API ulangan; faqat bosh admin', () => {
  assert.ok(/path="\/taxi-delivery" element=\{<AdminOnly><TaxiDeliveryPage \/><\/AdminOnly>\}/.test(rd('App.jsx')));
  assert.ok(/to: "\/taxi-delivery".*adminOnly: true/.test(rd('components/Sidebar.jsx')));
  const api = rd('api/index.js');
  for (const m of ["getTaxiRules: () => apiFetch('/admin/taxi-delivery')", 'method: \'POST\'', "deleteTaxiRule"]) assert.ok(api.includes(m), m);
});

test('endOfPeriod (ko‘rsatish) serverdagi bilan bir xil natija beradi', () => {
  const src = rd('pages/admin/TaxiDeliveryPage.jsx');
  const m = /function endOfPeriod[\s\S]*?\n}\n/.exec(src)[0];
  const endOfPeriod = new Function(`${m}; return endOfPeriod;`)();
  assert.equal(endOfPeriod('2026-12-24', 3), '2027-03-23');
  assert.equal(endOfPeriod('2026-12-24', 1), '2027-01-23');
  assert.equal(endOfPeriod('2026-01-31', 1), '2026-02-27');
  assert.equal(endOfPeriod('', 3), '');
});

test('forma: vaqt, davr, tarif va tekshiruvlar mavjud', () => {
  const src = rd('pages/admin/TaxiDeliveryPage.jsx');
  for (const s of ['type="time"', 'type="date"', 'months', 'basePrice', 'perKm', 'freeKm', 'minFee', 'maxFee', 'Yonish va o‘chish vaqti bir xil bo‘lmasin', 'ertasi kuni', 'yetkazish o‘chiq']) assert.ok(src.includes(s), s);
});

test('restoran paneli: taksi buyurtmasi «Taksi chaqiring» belgisi bilan', () => {
  const s = rd('components/restaurant/LokmaCourierBar.jsx');
  assert.ok(/if \(o\.viaTaxi\) \{[\s\S]*taxi-delivery-notice[\s\S]*Taksi chaqiring/.test(s));
  assert.ok(s.indexOf('o.viaTaxi') < s.indexOf('o.selfDelivery'), 'taksi tekshiruvi selfDelivery’dan oldin');
});

test('yozuvni ko‘rsatish/yashirish tanlovi formada bor va serverga yuboriladi', () => {
  const src = readFileSync(new URL('../src/pages/admin/TaxiDeliveryPage.jsx', import.meta.url), 'utf8');
  assert.ok(/taxi-notice-toggle/.test(src));
  assert.ok(/showNotice: !!d\.showNotice/.test(src));
  assert.ok(/showNotice: r\.showNotice !== false/.test(src));   // eski qoida (maydon yo'q) — ko'rsatiladi
});

test('mobil dizayn: pastki varaq, 16px maydonlar, tez tanlash, qo‘shimcha chegaralar', () => {
  const src = readFileSync(new URL('../src/pages/admin/TaxiDeliveryPage.jsx', import.meta.url), 'utf8');
  for (const s of ['rounded-t-3xl', 'text-base', 'min-w-0 max-w-full', 'TIME_PRESETS', 'MONTH_PRESETS', 'Qo‘shimcha chegaralar', 'safe-area-inset-bottom', 'role="switch"']) assert.ok(src.includes(s), s);
});
