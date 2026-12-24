/*
 * ═══ ILOVA IKONKASI: iOS va Android uchun alohida tayyor rasmlar ═══
 * Admin istalgan logotip yuklaydi → brauzerda 1024×1024 "asl rasm" (master) yasaladi (markazdan kvadratga kesiladi) va undan
 * har platforma TALABIGA MOS fayllar yig'iladi (.zip, dasturchiga beriladi). Server rasm kutubxonasiga muhtoj emas.
 *
 *  iOS (Apple HIG / App Store Connect):
 *    • 1024×1024 PNG, sRGB, ALFA KANALSIZ (RGB, color type 2) — alfali bo'lsa App Store Connect rad etadi (ITMS-90717).
 *    • burchaklar yumaloqlanmaydi — iOS o'zi maska qo'yadi; shaffoflik yo'q (fon rangi bilan to'ldiriladi).
 *    • Alternate icon fayllari: @2x 120, @3x 180 (iPhone 60pt), 152 va 167 (iPad 76pt / 83.5pt @2x).
 *  Android (Google Play / Adaptive Icon):
 *    • Play Store ikonkasi: 512×512 PNG, 32-bit (alfa mumkin), ≤ 1024 KB, to'liq kvadrat (Google o'zi maska/soya qo'yadi).
 *    • Adaptive icon: foreground/background 108dp qatlam (xxxhdpi = 432 px); markaziy 66dp (61%) — xavfsiz zona.
 *      Foreground logotipni xavfsiz zonaga sig'diradi, background — logotip chetidan olingan yagona rang (chok ko'rinmasin).
 *    • Eski qurilmalar (API < 26): mipmap mdpi 48, hdpi 72, xhdpi 96, xxhdpi 144, xxxhdpi 192 — kvadrat va doira (round).
 *
 * Toza funksiyalar (zip, PNG kodlash, fayl ro'yxati) DOM'siz — tests/appIconAssets.test.mjs. Canvas funksiyalari faqat brauzerda.
 */

