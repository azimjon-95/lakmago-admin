import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import {
  prepareIcon, previewData, masterToPng, masterFromBytes, platformPreviews, buildIosPack, buildAndroidPack, saveBytes, edgeColor, toHex,
} from '@/lib/appIconAssets';

/*
 * ═══════════════════════════════════════════════════════════
 * ILOVA IKONKASI — bayram / fasl bo'yicha (iPhone va Android ilova)
 * ═══════════════════════════════════════════════════════════
 * Server: /api/admin/app-icons (faqat bosh admin). Ilova: GET /api/v1/app/icon — ochilganda va oldingi planga qaytganda.
 *
 * Muhim (Apple/Google qoidasi): telefon ekranidagi ikonkani faqat ILOVA ICHIGA qo'shilgan rasmga almashtirish mumkin.
 * Shu sababli yangi yuklangan ikonka keyingi do'kon versiyasi chiqquncha "kutilmoqda" — server unga ega bo'lmagan
 * ilovalarga uni yubormaydi (keyingi mos fasl yoki taqvim ishlaydi). iPhone ikonka almashganda tizim bir qisqa
 * xabar ko'rsatadi — bu Apple talabi, uni o'chirib bo'lmaydi.
 */
const FIELD = 'inp !w-full min-w-0 max-w-full !text-base sm:!text-sm';
const REASON = {
  off: 'Rejim o‘chiq — doim asosiy ikonka', manual: 'Qo‘lda tanlangan', 'manual-unsupported': 'Qo‘lda tanlangani ilovada hali yo‘q — asosiy',
  season: 'Fasl', unsupported: 'Fasldagi ikonka ilovada hali yo‘q — asosiy', none: 'Mos fasl yo‘q — asosiy',
  'calendar:spring': 'Taqvim: bahor', 'calendar:summer': 'Taqvim: yoz', 'calendar:autumn': 'Taqvim: kuz', 'calendar:winter': 'Taqvim: qish (asosiy)',
  'calendar:newyear': 'Taqvim: Yangi yil', 'calendar:ramadan': 'Taqvim: Ramazon / Ro‘za hayit', 'calendar:eid-al-adha': 'Taqvim: Qurbon hayit',
};
const MODES = [
  ['auto', 'Avtomatik', 'Fasllar bo‘yicha; fasl bo‘lmagan kunlar — taqvim'],
  ['manual', 'Qo‘lda', 'Tanlangan ikonka hozir va doim'],
  ['off', 'O‘chiq', 'Doim asosiy ikonka'],
];
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const fmtDay = (iso, yearly) => { const [y, m, d] = iso.split('-').map(Number); return `${d}-${MONTHS[m - 1]}${yearly ? '' : ` ${y}`}`; };
const fmtTime = (d) => (d ? new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' }) : '');
const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());

function Icon({ theme, size = 44 }) {
  return theme?.image
    ? <img src={theme.image} alt="" width={size} height={size} className="shrink-0 rounded-[22%] object-cover shadow-sm ring-1 ring-black/5" style={{ width: size, height: size }} />
    : <span className="grid shrink-0 place-items-center rounded-[22%] bg-canvas text-muted" style={{ width: size, height: size }}><i className="ti ti-photo" /></span>;
}

