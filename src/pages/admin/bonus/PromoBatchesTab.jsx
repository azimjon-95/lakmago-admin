import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi } from '@/api';
import { Empty, ErrorBox, Field, MoneyInput, Pager, Skeleton, dateOnly, discountLabel, inputCls, som } from './shared';

/*
 * Promokod partiyalari: har bir generatsiya alohida partiya (aralashmaydi). Partiya o'chirilmaydi — to'xtatiladi.
 * Kartani bossangiz — partiya ichidagi kodlar (ishlatilgan/ishlatilmagan, kim, qaysi buyurtma, CSV).
 */
export function PromoBatchesTab({ isAdmin }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try { setData(await adminApi.promoBatches({ page })); } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="mt-3">
      {isAdmin && (
        <button type="button" onClick={() => setCreating(true)} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-400 px-4 text-[15px] font-semibold text-brand-text active:opacity-80">
          <i className="ti ti-plus" /> Yangi partiya
        </button>
      )}
      <ErrorBox err={err} onRetry={load} />
      {!data && !err && <Skeleton n={3} h="h-28" />}
      {data && (data.items.length === 0 ? <div className="mt-3"><Empty>Hali partiya yo‘q. “Yangi partiya” — masalan 500 ta 10% li kod.</Empty></div> : (
        <ul className={`mt-3 grid grid-cols-1 gap-2 ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((b) => (
            <li key={b.id} className="min-w-0">
              <button type="button" onClick={() => navigate(`/gift-bonuses/batches/${b.id}`)} className="w-full rounded-2xl border border-line bg-surface px-3.5 py-3 text-left active:opacity-80">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink">{b.name}</div>
                    <div className="mt-0.5 text-[12px] text-muted">{discountLabel(b.discountType, b.discountValue)} chegirma{b.minOrderAmount ? ` · ${som(b.minOrderAmount)} so‘mdan` : ''}{b.maxDiscountAmount ? ` · ko‘pi ${som(b.maxDiscountAmount)}` : ''}</div>
                  </div>
                  <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-medium ${b.status === 'active' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{b.status === 'active' ? 'Faol' : 'To‘xtatilgan'}</span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-canvas px-1 py-1.5"><div className="text-[15px] font-bold tabular-nums text-ink">{som(b.codeCount)}</div><div className="text-[10.5px] text-muted">Yaratilgan</div></div>
                  <div className="rounded-xl bg-canvas px-1 py-1.5"><div className="text-[15px] font-bold tabular-nums text-blue-700">{som(b.used)}</div><div className="text-[10.5px] text-muted">Ishlatilgan</div></div>
                  <div className="rounded-xl bg-canvas px-1 py-1.5"><div className="text-[15px] font-bold tabular-nums text-green-700">{som(b.unused)}</div><div className="text-[10.5px] text-muted">Ishlatilmagan</div></div>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                  <span>{b.expiresAt ? `Tugaydi: ${dateOnly(b.expiresAt)}` : 'Muddatsiz'}</span>
                  {b.expired > 0 && <span className="text-amber-700">Muddati tugagan: {som(b.expired)}</span>}
                  {b.discountGiven > 0 && <span>Berilgan chegirma: {som(b.discountGiven)} so‘m</span>}
                  <span className="ml-auto">{dateOnly(b.createdAt)}</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      ))}
      {data && <Pager page={data.page} pages={data.pages} loading={loading} onPage={setPage} />}
      {creating && <CreateBatchSheet onClose={() => setCreating(false)} onCreated={(b) => { setCreating(false); navigate(`/gift-bonuses/batches/${b.id}`); }} />}
    </div>
  );
}

const COUNTS = [100, 500, 1000, 5000];
const PERCENTS = [5, 10, 15, 20];
const FIXED = [5_000, 10_000, 20_000, 50_000];
// Kun oxiri (Toshkent) — "shu sanagacha amal qiladi"
const endOfDay = (d) => (d ? new Date(`${d}T23:59:59+05:00`).toISOString() : null);
const startOfDay = (d) => (d ? new Date(`${d}T00:00:00+05:00`).toISOString() : null);

function CreateBatchSheet({ onClose, onCreated }) {
  const [f, setF] = useState({ name: '', codeCount: 500, discountType: 'percent', discountValue: 10, minOrderAmount: 50_000, maxDiscountAmount: 0, startsAt: '', expiresAt: '', note: '', status: 'active' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const pct = f.discountType === 'percent';

  const submit = async (e) => {
    e.preventDefault();
    setErr(null);
    if (f.name.trim().length < 2) return setErr('Partiya nomini kiriting');
    if (!(f.codeCount >= 1 && f.codeCount <= 10_000)) return setErr('Kodlar soni 1 dan 10 000 gacha');
    if (pct ? !(f.discountValue >= 1 && f.discountValue <= 100) : !(f.discountValue >= 1)) return setErr('Bonus miqdorini kiriting');
    setBusy(true);
    try {
      const b = await adminApi.createPromoBatch({
        name: f.name.trim(), codeCount: f.codeCount, discountType: f.discountType, discountValue: f.discountValue,
        minOrderAmount: f.minOrderAmount, maxDiscountAmount: pct ? f.maxDiscountAmount : 0,
        startsAt: startOfDay(f.startsAt), expiresAt: endOfDay(f.expiresAt), note: f.note.trim(), status: f.status,
      });
      onCreated(b);
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Yangi partiya">
      <form onSubmit={submit} className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-surface sm:rounded-3xl">
        <div className="flex flex-none items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold text-ink">Yangi promokod partiyasi</h2>
          <button type="button" onClick={onClose} aria-label="Yopish" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted"><i className="ti ti-x text-lg" /></button>
        </div>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-4 py-4">
          <Field label="Partiya nomi"><input className={inputCls} value={f.name} maxLength={80} placeholder="Masalan: New Year 2027" onChange={(e) => set('name')(e.target.value)} /></Field>
          <Field label="Promokodlar soni" hint="Har bir kod faqat bitta mijoz, bitta buyurtma, bir marta">
            <div className="flex flex-wrap gap-2">{COUNTS.map((n) => <button key={n} type="button" onClick={() => set('codeCount')(n)} className={`min-h-[40px] rounded-xl border px-3 text-sm font-medium tabular-nums ${f.codeCount === n ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{som(n)}</button>)}</div>
            <input inputMode="numeric" className={`${inputCls} mt-2 tabular-nums`} value={f.codeCount || ''} onChange={(e) => set('codeCount')(Math.min(10_000, Number(e.target.value.replace(/\D/g, '')) || 0))} aria-label="Kodlar soni" />
          </Field>
          <Field label="Chegirma turi">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
              {[['percent', 'Foiz (%)'], ['fixed', 'Qat’iy summa']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setF((x) => ({ ...x, discountType: k, discountValue: k === 'percent' ? 10 : 10_000 }))} className={`min-h-[40px] rounded-lg text-[13px] font-semibold ${f.discountType === k ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{l}</button>
              ))}
            </div>
          </Field>
          <Field label="Bonus miqdori" hint="Faqat taomlar summasiga. Yetkazish va xizmat haqi alohida qoladi">
            <div className="flex flex-wrap gap-2">{(pct ? PERCENTS : FIXED).map((n) => <button key={n} type="button" onClick={() => set('discountValue')(n)} className={`min-h-[40px] rounded-xl border px-3 text-sm font-medium tabular-nums ${f.discountValue === n ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{pct ? `${n}%` : som(n)}</button>)}</div>
            <div className="mt-2">{pct
              ? <MoneyInput value={f.discountValue} suffix="%" onChange={(v) => set('discountValue')(Math.min(100, v))} />
              : <MoneyInput value={f.discountValue} onChange={set('discountValue')} />}</div>
          </Field>
          <Field label="Minimal buyurtma summasi" hint="Taomlar summasi shundan kam bo‘lsa kod ishlamaydi"><MoneyInput value={f.minOrderAmount} placeholder="0 — cheklovsiz" onChange={set('minOrderAmount')} /></Field>
          {pct && <Field label="Maksimal chegirma (ixtiyoriy)" hint="Masalan 10% lekin ko‘pi bilan 30 000 so‘m"><MoneyInput value={f.maxDiscountAmount} placeholder="0 — cheklovsiz" onChange={set('maxDiscountAmount')} /></Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Boshlanish"><input type="date" className={inputCls} value={f.startsAt} onChange={(e) => set('startsAt')(e.target.value)} /></Field>
            <Field label="Tugash"><input type="date" className={inputCls} value={f.expiresAt} onChange={(e) => set('expiresAt')(e.target.value)} /></Field>
          </div>
          <Field label="Izoh (ixtiyoriy)"><input className={inputCls} value={f.note} maxLength={300} onChange={(e) => set('note')(e.target.value)} /></Field>
          <Field label="Holati">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
              {[['active', 'Faol'], ['paused', 'To‘xtatilgan']].map(([k, l]) => <button key={k} type="button" onClick={() => set('status')(k)} className={`min-h-[40px] rounded-lg text-[13px] font-semibold ${f.status === k ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{l}</button>)}
            </div>
          </Field>
          <div className="rounded-xl bg-canvas px-3 py-2.5 text-[12.5px] leading-snug text-ink">
            <b>{som(f.codeCount)} ta</b> kod, har biri <b>{pct ? `${f.discountValue}%` : `${som(f.discountValue)} so‘m`}</b>{pct && f.maxDiscountAmount ? ` (ko‘pi ${som(f.maxDiscountAmount)})` : ''} chegirma{f.minOrderAmount ? `, ${som(f.minOrderAmount)} so‘mdan` : ''}. Chegirmani LokmaGo to‘laydi.
          </div>
          {err && <div role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700">{err}</div>}
        </div>
        <div className="flex-none border-t border-line px-4 py-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <button type="submit" disabled={busy} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-400 text-[15px] font-semibold text-brand-text disabled:opacity-60">
            {busy ? <><i className="ti ti-loader-2 animate-spin" /> Yaratilmoqda…</> : `${som(f.codeCount)} ta kod yaratish`}
          </button>
        </div>
      </form>
    </div>
  );
}