/* ───────────── CRC32 + ZIP (siqmasiz "store": PNG allaqachon siqilgan) ───────────── */
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(u8, crc = 0) {
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const enc = new TextEncoder();
const toU8 = (d) => (typeof d === 'string' ? enc.encode(d) : d);

/** files: [{ name: 'a/b.png', data: Uint8Array|string }] → Uint8Array (.zip) */
export function zipStore(files, date = new Date()) {
  const dosTime = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
  const dosDate = ((((date.getFullYear() - 1980) & 0x7f) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
  const parts = []; const central = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name); const data = toU8(f.data); const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

/* ───────────── PNG kodlash (alfasiz RGB — canvas.toBlob buni bera olmaydi) ───────────── */
function adler32(u8) { let a = 1; let b = 0; for (let i = 0; i < u8.length; i++) { a = (a + u8[i]) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }

/** zlib oqimi: brauzerda CompressionStream, bo'lmasa siqmasiz ("stored") bloklar. */
export async function zlibDeflate(u8) {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate');
      const w = cs.writable.getWriter(); w.write(u8); w.close();
      return new Uint8Array(await new Response(cs.readable).arrayBuffer());
    } catch { /* quyidagi zaxira */ }
  }
  const blocks = []; const MAX = 65535;
  for (let i = 0; i < u8.length || i === 0; i += MAX) {
    const part = u8.subarray(i, Math.min(i + MAX, u8.length)); const last = i + MAX >= u8.length;
    blocks.push(Uint8Array.of(last ? 1 : 0, part.length & 255, part.length >> 8, ~part.length & 255, (~part.length >> 8) & 255), part);
    if (last) break;
  }
  const ad = adler32(u8);
  const out = new Uint8Array(2 + blocks.reduce((s, p) => s + p.length, 0) + 4); out[0] = 0x78; out[1] = 0x01; let o = 2;
  for (const p of blocks) { out.set(p, o); o += p.length; }
  new DataView(out.buffer).setUint32(o, ad, false);
  return out;
}

const PNG_SIG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length); const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

/**
 * RGBA piksellar → PNG. alpha=false: ALFA KANALSIZ RGB (iOS 1024 uchun shart); alpha=true: RGBA.
 * Filtr: Sub (har qator oldingi pikselga nisbatan) — siqish yaxshiroq, tez.
 */
export async function encodePng(rgba, width, height, { alpha = false } = {}) {
  const bpp = alpha ? 4 : 3; const stride = width * bpp;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const ro = y * (stride + 1); raw[ro] = 1;
    const prev = new Uint8Array(bpp);
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4; const di = ro + 1 + x * bpp;
      for (let k = 0; k < bpp; k++) { const v = rgba[si + k]; raw[di + k] = (v - prev[k]) & 255; prev[k] = v; }
    }
  }
  const ihdr = new Uint8Array(13); const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width, false); dv.setUint32(4, height, false); ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2;
  const idat = await zlibDeflate(raw);
  const parts = [PNG_SIG, pngChunk('IHDR', ihdr), pngChunk('sRGB', Uint8Array.of(0)), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/* ───────────── Fayllar ro'yxati va talablar (toza ma'lumot) ───────────── */
export const MASTER = 1024;
export const IOS_SIZES = [
  { file: (k) => `AppIcon-1024.png`, size: 1024, note: 'App Store / asset catalog (marketing icon)' },
  { file: (k) => `${k}@2x.png`, size: 120, note: 'iPhone 60pt @2x (alternate icon)' },
  { file: (k) => `${k}@3x.png`, size: 180, note: 'iPhone 60pt @3x (alternate icon)' },
  { file: (k) => `${k}-76@2x.png`, size: 152, note: 'iPad 76pt @2x' },
  { file: (k) => `${k}-83.5@2x.png`, size: 167, note: 'iPad Pro 83.5pt @2x' },
];
export const ANDROID_DENSITIES = [
  { d: 'mdpi', legacy: 48, fg: 108 },
  { d: 'hdpi', legacy: 72, fg: 162 },
  { d: 'xhdpi', legacy: 96, fg: 216 },
  { d: 'xxhdpi', legacy: 144, fg: 324 },
  { d: 'xxxhdpi', legacy: 192, fg: 432 },
];
/** Adaptive icon xavfsiz zonasi: 66dp / 108dp */
export const ADAPTIVE_SAFE = 66 / 108;
export const PLAY_STORE_SIZE = 512;

const hex2 = (n) => n.toString(16).padStart(2, '0');
export const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
export const parseHex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };

export const androidAdaptiveXml = (key) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_${key}_background" />
    <foreground android:drawable="@mipmap/ic_launcher_${key}_foreground" />
</adaptive-icon>
`;
export const androidColorXml = (key, hex) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_${key}_background">${hex}</color>
</resources>
`;

export const iosReadme = (key, name) => `LokmaGo — iOS ikonka paketi: "${name}" (kalit: ${key})
==========================================================
Barcha fayllar: sRGB, ALFA KANALSIZ (RGB) PNG, burchaklari yumaloqlanmagan — iOS o'zi maska qo'yadi.

Fayllar
  AppIcon-1024.png   1024×1024 — App Store / asset catalog
  ${key}@2x.png      120×120   — iPhone alternate icon
  ${key}@3x.png      180×180   — iPhone alternate icon
  ${key}-76@2x.png   152×152   — iPad
  ${key}-83.5@2x.png 167×167   — iPad Pro

Dasturchi uchun
  1) Xcode → Assets.xcassets → "AppIcon-${key}.appiconset" yarating (yoki fayllarni bundle'ga qo'shing) va
     Build Settings → "Alternate App Icon Sets" ga "${key}" ni yozing.
  2) Ilova serveridagi kalit AYNAN "${key}" bo'lishi shart (GET /api/v1/app/icon?supported=...).
  3) Yangi ikonka faqat do'konga yangi versiya chiqqandan keyin telefonlarda ko'rinadi (Apple qoidasi).
`;

