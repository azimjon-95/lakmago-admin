import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { adminApi } from '@/api';
import { useAuth } from '@/store/auth';
import { confirm } from '@/components/ui/confirm';
import { Card, ErrorBox, Skeleton, dateOnly, discountLabel, som } from './shared';
import { PromoCodesList } from './PromoCodesList';

/* Bitta partiya: ko'rsatkichlar, to'xtatish/yoqish, ichidagi barcha kodlar (filtr, qidiruv, CSV). */
export function PromoBatchPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isAdmin = useAuth((s) => s.user?.role === 'admin');
  const [b, setB] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try { setB(await adminApi.promoBatch(id)); } catch (e) { setErr(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const toggle = async () => {
    const next = b.status === 'active' ? 'paused' : 'active';
    if (next === 'paused' && !await confirm({ title: 'Partiya to‘xtatilsinmi?', content: 'Ishlatilmagan kodlar qabul qilinmaydi. Ishlatilganlari tarixi saqlanadi. Keyin qayta yoqish mumkin.', okText: 'To‘xtatish', tone: 'danger' })) return;
    setBusy(true);
    try { setB({ ...b, ...(await adminApi.setPromoBatchStatus(id, next)) }); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="w-full min-w-0 max-w-3xl flex-1 overflow-x-hidden p-3 pb-24 sm:p-6">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => navigate('/gift-bonuses?tab=promo&sub=batches')} aria-label="Orqaga" className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line text-ink active:opacity-70"><i className="ti ti-arrow-left text-lg" /></button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-ink">{b?.name || 'Partiya'}</h1>
          <p className="truncate text-[12px] text-muted">{b ? `${discountLabel(b.discountType, b.discountValue)} chegirma${b.minOrderAmount ? ` · ${som(b.minOrderAmount)} so‘mdan` : ''}${b.maxDiscountAmount ? ` · ko‘pi ${som(b.maxDiscountAmount)}` : ''}` : 'Yuklanmoqda…'}</p>
        </div>
      </div>
      <ErrorBox err={err} onRetry={load} />
      {!b && !err && <Skeleton n={2} />}
      {b && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 [&>*]:min-w-0">
            <Card k="Yaratilgan" v={som(b.codeCount)} />
            <Card k="Ishlatilgan" v={som(b.used)} tone="blue" />
            <Card k="Ishlatilmagan" v={som(b.unused)} tone="green" />
            <Card k="Muddati tugagan" v={som(b.expired)} tone={b.expired ? 'amber' : undefined} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-line bg-surface px-3.5 py-3 text-[12.5px] text-muted">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${b.status === 'active' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{b.status === 'active' ? 'Faol' : 'To‘xtatilgan'}</span>
            <span>{b.startsAt ? `${dateOnly(b.startsAt)} dan` : ''} {b.expiresAt ? `${dateOnly(b.expiresAt)} gacha` : 'Muddatsiz'}</span>
            {b.discountGiven > 0 && <span>Berilgan chegirma: <b className="text-ink">{som(b.discountGiven)} so‘m</b></span>}
            {b.note && <span className="w-full text-ink">{b.note}</span>}
            {isAdmin && (
              <button type="button" disabled={busy} onClick={toggle} className={`ml-auto min-h-[36px] rounded-lg border px-3 text-[13px] font-medium disabled:opacity-50 ${b.status === 'active' ? 'border-red-200 text-red-600' : 'border-green-200 text-green-700'}`}>
                {b.status === 'active' ? 'To‘xtatish' : 'Qayta yoqish'}
              </button>
            )}
          </div>
          <h2 className="mt-5 text-[15px] font-semibold text-ink">Promokodlar</h2>
          <div className="mt-2.5"><PromoCodesList isAdmin={isAdmin} batchId={id} /></div>
        </>
      )}
    </div>
  );
}