export function AppIconsPage() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { adminApi.getAppIcons().then(setD).catch((e) => setErr(e.message)); }, []);

  // Har bir o'zgarish: server to'liq holatni qaytaradi (jadval, bugungi ikonka) — sahifa doim server bilan bir xil
  const run = useCallback(async (fn, okText) => {
    setBusy(true); setMsg(null);
    try { setD(await fn()); if (okText) setMsg({ text: okText }); return true; } catch (e) { if (e.fresh) setD(e.fresh); setMsg({ err: true, text: e.message }); return false; } finally { setBusy(false); }
  }, []);

  const byKey = useMemo(() => Object.fromEntries((d?.themes || []).map((t) => [t.key, t])), [d]);

  if (err) return <div className="p-6"><div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">Yuklab bo‘lmadi: {err}</div></div>;
  if (!d) return <div className="p-6 text-sm text-muted">Yuklanmoqda...</div>;

  const today = d.today;
  const todayTheme = byKey[today.theme];

  return (
    <div className="flex-1 min-w-0 max-w-4xl p-4 sm:p-6">
      <div className="mb-4">
        <h1 className="text-lg font-semibold text-ink sm:text-xl">Ilova ikonkasi</h1>
        <p className="mt-0.5 text-xs text-muted sm:text-sm">Telefon ekranidagi Lokma Go ikonkasi bayram va fasllarga qarab o‘zi almashadi. Bu yerda qachon qaysi biri bo‘lishini belgilaysiz.</p>
      </div>

      {/* Hozir + Yuborish */}
      <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid="icon-now">
        <div className="flex flex-wrap items-center gap-4">
          <Icon theme={todayTheme} size={72} />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted">Bugun telefonlarda</div>
            <div className="text-lg font-bold text-ink">{todayTheme?.name || today.theme}</div>
            <div className="text-xs text-muted">{today.reason === 'season' ? `Fasl: ${today.seasonName}` : REASON[today.reason] || today.reason}</div>
          </div>
          <div className="w-full sm:w-auto">
            <button type="button" disabled={busy} onClick={() => run(adminApi.publishAppIcon, 'Yuborildi. Ilovalar keyingi ochilishda (yoki ekranga qaytganda) yangilaydi.')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-400 px-5 py-2.5 text-sm font-semibold text-brand-text disabled:opacity-50 sm:w-auto">
              <i className="ti ti-send" /> Yuborish
            </button>
            <div className="mt-1 text-center text-[11px] text-muted sm:text-right">v{d.config.version}{d.config.publishedAt ? ` · ${fmtTime(d.config.publishedAt)}` : ''}</div>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-snug text-muted">
          O‘zgarishlar saqlanishi bilan kuchga kiradi; “Yuborish” ilovalarni darhol qayta so‘rashga majbur qiladi. Ikonka ilova ochilganda yoki
          ekranga qaytganda almashadi (fonda almashtirishga Apple ruxsat bermaydi). Ruxsat so‘ralmaydi; iPhone almashgan paytda bir qisqa
          “ikonka o‘zgartirildi” xabarini ko‘rsatadi — bu Apple talabi.
        </p>
      </section>

      {msg && <div className={`mb-4 rounded-lg px-3 py-2 text-sm ${msg.err ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>{msg.text}</div>}

      <ModeCard d={d} themes={d.themes} busy={busy} run={run} />
      <SeasonsCard d={d} byKey={byKey} busy={busy} run={run} />
      <TimelineCard d={d} byKey={byKey} />
      <ThemesCard d={d} busy={busy} run={run} />
    </div>
  );
}

function ModeCard({ d, themes, busy, run }) {
  const c = d.config;
  const set = (patch, ok) => run(() => adminApi.updateAppIconConfig(patch), ok);
  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-ink">Rejim</h2>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {MODES.map(([k, l, hint]) => (
          <button key={k} type="button" disabled={busy} aria-pressed={c.mode === k}
            onClick={() => c.mode !== k && set(k === 'manual' ? { mode: k, manualTheme: c.manualTheme || 'default' } : { mode: k }, 'Rejim saqlandi')}
            className={`rounded-xl border p-3 text-left ${c.mode === k ? 'border-brand-400 bg-brand-400/10' : 'border-line'}`}>
            <div className="text-sm font-semibold text-ink">{l}</div>
            <div className="mt-0.5 text-[11px] leading-snug text-muted">{hint}</div>
          </button>
        ))}
      </div>
      {c.mode === 'manual' && (
        <div className="mt-3">
          <div className="mb-1.5 text-xs text-muted">Qaysi ikonka</div>
          <ThemePicker themes={themes} value={c.manualTheme} onChange={(k) => set({ manualTheme: k }, 'Ikonka tanlandi')} />
        </div>
      )}
      {c.mode === 'auto' && (
        <label className="mt-3 flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" className="mt-0.5 h-4 w-4" checked={c.calendarFallback} disabled={busy} onChange={(e) => set({ calendarFallback: e.target.checked })} />
          <span>Fasl belgilanmagan kunlarda o‘rnatilgan taqvim ishlasin
            <span className="block text-[11px] leading-snug text-muted">Bahor (mar–may), yoz (iyun–avg), kuz (sen–noy), Yangi yil (15-dek – 14-yan), Ramazon va hayitlar (hijriy taqvim bo‘yicha o‘zi). O‘chirilsa — faqat sizning fasllaringiz, qolgan kunlar asosiy ikonka.</span>
          </span>
        </label>
      )}
    </section>
  );
}

function ThemePicker({ themes, value, onChange, allowPending = true }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {themes.filter((t) => !t.archived && (allowPending || t.builtIn)).map((t) => (
        <button key={t.key} type="button" onClick={() => onChange(t.key)} aria-pressed={value === t.key}
          className={`flex flex-col items-center gap-1 rounded-xl border p-2 ${value === t.key ? 'border-brand-400 bg-brand-400/10 ring-2 ring-brand-400/40' : 'border-line'}`}>
          <Icon theme={t} size={44} />
          <span className="line-clamp-1 text-[11px] font-medium text-ink">{t.name}</span>
          {!t.builtIn && <span className="text-[10px] leading-none text-amber-700">yangi build</span>}
        </button>
      ))}
    </div>
  );
}

const EMPTY = () => ({ name: '', theme: 'spring', from: todayISO(), to: todayISO(), yearly: false, priority: 50 });

function SeasonsCard({ d, byKey, busy, run }) {
  const [edit, setEdit] = useState(null); // null | 'new' | id
  const [f, setF] = useState(EMPTY);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const open = (s) => { setEdit(s ? s.id : 'new'); setF(s ? { name: s.name, theme: s.theme, from: s.from, to: s.to, yearly: s.yearly, priority: s.priority } : EMPTY()); };
  const save = async () => {
    const body = { ...f, priority: Number(f.priority) };
    const ok = await run(() => (edit === 'new' ? adminApi.createAppIconSeason(body) : adminApi.updateAppIconSeason(edit, body)), edit === 'new' ? 'Fasl qo‘shildi' : 'Fasl saqlandi');
    if (ok) setEdit(null);
  };
  const conflictIds = new Set(d.conflicts.flatMap((x) => [x.a, x.b]));
  const pending = f.theme && byKey[f.theme] && !byKey[f.theme].builtIn;

  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid="icon-seasons">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Fasllar va bayramlar</h2>
        {edit === null && (
          <button type="button" onClick={() => open(null)} className="flex items-center gap-1.5 rounded-lg bg-canvas px-3 py-1.5 text-xs font-semibold text-ink">
            <i className="ti ti-plus" /> Fasl qo‘shish
          </button>
        )}
      </div>

      {d.conflicts.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-800">
          {d.conflicts.map((x) => <div key={`${x.a}:${x.b}`}>“{x.names[0]}” va “{x.names[1]}” {fmtDay(x.first)} dan ustma-ust tushadi va ustuvorligi teng — qisqarog‘i ko‘rsatiladi. Aniq bo‘lishi uchun ustuvorlikni farqli qiling.</div>)}
        </div>
      )}

      {edit !== null && (
        <div className="mt-3 space-y-3 rounded-xl bg-canvas p-3 sm:p-4">
          <label className="block"><span className="mb-1 block text-xs text-muted">Nomi</span>
            <input className={FIELD} value={f.name} onChange={set('name')} placeholder="Navro‘z" maxLength={60} /></label>
          <div><span className="mb-1 block text-xs text-muted">Ikonka</span>
            <ThemePicker themes={d.themes} value={f.theme} onChange={set('theme')} /></div>
          {pending && <p className="text-[11px] leading-snug text-amber-700">Bu ikonka hali ilovaga qo‘shilmagan: telefonlarda keyingi do‘kon versiyasidan keyin ko‘rinadi. Ungacha shu kunlarda keyingi mos fasl yoki taqvim ishlaydi.</p>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Boshlanishi</span>
              <input type="date" className={FIELD} value={f.from} onChange={set('from')} /></label>
            <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Tugashi (shu kun ham kiradi)</span>
              <input type="date" className={FIELD} value={f.to} onChange={set('to')} /></label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.yearly} onChange={set('yearly')} />
              <span>Har yili takrorlansin<span className="block text-[11px] text-muted">Faqat oy va kun hisobga olinadi (Ramazon kabi siljiydigan bayramga emas)</span></span>
            </label>
            <label className="block"><span className="mb-1 block text-xs text-muted">Ustuvorlik (0–100) — ustma-ust tushsa kattasi</span>
              <input className={FIELD} inputMode="numeric" value={f.priority} onChange={set('priority')} /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={save} className="rounded-xl bg-brand-400 px-5 py-2.5 text-sm font-semibold text-brand-text disabled:opacity-50">{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
            <button type="button" onClick={() => setEdit(null)} className="rounded-xl bg-surface px-4 py-2.5 text-sm font-semibold text-muted ring-1 ring-line">Bekor qilish</button>
          </div>
        </div>
      )}

      {d.seasons.length === 0 && edit === null ? (
        <div className="mt-3 rounded-xl border border-dashed border-line py-6 text-center text-sm text-muted">
          Hozircha fasl yo‘q — o‘rnatilgan taqvim ishlayapti. Masalan “Navro‘z” uchun bahor ikonkasini 15–25-mart qilib qo‘shing.
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {d.seasons.map((s) => {
            const past = !s.yearly && s.to < todayISO();
            return (
              <li key={s.id} className={`flex flex-wrap items-center gap-3 py-2.5 ${!s.active || past ? 'opacity-55' : ''}`}>
                <Icon theme={byKey[s.theme]} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink">
                    {s.name}
                    {s.yearly && <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-muted">har yili</span>}
                    {past && <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-muted">tugagan</span>}
                    {conflictIds.has(s.id) && <i className="ti ti-alert-triangle text-amber-600" title="Ustma-ust tushadi" />}
                  </div>
                  <div className="text-xs text-muted">{fmtDay(s.from, s.yearly)} — {fmtDay(s.to, s.yearly)} · ustuvorlik {s.priority} · {byKey[s.theme]?.name || s.theme}</div>
                </div>
                <div className="flex items-center gap-1">
                  <label className="mr-1 flex items-center gap-1.5 text-xs text-muted">
                    <input type="checkbox" className="h-4 w-4" checked={s.active} disabled={busy} onChange={(e) => run(() => adminApi.updateAppIconSeason(s.id, { active: e.target.checked }))} />
                    Faol
                  </label>
                  <button type="button" aria-label="Tahrirlash" onClick={() => open(s)} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-canvas"><i className="ti ti-pencil" /></button>
                  <button type="button" aria-label="O‘chirish" disabled={busy}
                    onClick={() => window.confirm(`“${s.name}” faslini o‘chirasizmi?`) && run(() => adminApi.deleteAppIconSeason(s.id), 'Fasl o‘chirildi')}
                    className="grid h-9 w-9 place-items-center rounded-lg text-red-500 hover:bg-red-50"><i className="ti ti-trash" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TimelineCard({ d, byKey }) {
  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-ink">Keyingi 12 oy</h2>
      <p className="mt-0.5 text-xs text-muted">Hozirgi sozlamalar bo‘yicha telefonlarda qachon qaysi ikonka bo‘ladi.</p>
      <ol className="mt-3 space-y-1.5">
        {d.timeline.map((x) => (
          <li key={`${x.from}-${x.theme}`} className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2">
            <Icon theme={byKey[x.theme]} size={32} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink">{fmtDay(x.from)} — {fmtDay(x.to)}</div>
              <div className="truncate text-[11px] text-muted">{byKey[x.theme]?.name || x.theme} · {x.reason === 'season' ? `fasl “${x.seasonName}”` : (REASON[x.reason] || x.reason)}</div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

const PACK_NOTE = 'Istalgan rasm yuklang — o‘zi kvadratga kesiladi va iOS hamda Android talablariga mos alohida paketlarga (.zip) yig‘iladi.';

/** iOS (alfasiz, yumaloq maska) va Android (adaptive, doira) ko'rinishi + paketni yuklab olish tugmalari */
function PackPanel({ pv, bg, onBg, hasAlpha, warnings = [], keyName, onPack, packBusy }) {
  return (
    <div className="space-y-2.5 rounded-xl bg-surface p-3 ring-1 ring-line" data-testid="icon-pack">
      <div className="flex items-start gap-4">
        <figure className="text-center">
          <img src={pv.ios} alt="" width={64} height={64} className="h-16 w-16 rounded-[22.37%] shadow-sm ring-1 ring-black/5" />
          <figcaption className="mt-1 text-[11px] font-semibold text-ink">iOS</figcaption>
          <div className="text-[10px] leading-tight text-muted">1024 · alfasiz</div>
        </figure>
        <figure className="text-center">
          <img src={pv.android} alt="" width={64} height={64} className="h-16 w-16 rounded-full shadow-sm ring-1 ring-black/5" />
          <figcaption className="mt-1 text-[11px] font-semibold text-ink">Android</figcaption>
          <div className="text-[10px] leading-tight text-muted">adaptive · 512</div>
        </figure>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!keyName || !!packBusy} onClick={() => onPack('ios')} className="rounded-lg bg-canvas px-3 py-2 text-xs font-semibold text-ink ring-1 ring-line disabled:opacity-50">
              <i className="ti ti-brand-apple" /> {packBusy === 'ios' ? 'Tayyorlanmoqda…' : 'iOS paketi (.zip)'}
            </button>
            <button type="button" disabled={!keyName || !!packBusy} onClick={() => onPack('android')} className="rounded-lg bg-canvas px-3 py-2 text-xs font-semibold text-ink ring-1 ring-line disabled:opacity-50">
              <i className="ti ti-brand-android" /> {packBusy === 'android' ? 'Tayyorlanmoqda…' : 'Android paketi (.zip)'}
            </button>
          </div>
          {!keyName && <p className="text-[11px] text-muted">Paket nomlari uchun avval kalitni yozing.</p>}
        </div>
      </div>
      {hasAlpha && (
        <label className="flex items-center gap-2 text-[11px] text-muted">
          iOS / Android fon rangi
          <input type="color" value={bg} onChange={(e) => onBg(e.target.value.toUpperCase())} className="h-7 w-10 cursor-pointer rounded border border-line bg-transparent p-0.5" />
          <span className="font-mono">{bg}</span>
        </label>
      )}
      {warnings.map((w) => <p key={w} className="text-[11px] leading-snug text-amber-700">⚠ {w}</p>)}
    </div>
  );
}

function ThemesCard({ d, busy, run }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ key: '', name: '' });
  const [prep, setPrep] = useState(null);       // { master (canvas 1024), info }
  const [bg, setBg] = useState('');             // '' = rasm chetidan avtomatik
  const [working, setWorking] = useState(false);
  const [packBusy, setPackBusy] = useState('');
  const [fileErr, setFileErr] = useState('');
  const bgEff = bg || prep?.info.bg || '#FFFFFF';
  const pv = useMemo(() => (prep ? platformPreviews(prep.master, bgEff) : null), [prep, bgEff]);

  const load = async (file) => {
    setFileErr(''); setWorking(true);
    try { return await prepareIcon(file); } catch (x) { setFileErr(x.message); return null; } finally { setWorking(false); }
  };
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const p = await load(file);
    if (p) { setPrep(p); setBg(''); }
  };
  const reset = () => { setAdding(false); setF({ key: '', name: '' }); setPrep(null); setBg(''); setFileErr(''); };

  // Yangi ikonka: kichik ko'rinish (JSON) + asl 1024 PNG (xom bayt) — katta so'rov JSON limitiga tushmaydi
  const uploadMaster = async (key, p) => {
    const bytes = await masterToPng(p.master);
    try { return await adminApi.putAppIconMaster(key, bytes); } catch (e) {
      let fresh = null; try { fresh = await adminApi.getAppIcons(); } catch { /* jim */ }
      const er = new Error(`Ikonka saqlandi, lekin asl rasm yuklanmadi: ${e.message}. Ro‘yxatdagi “Asl rasmni yuklash” bilan qayta urining.`); er.fresh = fresh; throw er;
    }
  };
  const save = async () => {
    const key = f.key.trim().toLowerCase();
    const ok = await run(async () => {
      await adminApi.createAppIconTheme({ key, name: f.name, image: previewData(prep.master, bgEff) });
      return uploadMaster(key, prep);
    }, 'Ikonka qo‘shildi');
    if (ok) reset();
  };
  const replaceImage = async (t, e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const p = await load(file); if (!p) return;
    await run(async () => {
      await adminApi.updateAppIconTheme(t.key, { image: previewData(p.master, p.info.bg) });
      return uploadMaster(t.key, p);
    }, 'Rasm yangilandi');
  };

  const download = async (kind, master, { key, name, bg: bgHex }, tag) => {
    setPackBusy(tag); setFileErr('');
    try {
      const o = { key, name: name || key, bg: bgHex };
      saveBytes(kind === 'ios' ? await buildIosPack(master, o) : await buildAndroidPack(master, o), `lokmago-${key}-${kind}.zip`);
    } catch (x) { setFileErr(x.message || 'Paketni tayyorlab bo‘lmadi'); } finally { setPackBusy(''); }
  };
  const themePack = async (t, kind) => {
    setPackBusy(`${t.key}:${kind}`); setFileErr('');
    try {
      const blob = await adminApi.getAppIconMaster(t.key);
      const master = await masterFromBytes(new Uint8Array(await blob.arrayBuffer()));
      const o = { key: t.key, name: t.name, bg: toHex(edgeColor(master)) };
      saveBytes(kind === 'ios' ? await buildIosPack(master, o) : await buildAndroidPack(master, o), `lokmago-${t.key}-${kind}.zip`);
    } catch (x) { setFileErr(x.message || 'Paketni tayyorlab bo‘lmadi'); } finally { setPackBusy(''); }
  };

  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid="icon-themes">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Ikonkalar</h2>
        {!adding && <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1.5 rounded-lg bg-canvas px-3 py-1.5 text-xs font-semibold text-ink"><i className="ti ti-upload" /> Yangi ikonka</button>}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {d.themes.map((t) => (
          <div key={t.key} className={`rounded-xl border border-line p-2.5 ${t.archived ? 'opacity-50' : ''}`}>
            <div className="flex items-center gap-3">
              <Icon theme={t} size={48} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-ink">{t.name}</div>
                <div className={`text-[11px] leading-tight ${t.builtIn ? 'text-green-700' : 'text-amber-700'}`}>{t.builtIn ? 'Ilovada bor' : 'Keyingi ilova versiyasida'}</div>
                {t.key !== 'default' && (
                  <button type="button" disabled={busy} onClick={() => run(() => adminApi.updateAppIconTheme(t.key, { archived: !t.archived }))} className="mt-0.5 text-[11px] font-semibold text-muted underline-offset-2 hover:underline">
                    {t.archived ? 'Qaytarish' : 'Arxivlash'}
                  </button>
                )}
              </div>
            </div>
            {!t.builtIn && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {t.hasMaster && ['ios', 'android'].map((k) => (
                  <button key={k} type="button" disabled={!!packBusy} onClick={() => themePack(t, k)} className="rounded-md bg-canvas px-2.5 py-1.5 text-[11px] font-semibold text-ink ring-1 ring-line disabled:opacity-50">
                    {packBusy === `${t.key}:${k}` ? '…' : <><i className={`ti ti-brand-${k === 'ios' ? 'apple' : 'android'}`} /> {k === 'ios' ? 'iOS' : 'Android'} (.zip)</>}
                  </button>
                ))}
                <label className="cursor-pointer rounded-md bg-canvas px-2.5 py-1.5 text-[11px] font-semibold text-muted ring-1 ring-line">
                  {t.hasMaster ? 'Rasmni almashtirish' : 'Asl rasmni yuklash'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy || working} onChange={(e) => replaceImage(t, e)} />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>

      {adding && (
        <div className="mt-3 space-y-3 rounded-xl bg-canvas p-3 sm:p-4">
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-800">
            Telefon ikonkasi ilova ichida bo‘lishi shart (Apple/Google qoidasi). Yangi ikonka shu yerda saqlanadi va jadvalga qo‘yish mumkin,
            lekin telefonlarda faqat u qo‘shilgan keyingi ilova versiyasidan keyin ko‘rinadi. Dasturchiga kalitni ayting: <b>{f.key || 'navruz'}</b> va
            pastdagi iOS / Android paketlarini bering.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block text-xs text-muted">Nomi</span>
              <input className={FIELD} value={f.name} maxLength={40} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="Navro‘z" /></label>
            <label className="block"><span className="mb-1 block text-xs text-muted">Kalit (lotin, kichik harf)</span>
              <input className={FIELD} value={f.key} maxLength={24} autoCapitalize="none" onChange={(e) => setF((s) => ({ ...s, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') }))} placeholder="navruz" /></label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-xl bg-surface px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-line">
              {working ? 'Tayyorlanmoqda…' : prep ? 'Boshqa rasm' : 'Rasm tanlash'} <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={working} onChange={pick} />
            </label>
            <span className="min-w-0 flex-1 text-[11px] leading-snug text-muted">{PACK_NOTE} Eng yaxshisi — kvadrat 1024×1024.</span>
          </div>
          {prep && pv && (
            <PackPanel pv={pv} bg={bgEff} onBg={setBg} hasAlpha={prep.info.hasAlpha} warnings={prep.info.warnings} keyName={f.key}
              packBusy={packBusy} onPack={(k) => download(k, prep.master, { key: f.key, name: f.name, bg: bgEff }, k)} />
          )}
          {fileErr && <p className="text-xs text-red-600">{fileErr}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={busy || working || !prep || !f.name || !f.key} onClick={save} className="rounded-xl bg-brand-400 px-5 py-2.5 text-sm font-semibold text-brand-text disabled:opacity-50">Saqlash</button>
            <button type="button" onClick={reset} className="rounded-xl bg-surface px-4 py-2.5 text-sm font-semibold text-muted ring-1 ring-line">Bekor qilish</button>
          </div>
        </div>
      )}
      {!adding && fileErr && <p className="mt-2 text-xs text-red-600">{fileErr}</p>}
    </section>
  );
}
