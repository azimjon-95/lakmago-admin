// Admin telefon menyusi mantig'i. npm run test:admin-menu
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORY_DEFS, loadMenuPrefs, menuCategories, moveRoute, quickItems, searchMenu, unreadTotal } from '../src/lib/adminMenu.js';

// Sidebar'dagi haqiqiy admin menyusi — yangi band qo'shilib, bo'limga kiritilmasa test aytadi
const src = readFileSync(new URL('../src/components/Sidebar.jsx', import.meta.url), 'utf8');
const block = src.slice(src.indexOf('const adminNav = ['), src.indexOf('export function groupNav'));
const items = [...block.matchAll(/to: "([^"]+)".*?label: "([^"]+)"/g)].map((m) => ({ to: m[1], label: m[2] }));

test('har bir admin bandi aynan bitta bo‘limda', () => {
  assert.ok(items.length >= 30, String(items.length));
  const cats = menuCategories(items);
  assert.deepEqual(cats.flatMap((c) => c.items.map((i) => i.to)).sort(), items.map((i) => i.to).sort());
  assert.ok(!cats.some((c) => c.id === 'other'), 'bo‘limsiz band bor');
  const routes = CATEGORY_DEFS.flatMap((c) => c.routes);
  assert.equal(new Set(routes).size, routes.length);
});

test('ruxsati yo‘q bandlar va bo‘sh bo‘limlar ko‘rinmaydi; noma’lum band «Boshqa»da', () => {
  const cats = menuCategories([{ to: '/orders', label: 'Buyurtmalar' }, { to: '/yangi', label: 'Yangi' }]);
  assert.deepEqual(cats.map((c) => c.id), ['main', 'other']);
});

test('qidiruv: nom, bo‘lim nomi, kalit so‘z; apostrof farqsiz', () => {
  const cats = menuCategories(items);
  const find = (q) => searchMenu(cats, q).map((r) => r.item.to);
  assert.deepEqual(find('sovga'), ['/gift-bonuses']);
  assert.ok(find('keshbek').includes('/users'));
  assert.ok(find('moliya').includes('/revenue'));
  assert.deepEqual(find('zzzz'), []);
  assert.equal(find('ilova versiyalari').filter((t) => t.includes('app-versions')).length, 2);
});

test('tez kirish tartibi va ruxsat', () => {
  assert.deepEqual(moveRoute(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b']);
  assert.deepEqual(moveRoute(['a', 'b'], 'a', -1), ['a', 'b']);
  assert.deepEqual(quickItems(['/x', '/orders'], items).map((i) => i.to), ['/orders']);
});

test('saqlash foydalanuvchi bo‘yicha; buzuq xotira — standart', () => {
  const store = { 'lk_admin_menu_v1:u1': JSON.stringify({ quick: { lokma: ['/users'] }, view: 'list', domain: 'wedding' }), 'lk_admin_menu_v1:u2': '{bad' };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  assert.deepEqual(loadMenuPrefs('u1').quick.lokma, ['/users']);
  assert.equal(loadMenuPrefs('u1').domain, 'wedding');
  assert.equal(loadMenuPrefs('u2').view, 'grid');
  assert.equal(loadMenuPrefs('u3').quick.lokma.length, 4);
});

test('unreadTotal: server javobi { chats, totalUnread }', () => {
  assert.equal(unreadTotal({ chats: [], totalUnread: 3 }), 3);
  assert.equal(unreadTotal(undefined), 0);
  assert.equal(unreadTotal([]), 0);
});
