import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';

/*
 * ═══ TAKSI ORQALI YETKAZISH (faqat bosh admin) ═══
 * Tanlangan restoranlarning taomlarini jadvalga ko'ra ONLAYN TAKSI yetkazadi: har kuni «yonadi» soatida boshlanadi,
 * «o'chadi» soatida tugaydi (masalan 22:00 → ertasi 07:00), N oy davomida. O'chganda ilova avvalgidek ishlaydi.
 * Yonib turganda mijoz savatda va restoran sahifasida «taksida yetkaziladi» ni ko'radi, yetkazish puli SHU yerdagi
 * tarifdan hisoblanadi (boshlang'ich narx + bepul masofadan keyin har km; ixtiyoriy min/max).
 * Server: lakmago-server services/taxiDelivery.js (yagona hisob). Soat — Toshkent vaqti.
 */
const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} so‘m`;
const TZ = 'Asia/Tashkent';
const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ymdLabel = (s) => { const [y, m, d] = String(s || '').split('-'); return y ? `${d}.${m}.${y}` : '—'; };
const toMin = (s) => { const m = /^(\d{2}):(\d{2})$/.exec(s || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// Server bilan bir xil: startsOn dan `months` oy keyingi sananing oldingi kuni (faqat ko'rsatish uchun; saqlashda server hisoblaydi)
function endOfPeriod(startsOn, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startsOn || '');
  const n = Math.round(Number(months));
  if (!m || !(n >= 1)) return '';
  const y = Number(m[1]); const mo = Number(m[2]) - 1 + n; const day = Number(m[3]);
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const next = new Date(Date.UTC(y, mo, Math.min(day, last)));
  next.setUTCDate(next.getUTCDate() - 1);
  return next.toISOString().slice(0, 10);
}
const empty = () => ({
  name: '', restaurantIds: [], startTime: '22:00', endTime: '07:00', startsOn: todayYmd(), months: '3',
  basePrice: '15000', freeKm: '1', perKm: '2000', minFee: '0', maxFee: '0', maxDistanceKm: '0', showNotice: true, isActive: true,
});
const num = (v) => Number(String(v).replace(/\s/g, '').replace(',', '.'));

function stateOf(r, today) {
  if (!r.isActive) return { key: 'off', label: 'O‘chirilgan', cls: 'bg-gray-100 text-gray-600' };
  if (r.activeNow) return { key: 'on', label: 'Hozir yonib turibdi', cls: 'bg-green-100 text-green-700' };
  if (today < r.startsOn) return { key: 'wait', label: `Boshlanadi: ${ymdLabel(r.startsOn)}`, cls: 'bg-blue-50 text-blue-700' };
  if (today > r.endsOn) return { key: 'end', label: 'Davr tugagan', cls: 'bg-gray-100 text-gray-600' };
  return { key: 'idle', label: `Kutmoqda · ${r.startTime} da yonadi`, cls: 'bg-amber-50 text-amber-700' };
}

/* ── Mobil-birinchi kichik bo'laklar ─────────────────────────────────────────────────────────── */
const TIME_PRESETS = [['22:00', '07:00'], ['20:00', '08:00'], ['00:00', '06:00'], ['18:00', '23:00']];
const MONTH_PRESETS = [1, 3, 6, 12];

function Switch({ checked, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 rounded-full flex-none transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 disabled:opacity-50 ${checked ? 'bg-green-500' : 'bg-gray-300'}`}>
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all duration-200 ${checked ? 'left-[30px]' : 'left-1'}`} />
    </button>
  );
}

// 24 soatlik chiziq: taksi ishlaydigan qism to'q sariq (tun o'tishi ikki bo'lakka bo'linadi)
function DayBar({ start, end, className = '' }) {
  const a = toMin(start); const b = toMin(end);
  let segs = [];
  if (a !== null && b !== null && a !== b) segs = b > a ? [[a, b]] : [[a, 1440], [0, b]];
  return (
    <div className={className} aria-hidden="true">
      <div className="relative h-2.5 rounded-full bg-gray-200 overflow-hidden">
        {segs.map(([x, y], k) => <span key={k} className="absolute inset-y-0 bg-brand-400" style={{ left: `${(x / 1440) * 100}%`, width: `${((y - x) / 1440) * 100}%` }} />)}
      </div>
      <div className="flex justify-between text-[10px] text-muted mt-1 tabular-nums"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
    </div>
  );
}

function Section({ icon, title, hint, children }) {
  return (
    <section className="bg-surface border border-line rounded-2xl p-4">
      <header className="flex items-center gap-2.5 mb-3">
        <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center flex-none"><i className={`ti ${icon} text-lg`} /></span>
        <div className="min-w-0">
          <h4 className="text-[15px] font-semibold text-ink leading-tight">{title}</h4>
          {hint && <p className="text-xs text-muted leading-snug">{hint}</p>}
        </div>
      </header>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

const fieldCls = 'block w-full min-w-0 max-w-full h-12 px-3 rounded-xl border border-line bg-white text-base text-ink text-left appearance-none [-webkit-appearance:none] focus:outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-400/30';
function Field({ label, unit, children }) {
  return (
    <label className="block min-w-0">
      <span className="block text-xs font-medium text-muted mb-1">{label}</span>
      <span className="relative block">
        {children}
        {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{unit}</span>}
      </span>
    </label>
  );
}

export function TaxiDeliveryPage() {
  const [rules, setRules] = useState([]);
  const [rests, setRests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(null);   // { mode, id?, data }
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { const r = await adminApi.getTaxiRules(); setRules(r.rules || []); setRests(r.restaurants || []); }
    catch (e) { setErr(e.message || 'Yuklab bo‘lmadi'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Holat belgisi (yonib turibdi / kutmoqda) soat o'tishi bilan o'zgaradi — har daqiqada yangilaymiz
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) load(); }, 60000); return () => clearInterval(t); }, [load]);

  const restById = useMemo(() => new Map(rests.map((r) => [r.id, r])), [rests]);
  const today = todayYmd();

  const openNew = () => { setQ(''); setErr(''); setEditing({ mode: 'new', data: empty() }); };
  const openEdit = (r) => {
    setQ(''); setErr('');
    setEditing({ mode: 'edit', id: r.id, data: {
      name: r.name, restaurantIds: [...r.restaurantIds], startTime: r.startTime, endTime: r.endTime, startsOn: r.startsOn, months: String(r.months),
      basePrice: String(r.basePrice), freeKm: String(r.freeKm), perKm: String(r.perKm), minFee: String(r.minFee), maxFee: String(r.maxFee),
      maxDistanceKm: String(r.maxDistanceKm), showNotice: r.showNotice !== false, isActive: r.isActive,
    } });
  };
  const setData = (patch) => { setErr(''); setEditing((ed) => ({ ...ed, data: { ...ed.data, ...patch } })); };

  const save = async () => {
    const d = editing.data;
    const body = {
      name: d.name.trim(), restaurantIds: d.restaurantIds, startTime: d.startTime, endTime: d.endTime, startsOn: d.startsOn, months: Math.round(num(d.months)),
      basePrice: Math.round(num(d.basePrice)), freeKm: num(d.freeKm), perKm: Math.round(num(d.perKm)),
      minFee: Math.round(num(d.minFee)), maxFee: Math.round(num(d.maxFee)), maxDistanceKm: num(d.maxDistanceKm), showNotice: !!d.showNotice, isActive: !!d.isActive,
    };
    if (!body.name) { setErr('Jadval nomini kiriting'); return; }
    if (!body.restaurantIds.length) { setErr('Kamida bitta restoranni tanlang'); return; }
    if (toMin(body.startTime) === null || toMin(body.endTime) === null) { setErr('Yonish va o‘chish soatini kiriting'); return; }
    if (body.startTime === body.endTime) { setErr('Yonish va o‘chish vaqti bir xil bo‘lmasin'); return; }
    if (!body.startsOn) { setErr('Boshlanish sanasini tanlang'); return; }
    if (!Number.isInteger(body.months) || body.months < 1 || body.months > 24) { setErr('Davomiylik 1 – 24 oy oralig‘ida bo‘lsin'); return; }
    for (const [k, label] of [['basePrice', 'Boshlang‘ich narx'], ['freeKm', 'Bepul masofa'], ['perKm', 'Har km narxi'], ['minFee', 'Eng kam narx'], ['maxFee', 'Eng ko‘p narx'], ['maxDistanceKm', 'Eng uzoq masofa']]) {
      if (!Number.isFinite(body[k]) || body[k] < 0) { setErr(`${label} noto‘g‘ri`); return; }
    }
    if (body.maxFee > 0 && body.minFee > body.maxFee) { setErr('Eng kam narx eng ko‘p narxdan katta bo‘lmasin'); return; }
    if (body.maxFee > 0 && body.basePrice > body.maxFee) { setErr('Boshlang‘ich narx eng ko‘p narxdan katta bo‘lmasin'); return; }
    setBusy(true); setErr('');
    try {
      if (editing.mode === 'new') await adminApi.createTaxiRule(body);
      else await adminApi.updateTaxiRule(editing.id, body);
      setEditing(null); await load();
    } catch (e) { setErr(e.message || 'Saqlab bo‘lmadi'); }
    finally { setBusy(false); }
  };

  const toggle = async (r) => {
    try { await adminApi.updateTaxiRule(r.id, { isActive: !r.isActive }); await load(); }
    catch (e) { setErr(e.message); }
  };
  const remove = async (r) => {
    const ok = await confirm({ title: 'Jadval o‘chirilsinmi?', content: `«${r.name}» o‘chadi — restoranlar darhol avvalgi yetkazish holatiga qaytadi.`, okText: 'O‘chirish', tone: 'danger' });
    if (!ok) return;
    try { await adminApi.deleteTaxiRule(r.id); await load(); }
    catch (e) { setErr(e.message); }
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rests.filter((r) => r.name.toLowerCase().includes(s)) : rests;
  }, [rests, q]);
  const selected = new Set(editing?.data.restaurantIds || []);
  const toggleRest = (id) => setData({ restaurantIds: selected.has(id) ? [...selected].filter((x) => x !== id) : [...selected, id] });
  const selectShown = () => setData({ restaurantIds: [...new Set([...selected, ...shown.map((r) => r.id)])] });
  const clearShown = () => { const ids = new Set(shown.map((r) => r.id)); setData({ restaurantIds: [...selected].filter((x) => !ids.has(x)) }); };

  // Namuna: mijoz qancha to'laydi (server yo'l masofasini oladi; bu yerda taxminiy)
  const sample = useMemo(() => {
    if (!editing) return [];
    const d = editing.data;
    const base = Math.round(num(d.basePrice)) || 0; const free = num(d.freeKm) || 0; const per = Math.round(num(d.perKm)) || 0;
    const min = Math.round(num(d.minFee)) || 0; const max = Math.round(num(d.maxFee)) || 0;
    return [1, 3, 5, 8].map((km) => {
      let p = base + Math.round((Math.max(0, km - free) * per) / 100) * 100;
      if (min > 0 && p < min) p = min;
      if (max > 0 && p > max) p = max;
      return { km, p };
    });
  }, [editing]);
  const endsPreview = editing ? endOfPeriod(editing.data.startsOn, editing.data.months) : '';
  const overnight = editing ? (toMin(editing.data.endTime) !== null && toMin(editing.data.startTime) !== null && toMin(editing.data.endTime) < toMin(editing.data.startTime)) : false;

  const input = `${fieldCls}`;
  const numIn = `${fieldCls} pr-12 tabular-nums`;
  const noDeliveryOf = (r) => r.restaurantIds.filter((id) => restById.get(id) && restById.get(id).deliveryEnabled === false).length;
  const activeCount = rules.filter((r) => r.isActive && r.activeNow).length;
  const d = editing?.data;
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    if (editing) setMoreOpen(['minFee', 'maxFee', 'maxDistanceKm'].some((k) => num(editing.data[k]) > 0));
    // faqat forma ochilganda (id yoki «yangi») — yozish paytida o'zgarmasin
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id, editing?.mode]);
  const stepMonths = (delta) => setData({ months: String(Math.min(24, Math.max(1, (Math.round(num(d.months)) || 1) + delta))) });

  return (
    <div className="flex-1 min-w-0 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h1 className="text-[22px] leading-7 font-semibold text-ink">Taksi orqali yetkazish</h1>
            <p className="text-sm text-muted mt-1">
              {activeCount > 0 ? <span className="inline-flex items-center gap-1.5 text-green-700 font-medium"><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />Hozir {activeCount} ta jadval yonib turibdi</span> : 'Hozir hech qaysi jadval yonmagan'}
            </p>
          </div>
          <button onClick={openNew} className="hidden sm:inline-flex items-center gap-1.5 bg-brand-400 text-brand-text font-semibold h-11 px-4 rounded-xl hover:bg-brand-600 hover:text-white transition-colors">
            <i className="ti ti-plus" /> Yangi jadval
          </button>
        </div>

        <button onClick={openNew} className="sm:hidden w-full h-12 mb-3 rounded-2xl bg-brand-400 text-brand-text font-semibold flex items-center justify-center gap-2 active:opacity-90"><i className="ti ti-plus text-lg" />Yangi jadval</button>

        <details className="group mb-4 rounded-2xl bg-surface border border-line">
          <summary className="flex items-center justify-between gap-2 px-4 min-h-12 cursor-pointer list-none text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2"><i className="ti ti-info-circle text-muted text-lg" />Qanday ishlaydi</span>
            <i className="ti ti-chevron-down text-muted transition-transform group-open:rotate-180" />
          </summary>
          <ul className="px-4 pb-4 text-sm text-muted grid gap-1.5 list-disc pl-9">
            <li>Tanlangan restoranlarning taomlarini belgilangan soatlarda onlayn taksi yetkazadi.</li>
            <li>Soat yoki davr tugagach ilova avvalgidek ishlaydi.</li>
            <li>Yonib turganda yetkazish puli shu yerdagi tarifdan hisoblanadi.</li>
            <li>Mijozga «taksida yetkaziladi» yozuvi ko‘rinadi (xohlasangiz yashirasiz).</li>
            <li>Barcha vaqt — Toshkent vaqti.</li>
          </ul>
        </details>

        {err && !editing && <div role="alert" className="mb-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{err}</div>}

        {loading && !rules.length ? (
          <div className="grid gap-3" aria-busy="true">{[0, 1].map((k) => <div key={k} className="h-56 rounded-2xl bg-gray-100 animate-pulse" />)}</div>
        ) : rules.length === 0 ? (
          <div className="bg-surface border border-dashed border-line rounded-2xl px-6 py-12 text-center">
            <span className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center"><i className="ti ti-car text-3xl" /></span>
            <p className="text-base text-ink font-semibold mt-3">Hali jadval yo‘q</p>
            <p className="text-sm text-muted mt-1">Restoranlar, soatlar, davomiylik va yetkazish narxini belgilang.</p>
            <button onClick={openNew} className="mt-5 h-12 px-6 rounded-xl bg-brand-400 text-brand-text font-semibold">Jadval yaratish</button>
          </div>
        ) : (
          <div className="grid gap-3">
            {rules.map((r) => {
              const names = r.restaurantIds.map((id) => restById.get(id)?.name).filter(Boolean);
              const st = stateOf(r, today);
              const noDelivery = noDeliveryOf(r);
              const overnightR = toMin(r.endTime) < toMin(r.startTime);
              return (
                <article key={r.id} data-testid="taxi-row" className={`rounded-2xl border bg-surface overflow-hidden ${st.key === 'on' ? 'border-green-300 shadow-[0_0_0_3px_rgba(34,197,94,0.12)]' : 'border-line'}`}>
                  <div className={`p-4 pb-3 ${r.isActive ? '' : 'opacity-60'}`}>
                    <div className="flex items-start gap-3">
                      <span className={`w-11 h-11 rounded-xl flex items-center justify-center flex-none ${st.key === 'on' ? 'bg-green-100 text-green-700' : 'bg-amber-50 text-amber-700'}`}><i className="ti ti-car text-2xl" /></span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-semibold text-ink leading-snug break-words">{r.name}</h3>
                        <span className={`inline-block mt-1 text-xs font-medium px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
                      </div>
                      <Switch checked={r.isActive} onChange={() => toggle(r)} label={r.isActive ? 'Faol — o‘chirish' : 'Nofaol — yoqish'} />
                    </div>

                    <div className="mt-3 rounded-xl bg-canvas p-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-[22px] leading-7 font-semibold text-ink tabular-nums">{r.startTime} <span className="text-muted font-normal">→</span> {r.endTime}</div>
                        {overnightR && <span className="text-xs text-muted whitespace-nowrap">ertasi kuni</span>}
                      </div>
                      <DayBar start={r.startTime} end={r.endTime} className="mt-2.5" />
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-line px-3 py-2 min-w-0">
                        <dt className="text-[11px] text-muted">Davr</dt>
                        <dd className="text-sm font-medium text-ink leading-snug">{ymdLabel(r.startsOn)} – {ymdLabel(r.endsOn)}<span className="block text-xs text-muted font-normal">{r.months} oy</span></dd>
                      </div>
                      <div className="rounded-xl border border-line px-3 py-2 min-w-0">
                        <dt className="text-[11px] text-muted">Yetkazish puli</dt>
                        <dd className="text-sm font-medium text-ink leading-snug">{fmt(r.basePrice)}
                          <span className="block text-xs text-muted font-normal">{r.perKm > 0 ? `+ har km ${fmt(r.perKm)}` : 'bir xil narx'}{r.maxFee > 0 ? ` · eng ko‘pi ${fmt(r.maxFee)}` : ''}</span>
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {names.slice(0, 3).map((n) => <span key={n} className="max-w-full truncate text-xs px-2.5 py-1 rounded-full bg-canvas text-ink">{n}</span>)}
                      {names.length > 3 && <span className="text-xs px-2.5 py-1 rounded-full bg-canvas text-muted">+{names.length - 3} ta</span>}
                      {names.length === 0 && <span className="text-xs text-muted">Restoran tanlanmagan</span>}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      <span className={r.showNotice === false ? 'text-muted' : 'text-green-700'}><i className={`ti ${r.showNotice === false ? 'ti-eye-off' : 'ti-eye'}`} /> Mijozga yozuv: {r.showNotice === false ? 'yashirin' : 'ko‘rinadi'}</span>
                      {noDelivery > 0 && <span className="text-amber-700">{noDelivery} ta restoranda yetkazish o‘chiq — taksi qo‘llanmaydi</span>}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 border-t border-line divide-x divide-line">
                    <button onClick={() => openEdit(r)} className="h-12 text-sm font-medium text-ink hover:bg-canvas active:bg-canvas flex items-center justify-center gap-2"><i className="ti ti-pencil text-lg" />Tahrirlash</button>
                    <button onClick={() => remove(r)} className="h-12 text-sm font-medium text-red-600 hover:bg-red-50 active:bg-red-50 flex items-center justify-center gap-2"><i className="ti ti-trash text-lg" />O‘chirish</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={() => !busy && setEditing(null)}>
          <div role="dialog" aria-modal="true" aria-label={editing.mode === 'new' ? 'Yangi jadval' : 'Jadvalni tahrirlash'} onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl bg-canvas rounded-t-3xl sm:rounded-3xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex-none bg-white border-b border-line px-4 pt-2.5 pb-3">
              <div className="mx-auto w-10 h-1 rounded-full bg-gray-300 mb-2.5 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-ink">{editing.mode === 'new' ? 'Yangi jadval' : 'Jadvalni tahrirlash'}</h3>
                <button onClick={() => { if (!busy) { setEditing(null); setErr(''); } }} aria-label="Yopish" className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-muted hover:bg-canvas"><i className="ti ti-x text-xl" /></button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 grid gap-4 content-start">
              <Section icon="ti-clock-hour-9" title="Jadval" hint="Har kuni shu soatlarda yonadi">
                <Field label="Nomi">
                  <input value={d.name} onChange={(e) => setData({ name: e.target.value })} maxLength={80} placeholder="masalan: Tungi taksi — Chust" className={input} />
                </Field>

                <div>
                  <span className="block text-xs font-medium text-muted mb-1.5">Tez tanlash</span>
                  <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
                    {TIME_PRESETS.map(([a, b]) => {
                      const on = d.startTime === a && d.endTime === b;
                      return <button key={a + b} type="button" onClick={() => setData({ startTime: a, endTime: b })}
                        className={`flex-none h-10 px-3.5 rounded-full border text-sm tabular-nums transition-colors ${on ? 'bg-brand-400 border-brand-400 text-brand-text font-semibold' : 'bg-white border-line text-ink'}`}>{a} → {b}</button>;
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Yonadi (soat)"><input type="time" value={d.startTime} onChange={(e) => setData({ startTime: e.target.value })} className={`${input} [&::-webkit-date-and-time-value]:text-left`} /></Field>
                  <Field label="O‘chadi (soat)"><input type="time" value={d.endTime} onChange={(e) => setData({ endTime: e.target.value })} className={`${input} [&::-webkit-date-and-time-value]:text-left`} /></Field>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <DayBar start={d.startTime} end={d.endTime} />
                  <p className="text-xs text-muted mt-2">{overnight ? 'Taksi tun bo‘yi ishlab, ertasi kuni ' + d.endTime + ' da o‘chadi.' : 'Taksi shu kun ichida ishlaydi.'}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 items-end">
                  <Field label="Boshlanish sanasi"><input type="date" lang="uz" value={d.startsOn} onChange={(e) => setData({ startsOn: e.target.value })} className={`${input} [&::-webkit-date-and-time-value]:text-left`} /></Field>
                  <div className="min-w-0">
                    <span className="block text-xs font-medium text-muted mb-1">Davomiyligi (oy)</span>
                    <div className="flex h-12 rounded-xl border border-line bg-white overflow-hidden">
                      <button type="button" aria-label="Kamaytirish" onClick={() => stepMonths(-1)} className="w-11 flex-none text-xl text-ink active:bg-canvas"><i className="ti ti-minus" /></button>
                      <input type="number" inputMode="numeric" min="1" max="24" step="1" value={d.months} aria-label="Oy" onChange={(e) => setData({ months: e.target.value })}
                        className="flex-1 min-w-0 text-center text-base font-semibold text-ink tabular-nums bg-transparent focus:outline-none appearance-none [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
                      <button type="button" aria-label="Ko‘paytirish" onClick={() => stepMonths(1)} className="w-11 flex-none text-xl text-ink active:bg-canvas"><i className="ti ti-plus" /></button>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  {MONTH_PRESETS.map((m) => <button key={m} type="button" onClick={() => setData({ months: String(m) })}
                    className={`flex-1 h-10 rounded-full border text-sm transition-colors ${String(d.months) === String(m) ? 'bg-brand-400 border-brand-400 text-brand-text font-semibold' : 'bg-white border-line text-ink'}`}>{m} oy</button>)}
                </div>
                {endsPreview && <p className="text-xs text-muted">Oxirgi kun: <b className="text-ink">{ymdLabel(endsPreview)}</b>. Shundan keyin ilova avvalgi holatda ishlaydi.</p>}
              </Section>

              <Section icon="ti-cash" title="Yetkazish puli" hint="Taksi yonib turganda mijoz shuni to‘laydi">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2"><Field label="Boshlang‘ich narx" unit="so‘m"><input type="number" inputMode="numeric" min="0" step="500" value={d.basePrice} onChange={(e) => setData({ basePrice: e.target.value })} className={`${numIn} pr-14`} /></Field></div>
                  <Field label="Har km uchun" unit="so‘m"><input type="number" inputMode="numeric" min="0" step="100" value={d.perKm} onChange={(e) => setData({ perKm: e.target.value })} className={`${numIn} pr-14`} /></Field>
                  <Field label="Bepul masofa" unit="km"><input type="number" inputMode="decimal" min="0" step="0.1" value={d.freeKm} onChange={(e) => setData({ freeKm: e.target.value })} className={numIn} /></Field>
                </div>

                <div>
                  <span className="block text-xs font-medium text-muted mb-1.5">Mijoz taxminan to‘laydi</span>
                  <div className="grid grid-cols-4 gap-2">
                    {sample.map((x) => (
                      <div key={x.km} className="rounded-xl bg-canvas px-1.5 py-2 text-center min-w-0">
                        <div className="text-[11px] text-muted">{x.km} km</div>
                        <div className="text-[13px] font-semibold text-ink tabular-nums leading-tight">{Math.round(x.p / 100) / 10}k</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted mt-1.5">Yo‘l masofasi serverda aniq hisoblanadi, bu yerda taxminiy.</p>
                </div>

                <button type="button" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen}
                  className="h-11 rounded-xl border border-line text-sm font-medium text-ink flex items-center justify-between px-3 active:bg-canvas">
                  <span>Qo‘shimcha chegaralar</span><i className={`ti ti-chevron-down text-muted transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                </button>
                {moreOpen && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Eng kam narx" unit="so‘m"><input type="number" inputMode="numeric" min="0" step="500" value={d.minFee} onChange={(e) => setData({ minFee: e.target.value })} className={`${numIn} pr-14`} /></Field>
                    <Field label="Eng ko‘p narx" unit="so‘m"><input type="number" inputMode="numeric" min="0" step="500" value={d.maxFee} onChange={(e) => setData({ maxFee: e.target.value })} className={`${numIn} pr-14`} /></Field>
                    <div className="col-span-2"><Field label="Eng uzoq masofa" unit="km"><input type="number" inputMode="decimal" min="0" step="0.5" value={d.maxDistanceKm} onChange={(e) => setData({ maxDistanceKm: e.target.value })} className={numIn} /></Field></div>
                    <p className="col-span-2 text-xs text-muted">0 — cheklov yo‘q (masofa 0 bo‘lsa restoranning o‘z radiusi). Bu davrda restoranning tekin yetkazish chegarasi va LokmaGo tarifi qo‘llanmaydi.</p>
                  </div>
                )}
              </Section>

              <Section icon="ti-building-store" title={`Restoranlar · ${selected.size} ta`} hint="Taksi shu restoranlarga qo‘llanadi">
                <div className="relative">
                  <i className="ti ti-search absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restoran qidirish..." className={`${fieldCls} pl-10`} />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={selectShown} className="flex-1 h-10 rounded-full border border-line bg-white text-sm active:bg-canvas">{q.trim() ? 'Topilganlarni tanlash' : 'Hammasini tanlash'}</button>
                  <button type="button" onClick={clearShown} className="flex-none px-5 h-10 rounded-full border border-line bg-white text-sm active:bg-canvas">Tozalash</button>
                </div>
                <div className="border border-line rounded-xl divide-y divide-line max-h-80 overflow-y-auto overscroll-contain">
                  {shown.length === 0 && <div className="px-3 py-6 text-center text-muted text-sm">Topilmadi</div>}
                  {shown.map((r) => {
                    const on = selected.has(r.id);
                    return (
                      <label key={r.id} className={`flex items-center gap-3 px-3 min-h-[56px] py-2 cursor-pointer active:bg-canvas ${on ? 'bg-amber-50/70' : 'bg-white'}`}>
                        <input type="checkbox" checked={on} onChange={() => toggleRest(r.id)} className="sr-only peer" />
                        <span className={`w-6 h-6 rounded-md border-2 flex items-center justify-center flex-none transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 ${on ? 'bg-brand-400 border-brand-400 text-brand-text' : 'border-gray-300 bg-white'}`}>{on && <i className="ti ti-check text-base" />}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-ink truncate">{r.name}{!r.isActive && <span className="text-muted font-normal"> · nofaol</span>}</span>
                          <span className="block text-xs text-muted">{r.courierMode === 'own' ? 'O‘z kuryeri' : r.courierMode === 'lokma' ? 'LokmaGo kuryeri' : 'Ikkalasi'}</span>
                        </span>
                        {!r.deliveryEnabled && <span className="text-[11px] px-2 py-1 rounded-full bg-red-50 text-red-700 flex-none leading-none" title="Restoran yetkazishni o‘chirib qo‘ygan — taksi qo‘llanmaydi">yetkazish o‘chiq</span>}
                        {r.deliveryEnabled && !r.hasCoords && <span className="text-[11px] px-2 py-1 rounded-full bg-amber-50 text-amber-700 flex-none leading-none" title="Restoran manzili xaritada yo‘q — masofa bo‘yicha narx hisoblanmaydi, boshlang‘ich narx olinadi">nuqta yo‘q</span>}
                      </label>
                    );
                  })}
                </div>
              </Section>

              <Section icon="ti-adjustments" title="Sozlamalar">
                <div className="flex items-center gap-3" data-testid="taxi-notice-toggle">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-ink">Mijozga «taksida yetkaziladi» yozuvi</div>
                    <p className="text-xs text-muted mt-0.5">Savat, restoran sahifasi va ma’lumotida. O‘chiq bo‘lsa ham narx taksi tarifi bo‘yicha hisoblanadi, restoran panelida «Taksi chaqiring» belgisi qoladi.</p>
                  </div>
                  <Switch checked={!!d.showNotice} onChange={(v) => setData({ showNotice: v })} label="Mijozga yozuvni ko‘rsatish" />
                </div>
                <div className="border-t border-line" />
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-ink">Faol</div>
                    <p className="text-xs text-muted mt-0.5">O‘chiq jadval ishlamaydi, lekin saqlanib turadi.</p>
                  </div>
                  <Switch checked={!!d.isActive} onChange={(v) => setData({ isActive: v })} label="Jadval faol" />
                </div>
              </Section>
            </div>

            <div className="flex-none bg-white border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {err && <div role="alert" className="mb-2.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{err}</div>}
              <p className="text-xs text-muted mb-2.5 truncate tabular-nums">{d.startTime} → {d.endTime} · {d.months || '?'} oy · {fmt(num(d.basePrice) || 0)}{num(d.perKm) > 0 ? ` + km` : ''} · {selected.size} ta restoran</p>
              <div className="flex gap-2">
                <button onClick={() => { setEditing(null); setErr(''); }} disabled={busy} className="flex-1 h-12 rounded-xl border border-line text-sm font-medium">Bekor</button>
                <button onClick={save} disabled={busy} className="flex-[2] h-12 rounded-xl bg-brand-400 text-brand-text text-sm font-semibold disabled:opacity-50">
                  {busy ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