export const androidReadme = (key, name, bg) => `LokmaGo — Android ikonka paketi: "${name}" (kalit: ${key})
============================================================
Fon rangi (adaptive background): ${bg}

Tarkibi
  play-store/ic_launcher-512.png        512×512 PNG (Google Play Console → Store listing → App icon)
  res/mipmap-*dpi/ic_launcher_${key}.png            eski qurilmalar uchun kvadrat (48/72/96/144/192)
  res/mipmap-*dpi/ic_launcher_${key}_round.png      doira (roundIcon)
  res/mipmap-*dpi/ic_launcher_${key}_foreground.png adaptive foreground (108dp: 108/162/216/324/432), logotip xavfsiz zonada (66dp)
  res/mipmap-anydpi-v26/ic_launcher_${key}.xml, ..._round.xml   adaptive icon
  res/values/ic_launcher_${key}_background.xml                  fon rangi

Dasturchi uchun
  1) "res" papkasini app/src/main/res ichiga nusxalang (mavjud fayllar bilan to'qnashmaydi — nomlarda kalit bor).
  2) AndroidManifest.xml'da <activity-alias android:name=".Icon_${key}" android:icon="@mipmap/ic_launcher_${key}"
     android:roundIcon="@mipmap/ic_launcher_${key}_round" android:enabled="false"> qo'shing.
  3) Ilova serveridagi kalit AYNAN "${key}" bo'lishi shart. Yangi ikonka faqat Play'ga yangi versiya chiqqandan keyin ko'rinadi.
`;

/** Paketlardagi fayl nomlari (canvas'siz) — testlar va UI uchun */
export const iosFileNames = (key) => IOS_SIZES.map((s) => s.file(key)).concat('README.txt');
export function androidFileNames(key) {
  const names = ['play-store/ic_launcher-512.png', `res/mipmap-anydpi-v26/ic_launcher_${key}.xml`, `res/mipmap-anydpi-v26/ic_launcher_${key}_round.xml`, `res/values/ic_launcher_${key}_background.xml`, 'README.txt'];
  for (const { d } of ANDROID_DENSITIES) names.push(`res/mipmap-${d}/ic_launcher_${key}.png`, `res/mipmap-${d}/ic_launcher_${key}_round.png`, `res/mipmap-${d}/ic_launcher_${key}_foreground.png`);
  return names;
}

/* ───────────── Canvas (faqat brauzer) ───────────── */
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pixels = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;

/** Sifatli kichraytirish: ketma-ket yarimlash, so'ng oxirgi qadam */
function resize(src, size) {
  let cur = src;
  while (cur.width / 2 >= size) { const n = mk(Math.round(cur.width / 2), Math.round(cur.height / 2)); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, n.width, n.height); cur = n; }
  const out = mk(size, size); const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, size, size);
  return out;
}

/** Chetdagi piksellar o'rtacha rangi (shaffof piksellar hisobga olinmaydi); hammasi shaffof bo'lsa — oq */
export function edgeColor(canvas) {
  const w = canvas.width; const h = canvas.height; const px = pixels(canvas); let r = 0; let g = 0; let b = 0; let n = 0;
  const take = (x, y) => { const i = (y * w + x) * 4; if (px[i + 3] > 200) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; } };
  const step = Math.max(1, Math.floor(w / 64));
  for (let i = 0; i < w; i += step) { take(i, 0); take(i, h - 1); take(0, i); take(w - 1, i); }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [255, 255, 255];
}

/** Rasmda shaffof joylar bormi (burchak yoki 1% dan ko'p piksel) */
function transparency(canvas) {
  const px = pixels(canvas); let t = 0; const total = canvas.width * canvas.height;
  for (let i = 3; i < px.length; i += 16) if (px[i] < 250) t++;
  return t / (total / 4) > 0.002;
}

/**
 * Yuklangan faylni tayyorlaydi (barchasi brauzerda):
 *  • master — 1024×1024 canvas (markazdan kvadratga kesilgan, shaffoflik saqlanadi)
 *  • info — asl o'lcham, shaffoflik, avtomatik fon rangi, ogohlantirishlar
 */
