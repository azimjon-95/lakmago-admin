import { useState, useEffect, useCallback, useMemo } from 'react';
import { adminApi } from '@/api';

/*
 * ═══ PAYME FISKAL CHEK — IKPU (MXIK), qadoq kodi, QQS ═══
 * Qiymatlarni bu yerda FAQAT buxgalter (billing huquqi) kiritadi. Kod hech narsani o'zi to'ldirmaydi:
 * bo'sh maydon = "yetishmaydi" (qizil). QQS "0" — ongli qiymat (QQSsiz), bo'sh — yetishmaydi.
 * Restoran standarti — taomda o'zi qiymat bo'lmasa shu ishlatiladi; taomdagi qiymat standartdan USTUN.
 * Tekshiruv serverda ham bor (IKPU 17 raqam, qadoq kodi raqam ≤20, QQS 0..100).
 */
const IKPU_RE = /^\d{17}$/;
const PKG_RE = /^\d{1,20}$/;
const LABEL = { ikpu: 'IKPU (MXIK)', packageCode: 'Qadoq kodi', vatPercent: 'QQS' };

const check = (f) => {
  const e = {};
  if (f.ikpu.trim() && !IKPU_RE.test(f.ikpu.trim())) e.ikpu = 'Aynan 17 raqam';
  if (f.packageCode.trim() && !PKG_RE.test(f.packageCode.trim())) e.packageCode = 'Faqat raqam (≤20)';
  const v = String(f.vatPercent).trim();
  if (v !== '' && !(Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100)) e.vatPercent = '0 dan 100 gacha';
  return e;
};
const toForm = (f) => ({ ikpu: f?.ikpu || '', packageCode: f?.packageCode || '', vatPercent: f?.vatPercent ?? '' });
const toPayload = (f) => ({ ikpu: f.ikpu.trim(), packageCode: f.packageCode.trim(), vatPercent: String(f.vatPercent).trim() === '' ? '' : Number(f.vatPercent) });

function Fields({ value, onChange, errors, disabled }) {
  const inp = (k, ph, extra = {}) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{LABEL[k]}</span>
      <input
        value={value[k]}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, [k]: e.target.value })}
        placeholder={ph}
        className={`w-full rounded-xl border bg-canvas px-3 py-2 text-sm ${errors[k] ? 'border-red-400' : 'border-line'}`}
        {...extra}
      />
      {errors[k] && <span className="text-xs text-red-600">{errors[k]}</span>}
    </label>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {inp('ikpu', '17 raqam', { inputMode: 'numeric', maxLength: 17 })}
      {inp('packageCode', 'masalan 1234567', { inputMode: 'numeric', maxLength: 20 })}
      {inp('vatPercent', '12 yoki 0', { inputMode: 'decimal' })}
    </div>
  );
}

