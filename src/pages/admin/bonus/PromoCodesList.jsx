import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';
import { CODE_FILTERS, CODE_STATES, Empty, ErrorBox, Pager, Pills, Skeleton, dateOnly, discountLabel, inputCls, som, when } from './shared';

/*
 * Promokodlar ro'yxati: qidiruv, holat filtri, (ixtiyoriy) partiya filtri, CSV eksport, bekor qilish.
 * Kod o'chirilmaydi — bekor qilinadi; ishlatilgan kod tarixi doim saqlanadi.
 */
export function PromoCodesList({ isAdmin, batchId = '', withBatchFilter = false }) {
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [qLive, setQLive] = useState('');
  const [batch, setBatch] = useState(batchId);
  const [batches, setBatches] = useState([]);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const t = useRef(null);

  useEffect(() => {
    if (!withBatchFilter) return;
    adminApi.promoBatches({ page: 1 }).then((d) => setBatches(d.items)).catch(() => {});
  }, [withBatchFilter]);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try { setData(await adminApi.promoCodes({ batchId: batch, state, q, page })); } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, [batch, state, q, page]);
  useEffect(() => { load(); }, [load]);

  const onSearch = (v) => {
    setQLive(v);
    clearTimeout(t.current);
    t.current = setTimeout(() => { setQ(v.trim()); setPage(1); }, 350);
  };

  const cancel = async (c) => {
    if (!await confirm({ title: `${c.code} bekor qilinsinmi?`, content: 'Kod boshqa ishlatilmaydi. O‘chirilmaydi — tarixda qoladi.', okText: 'Bekor qilish', tone: 'danger' })) return;
    try {
      const row = await adminApi.cancelPromoCode(c.id);
      setData((d) => ({ ...d, items: d.items.map((x) => (x.id === c.id ? row : x)) }));
    } catch (e) { setErr(e.message); }
  };

  const exportCsv = async () => {
    setExporting(true); setErr(null);
    try {
      const blob = await adminApi.exportPromoCodes({ batchId: batch, state });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `promokodlar-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { setErr(e.message); } finally { setExporting(false); }
  };

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <i className="ti ti-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className={`${inputCls} pl-9 uppercase placeholder:normal-case`} placeholder="Promokod qidirish" value={qLive} onChange={(e) => onSearch(e.target.value)} aria-label="Promokod qidirish" />
        </div>
        <button type="button" onClick={exportCsv} disabled={exporting} className="flex min-h-[44px] flex-none items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium text-ink disabled:opacity-50" aria-label="CSV yuklab olish">
          <i className={`ti ${exporting ? 'ti-loader-2 animate-spin' : 'ti-download'}`} /> CSV
        </button>
      </div>
      {withBatchFilter && batches.length > 0 && (
        <select className={`${inputCls} mt-2`} value={batch} onChange={(e) => { setBatch(e.target.value); setPage(1); }} aria-label="Partiya">
          <option value="">Barcha partiyalar</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      <div className="mt-2"><Pills items={CODE_FILTERS} value={state} onChange={(v) => { setState(v); setPage(1); }} /></div>

      <ErrorBox err={err} onRetry={load} />
      {!data && !err && <Skeleton n={4} h="h-16" />}
      {data && (
        <>
          <div className="mt-2 text-[12px] text-muted">{som(data.total)} ta kod</div>
          {data.items.length === 0 ? <div className="mt-2"><Empty>Kod topilmadi</Empty></div> : (
            <ul className={`mt-2 grid grid-cols-1 gap-2 ${loading ? 'opacity-60' : ''}`}>
              {data.items.map((c) => {
                const [label, cls] = CODE_STATES[c.state] || CODE_STATES.active;
                return (
                  <li key={c.id} className="min-w-0 rounded-2xl border border-line bg-surface px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-mono text-[15px] font-semibold tracking-wide text-ink">{c.code}</span>
                      <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-muted">
                      <span>{discountLabel(c.discountType, c.discountValue)}</span>
                      {!batchId && c.batch && <span className="min-w-0 truncate">{c.batch}</span>}
                      <span>{c.expiresAt ? `Muddat: ${dateOnly(c.expiresAt)}` : 'Muddatsiz'}</span>
                    </div>
                    {c.state === 'used' && (
                      <div className="mt-2 rounded-xl bg-canvas px-3 py-2 text-[12.5px] leading-snug text-ink">
                        <div className="flex min-w-0 gap-1.5"><span className="min-w-0 truncate">{c.usedBy?.name || 'Mijoz'}</span>{c.usedBy?.phone ? <span className="flex-none tabular-nums text-muted">· {c.usedBy.phone}</span> : null}</div>
                        <div className="mt-0.5 text-[11.5px] text-muted">
                          {c.order ? `Buyurtma ${c.order.number}${c.order.restaurant ? ` · ${c.order.restaurant}` : ''}` : ''} · {when(c.usedAt)}{c.usedAmount ? ` · −${som(c.usedAmount)} so‘m` : ''}
                        </div>
                      </div>
                    )}
                    {isAdmin && c.state === 'active' && (
                      <button type="button" onClick={() => cancel(c)} className="mt-2 min-h-[36px] rounded-lg px-2 text-[12.5px] font-medium text-red-600 active:opacity-70">Bekor qilish</button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Pager page={data.page} pages={data.pages} loading={loading} onPage={setPage} />
        </>
      )}
    </div>
  );
}
