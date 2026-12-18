/*
 * Moliya qulfi: PIN klaviaturasi, balansni tuzatish oynasi, jurnal, qulf holati (Vite SSR).
 * npm run test:finance-lock
 */
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let failed = 0;
const check = (name, cond) => { console.log((cond ? '  ✓ ' : '  ✗ FAIL: ') + name); if (!cond) failed += 1; };
try {
  const h = React.createElement;
  const noop = () => {};
  const clean = (x) => x.replace(/<!-- -->/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const { PinPad } = await server.ssrLoadModule('/src/components/financeLock/PinPad.jsx');
  const { BalanceAdjustSheet } = await server.ssrLoadModule('/src/components/financeLock/BalanceAdjustSheet.jsx');
  const { AuditSheet } = await server.ssrLoadModule('/src/components/financeLock/AuditSheet.jsx');
  const { FinanceLockModal } = await server.ssrLoadModule('/src/components/financeLock/FinanceLockModal.jsx');
  const { useFinanceLock, isUnlocked } = await server.ssrLoadModule('/src/store/financeLock.js');

  let html = clean(renderToString(h(PinPad, { value: '12', onChange: noop, onComplete: noop })));
  check('PIN: 10 raqam tugmasi + o‘chirish, 2/4 nuqta to‘ldirilgan', ['1','2','3','4','5','6','7','8','9','0'].every((d) => html.includes(`aria-label="${d}"`)) && html.includes('2 / 4 raqam') && (html.match(/bg-brand-400/g) || []).length === 2);
  html = clean(renderToString(h(PinPad, { value: '', onChange: noop, disabled: true, shake: true })));
  check('PIN: xatoda nuqtalar chayqaladi (fl-shake), o‘chirilganda tugmalar disabled', html.includes('fl-shake') && (html.match(/disabled=""/g) || []).length >= 10);

  html = clean(renderToString(h(BalanceAdjustSheet, { restaurant: { _id: 'r1', name: 'Ziynat', balans: 150000 }, onClose: noop, onDone: noop, onNeedUnlock: noop })));
  check('tuzatish: restoran nomi, hozirgi balans, o‘zgarishsiz holat va saqlash o‘chiq', html.includes('Ziynat') && html.includes('150 000') && html.includes('Balans o‘zgarmaydi') && /<button[^>]*disabled=""[^>]*>Tuzatishni saqlash/.test(html));
  html = clean(renderToString(h(BalanceAdjustSheet, { restaurant: { _id: 'r2', name: 'Manfiy', balans: -2500.5 }, onClose: noop, onDone: noop, onNeedUnlock: noop })));
  check('manfiy balans qizil ko‘rinadi', html.includes('text-red-600') && html.includes('2 500,5'));

  html = clean(renderToString(h(AuditSheet, { restaurant: { _id: 'r1', name: 'Ziynat' }, onClose: noop })));
  check('jurnal: sarlavha, restoran nomi, yuklanmoqda holati', html.includes('O‘zgarishlar tarixi') && html.includes('Ziynat') && html.includes('Yuklanmoqda'));

  html = clean(renderToString(h(FinanceLockModal, { onClose: noop, onOpenHistory: noop })));
  check('qulf oynasi: yopiq qulf belgisi va holat yuklanmoqda', html.includes('ti-lock') && html.includes('Moliya qulfi') && html.includes('Yuklanmoqda'));

  check('qulf xotirada: boshida yopiq', !isUnlocked());
  useFinanceLock.getState().unlock({ token: 't', expiresAt: new Date(Date.now() + 60000).toISOString(), via: 'pin' });
  check('unlock → ochiq', isUnlocked() && useFinanceLock.getState().via === 'pin');
  html = clean(renderToString(h(FinanceLockModal, { onClose: noop })));
  useFinanceLock.getState().lock();
  check('lock → yopiq, token tozalandi', !isUnlocked() && useFinanceLock.getState().token === null);
  useFinanceLock.getState().unlock({ token: 't', expiresAt: new Date(Date.now() - 1000).toISOString() });
  check('muddati o‘tgan token ochiq hisoblanmaydi', !isUnlocked());
  useFinanceLock.getState().lock();
} finally { await server.close(); }
if (failed) { console.log(`\n${failed} ta xato`); process.exit(1); }
console.log('\nHammasi o‘tdi'); process.exit(0);
