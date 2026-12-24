/* iOS/Android ikonka paketlari: zip, PNG (alfasiz RGB), fayl ro'yxati. `node --test tests/appIconAssets.test.mjs` */
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import * as A from '../src/lib/appIconAssets.js';

const u32 = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
function decodePng(png) {
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  let o = 8; const ch = {}; const idat = [];
  while (o < png.length) { const len = u32(png, o); const t = String.fromCharCode(...png.subarray(o + 4, o + 8)); const d = png.subarray(o + 8, o + 8 + len);
    // har bir bo'lak CRC'si to'g'ri bo'lishi shart
    assert.equal(u32(png, o + 8 + len), A.crc32(png.subarray(o + 4, o + 8 + len)), `${t} CRC`);
    if (t === 'IDAT') idat.push(d); else ch[t] = d; o += 12 + len; }
  const w = u32(ch.IHDR, 0); const h = u32(ch.IHDR, 4); const type = ch.IHDR[9]; const bpp = type === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat)); const out = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y++) { assert.equal(raw[y * (w * bpp + 1)], 1, 'Sub filtri');
    for (let x = 0; x < w * bpp; x++) { const left = x >= bpp ? out[y * w * bpp + x - bpp] : 0; out[y * w * bpp + x] = (raw[y * (w * bpp + 1) + 1 + x] + left) & 255; } }
  return { w, h, type, depth: ch.IHDR[8], hasSRGB: Boolean(ch.sRGB), px: out };
}
const gradient = (w, h) => { const a = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { a[i * 4] = i % 251; a[i * 4 + 1] = (i * 7) % 253; a[i * 4 + 2] = (i >> 3) & 255; a[i * 4 + 3] = 255; } return a; };

test('CRC32 — standart tekshiruv qiymati', () => {
  assert.equal(A.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('encodePng (iOS): ALFASIZ RGB (color type 2), 8-bit, sRGB, piksellar aynan saqlanadi', async () => {
  const w = 37; const h = 29; const rgba = gradient(w, h);
  const r = decodePng(await A.encodePng(rgba, w, h, { alpha: false }));
  assert.equal(r.type, 2, 'RGB — alfa kanali yo‘q (App Store Connect talabi)'); assert.equal(r.depth, 8); assert.ok(r.hasSRGB);
  for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) assert.equal(r.px[i * 3 + k], rgba[i * 4 + k]);
});

test('encodePng (Android): RGBA — alfa saqlanadi', async () => {
  const w = 16; const h = 16; const rgba = gradient(w, h); rgba[3] = 0; rgba[7] = 128;
  const r = decodePng(await A.encodePng(rgba, w, h, { alpha: true }));
  assert.equal(r.type, 6); assert.equal(r.px[3], 0); assert.equal(r.px[7], 128);
});

test('zlib zaxirasi (CompressionStream yo‘q brauzer): siqmasiz bloklar ham to‘g‘ri PNG beradi', async () => {
  const saved = globalThis.CompressionStream; globalThis.CompressionStream = undefined;
  try {
    const w = 300; const h = 300; const rgba = gradient(w, h); // > 65535 bayt → bir necha stored blok
    const r = decodePng(await A.encodePng(rgba, w, h));
    for (let i = 0; i < w * h; i += 997) assert.equal(r.px[i * 3 + 1], rgba[i * 4 + 1]);
  } finally { globalThis.CompressionStream = saved; }
});

test('1024×1024 iOS ikonka: alfasiz va 3 MB dan kichik (siqilgan gradient)', async () => {
  const png = await A.encodePng(gradient(1024, 1024), 1024, 1024);
  const r = decodePng(png); assert.equal(r.w, 1024); assert.equal(r.type, 2); assert.ok(png.length < 3 * 1024 * 1024, `${png.length}`);
});

test('zipStore — haqiqiy unzip bilan tekshiriladi, nomlar va tarkib to‘g‘ri', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zip-'));
  try {
    const png = await A.encodePng(gradient(8, 8), 8, 8);
    const files = [{ name: 'a/x.png', data: png }, { name: 'README.txt', data: 'Salom — o‘zbekcha ✓' }, { name: 'res/values/c.xml', data: '<a/>' }];
    const zip = A.zipStore(files); writeFileSync(join(dir, 'p.zip'), zip);
    const t = spawnSync('python3', ['-c', `
import zipfile,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
n=z.namelist(); assert n==['a/x.png','README.txt','res/values/c.xml'], n
assert z.read('README.txt').decode('utf-8')=='Salom — o‘zbekcha ✓'
print('OK',len(z.read('a/x.png')))`, join(dir, 'p.zip')], { encoding: 'utf8' });
    assert.equal(t.status, 0, t.stderr); assert.match(t.stdout, /^OK \d+/);
    assert.equal(Number(t.stdout.split(' ')[1]), png.length);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('fayl ro‘yxatlari: iOS 5 ta PNG + README; Android 20 ta fayl', () => {
  const ios = A.iosFileNames('navruz');
  assert.deepEqual(ios, ['AppIcon-1024.png', 'navruz@2x.png', 'navruz@3x.png', 'navruz-76@2x.png', 'navruz-83.5@2x.png', 'README.txt']);
  assert.deepEqual(A.IOS_SIZES.map((s) => s.size), [1024, 120, 180, 152, 167]);
  const an = A.androidFileNames('navruz');
  assert.equal(an.length, 20); assert.equal(new Set(an).size, 20, 'takrorlanmaydi');
  assert.ok(an.includes('play-store/ic_launcher-512.png') && an.includes('res/mipmap-xxxhdpi/ic_launcher_navruz_foreground.png'));
  assert.deepEqual(A.ANDROID_DENSITIES.map((d) => d.legacy), [48, 72, 96, 144, 192]);
  assert.deepEqual(A.ANDROID_DENSITIES.map((d) => d.fg), [108, 162, 216, 324, 432], 'adaptive foreground = 108dp × zichlik');
  assert.ok(Math.abs(A.ADAPTIVE_SAFE - 0.6111) < 0.001, 'xavfsiz zona 66/108');
});

test('rang yordamchilari va Android XML', () => {
  assert.equal(A.toHex([255, 0, 128]), '#FF0080'); assert.deepEqual(A.parseHex('#ff0080'), [255, 0, 128]); assert.equal(A.parseHex('zzz'), null);
  assert.match(A.androidAdaptiveXml('navruz'), /@color\/ic_launcher_navruz_background[\s\S]*@mipmap\/ic_launcher_navruz_foreground/);
  assert.match(A.androidColorXml('navruz', '#112233'), /<color name="ic_launcher_navruz_background">#112233<\/color>/);
  assert.match(A.iosReadme('navruz', 'Navro‘z'), /ALFA KANALSIZ/);
});
