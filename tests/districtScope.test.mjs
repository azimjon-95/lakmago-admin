import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('sovg\'a-bonus: hudud tanlash formada, saqlashda va kartada', () => {
  const s = read('src/pages/admin/gift/GiftBonusPage.jsx');
  assert.match(s, /<DistrictScopePicker[\s\S]*testId="gift-districts"/);
  assert.match(s, /channels: \[\], districtIds: \[\],/, 'yangi qoida — hamma hudud');
  assert.match(s, /districtIds: r\.districtIds \|\| \[\]/, 'saqlash (pick)');
  assert.match(s, /districtIds: s\.districtIds \|\| \[\]/, 'tur almashtirilganda saqlanadi');
  assert.match(s, /gift-card-districts/);
  assert.match(s, /const who = whoText\(r\);/); assert.match(s, /hududidagi barcha restoranlarda/);
});

test('reklama oynasi: hudud tanlash formada, saqlashda va kartada', () => {
  const s = read('src/pages/admin/promo/PromoModalsPage.jsx');
  assert.match(s, /<DistrictScopePicker[\s\S]*testId="promo-districts"/);
  assert.match(s, /audience: 'all', districtIds: \[\]/);
  assert.match(s, /districtIds: p\.districtIds \|\| \[\]/);
  assert.match(s, /promo-card-districts/);
});

test('tanlagich flag o\'chiq bo\'lsa ham chiziladi (bonus hududini cheklash yo\'qolmasin)', () => {
  const s = read('src/components/DistrictScopePicker.jsx');
  assert.ok(!/return null/.test(s));
  assert.match(s, /Hamma hudud/);
});
