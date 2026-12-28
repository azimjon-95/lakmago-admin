import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { ImageUpload } from '@/components/ImageUpload';
import { VideoPicker } from '@/components/VideoPicker';
import { Img } from '@/components/Img';
import { confirm } from '@/components/ui/confirm';
import { useLockScroll } from '@/hooks/useLockScroll';
import { validateVideo, videoTypeOf, readVideoMeta, videoMetaFields } from '@/lib/adVideo';
import {
  draftProblem, draftPayload, normalizeTelegramHtml, normalizeLink, isSafeLink, visibleLength, textPlacement, etaMinutes,
  CAPTION_LIMIT, TEXT_LIMIT, MAX_BUTTONS, ALBUM_MAX, MAX_PER_ROW,
} from '@/lib/botCampaign';
import { TelegramPreview } from './TelegramPreview';

/*
 * ═══ BOT MIJOZLARIGA REKLAMA — yaratish oynasi ═══
 * Xabar turlari: matn · rasm · video · albom (2–10 rasm); har biriga matn va istalgancha tugma.
 * Tugma: havola (URL) yoki «Ilovani ochish» (LokmaGo Mini App bot ichida ochiladi).
 * «Sinov» — faqat admin o'z Telegramiga oladi; hammaga yuborish fonda, oyna yopilsa ham davom etadi.
 * Server: lakmago-server/src/controllers/botCampaign.js
 */

const KINDS = [
  ['text', 'ti-align-left', 'Matn'],
  ['photo', 'ti-photo', 'Rasm'],
  ['video', 'ti-video', 'Video'],
  ['album', 'ti-photos', 'Albom'],
];

const FORMATS = [
  ['b', 'ti-bold', 'Qalin'],
  ['i', 'ti-italic', 'Kursiv'],
  ['u', 'ti-underline', 'Tagiga chizilgan'],
  ['s', 'ti-strikethrough', 'Ustiga chizilgan'],
  ['tg-spoiler', 'ti-eye-off', 'Yashirin (bosilsa ochiladi)'],
  ['blockquote', 'ti-quote', 'Iqtibos'],
];

let seq = 0;
const newButton = (over = {}) => ({ id: ++seq, text: '', kind: 'url', url: '', sameRow: false, ...over });

