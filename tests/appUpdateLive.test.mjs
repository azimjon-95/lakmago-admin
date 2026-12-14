/*
 * Ilova yangilanishi — jonli kuzatuv paneli (admin). npm run test:app-update-live
 */
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let failed = 0;
const check = (n, c) => { console.log((c ? '  ✓ ' : '  ✗ FAIL: ') + n); if (!c) failed += 1; };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
try {
  const { AppUpdateLive } = await server.ssrLoadModule('/src/pages/admin/app/AppUpdateLive.jsx');
  const html = renderToString(React.createElement(AppUpdateLive, { platform: 'ios', policy: {} }));
  check('birinchi render — yuklanmoqda holati (xatosiz)', html.includes('Jonli kuzatuv yuklanmoqda'));
  const live = src('src/pages/admin/app/AppUpdateLive.jsx');
  check('har 10 s yangilanadi, sahifa ko‘rinmasa so‘ramaydi', /POLL_MS = 10_000/.test(live) && /visibilityState === 'visible'/.test(live));
  check('qayta ko‘rsatish va bildirishnoma — tasdiq bilan', /promptAppUpdate\(platform, \{ push: withPush \}\)/.test(live) && /await confirm\(/.test(live));
  check('avtomatik sozlamalar saqlanadi (autoTrack, remindDays, autoResend)', /autoTrack: f\.autoTrack/.test(live) && /remindDays: Number/.test(live) && /autoResend: \{ enabled/.test(live));
  const page = src('src/pages/admin/app/AppVersionsPage.jsx');
  check('Versiyalar sahifasida panel bor', /<AppUpdateLive /.test(page));
  const api = src('src/api/index.js');
  check('API: live, check-store, prompt', /\/admin\/app-versions\/live/.test(api) && /check-store/.test(api) && /\/prompt`/.test(api));
} finally { await server.close(); }
console.log(failed ? `\n${failed} ta xato` : '\nHammasi o‘tdi');
process.exit(failed ? 1 : 0);