export async function prepareIcon(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('PNG, JPEG yoki WebP rasm tanlang');
  if (file.size > 25 * 1024 * 1024) throw new Error('Rasm 25 MB dan oshmasin');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error('Rasmni o‘qib bo‘lmadi'); }
    const sw = img.naturalWidth; const sh = img.naturalHeight;
    if (Math.min(sw, sh) < 256) throw new Error(`Rasm juda kichik (${sw}×${sh}). Kamida 512×512, yaxshisi 1024×1024`);
    const side = Math.min(sw, sh);
    const master = mk(MASTER, MASTER); const ctx = master.getContext('2d'); ctx.imageSmoothingQuality = 'high';
    // markazdan kvadrat kesim; katta rasm bo'lsa avval 2× gacha kichraytiriladi (sifat)
    let from = img; let fx = (sw - side) / 2; let fy = (sh - side) / 2; let fs = side;
    if (side > MASTER * 2) { const k = (MASTER * 2) / side; const t = mk(Math.round(sw * k), Math.round(sh * k)); const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(img, 0, 0, t.width, t.height); from = t; fx *= k; fy *= k; fs = side * k; }
    ctx.drawImage(from, fx, fy, fs, fs, 0, 0, MASTER, MASTER);
    const hasAlpha = transparency(master);
    const bg = edgeColor(master);
    const warnings = [];
    if (side < MASTER) warnings.push(`Rasm ${sw}×${sh} — 1024×1024 dan kichik, kattalashtirilganda xiraroq bo‘lishi mumkin`);
    if (sw !== sh) warnings.push(`Rasm kvadrat emas (${sw}×${sh}) — markazidan kvadratga kesildi`);
    if (hasAlpha) warnings.push('Rasmda shaffof joylar bor — iOS uchun fon rangi bilan to‘ldiriladi');
    return { master, info: { srcW: sw, srcH: sh, hasAlpha, bg: toHex(bg), warnings } };
  } finally { URL.revokeObjectURL(url); }
}

/** Master'ni canvas'dan PNG baytlariga (≤ 3 MB; serverda ham tekshiriladi) */
export async function masterToPng(master) {
  const px = pixels(master);
  let opaque = true; for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { opaque = false; break; }
  let out = await new Promise((res) => master.toBlob((b) => res(b), 'image/png'));
  let bytes = new Uint8Array(await out.arrayBuffer());
  if (bytes.length > 2.9 * 1024 * 1024) {
    if (!opaque) throw new Error('Rasm juda murakkab (PNG 3 MB dan katta). Soddaroq / kichikroq fayl tanlang');
    bytes = await encodePng(px, master.width, master.height, { alpha: false });
    if (bytes.length > 2.9 * 1024 * 1024) throw new Error('Rasm juda murakkab (PNG 3 MB dan katta). Soddaroq logotip tanlang');
  }
  return bytes;
}

/** Master'ni baytlardan (serverdan olingan PNG) canvas'ga qaytaradi */
export async function masterFromBytes(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = mk(MASTER, MASTER); c.getContext('2d').drawImage(img, 0, 0, MASTER, MASTER);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

/** Mijoz/admin ro'yxatida ko'rinadigan kichik rasm (data URI, server limiti ~300 KB; odatda 10–40 KB) */
export function previewData(master, bgHex) {
  const c = resize(master, 256);
  let out = c.toDataURL('image/webp', 0.86);
  if (!out.startsWith('data:image/webp')) {
    // Safari webp kodlamaydi (PNG'ga tushadi — 100 KB+ bo'lib serverda "Server xatosi" berardi) → JPEG, shaffoflik fon bilan
    const f = mk(256, 256); const x = f.getContext('2d'); x.fillStyle = bgHex || '#FFFFFF'; x.fillRect(0, 0, 256, 256); x.drawImage(c, 0, 0);
    for (const q of [0.9, 0.8, 0.7, 0.6]) { out = f.toDataURL('image/jpeg', q); if (out.length < 120000) break; }
  }
  return out;
}

/** Bir kvadrat o'lchamdagi canvas → RGBA piksellar (fon bilan yoki shaffof) */
function squareRGBA(master, size, { flatten = false, bg = [255, 255, 255] } = {}) {
  const c = resize(master, size);
  if (!flatten) return { canvas: c, rgba: pixels(c) };
  const f = mk(size, size); const x = f.getContext('2d'); x.fillStyle = toHex(bg); x.fillRect(0, 0, size, size); x.drawImage(c, 0, 0);
  return { canvas: f, rgba: pixels(f) };
}
const canvasPng = (c) => new Promise((res) => c.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), 'image/png'));