export function RestaurantFiscalSection({ restaurantId }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [defaults, setDefaults] = useState(toForm());
  const [edits, setEdits] = useState({}); // dishId -> form
  const [picked, setPicked] = useState(new Set());
  const [bulk, setBulk] = useState(toForm());
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await adminApi.getRestaurantFiscal(restaurantId);
      setData(r); setDefaults(toForm(r.defaults)); setEdits({}); setPicked(new Set()); setErr('');
    } catch (e) { setErr(e.message); }
  }, [restaurantId]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, okText) => {
    setBusy(true); setMsg(''); setErr('');
    try { await fn(); setMsg(okText); await load(); } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const defErr = useMemo(() => check(defaults), [defaults]);
  const bulkErr = useMemo(() => check(bulk), [bulk]);
  const bulkPayload = useMemo(() => {
    const p = toPayload(bulk);
    return Object.fromEntries(Object.entries(p).filter(([k]) => String(bulk[k]).trim() !== ''));
  }, [bulk]);

  if (!data) return <section className="bg-surface rounded-2xl p-5 border border-line text-sm text-muted">{err || 'Fiskal sozlamalar yuklanmoqda...'}</section>;
  const { summary } = data;
  const sections = [...new Set(data.dishes.map((d) => d.section).filter(Boolean))];

  return (
    <section className="bg-surface rounded-2xl p-5 border border-line">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left">
        <span>
          <span className="block text-base font-semibold text-ink">Payme fiskal chek</span>
          <span className="block text-xs text-muted">IKPU (MXIK), qadoq kodi va QQS — soliq cheki uchun</span>
        </span>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${summary.incomplete ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
          {summary.incomplete ? `${summary.incomplete} ta taomda to'liq emas` : `${summary.complete}/${summary.total} to'liq`}
        </span>
      </button>

      {open && (
        <div className="mt-4 space-y-5">
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Kodlarni soliq/buxgalter ma'lumotidan kiriting. Bo'sh qoldirilgan taomlar uchun Payme orqali to'lov <b>boshlanmaydi</b>.
            Tasdiqlangan IKPU/QQS har bir to'lovda chekka qotib qoladi — keyingi o'zgarish ochilgan to'lovga ta'sir qilmaydi.
          </div>

          <div>
            <div className="mb-2 text-sm font-semibold text-ink">Restoran standarti</div>
            <Fields value={defaults} onChange={setDefaults} errors={defErr} disabled={busy} />
            <button
              disabled={busy || Object.keys(defErr).length > 0}
              onClick={() => run(() => adminApi.setRestaurantFiscalDefaults(restaurantId, toPayload(defaults)), 'Standart saqlandi')}
              className="mt-3 rounded-xl bg-brand-400 px-4 py-2 text-sm font-medium text-brand-text disabled:opacity-50"
            >Standartni saqlash</button>
          </div>

          <div className="h-px bg-line" />

          <div>
            <div className="mb-2 text-sm font-semibold text-ink">Ko'plab taomga (tanlanganlarga yoki bo'limga)</div>
            <Fields value={bulk} onChange={setBulk} errors={bulkErr} disabled={busy} />
            <p className="mt-1 text-xs text-muted">Faqat to'ldirilgan maydonlar yoziladi.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {sections.map((s) => (
                <button key={s} disabled={busy || !Object.keys(bulkPayload).length || Object.keys(bulkErr).length > 0}
                  onClick={() => { if (window.confirm(`"${s}" bo'limidagi barcha taomga yozilsinmi?`)) run(() => adminApi.bulkDishFiscal(restaurantId, { section: s, fiscal: bulkPayload }), `"${s}" bo'limi yangilandi`); }}
                  className="rounded-lg border border-line px-3 py-1.5 text-xs disabled:opacity-40">Bo'lim: {s}</button>
              ))}
              <button disabled={busy || picked.size === 0 || !Object.keys(bulkPayload).length || Object.keys(bulkErr).length > 0}
                onClick={() => run(() => adminApi.bulkDishFiscal(restaurantId, { dishIds: [...picked], fiscal: bulkPayload }), `${picked.size} ta taom yangilandi`)}
                className="rounded-lg bg-brand-400 px-3 py-1.5 text-xs font-medium text-brand-text disabled:opacity-40">Tanlangan ({picked.size})</button>
            </div>
          </div>

          <div className="h-px bg-line" />

          <div className="space-y-2">
            <div className="text-sm font-semibold text-ink">Taomlar</div>
            {data.dishes.map((d) => {
              const form = edits[d._id] || toForm(d.fiscal);
              const errors = check(form);
              const dirty = !!edits[d._id];
              return (
                <div key={d._id} className={`rounded-xl border p-3 ${d.missing.length ? 'border-red-200' : 'border-line'}`}>
                  <div className="mb-2 flex items-center gap-2">
                    <input type="checkbox" checked={picked.has(d._id)} onChange={(e) => { const n = new Set(picked); e.target.checked ? n.add(d._id) : n.delete(d._id); setPicked(n); }} />
                    <span className="text-sm font-medium text-ink">{d.name}</span>
                    <span className="text-xs text-muted">{d.section}</span>
                    {d.missing.length > 0
                      ? <span className="ml-auto text-xs text-red-600">Yetishmaydi: {d.missing.map((m) => LABEL[m]).join(', ')}</span>
                      : <span className="ml-auto text-xs text-green-600">To'liq ✓</span>}
                  </div>
                  <Fields value={form} onChange={(v) => setEdits({ ...edits, [d._id]: v })} errors={errors} disabled={busy} />
                  {!dirty && (d.effective.ikpu || d.effective.packageCode || d.effective.vatPercent != null) && (
                    <p className="mt-1 text-xs text-muted">Amaldagi: IKPU {d.effective.ikpu || '—'} · qadoq {d.effective.packageCode || '—'} · QQS {d.effective.vatPercent ?? '—'}</p>
                  )}
                  {dirty && (
                    <button disabled={busy || Object.keys(errors).length > 0}
                      onClick={() => run(() => adminApi.setDishFiscal(d._id, toPayload(form)), `"${d.name}" saqlandi`)}
                      className="mt-2 rounded-lg bg-brand-400 px-3 py-1.5 text-xs font-medium text-brand-text disabled:opacity-50">Saqlash</button>
                  )}
                </div>
              );
            })}
            {data.dishes.length === 0 && <p className="text-sm text-muted">Menyuda taom yo'q.</p>}
          </div>

          {msg && <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-600">{msg}</div>}
          {err && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{err}</div>}
        </div>
      )}
    </section>
  );
}
