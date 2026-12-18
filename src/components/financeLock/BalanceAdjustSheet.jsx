import { useMemo, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { Sheet } from '@/components/billing/Sheet';
import { som } from '@/components/billing/format';
import { useFinanceLock } from '@/store/financeLock';
import { softVibrate } from '@/lib/haptic';

/*
 * Restoran balansini qo'lda tuzatish. Server FARQni (yangi − ko'rgan) atomik qo'shadi: tuzatish paytida yangi buyurtma tushsa ham u yo'qolmaydi;
 * jurnalda «oldin → keyin» haqiqiy qiymatlar bilan yoziladi. Qo'sh bosish xavfsiz: bitta `idempotencyKey` = bitta yozuv.
 */
const parseSom = (s) => {
  const t = String(s).replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
};

export function BalanceAdjustSheet({ restaurant, onClose, onDone, onNeedUnlock }) {
  const current = Number(restaurant.balans) || 0;
  const [value, setValue] = useState(String(current));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const keyRef = useRef(null);

  const next = parseSom(value);
  const delta = next === null ? null : Math.round((next - current) * 100) / 100;
  const reasonOk = reason.trim().length >= 5;
  const canSend = !busy && delta !== null && delta !== 0 && reasonOk;

  const hint = useMemo(() => {
    if (delta === null) return 'Raqam kiriting (masalan 150000 yoki -20000)';
    if (delta === 0) return 'Balans o‘zgarmaydi';
    return delta > 0 ? `Restoranga qarzimiz ${som(delta)} so‘mga oshadi` : `Restoranga qarzimiz ${som(-delta)} so‘mga kamayadi`;
  }, [delta]);

  const send = async () => {
    if (!canSend) return;
    const { token } = useFinanceLock.getState();
    if (!token) { onNeedUnlock(); return; }
    if (!keyRef.current) keyRef.current = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    setBusy(true); setErr('');
    try {
      await adminApi.adjustRestaurantBalance(restaurant._id, {
        expectedBalance: current, newBalance: next, reason: reason.trim(), idempotencyKey: keyRef.current,
      }, token);
      softVibrate('success');
      onDone();
    } catch (e) {
      if (e.status === 423 || e.data?.code === 'FINANCE_LOCKED') { useFinanceLock.getState().lock(); onNeedUnlock(); }
      else setErr(e.message || 'Saqlab bo‘lmadi');
    }
    setBusy(false);
  };

  return (
    <Sheet title="Balansni tuzatish" subtitle={restaurant.name} onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-xl bg-canvas p-3 text-center">
          <div className="text-xs text-muted">Hozirgi balans</div>
          <div className={`text-2xl font-bold tabular-nums ${current < 0 ? 'text-red-600' : 'text-ink'}`}>{som(current)} so‘m</div>
        </div>

        <label className="block">
          <span className="text-sm font-medium text-ink">Yangi balans (so‘m)</span>
          <input inputMode="decimal" value={value} onChange={(e) => { setValue(e.target.value); setErr(''); }}
            className="mt-1 h-12 w-full rounded-xl border border-line bg-surface px-3 text-lg font-semibold tabular-nums focus:border-brand-400 focus:outline-none" />
        </label>

        <div className={`rounded-xl px-3 py-2.5 text-sm ${delta === null || delta === 0 ? 'bg-canvas text-muted' : delta > 0 ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
          {delta !== null && delta !== 0 && <b className="mr-1 tabular-nums">{delta > 0 ? '+' : '−'}{som(Math.abs(delta))}</b>}{hint}
        </div>

        <label className="block">
          <span className="text-sm font-medium text-ink">Sabab <span className="font-normal text-muted">(kamida 5 belgi, jurnalga yoziladi)</span></span>
          <textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="Masalan: 14.12 dagi naqd buyurtma ikki marta hisoblangan"
            className="mt-1 w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
        </label>

        <p className="text-[12px] leading-snug text-muted">
          Eski yozuvlar o‘zgarmaydi: farq yangi «tuzatish» yozuvi bo‘lib qo‘shiladi. LokmaGo daromadiga ta’sir qilmaydi. Restoran faqat «Hisob-kitob tuzatildi» ni ko‘radi.
        </p>

        {err && (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {err}
          </div>
        )}

        <button type="button" disabled={!canSend} onClick={send}
          className="h-12 w-full rounded-xl bg-brand-400 text-[15px] font-semibold text-brand-text disabled:opacity-40">
          {busy ? 'Saqlanmoqda…' : 'Tuzatishni saqlash'}
        </button>
      </div>
    </Sheet>
  );
}
