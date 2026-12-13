/*
 * Bot mijozlariga reklama — admin mantiqi va komponentlar (Vite SSR).
 * npm run test:bot-campaign
 */
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let failed = 0;
const check = (name, cond) => { console.log((cond ? '  ✓ ' : '  ✗ FAIL: ') + name); if (!cond) failed += 1; };
const h = React.createElement;
const clean = (x) => x.replace(/<!-- -->/g, '');

try {
  const L = await server.ssrLoadModule('/src/lib/botCampaign.js');

  check('HTML: oddiy belgilar ekranlanadi', L.normalizeTelegramHtml('<b>20%</b> narx < 30 000 & tekin').html === '<b>20%</b> narx &lt; 30 000 &amp; tekin');
  check('HTML: noma’lum teg — xato', /div/.test(L.normalizeTelegramHtml('<div>x</div>').error || ''));
  check('HTML: yopilmagan teg — xato', /yopilmagan/.test(L.normalizeTelegramHtml('<b>x').error || ''));

  const B = (over) => ({ text: 'Menyu', kind: 'url', url: 'https://lokma.uz', sameRow: false, ...over });
  check('tugma qatorlari: yonma-yon, 4 tadan oshmaydi', JSON.stringify(L.buttonRows([B(), B({ sameRow: true }), B({ sameRow: true }), B({ sameRow: true }), B({ sameRow: true }), B()]).map((r) => r.length)) === '[4,1,1]');
  check('matn joyi: rasm+qisqa izoh — izohda', L.textPlacement('photo', 'salom', true) === 'caption');
  check('matn joyi: uzun izoh — alohida', L.textPlacement('video', 'a'.repeat(1100), false) === 'separate');
  check('matn joyi: albom+tugma — alohida', L.textPlacement('album', 'x', true) === 'separate');

  const base = { kind: 'photo', text: 'x', photos: ['https://res.cloudinary.com/a.jpg'], buttons: [] };
  check('qoralama: to‘g‘ri rasm — xato yo‘q', L.draftProblem(base) === '');
  check('qoralama: rasm yo‘q', /Rasm/.test(L.draftProblem({ ...base, photos: [] })));
  check('qoralama: noto‘g‘ri tugma havolasi', /havolasi/.test(L.draftProblem({ ...base, buttons: [B({ url: 'lokma' })] })));
  check('qoralama: t.me/... (https:// siz) — to‘g‘ri, so‘rovda https:// bilan',
    L.draftProblem({ ...base, buttons: [B({ url: 't.me/lokmagobot?startapp' })] }) === ''
    && L.draftPayload({ ...base, buttons: [B({ url: 't.me/lokmagobot?startapp' })] }).buttons[0].url === 'https://t.me/lokmagobot?startapp');
  check('qoralama: @kanal → https://t.me/kanal', L.normalizeLink('@lokmago_uz') === 'https://t.me/lokmago_uz');
  check('qoralama: «Ilovani ochish» havolasiz ham to‘g‘ri', L.draftProblem({ ...base, buttons: [B({ kind: 'app', url: '' })] }) === '');
  check('qoralama: albom 1 rasm — xato', /kamida 2/.test(L.draftProblem({ ...base, kind: 'album' })));
  check('qoralama: albom + tugma + matnsiz — xato', /matn ham kerak/.test(L.draftProblem({ ...base, kind: 'album', text: '', photos: ['https://a.uz/1', 'https://a.uz/2'], buttons: [B()] })));
  check('qoralama: video tanlanmagan', /Video/.test(L.draftProblem({ ...base, kind: 'video', photos: [] })));

  const p = L.draftPayload({ kind: 'album', text: 't', photos: ['a', 'b'], buttons: [B({ text: ' A ' }), B({ text: '', url: '' }), B({ kind: 'app', url: 'x', sameRow: true })] });
  check('so‘rov: bo‘sh tugma tashlanadi, app havolasiz, birinchi tugma yangi qatorda', p.buttons.length === 2 && p.buttons[0].text === 'A' && p.buttons[1].url === '' && p.buttons[1].sameRow === true);
  check('so‘rov: rasmda faqat 1 ta rasm', L.draftPayload({ ...base, photos: ['a', 'b'] }).photos.length === 1);
  check('taxminiy vaqt: 6000 mijoz matn — 4 daqiqa', L.etaMinutes(6000, { kind: 'text', text: 'x', buttons: [] }) === 4);

  const { TelegramPreview } = await server.ssrLoadModule('/src/components/botCampaign/TelegramPreview.jsx');
  let html = clean(renderToString(h(TelegramPreview, { kind: 'photo', text: '<b>Aksiya</b>', photos: ['https://res.cloudinary.com/x.jpg'], buttons: [B({ text: 'Menyu' }), B({ text: 'Ochish', kind: 'app', sameRow: true })] })));
  check('ko‘rinish: izoh qalin, ikki tugma bir qatorda', html.includes('<b>Aksiya</b>') && html.includes('Menyu') && html.includes('Ochish') && html.includes('repeat(2'));
  html = clean(renderToString(h(TelegramPreview, { kind: 'album', text: 'Matn', photos: ['https://a.uz/1.jpg', 'https://a.uz/2.jpg'], buttons: [B()] })));
  check('ko‘rinish: albom + tugma — ogohlantirish', html.includes('albomga tugma qo‘yishga ruxsat bermaydi'));
  html = clean(renderToString(h(TelegramPreview, { kind: 'text', text: '<script>x</script>', photos: [], buttons: [] })));
  check('ko‘rinish: noto‘g‘ri HTML bajarilmaydi (oddiy matn sifatida)', !html.includes('<script>'));

  const { BotCampaignComposer } = await server.ssrLoadModule('/src/components/botCampaign/BotCampaignComposer.jsx');
  html = clean(renderToString(h(BotCampaignComposer, { audience: { reachable: 1234, unreachable: 5, myTelegramId: '777' }, onClose() {} })));
  check('kompozer: 4 xil tur, sinov va yuborish tugmasi soni bilan', ['kind-text', 'kind-photo', 'kind-video', 'kind-album'].every((t) => html.includes(t)) && html.includes('bc-test-send') && /1\s234 ta mijozga yuborish/.test(html));
  check('kompozer: admin Telegram ID oldindan to‘ldirilgan, «Ilovani ochish» tugmasi standart', html.includes('value="777"') && html.includes('🍽 Buyurtma berish'));

  const groups = readFileSync(new URL('../src/pages/admin/GroupsPage.jsx', import.meta.url), 'utf8');
  check('Guruhlar sahifasida «Bot mijozlari» bo‘limi (?tab=bot)', groups.includes('<BotCampaignsPanel />') && groups.includes("params.get('tab') === 'bot'"));
} finally { await server.close(); }
if (failed) { console.log(`\n${failed} ta xato`); process.exit(1); }
console.log('\nHammasi o‘tdi');
