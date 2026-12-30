import { useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { confirm, notify } from '@/components/ui/confirm';
import { useDistricts } from '@/components/delivery/districts';

export const PAYMENT_MODES = [
  { id: 'all', title: 'Naqd va karta', hint: 'Mijoz o‘zi tanlaydi', icon: 'ti-wallet' },
  { id: 'cash_only', title: 'Faqat naqd', hint: 'Karta orqali to‘lov o‘chadi', icon: 'ti-cash' },
  { id: 'card_only', title: 'Faqat karta', hint: 'Naqd to‘lov o‘chadi', icon: 'ti-credit-card' },
];
const SCOPES = [['all', 'Barchasi'], ['districts', 'Tumanlar'], ['selected', 'Tanlab']];
const distOf = (r) => r.district || 'pop';

/* Bosh admin: to'lov usulini barcha / tuman bo'yicha / tanlangan muassasalarga bittada qo'llash. */
export function PaymentModeSheet({ list, onClose, onDone }) {
  const districts = useDistricts();
  const [mode, setMode] = useState('cash_only');
  const [scope, setScope] = useState('all');
  const [picked, setPicked] = useState(() => new Set());      // tuman yoki muassasa id'lari (scope bo'yicha)
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const changeScope = (s) => { setScope(s); setPicked(new Set()); setQ(''); };
  const toggle = (id) => setPicked((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });

  const real = list.filter((r) => !r.isDemo);
  const targets = scope === 'all' ? real : real.filter((r) => picked.has(scope === 'districts' ? distOf(r) : r._id));
  const shown = real.filter((r) => String(r.name || '').toLowerCase().includes(q.trim().toLowerCase()));
  const allShownOn = shown.length > 0 && shown.every((r) => picked.has(r._id));
  const toggleShown = () => setPicked((prev) => { const next = new Set(prev); shown.forEach((r) => (allShownOn ? next.delete(r._id) : next.add(r._id))); return next; });
  const current = PAYMENT_MODES.find((m) => m.id === mode);

  const apply = async () => {
    if (busy || !targets.length) return;
    setBusy(true);                       // tasdiq oynasidagi Esc bu oynani ham yopib yubormasin
    const ok = await confirm({
      title: `${targets.length} ta muassasa: «${current.title}»?`,
      content: 'Mijozlarda darhol kuchga kiradi. Avval yaratilgan buyurtmalar o‘zgarmaydi.',
      okText: 'Qo‘llash', tone: mode === 'all' ? 'success' : 'warning',
    });
    if (!ok) { setBusy(false); return; }
    try {
      const body = { mode, scope, ...(scope === 'districts' ? { districtIds: [...picked] } : {}), ...(scope === 'selected' ? { restaurantIds: [...picked] } : {}) };
      const out = await adminApi.setPaymentMode(body);
      notify({ title: `Saqlandi: ${out.matched} ta muassasa`, tone: 'success' });
      onDone();
    } catch (e) {
      notify({ title: 'Saqlanmadi', content: e?.message || 'Qayta urinib ko‘ring', tone: 'danger' });
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/45 sm:p-4" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="To‘lov usuli" data-testid="pay-mode-sheet" onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-lg max-h-[92dvh] flex-col rounded-t-2xl sm:rounded-2xl bg-surface shadow-xl">
        <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-2">
          <h2 className="text-base font-semibold text-ink">To‘lov usuli</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Yopish" className="h-10 w-10 -mr-2 rounded-xl text-muted hover:bg-canvas"><i className="ti ti-x text-lg" /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-5 pb-4">
          <div role="radiogroup" aria-label="Qanday to‘lov qabul qilinadi" className="divide-y divide-line rounded-xl border border-line">
            {PAYMENT_MODES.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)} data-mode={m.id}
                className={`flex w-full items-center gap-3 px-3.5 py-3 text-left first:rounded-t-xl last:rounded-b-xl ${mode === m.id ? 'bg-brand-50' : 'hover:bg-canvas'}`}>
                <i className={`ti ${m.icon} text-xl ${mode === m.id ? 'text-brand-600' : 'text-muted'}`} />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-ink">{m.title}</span>
                  <span className="block text-xs text-muted">{m.hint}</span>
                </span>
                <i className={`ti ${mode === m.id ? 'ti-circle-check-filled text-brand-600' : 'ti-circle text-muted/50'} text-lg`} />
              </button>
            ))}
          </div>

          <p className="mt-4 mb-2 text-sm font-semibold text-ink">Kimga</p>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line p-1">
            {SCOPES.map(([id, label]) => (
              <button key={id} type="button" onClick={() => changeScope(id)} aria-pressed={scope === id} data-scope={id}
                className={`rounded-lg py-2 text-sm font-medium ${scope === id ? 'bg-brand-400 text-brand-text' : 'text-muted hover:bg-canvas'}`}>{label}</button>
            ))}
          </div>

          {scope === 'districts' && (
            <div className="mt-3 flex flex-wrap gap-2">
              {districts.map((d) => {
                const n = real.filter((r) => distOf(r) === d.id).length;
                if (!n) return null;
                const on = picked.has(d.id);
                return (
                  <button key={d.id} type="button" onClick={() => toggle(d.id)} aria-pressed={on}
                    className={`h-10 rounded-full border px-3.5 text-sm font-medium ${on ? 'border-brand-400 bg-brand-400 text-brand-text' : 'border-line text-ink hover:bg-canvas'}`}>
                    {d.uz.replace(' tumani', '')} <span className="tabular-nums opacity-70">{n}</span>
                  </button>
                );
              })}
            </div>
          )}

          {scope === 'selected' && (
            <div className="mt-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nomi bo‘yicha qidirish"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink focus:border-brand-400 focus:outline-none" />
              <button type="button" onClick={toggleShown} disabled={!shown.length} className="mt-2 text-sm font-medium text-brand-600 disabled:opacity-40">
                {allShownOn ? 'Belgilarni olib tashlash' : `Ko‘rinib turganlarini belgilash (${shown.length})`}
              </button>
              <div className="mt-1 divide-y divide-line">
                {shown.map((r) => (
                  <label key={r._id} className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                    <input type="checkbox" checked={picked.has(r._id)} onChange={() => toggle(r._id)} className="h-5 w-5 flex-none accent-brand-400" />
                    <span className="min-w-0 flex-1 break-words text-sm text-ink">{r.name}</span>
                    <span className="flex-none text-xs text-muted">{PAYMENT_MODES.find((m) => m.id === (r.paymentMode || 'all'))?.title}</span>
                  </label>
                ))}
                {!shown.length && <p className="py-4 text-center text-sm text-muted">Topilmadi</p>}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-line px-4 sm:px-5 py-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <button type="button" onClick={apply} disabled={busy || !targets.length} data-testid="pay-mode-apply"
            className="h-12 w-full rounded-xl bg-brand-400 text-sm font-semibold text-brand-text hover:bg-brand-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? 'Saqlanmoqda…' : targets.length ? `${targets.length} ta muassasaga qo‘llash` : 'Kimga qo‘llashni tanlang'}
          </button>
        </div>
      </div>
    </div>
  );
}