export function BotCampaignComposer({ audience, onClose, onCreated }) {
  useLockScroll();
  const [kind, setKind] = useState('photo');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [linkPreview, setLinkPreview] = useState(false);
  const [photo, setPhoto] = useState('');
  const [album, setAlbum] = useState([]);
  const [videoFile, setVideoFile] = useState(null);
  const [videoMeta, setVideoMeta] = useState(null);
  // Sinovdan keyin Telegram'dagi video (file_id) — hammaga yuborishda qayta yuklanmaydi
  const [videoRef, setVideoRef] = useState(null); // { file, fileId, method }
  const [buttons, setButtons] = useState([newButton({ text: '🍽 Buyurtma berish', kind: 'app' })]);
  const [testChatId, setTestChatId] = useState(audience?.myTelegramId || '');
  const [busy, setBusy] = useState(null);        // null | 'test' | 'send'
  const [progress, setProgress] = useState(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [tested, setTested] = useState(false);
  const textRef = useRef(null);

  useEffect(() => {
    let on = true;
    setVideoMeta(null);
    readVideoMeta(videoFile).then((m) => { if (on) setVideoMeta(m); });
    return () => { on = false; };
  }, [videoFile]);

  const photos = kind === 'photo' ? (photo ? [photo] : []) : kind === 'album' ? album : [];
  const draft = { kind, title, text, linkPreview, photos, videoFile, videoFileId: videoRef?.file === videoFile ? videoRef.fileId : '', buttons };
  const problem = draftProblem(draft);
  const htmlCheck = useMemo(() => normalizeTelegramHtml(text), [text]);
  const len = htmlCheck.ok ? visibleLength(htmlCheck.html) : visibleLength(text);
  const hasButtons = buttons.some((b) => b.text.trim());
  const place = textPlacement(kind, text, hasButtons);
  const limit = place === 'caption' ? CAPTION_LIMIT : TEXT_LIMIT;

  // Mazmun o'zgarsa — sinov qayta kerak (eski sinov boshqa xabarni ko'rsatgan)
  useEffect(() => { setTested(false); setNote(''); }, [kind, text, photo, album, videoFile, buttons, linkPreview]);

  /* ── Matn formatlash: belgilangan joyni tegga o'raydi ── */
  const wrap = (tag) => {
    const el = textRef.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = text.slice(a, b);
    let open = `<${tag}>`;
    if (tag === 'a') {
      const url = window.prompt('Havola (https://...)', 'https://');
      if (!url || url === 'https://') return;
      open = `<a href="${url.replace(/"/g, '%22')}">`;
    }
    const next = `${text.slice(0, a)}${open}${sel || 'matn'}</${tag}>${text.slice(b)}`;
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const start = a + open.length;
      el.setSelectionRange(start, start + (sel || 'matn').length);
    });
  };

  /* ── Tugmalar ── */
  const patchButton = (id, p) => setButtons((list) => list.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const moveButton = (id, dir) => setButtons((list) => {
    const i = list.findIndex((b) => b.id === id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const rowSize = (idx) => {
    let n = 1;
    for (let k = idx; k > 0 && buttons[k].sameRow; k -= 1) n += 1;
    return n;
  };

  /* ── Albom ── */
  const moveAlbum = (i, dir) => setAlbum((list) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  /* ── Video: oldin sinovda yuklangan bo'lsa file_id, bo'lmasa bo'laklab yuklash ── */
  const videoFields = async () => {
    const meta = videoMetaFields(videoMeta);
    if (videoRef?.file === videoFile && videoRef.fileId) {
      return { videoFileId: videoRef.fileId, videoMethod: videoRef.method, ...meta };
    }
    const problemVideo = validateVideo(videoFile);
    if (problemVideo) throw new Error(problemVideo);
    setProgress(0);
    const uploadId = await adminApi.uploadAdVideo(videoFile, { mimeType: videoTypeOf(videoFile), onProgress: setProgress });
    setProgress(1);
    return { uploadId, ...meta };
  };

  const payload = async () => ({
    ...draftPayload(draft),
    ...(kind === 'video' ? await videoFields() : {}),
  });

  const runTest = async () => {
    setErr(''); setNote('');
    if (problem) { setErr(problem); return; }
    if (!/^\d{3,20}$/.test(testChatId.trim())) { setErr('Sinov uchun Telegram ID raqamini kiriting'); return; }
    setBusy('test');
    try {
      const r = await adminApi.testBotCampaign({ ...(await payload()), testChatId: testChatId.trim() });
      if (r.videoFileId) setVideoRef({ file: videoFile, fileId: r.videoFileId, method: r.videoMethod });
      setTested(true);
      setNote('Sinov xabari Telegramingizga yuborildi. Ko‘rinishini tekshirib, keyin hammaga yuboring.');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(null); setProgress(null);
    }
  };

  const send = async () => {
    setErr(''); setNote('');
    if (problem) { setErr(problem); return; }
    const n = audience?.reachable || 0;
    const ok = await confirm({
      title: `${n.toLocaleString('ru-RU')} ta mijozga yuborilsinmi?`,
      content: `${tested ? '' : 'Sinov yuborilmadi — avval o‘zingizga yuborib ko‘rish tavsiya etiladi. '}Yuborish fonda ketadi (taxminan ${etaMinutes(n, draft)} daqiqa), oynani yopsangiz ham davom etadi. Kerak bo‘lsa to‘xtatish va 48 soat ichida qaytarib olish mumkin.`,
      okText: 'Yuborish',
      tone: tested ? 'default' : 'warning',
    });
    if (!ok) return;
    setBusy('send');
    try {
      const created = await adminApi.createBotCampaign(await payload());
      onCreated?.(created);
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(null); setProgress(null);
    }
  };

  const sending = Boolean(busy);
  const counterTone = len > limit ? 'text-red-600' : len > limit * 0.9 ? 'text-amber-600' : 'text-muted';

  return (
    <div onClick={sending ? undefined : onClose} className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4">
      <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl w-full max-w-5xl max-h-[94vh] overflow-hidden flex flex-col" role="dialog" aria-label="Bot mijozlariga reklama" data-testid="bot-campaign-composer">
        <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-ink">Bot mijozlariga reklama</h3>
            <p className="text-xs text-muted mt-0.5">
              Botda /start bosgan <b className="text-ink">{(audience?.reachable || 0).toLocaleString('ru-RU')}</b> ta mijozning shaxsiy chatiga
            </p>
          </div>
          <button onClick={onClose} disabled={sending} className="text-muted hover:text-ink disabled:opacity-40" aria-label="Yopish"><i className="ti ti-x text-xl" /></button>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* ── Chap: tahrirlash ── */}
          <div className="min-w-0 p-4 sm:p-6 lg:border-r border-line grid grid-cols-1 gap-5 content-start">
            <div role="tablist" aria-label="Xabar turi" className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-canvas border border-line">
              {KINDS.map(([k, icon, label]) => (
                <button key={k} type="button" role="tab" aria-selected={kind === k} disabled={sending} onClick={() => setKind(k)} data-testid={`kind-${k}`}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-60 ${kind === k ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
                  <i className={`ti ${icon}`} /> <span className="hidden sm:inline">{label}</span><span className="sm:hidden text-xs">{label}</span>
                </button>
              ))}
            </div>

            {kind === 'photo' && (
              <ImageUpload value={photo} onChange={setPhoto} folder="banners" label="Rasm" aspect="16/9" fullDefault fullPreview />
            )}

            {kind === 'video' && (
              <div>
                <VideoPicker value={videoFile} onChange={(f) => { setVideoFile(f); }} disabled={sending} label="Video (MP4, MOV, WEBM — 100 MB gacha)" />
                {videoRef?.file === videoFile && videoRef?.fileId && (
                  <p className="text-[11px] text-green-700 mt-1.5"><i className="ti ti-check" /> Video Telegramga yuklangan — hammaga yuborishda qayta yuklanmaydi</p>
                )}
              </div>
            )}

            {kind === 'album' && (
              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <label className="text-sm font-medium text-ink">Albom rasmlari</label>
                  <span className={`text-xs ${album.length < 2 ? 'text-amber-600' : 'text-muted'}`}>{album.length} / {ALBUM_MAX} · kamida 2 ta</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" data-testid="album-grid">
                  {album.map((url, i) => (
                    <div key={`${url}-${i}`} className="relative rounded-xl overflow-hidden border border-line aspect-square bg-canvas group">
                      <Img src={url} w={300} className="w-full h-full object-cover" />
                      <span className="absolute top-1 left-1 text-[10px] font-semibold bg-black/55 text-white rounded-md px-1.5">{i + 1}</span>
                      <div className="absolute inset-x-0 bottom-0 flex justify-between p-1 bg-gradient-to-t from-black/60 to-transparent">
                        <div className="flex gap-0.5">
                          <button type="button" onClick={() => moveAlbum(i, -1)} disabled={i === 0} className="w-6 h-6 rounded-md bg-white/90 text-ink text-xs disabled:opacity-40" aria-label="Chapga"><i className="ti ti-chevron-left" /></button>
                          <button type="button" onClick={() => moveAlbum(i, 1)} disabled={i === album.length - 1} className="w-6 h-6 rounded-md bg-white/90 text-ink text-xs disabled:opacity-40" aria-label="O‘ngga"><i className="ti ti-chevron-right" /></button>
                        </div>
                        <button type="button" onClick={() => setAlbum((l) => l.filter((_, k) => k !== i))} className="w-6 h-6 rounded-md bg-white/90 text-red-600 text-xs" aria-label="Olib tashlash"><i className="ti ti-trash" /></button>
                      </div>
                    </div>
                  ))}
                  {album.length < ALBUM_MAX && (
                    <div className="[&_label]:hidden" data-testid="album-add">
                      <ImageUpload key={album.length} value="" onChange={(url) => url && setAlbum((l) => (l.length < ALBUM_MAX ? [...l, url] : l))} folder="banners" label="" aspect="1/1" fullDefault />
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-muted mt-1.5">Birinchi rasm albom muqovasi bo‘ladi. Tartibni strelkalar bilan o‘zgartiring.</p>
              </div>
            )}

            {/* ── Matn ── */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <label htmlFor="bc-text" className="text-sm font-medium text-ink">{kind === 'text' ? 'Matn' : 'Matn (izoh)'}</label>
                <div className="flex items-center gap-0.5" role="toolbar" aria-label="Formatlash">
                  {FORMATS.map(([tag, icon, label]) => (
                    <button key={tag} type="button" onClick={() => wrap(tag)} disabled={sending} title={label} aria-label={label}
                      className="w-8 h-8 rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-40"><i className={`ti ${icon}`} /></button>
                  ))}
                  <button type="button" onClick={() => wrap('a')} disabled={sending} title="Matn ichida havola" aria-label="Havola"
                    className="w-8 h-8 rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-40"><i className="ti ti-link" /></button>
                </div>
              </div>
              <textarea id="bc-text" ref={textRef} value={text} onChange={(e) => setText(e.target.value)} rows={6} disabled={sending}
                placeholder={'🔥 Bugun barcha lavashlarga 20% chegirma!\n\nBuyurtma berish uchun pastdagi tugmani bosing 👇'}
                className={`w-full px-3 py-2.5 rounded-xl border bg-canvas text-ink outline-none resize-y text-sm leading-relaxed ${htmlCheck.ok ? 'border-line focus:border-brand-400' : 'border-red-300 focus:border-red-400'}`} data-testid="bc-text" />
              <div className="flex items-start justify-between gap-3 mt-1">
                <p className={`text-[11px] ${htmlCheck.ok ? 'text-muted' : 'text-red-600'}`}>
                  {htmlCheck.ok
                    ? (place === 'separate' && kind !== 'album' ? 'Izoh 1024 belgidan uzun — media ostida alohida xabar bo‘lib ketadi' : 'Belgilab, yuqoridagi tugmalar bilan formatlang. Emoji ham bo‘ladi 🍽🔥')
                    : htmlCheck.error}
                </p>
                <span className={`text-[11px] tabular-nums flex-none ${counterTone}`}>{len} / {limit}</span>
              </div>
              {kind === 'text' && (
                <label className="flex items-center gap-2 text-sm text-ink mt-2 cursor-pointer">
                  <input type="checkbox" checked={linkPreview} onChange={(e) => setLinkPreview(e.target.checked)} className="w-4 h-4 accent-brand-400" />
                  Matndagi havolaning ko‘rinishini (preview) ko‘rsatish
                </label>
              )}
            </div>

            {/* ── Tugmalar ── */}
            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <label className="text-sm font-medium text-ink">Tugmalar</label>
                <span className="text-xs text-muted">{buttons.length} / {MAX_BUTTONS}</span>
              </div>
              <div className="grid grid-cols-1 gap-2" data-testid="bc-buttons">
                {buttons.map((b, i) => (
                  <div key={b.id} className={`rounded-xl border border-line p-2.5 bg-surface ${b.sameRow ? 'ml-4 sm:ml-6 border-l-4 border-l-brand-200' : ''}`}>
                    <div className="flex gap-1 items-center">
                      <input value={b.text} onChange={(e) => patchButton(b.id, { text: e.target.value })} maxLength={64} disabled={sending} placeholder="Tugma nomi" aria-label="Tugma nomi"
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-line bg-canvas text-sm outline-none focus:border-brand-400" />
                      <button type="button" onClick={() => moveButton(b.id, -1)} disabled={sending || i === 0} className="w-8 h-8 flex-none rounded-lg text-muted hover:bg-canvas disabled:opacity-30" aria-label="Yuqoriga"><i className="ti ti-arrow-up" /></button>
                      <button type="button" onClick={() => moveButton(b.id, 1)} disabled={sending || i === buttons.length - 1} className="w-8 h-8 flex-none rounded-lg text-muted hover:bg-canvas disabled:opacity-30" aria-label="Pastga"><i className="ti ti-arrow-down" /></button>
                      <button type="button" onClick={() => setButtons((l) => l.filter((x) => x.id !== b.id))} disabled={sending} className="w-8 h-8 flex-none rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-30" aria-label="Tugmani o‘chirish"><i className="ti ti-trash" /></button>
                    </div>
                    <div className="flex gap-2 items-center mt-2">
                      <select value={b.kind} onChange={(e) => patchButton(b.id, { kind: e.target.value })} disabled={sending} aria-label="Tugma turi"
                        className="flex-none px-2 py-2 rounded-lg border border-line bg-canvas text-sm outline-none focus:border-brand-400">
                        <option value="url">Havola</option>
                        <option value="app">Ilovani ochish</option>
                      </select>
                      {b.kind === 'app' ? (
                        <p className="flex-1 min-w-0 text-[12px] text-muted leading-snug"><i className="ti ti-app-window" /> LokmaGo ilovasi bot ichida ochiladi</p>
                      ) : (
                        <input value={b.url} onChange={(e) => patchButton(b.id, { url: e.target.value })} onBlur={() => patchButton(b.id, { url: normalizeLink(b.url) })} disabled={sending}
                          placeholder="t.me/... yoki https://..." aria-label="Tugma havolasi" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                          className={`flex-1 min-w-0 px-3 py-2 rounded-lg border bg-canvas text-sm outline-none focus:border-brand-400 ${b.url && !isSafeLink(normalizeLink(b.url)) ? 'border-red-300' : 'border-line'}`} />
                      )}
                    </div>
                    {i > 0 && (
                      <label className={`flex items-center gap-1.5 text-[12px] text-ink cursor-pointer select-none mt-2 w-fit ${!b.sameRow && rowSize(i - 1) >= MAX_PER_ROW ? 'opacity-40 pointer-events-none' : ''}`}>
                        <input type="checkbox" checked={b.sameRow} onChange={(e) => patchButton(b.id, { sameRow: e.target.checked })} disabled={sending} className="w-4 h-4 accent-brand-400" />
                        Oldingisi bilan yonma-yon
                      </label>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-2 flex-wrap">
                <button type="button" onClick={() => setButtons((l) => [...l, newButton()])} disabled={sending || buttons.length >= MAX_BUTTONS}
                  className="px-3 py-2 rounded-lg border border-dashed border-line text-sm text-ink hover:bg-canvas disabled:opacity-40" data-testid="bc-add-button"><i className="ti ti-plus" /> Havola tugmasi</button>
                <button type="button" onClick={() => setButtons((l) => [...l, newButton({ text: '🍽 Buyurtma berish', kind: 'app' })])} disabled={sending || buttons.length >= MAX_BUTTONS}
                  className="px-3 py-2 rounded-lg border border-dashed border-line text-sm text-ink hover:bg-canvas disabled:opacity-40"><i className="ti ti-app-window" /> Ilovani ochish tugmasi</button>
              </div>
            </div>

            <div>
              <label htmlFor="bc-title" className="block text-sm font-medium text-ink mb-1.5">Ichki nom <span className="text-muted font-normal">(faqat tarixda ko‘rinadi)</span></label>
              <input id="bc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} disabled={sending} placeholder="Masalan: Dekabr lavash aksiyasi"
                className="w-full px-3 py-2 rounded-xl border border-line bg-canvas text-sm outline-none focus:border-brand-400" />
            </div>
          </div>

          {/* ── O'ng: ko'rinish va sinov ── */}
          <div className="min-w-0 p-4 sm:p-6 bg-canvas grid grid-cols-1 gap-4 content-start">
            <div>
              <div className="text-xs text-muted mb-2">Mijoz Telegramida shunday ko‘radi:</div>
              <TelegramPreview kind={kind} text={text} photos={photos} videoFile={videoFile} buttons={buttons} />
            </div>

            <div className="rounded-xl border border-line bg-white p-3">
              <label htmlFor="bc-test" className="block text-sm font-medium text-ink">Avval o‘zingizga sinab ko‘ring</label>
              <p className="text-[11px] text-muted mt-0.5 mb-2">Telegram ID raqamingiz (botda /start bosgan bo‘lishingiz kerak). Bilmasangiz — @userinfobot dan oling.</p>
              <div className="flex gap-2">
                <input id="bc-test" value={testChatId} onChange={(e) => setTestChatId(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="123456789" disabled={sending}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-line bg-canvas text-sm outline-none focus:border-brand-400 tabular-nums" />
                <button type="button" onClick={runTest} disabled={sending} data-testid="bc-test-send"
                  className="px-3 py-2 rounded-lg border border-brand-400 text-brand-text text-sm font-medium hover:bg-brand-50 disabled:opacity-50 whitespace-nowrap">
                  {busy === 'test' ? (progress !== null && progress < 1 ? `Yuklanmoqda ${Math.round(progress * 100)}%` : 'Yuborilmoqda...') : <><i className="ti ti-send" /> Sinov</>}
                </button>
              </div>
              {tested && <p className="text-[11px] text-green-700 mt-2"><i className="ti ti-circle-check" /> Sinov yuborildi</p>}
            </div>
          </div>
        </div>

        {(err || note) && (
          <div className={`px-5 sm:px-6 py-2.5 text-sm border-t ${err ? 'bg-red-50 text-red-700 border-red-100' : 'bg-green-50 text-green-800 border-green-100'}`} role={err ? 'alert' : 'status'}>{err || note}</div>
        )}
        {busy && progress !== null && (
          <div className="h-1 bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="h-1 bg-brand-400 transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}

        <div className="px-5 sm:px-6 py-4 border-t border-line flex gap-3 items-center">
          <button onClick={onClose} disabled={sending} className="flex-none px-4 sm:px-5 py-2.5 border border-line text-muted rounded-xl hover:bg-canvas disabled:opacity-40">Bekor</button>
          <div className="flex-1 min-w-0 text-[12px] text-amber-700 truncate hidden sm:block">{problem && !err ? problem : ''}</div>
          <button onClick={send} disabled={sending || !audience?.reachable} data-testid="bc-send"
            className="flex-1 sm:flex-none min-w-0 truncate bg-brand-400 text-brand-text font-medium px-4 sm:px-5 py-2.5 rounded-xl hover:bg-brand-600 hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap">
            {busy === 'send'
              ? (progress !== null && progress < 1 ? `Video yuklanmoqda ${Math.round(progress * 100)}%` : 'Boshlanmoqda...')
              : <><i className="ti ti-speakerphone" /> <span className="sm:hidden">Yuborish · {(audience?.reachable || 0).toLocaleString('ru-RU')}</span><span className="hidden sm:inline">{(audience?.reachable || 0).toLocaleString('ru-RU')} ta mijozga yuborish</span></>}
          </button>
        </div>
      </div>
    </div>
  );
}
