import { useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { ErrorBox, Field, MoneyInput, Skeleton, Switch, som } from './shared';

/*
 * Keshbek sozlamalari. Keshbek FAQAT yetkazilgan buyurtmadan, mijoz HAQIQATDA to'lagan taom summasidan
 * (promokod va bonus bilan to'langan qism hisobga olinmaydi). Bekor/qaytarilsa — qaytarib olinadi.
 */
const FULFILL = [['delivery', 'Yetkazib berish'], ['pickup', 'Olib ketish']];
const PAYS = [['cash', 'Naqd'], ['click', 'Click'], ['payme', 'Payme'], ['uzum', 'Uzum']];
const EXPIRY = [[0, 'Muddatsiz'], [30, '30 kun'], [90, '90 kun'], [180, '180 kun']];

export function CashbackTab({ isAdmin }) {
  const [cb, setCb] = useState(null);
  const [saved, setSaved] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    adminApi.bonusSettings().then((s) => { setCb(s.cashback); setSaved(s.cashback); }).catch((e) => setErr(e.message));
  }, []);

  const set = (k) => (v) => { setOk(false); setCb((x) => ({ ...x, [k]: v })); };
  const toggleIn = (k, v) => set(k)((cb[k] || []).includes(v) ? cb[k].filter((x) => x !== v) : [...(cb[k] || []), v]);
  const dirty = cb && saved && JSON.stringify(cb) !== JSON.stringify(saved);
  const pct = cb?.type === 'percent';

  const save = async () => {
    setErr(null);
    if (cb.enabled && !(cb.value > 0)) return setErr('Keshbek miqdorini kiriting');
    if (pct && cb.value > 100) return setErr('Foiz 100 dan oshmasin');
    setBusy(true);
    try {
      const s = await adminApi.updateBonusSettings({ cashback: {
        enabled: cb.enabled, type: cb.type, value: Number(cb.value) || 0, minOrderAmount: cb.minOrderAmount || 0,
        maxCashback: cb.maxCashback || 0, expiryDays: cb.expiryDays || 0, fulfillments: cb.fulfillments || [], paymentMethods: cb.paymentMethods || [],
      } });
      setCb(s.cashback); setSaved(s.cashback); setOk(true);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (!cb) return <div className="mt-3"><ErrorBox err={err} />{!err && <Skeleton n={3} />}</div>;
  const ro = !isAdmin;
  const example = pct ? Math.floor((100_000 * (Number(cb.value) || 0)) / 100) : Number(cb.value) || 0;
  const capped = cb.maxCashback > 0 ? Math.min(example, cb.maxCashback) : example;

  return (
    <div className="mt-3 grid gap-4">
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-ink">Keshbek</div>
          <div className="text-[12px] text-muted">{cb.enabled ? 'Yoqilgan — yetkazilgan buyurtmadan balansga tushadi' : 'O‘chiq — mijozga berilmaydi'}</div>
        </div>
        <Switch on={cb.enabled} disabled={ro} label="Keshbek" onChange={() => set('enabled')(!cb.enabled)} />
      </div>

      <fieldset disabled={ro} className="grid gap-4">
        <Field label="Turi">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
            {[['percent', 'Foiz (%)'], ['fixed', 'Qat’iy summa']].map(([k, l]) => <button key={k} type="button" onClick={() => setCb((x) => ({ ...x, type: k, value: k === 'percent' ? 5 : 1_000 }))} className={`min-h-[40px] rounded-lg text-[13px] font-semibold ${cb.type === k ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{l}</button>)}
          </div>
        </Field>
        <Field label={pct ? 'Foiz' : 'Summa'}>{pct ? <MoneyInput value={cb.value} suffix="%" onChange={(v) => set('value')(Math.min(100, v))} /> : <MoneyInput value={cb.value} onChange={set('value')} />}</Field>
        <Field label="Minimal buyurtma summasi" hint="Mijoz to‘lagan taom summasi shundan kam bo‘lsa keshbek yo‘q"><MoneyInput value={cb.minOrderAmount} placeholder="0 — cheklovsiz" onChange={set('minOrderAmount')} /></Field>
        <Field label="Maksimal keshbek (bitta buyurtmaga)"><MoneyInput value={cb.maxCashback} placeholder="0 — cheklovsiz" onChange={set('maxCashback')} /></Field>
        <Field label="Amal qilish muddati" hint="Shu muddatda ishlatilmagan keshbek balansdan yechiladi">
          <div className="flex flex-wrap gap-2">{EXPIRY.map(([d, l]) => <button key={d} type="button" onClick={() => set('expiryDays')(d)} className={`min-h-[40px] rounded-xl border px-3 text-sm font-medium ${Number(cb.expiryDays) === d ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{l}</button>)}</div>
        </Field>
        <Field label="Qaysi buyurtmalarga" hint="Hech biri tanlanmasa — hammasiga">
          <div className="flex flex-wrap gap-2">
            {FULFILL.map(([k, l]) => <button key={k} type="button" aria-pressed={(cb.fulfillments || []).includes(k)} onClick={() => toggleIn('fulfillments', k)} className={`min-h-[40px] rounded-xl border px-3 text-sm font-medium ${(cb.fulfillments || []).includes(k) ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{l}</button>)}
            {PAYS.map(([k, l]) => <button key={k} type="button" aria-pressed={(cb.paymentMethods || []).includes(k)} onClick={() => toggleIn('paymentMethods', k)} className={`min-h-[40px] rounded-xl border px-3 text-sm font-medium ${(cb.paymentMethods || []).includes(k) ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{l}</button>)}
          </div>
        </Field>
      </fieldset>

      <div className="rounded-xl bg-canvas px-3 py-2.5 text-[12.5px] leading-snug text-ink">
        Misol: mijoz 100 000 so‘mlik taomga to‘ladi → balansiga <b>{som(capped)} so‘m</b> tushadi (buyurtma yetkazilgach). Promokod yoki bonus bilan to‘langan qismga keshbek berilmaydi.
      </div>
      <ErrorBox err={err} />
      {ok && <div className="rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-700">Saqlandi</div>}
      {isAdmin && (
        <button type="button" onClick={save} disabled={busy || !dirty} className="min-h-[48px] w-full rounded-xl bg-brand-400 text-[15px] font-semibold text-brand-text disabled:opacity-50">
          {busy ? 'Saqlanmoqda…' : 'Saqlash'}
        </button>
      )}
      {!isAdmin && <p className="text-[12px] text-muted">O‘zgartirish faqat bosh admin uchun.</p>}
    </div>
  );
}
