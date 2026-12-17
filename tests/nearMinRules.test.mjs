/* Yaqin manzil minimalkasi sahifasi — faqat bosh admin, to'g'ri API. node --test tests/nearMinRules.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('marshrut va menyu faqat bosh admin uchun', () => {
  assert.match(src('src/App.jsx'), /path="\/near-min-rules" element=\{<AdminOnly><NearMinRulesPage \/><\/AdminOnly>\}/);
  assert.match(src('src/components/Sidebar.jsx'), /to: "\/near-min-rules".*adminOnly: true/);
});

test('API: CRUD /admin/near-min-rules', () => {
  const a = src('src/api/index.js');
  for (const m of ["getNearMinRules: () => apiFetch('/admin/near-min-rules')", "createNearMinRule:", "updateNearMinRule:", "deleteNearMinRule:"]) assert.ok(a.includes(m), m);
});

test('forma tekshiruvi: radius 0.1–20, summa, kamida 1 restoran; ta’sir qilmaydigan va nuqtasiz restoran belgilanadi', () => {
  const p = src('src/pages/admin/NearMinRulesPage.jsx');
  assert.match(p, /radiusKm < 0\.1 \|\| radiusKm > 20/);
  assert.match(p, /Kamida bitta restoranni tanlang/);
  assert.match(p, /const noEffect = r\.minOrderAmount <= formMin;/);
  assert.match(p, /nuqta yo‘q/);
});