/** Doira kesimi (roundIcon) */
function circle(src) {
  const c = mk(src.width, src.height); const x = c.getContext('2d');
  x.beginPath(); x.arc(c.width / 2, c.height / 2, c.width / 2, 0, Math.PI * 2); x.closePath(); x.clip(); x.drawImage(src, 0, 0);
  return c;
}
/** Adaptive foreground: logotip xavfsiz zonaga (61%) sig'diriladi, qolgani shaffof */
function foreground(master, size) {
  const c = mk(size, size); const inner = Math.round(size * ADAPTIVE_SAFE); const pad = Math.round((size - inner) / 2);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(resize(master, inner), pad, pad, inner, inner);
  return c;
}

/** iOS paketi (.zip baytlari): alfasiz sRGB PNG'lar */
export async function buildIosPack(master, { key, name, bg }) {
  const bgRgb = parseHex(bg) || edgeColor(master);
  const files = [];
  for (const s of IOS_SIZES) {
    const { rgba } = squareRGBA(master, s.size, { flatten: true, bg: bgRgb });
    files.push({ name: s.file(key), data: await encodePng(rgba, s.size, s.size, { alpha: false }) });
  }
  files.push({ name: 'README.txt', data: iosReadme(key, name) });
  return zipStore(files);
}

/** Android paketi (.zip baytlari) */
export async function buildAndroidPack(master, { key, name, bg }) {
  const bgRgb = parseHex(bg) || edgeColor(master); const bgHex = toHex(bgRgb);
  const files = [];
  files.push({ name: 'play-store/ic_launcher-512.png', data: await canvasPng(squareRGBA(master, PLAY_STORE_SIZE).canvas) });
  for (const { d, legacy, fg } of ANDROID_DENSITIES) {
    const sq = squareRGBA(master, legacy, { flatten: true, bg: bgRgb }).canvas;
    files.push({ name: `res/mipmap-${d}/ic_launcher_${key}.png`, data: await canvasPng(sq) });
    files.push({ name: `res/mipmap-${d}/ic_launcher_${key}_round.png`, data: await canvasPng(circle(sq)) });
    files.push({ name: `res/mipmap-${d}/ic_launcher_${key}_foreground.png`, data: await canvasPng(foreground(master, fg)) });
  }
  files.push({ name: `res/mipmap-anydpi-v26/ic_launcher_${key}.xml`, data: androidAdaptiveXml(key) });
  files.push({ name: `res/mipmap-anydpi-v26/ic_launcher_${key}_round.xml`, data: androidAdaptiveXml(key) });
  files.push({ name: `res/values/ic_launcher_${key}_background.xml`, data: androidColorXml(key, bgHex) });
  files.push({ name: 'README.txt', data: androidReadme(key, name, bgHex) });
  return zipStore(files);
}

/** Ko'rinish uchun: iOS (180, alfasiz) va Android adaptive (doira) data URI */
export function platformPreviews(master, bg) {
  const bgRgb = parseHex(bg) || edgeColor(master);
  const ios = squareRGBA(master, 180, { flatten: true, bg: bgRgb }).canvas.toDataURL('image/png');
  const a = mk(180, 180); const x = a.getContext('2d');
  x.beginPath(); x.arc(90, 90, 90, 0, Math.PI * 2); x.closePath(); x.clip();
  x.fillStyle = toHex(bgRgb); x.fillRect(0, 0, 180, 180); x.drawImage(foreground(master, 180), 0, 0);
  return { ios, android: a.toDataURL('image/png') };
}

/** Baytlarni fayl sifatida yuklab olish */
export function saveBytes(bytes, fileName, type = 'application/zip') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a'); a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
