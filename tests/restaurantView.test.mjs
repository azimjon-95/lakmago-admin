// Muassasalar ro'yxati mantig'i. npm run test:restaurants
import test from 'node:test';
import assert from 'node:assert/strict';
import { bucketOf, countOrders, countStats, filterAndSort, loadPrefs, openState } from '../src/lib/restaurantView.js';

// 2027-01-01 juma, 07:47 Toshkent
const at = new Date('2027-01-01T02:47:00Z');
const base = { isActive: true, openTime: '09:00', closeTime: '23:00' };

test('holat: ish vaqtidan oldin / ichida / admin yopgan / dam olish / yarim tundan oshgan', () => {
  assert.equal(openState(base, at), 'hours');
  assert.equal(openState({ ...base, openTime: '07:00' }, at), 'open');
  assert.equal(openState({ ...base, openTime: '07:00', manualClosed: true }, at), 'manual');
  assert.equal(openState({ ...base, workingDays: ['mon'] }, at), 'dayoff');
  assert.equal(openState({ ...base, openTime: '10:00', closeTime: '09:00', workingDays: ['thu'] }, at), 'open');
  assert.equal(openState({ ...base, openTime: '', closeTime: '' }, at), 'open');
});

test('statistika: jami = faol + yopiq + muammo', () => {
  const list = [base, { ...base, manualClosed: true }, { ...base, isBlocked: true, manualClosed: true }, { ...base, isActive: false }];
  assert.deepEqual(countStats(list), { all: 4, active: 1, closed: 1, problem: 2 });
  assert.equal(bucketOf(list[2]), 'problem');
});

const rows = [
  { _id: 'a', name: 'G‘IJDIVON', ownerLogin: 'gijdvon', address: 'Navoiy ko‘chasi', district: 'pop', createdAt: '2026-01-01', isActive: true },
  { _id: 'b', name: 'Benazir', ownerLogin: 'benazir', district: 'chust', createdAt: '2026-02-01', isActive: true, manualClosed: true },
  { _id: 'c', name: 'Anor market', kind: 'shop', createdAt: '2026-03-01', isActive: true },
];
const ids = (o) => filterAndSort(rows, o).map((r) => r._id).join('');

test('qidiruv (nom, login, manzil, apostrof farqsiz), filtr, saralash', () => {
  assert.equal(ids({}), 'cba');
  assert.equal(ids({ q: "g'ij" }), 'a');
  assert.equal(ids({ q: 'navoiy' }), 'a');
  assert.equal(ids({ q: 'BENAZ' }), 'b');
  assert.equal(ids({ district: 'pop' }), 'ca');
  assert.equal(ids({ type: 'market' }), 'c');
  assert.equal(ids({ type: 'food' }), 'ba');
  assert.equal(ids({ status: 'closed' }), 'b');
  assert.equal(ids({ sort: 'name' }), 'cba');
  assert.equal(filterAndSort(rows, { sort: 'orders' }, { a: 3 })[0]._id, 'a');
});

test('buyurtma soni: to‘lanmagani hisoblanmaydi', () => {
  assert.deepEqual(countOrders([{ restaurantId: 'a', status: 'accepted' }, { restaurantId: 'a', status: 'awaiting_payment' }, { restaurantId: { _id: 'b' }, status: 'pending' }]), { a: 1, b: 1 });
});

test('tanlovlar tiklanadi; buzuq xotira — standart; URL ustun', () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  store.lk_admin_restaurants_v1 = JSON.stringify({ q: 'x', view: 'list', district: 'chust', junk: 1 });
  assert.deepEqual(loadPrefs(new URLSearchParams()), { q: 'x', district: 'chust', status: 'all', type: 'all', sort: 'new', view: 'list' });
  assert.equal(loadPrefs(new URLSearchParams('district=pop&tab=market')).type, 'market');
  store.lk_admin_restaurants_v1 = '{bad';
  assert.equal(loadPrefs().view, 'grid');
});
