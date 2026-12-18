import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { Sheet } from '@/components/billing/Sheet';
import { som } from '@/components/billing/format';

const ACTIONS = {
  balance_adjust: { label: 'Balans tuzatildi', icon: 'ti-adjustments-dollar', cls: 'text-brand-600 bg-brand-50' },
  pin_setup: { label: 'PIN yaratildi', icon: 'ti-key', cls: 'text-blue-700 bg-blue-50' },
  unlock: { label: 'Qulf ochildi', icon: 'ti-lock-open', cls: 'text-green-700 bg-green-50' },
  unlock_failed: { label: 'Noto‘g‘ri PIN', icon: 'ti-alert-triangle', cls: 'text-red-700 bg-red-50' },
  unlock_locked: { label: 'PIN bloklandi', icon: 'ti-ban', cls: 'text-red-700 bg-red-50' },
};
const t = (d) => new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Moliya o'zgarishlar jurnali: qachon, kim, qaysi restoran, oldin → keyin, sabab. Faqat o'qiladi. */
export function AuditSheet({ restaurant = null, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [more, setMore] = useState(false);

  const load = useCallback(async (before) => {
    setLoading(true); setErr('');
    try {
      const q = new URLSearchParams({ limit: '50' });
      if (restaurant?._id) q.set('restaurantId', restaurant._id);
      if (before) q.set('before', before);
      const r = await adminApi.financeAudit(`?${q}`);
      const list = r.entries || [];
      setRows((prev) => (before ? [...prev, ...list] : list));
      setMore(list.length === 50);
    } catch (e) { setErr(e.message || 'Yuklab bo‘lmadi'); }
    setLoading(false);
  }, [restaurant]);
  useEffect(() => { load(); }, [load]);

  return (
    <Sheet title="O‘zgarishlar tarixi" subtitle={restaurant ? restaurant.name : 'Barcha restoranlar'} onClose={onClose} wide>
      {err && <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <ul className="space-y-2">
        {rows.map((a) => {
          const m = ACTIONS[a.action] || { label: a.action, icon: 'ti-point', cls: 'text-muted bg-canvas' };
          const isAdj = a.action === 'balance_adjust';
          return (
            <li key={a.id} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium ${m.cls}`}><i className={`ti ${m.icon}`} />{m.label}</span>
                <span className="text-[11px] tabular-nums text-muted">{t(a.at)}</span>
              </div>
              {isAdj && (
                <div className="mt-2">
                  <div className="text-sm font-semibold text-ink">{a.restaurantName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[15px] tabular-nums">
                    <span className="text-muted line-through decoration-1">{som(a.before)}</span>
                    <i className="ti ti-arrow-right text-muted" />
                    <b className="text-ink">{som(a.after)}</b>
                    <span className={`text-sm font-semibold ${a.delta >= 0 ? 'text-green-700' : 'text-red-600'}`}>({a.delta >= 0 ? '+' : '−'}{som(Math.abs(a.delta))})</span>
                  </div>
                  {a.reason && <div className="mt-1.5 rounded-lg bg-canvas px-2.5 py-1.5 text-[13px] text-ink">{a.reason}</div>}
                </div>
              )}
              <div className="mt-1.5 text-[12px] text-muted">{a.actorName || 'Admin'}{a.via === 'backup' ? ' · zahira PIN' : ''}</div>
            </li>
          );
        })}
      </ul>
      {!loading && rows.length === 0 && !err && <div className="py-10 text-center text-sm text-muted">Hali o‘zgarish yo‘q</div>}
      {loading && <div className="py-6 text-center text-sm text-muted">Yuklanmoqda…</div>}
      {more && !loading && (
        <button type="button" onClick={() => load(rows[rows.length - 1]?.at)} className="mt-3 h-11 w-full rounded-xl border border-line text-sm font-medium text-ink hover:bg-canvas">Yana yuklash</button>
      )}
    </Sheet>
  );
}
