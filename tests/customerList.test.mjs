import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCustomers, filterCustomers, customerStats, fromUser } from '../src/lib/customerList.js';

const now = Date.parse('2026-12-29T00:00:00Z');
const latest = [
  fromUser({ _id: '1', firstName: 'Yangi', createdAt: '2026-12-28T00:00:00Z' }),
  fromUser({ _id: '2', firstName: 'Kam', bonusBalance: 100, phone: '+998', createdAt: '2026-11-01T00:00:00Z' }),
];
const wallets = [{ id: '3', name: 'Eski boy', phone: '', username: '', balance: 900 }, { id: '2', name: 'Kam', phone: '+998', username: '', balance: 100 }];

test('keshbegi ko‘p tepada, oxirgi 100 da yo‘q mijoz ham chiqadi, takror yo‘q', () => {
  assert.deepEqual(mergeCustomers(wallets, latest).map((u) => u.id), ['3', '2', '1']);
});
test('filtrlar', () => {
  const all = mergeCustomers(wallets, latest);
  assert.deepEqual(filterCustomers(all, 'bonus', now).map((u) => u.id), ['3', '2']);
  assert.deepEqual(filterCustomers(all, 'new', now).map((u) => u.id), ['1']);
  assert.deepEqual(filterCustomers(all, 'phone', now).map((u) => u.id), ['2']);
});
test('ko‘rsatkichlar; to‘liq bo‘lmasa «+»', () => {
  const s = customerStats({ wallets, latest, total: 500, walletTotal: 2 }, now);
  assert.deepEqual([s.all, s.bonus, s.new, s.phone, s.bonusTotal, s.bonusPartial], ['500', '2', '1', '1+', 1000, false]);
});
