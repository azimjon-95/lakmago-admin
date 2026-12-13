/*
 * Bot mijozlariga reklama — admin tomondagi sof mantiq (tests/botCampaign.test.mjs).
 *
 * HTML tekshiruvi server bilan BIR XIL (lakmago-server/src/lib/tgHtml.js): admin
 * yozayotganda xatoni darhol ko'radi, server esa baribir qayta tekshiradi.
 * Telegram chegaralari: izoh 1024, matn 4096 belgi (teglarsiz); albom 2–10 rasm,
 * albomda tugma bo'lsa matn+tugmalar albom ostida alohida xabarda ketadi.
 */

export const CAPTION_LIMIT = 1024;
export const TEXT_LIMIT = 4096;
export const MAX_BUTTONS = 24;
export const MAX_PER_ROW = 4;
export const ALBUM_MIN = 2;
export const ALBUM_MAX = 10;

const ALLOWED = new Set(['b', 'strong', 'i', 'em', 'u', 'ins', 's', 'strike', 'del', 'a', 'code', 'pre', 'tg-spoiler', 'blockquote', 'span', 'tg-emoji']);
const ENTITY = /^&(lt|gt|amp|quot|#\d{1,7}|#x[\da-f]{1,6});/i;

/** @returns {{ok:true, html:string}|{ok:false, error:string}} */
export function normalizeTelegramHtml(input) {
  const src = String(input ?? '').replace(/\r\n?/g, '\n');
  let out = '';
  const stack = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '&') {
      const m = ENTITY.exec(src.slice(i, i + 12));
      if (m) { out += m[0]; i += m[0].length; } else { out += '&amp;'; i += 1; }
      continue;
    }
    if (ch === '>') { out += '&gt;'; i += 1; continue; }
    if (ch === '<') {
      const m = /^<(\/?)([a-zA-Z][\w-]*)([^<>]*)>/.exec(src.slice(i));
      if (!m) { out += '&lt;'; i += 1; continue; }
      const [whole, slash, rawName, attrs] = m;
      const name = rawName.toLowerCase();
      if (!ALLOWED.has(name)) return { ok: false, error: `<${rawName}> tegi Telegram'da ishlamaydi. Faqat <b>, <i>, <u>, <s>, <a href>, <code>, <blockquote>, <tg-spoiler>` };
      if (slash) {
        const top = stack.pop();
        if (top !== name) return { ok: false, error: top ? `<${top}> yopilmagan (</${rawName}> dan oldin </${top}> kerak)` : `</${rawName}> ortiqcha — ochilmagan` };
        out += `</${name}>`;
      } else {
        if (name === 'a') {
          const href = /href\s*=\s*(["'])(.*?)\1/i.exec(attrs);
          if (!href || !isSafeLink(href[2])) return { ok: false, error: '<a> tegida to‘g‘ri havola kerak: <a href="https://...">matn</a>' };
        }
        if (name === 'span' && !/class\s*=\s*(["'])tg-spoiler\1/i.test(attrs)) return { ok: false, error: '<span> faqat class="tg-spoiler" bilan ishlaydi' };
        stack.push(name);
        out += whole.replace(rawName, name);
      }
      i += whole.length;
      continue;
    }
    out += ch;
    i += 1;
  }
  if (stack.length) return { ok: false, error: `<${stack[stack.length - 1]}> yopilmagan` };
  return { ok: true, html: out.trim() };
}

export function visibleLength(html) {
  return [...String(html || '').replace(/<[^>]*>/g, '').replace(/&(lt|gt|amp|quot|#\d+|#x[\da-f]+);/gi, '.')].length;
}

/**
 * Admin yozgan havolani to'g'rilaydi (2026-12): `t.me/lokmagobot?startapp`, `lokma.uz/menu` → https:// qo'shiladi;
 * `@lokmago` → https://t.me/lokmago. Boshqa holatda — o'zgarishsiz (keyin isSafeLink tekshiradi).
 */
export function normalizeLink(raw) {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (/^@[a-z0-9_]{4,32}$/i.test(v)) return `https://t.me/${v.slice(1)}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return v;                        // sxema bor (https:, tg:, javascript: ...)
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#]\S*)?$/i.test(v)) return `https://${v}`;
  return v;
}

export function isSafeLink(raw) {
  const v = String(raw || '').trim();
  if (!v || v.length > 1000) return false;
  try {
    const u = new URL(v);
    if (u.protocol === 'tg:') return true;
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (/^(localhost|127\.|0\.0\.0\.0|\[?::1\]?)/i.test(u.hostname)) return false;
    return u.hostname.includes('.');
  } catch {
    return false;
  }
}

/** Tugmalar → qatorlar (ko'rinish uchun; server ham shunday tuzadi). */
export function buttonRows(buttons) {
  const rows = [];
  for (const b of buttons || []) {
    const last = rows[rows.length - 1];
    if (b.sameRow && last && last.length < MAX_PER_ROW) last.push(b);
    else rows.push([b]);
  }
  return rows;
}

/** Matn media izohida turadimi yoki alohida xabarda ketadimi. */
export function textPlacement(kind, text, hasButtons) {
  if (kind === 'text') return 'message';
  if (!String(text || '').trim()) return 'none';
  if (kind === 'album' && hasButtons) return 'separate';
  return visibleLength(text) > CAPTION_LIMIT ? 'separate' : 'caption';
}

/**
 * Qoralamani tekshiradi. Birinchi xato matni yoki ''.
 * draft: { kind, text, photos[], videoFile, videoFileId, buttons[] }
 */
export function draftProblem(d) {
  const html = normalizeTelegramHtml(d.text);
  if (!html.ok) return `Matnda xato: ${html.error}`;
  const len = visibleLength(html.html);
  const filled = (d.buttons || []).filter((b) => b.text.trim() || b.url.trim());
  if (len > TEXT_LIMIT) return `Matn juda uzun: ${len} / ${TEXT_LIMIT}`;
  if (filled.length > MAX_BUTTONS) return `Tugmalar ko‘pi bilan ${MAX_BUTTONS} ta`;
  for (const b of filled) {
    if (!b.text.trim()) return 'Tugma nomini yozing';
    if (b.kind !== 'app' && !isSafeLink(normalizeLink(b.url))) return `«${b.text.trim()}» tugmasi havolasi noto‘g‘ri (masalan: t.me/lokmagobot yoki https://lokma.uz)`;
  }
  if (d.kind === 'text' && !len) return 'Matn yozing';
  if (d.kind === 'photo' && !d.photos?.[0]) return 'Rasm yuklang';
  if (d.kind === 'video' && !d.videoFile && !d.videoFileId) return 'Video tanlang';
  if (d.kind === 'album') {
    const n = d.photos?.length || 0;
    if (n < ALBUM_MIN) return `Albom uchun kamida ${ALBUM_MIN} ta rasm`;
    if (n > ALBUM_MAX) return `Albomda ko‘pi bilan ${ALBUM_MAX} ta rasm`;
    if (filled.length && !len) return 'Albomda tugma bo‘lsa matn ham kerak (tugmalar matn ostida turadi)';
  }
  return '';
}

/** Serverga yuboriladigan tana (video maydonlari alohida qo'shiladi). */
export function draftPayload(d) {
  const buttons = (d.buttons || [])
    .filter((b) => b.text.trim() || b.url.trim())
    .map((b, i) => ({ text: b.text.trim(), kind: b.kind === 'app' ? 'app' : 'url', url: b.kind === 'app' ? '' : normalizeLink(b.url), sameRow: i > 0 && Boolean(b.sameRow) }));
  return {
    title: String(d.title || '').trim(),
    kind: d.kind,
    text: String(d.text || ''),
    linkPreview: d.kind === 'text' && Boolean(d.linkPreview),
    photos: d.kind === 'photo' ? d.photos.slice(0, 1) : d.kind === 'album' ? d.photos.slice(0, ALBUM_MAX) : [],
    buttons,
  };
}

/** Yuborish davomiyligi (taxminan): 25 birlik/s, albomdagi har rasm — 1 birlik. */
export function etaMinutes(count, d) {
  const media = d.kind === 'album' ? (d.photos?.length || 2) : 0;
  const separate = textPlacement(d.kind, d.text, (d.buttons || []).some((b) => b.text.trim())) === 'separate';
  const units = (d.kind === 'album' ? media : 1) + (separate ? 1 : 0);
  return Math.max(1, Math.ceil((count * units) / 25 / 60));
}
