import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { Empty, ErrorBox, PERIODS, Pager, Pills, Skeleton, TX_TYPES, inputCls, periodRange, som, when } from './shared';

/* Bonus balansi tarixi: har bir amal — kim, qancha, qaysi buyurtma, oldin/keyin balans. userId berilsa — faqat shu mijoz. */
const TYPE_FILTERS = [['', 'Hammasi'], ['cashback', 'Keshbek'], ['spend', 'Ishlatilgan'], ['spend_refund', 'Qaytarilgan'], ['cashback_revert', 'Qaytarib olingan'], ['admin_credit', 'Admin +'], ['admin_debit', 'Admin −'], ['expire', 'Muddati tugagan'], ['restaurant_bonus', 'Restoran bonusi']];

export function TransactionsList({ userId = '', reloadKey = 0 }) {
  const [type, setType] = useState('');
  const [period, setPeriod] = useState('all');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (period === 'custom' && (!custom.from || !custom.to)) return;
    setLoading(true); setErr(null);
    try { setData(await adminApi.bonusTransactions({ userId, type, page, ...periodRange(period, custom) })); } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, [userId, type, page, period, custom, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      {!userId && (
        <>
          <Pills items={PERIODS} value={period} onChange={(v) => { setPeriod(v); setPage(1); }} />
          {period === 'custom' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input type="date" aria-label="Boshlanish" className={inputCls} value={custom.from} onChange={(e) => setCustom((x) => ({ ...x, from: e.target.value }))} />
              <input type="date" aria-label="Tugash" className={inputCls} value={custom.to} onChange={(e) => setCustom((x) => ({ ...x, to: e.target.value }))} />
            </div>
          )}
        </>
      )}
      <div className="mt-2"><Pills items={TYPE_FILTERS} value={type} onChange={(v) => { setType(v); setPage(1); }} /></div>
      <ErrorBox err={err} onRetry={load} />
      {!data && !err && <Skeleton n={4} h="h-16" />}
      {data && (data.items.length === 0 ? <div className="mt-3"><Empty>Hali amal yo‘q</Empty></div> : (
        <ul className={`mt-3 grid grid-cols-1 gap-2 ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((t) => {
            const [label, cls] = TX_TYPES[t.type] || [t.type, 'text-ink'];
            return (
              <li key={t.id} className="min-w-0 rounded-2xl border border-line bg-surface px-3.5 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold ${cls}`}>{label}{t.byAdmin ? ' · admin' : ''}</div>
                    {!userId && <div className="flex min-w-0 gap-1.5 text-[12px] text-muted"><span className="min-w-0 truncate">{t.user.name || 'Mijoz'}</span>{t.user.phone ? <span className="flex-none tabular-nums">· {t.user.phone}</span> : null}</div>}
                  </div>
                  <div className="flex-none text-right">
                    <div className={`text-sm font-bold tabular-nums ${t.amount > 0 ? 'text-green-700' : 'text-ink'}`}>{t.amount > 0 ? '+' : '−'}{som(Math.abs(t.amount))}</div>
                    <div className="text-[11px] tabular-nums text-muted">{som(t.balanceBefore)} → {som(t.balanceAfter)}</div>
                  </div>
                </div>
                <div className="mt-1.5 text-[11.5px] leading-snug text-muted">
                  {t.order ? `Buyurtma ${t.order.number}${t.order.restaurant ? ` · ${t.order.restaurant}` : ''} · ` : ''}{when(t.createdAt)}
                  {t.description && !['Buyurtmada ishlatildi', 'Buyurtmadan keshbek'].includes(t.description) ? ` · ${t.description}` : ''}
                </div>
              </li>
            );
          })}
        </ul>
      ))}
      {data && <Pager page={data.page} pages={data.pages} loading={loading} onPage={setPage} />}
    </div>
  );
}
