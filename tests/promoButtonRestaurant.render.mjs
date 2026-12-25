/*
 * Reklama oynasi tugmasi: restoran tanlash → havola /restaurant/<id> (Vite SSR). npm run test:promo-btn-restaurant
 */
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let failed = 0;
const check = (name, cond) => { console.log((cond ? '  ✓ ' : '  ✗ FAIL: ') + name); if (!cond) failed += 1; };
try {
  const { RestaurantPick } = await server.ssrLoadModule('/src/pages/admin/promo/PromoModalsPage.jsx');
  const h = React.createElement; const clean = (x) => x.replace(/<!-- -->/g, '');
  const id = 'a1b2c3d4e5f60718293a4b5c';
  let html = clean(renderToString(h(RestaurantPick, { link: '', onPick() {} })));
  check('havola bo‘sh: «Restoran tanlash» tugmasi, restoran tanlanmagan', html.includes('Restoran tanlash') && !html.includes('sahifasi ochiladi'));
  html = clean(renderToString(h(RestaurantPick, { link: `/restaurant/${id}`, name: 'Ziynat Restoran', onPick() {} })));
  check('/restaurant/<id>: tanlangan, nomi va «sahifasi ochiladi»', html.includes('Restoran tanlangan') && html.includes('Ziynat Restoran sahifasi ochiladi'));
  html = clean(renderToString(h(RestaurantPick, { link: `/restaurant/${id}`, onPick() {} })));
  check('nom noma‘lum (eski reklama): id oxiri ko‘rsatiladi', html.includes('Restoran …' + id.slice(-6)));
  html = clean(renderToString(h(RestaurantPick, { link: '/market', onPick() {} })));
  check('/market — restoran tanlangan EMAS', html.includes('Restoran tanlash') && !html.includes('sahifasi ochiladi'));
  html = clean(renderToString(h(RestaurantPick, { link: '/restaurant/xyz', onPick() {} })));
  check('noto‘g‘ri id (24 hex emas) — tanlangan hisoblanmaydi', !html.includes('sahifasi ochiladi'));

  const src = readFileSync('src/pages/admin/promo/PromoModalsPage.jsx', 'utf8');
  check('serverga faqat {label, link} ketadi (rname local, saqlanmaydi)', src.includes("buttons: (p.buttons || []).map((b) => ({ label: b.label, link: b.link }))") && src.includes("map((b) => ({ label: (b.label || '').trim(), link: (b.link || '').trim() }))"));
  check('tugma havolasi /restaurant/<id> ko‘rinishida yoziladi', src.includes("`/restaurant/${r._id}`"));
} finally { await server.close(); }
if (failed) { console.log(`\n${failed} ta xato`); process.exit(1); }
console.log('\n✓ HAMMASI O‘TDI');
