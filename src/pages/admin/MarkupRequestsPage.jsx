import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '@/api';
import { getSocket, joinAdmin } from '@/lib/socket';
import { confirm, confirmWithReason } from '@/components/ui/confirm';

/*
 * ═══ YETKAZISH NARX USTAMASI SO'ROVLARI ═══
 * Restoran ustamani o'zi o'zgartira olmaydi — so'rov yuboradi, shu yerda (yoki Telegram guruhidagi tugma bilan)
 * LokmaGo admini tasdiqlaydi yoki rad etadi. Tasdiqlansa ustama darhol mijozlar narxiga ta'sir qiladi.
 */
const dt = (d) => (d ? new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const pct = (n) => `${Math.round(Number(n) * 100) / 100}%`;
const som = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/,/g, ' ');
const example = (p) => som(Math.round(10000 * (1 + Number(p) / 100)));
const telHref = (p) => `tel:+${String(p || '').replace(/\D/g, '')}`;

const STATUS = {
  pending: { label: 'Kutilmoqda', cls: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Tasdiqlandi', cls: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Rad etildi', cls: 'bg-red-100 text-red-800' },
  cancelled: { label: 'Qaytarib olindi', cls: 'bg-gray-100 text-gray-600' },
};

export function MarkupRequestsPage() {
  const [params] = useSearchParams();
  const focusId = params.get('id');
  const [tab, setTab] = useState('pending');
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await adminApi.markupRequests(tab);
      setItems(r.items); setPending(r.pending);
    } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, [tab]);
  useEffect(() => { setLoading(true); load(); }, [load]);

  // Jonli: yangi so'rov yoki qaror (Telegramdan ham) — ro'yxat yangilanadi
  useEffect(() => {
    const s = getSocket(); joinAdmin();
    const on = () => load();
    s.on('markup:new', on); s.on('markup:update', on);
    return () => { s.off('markup:new', on); s.off('markup:update', on); };
  }, [load]);

  const approve = async (r) => {
    const ok = await confirm({
      title: `${r.restaurantName}: ustama ${pct(r.currentPercent)} → ${pct(r.requestedPercent)}?`,
      content: `Tasdiqlansa yetkazishda zalda 10 000 so'mlik taom mijozga ${example(r.requestedPercent)} so'm bo'lib ko'rinadi (hozir ${example(r.currentPercent)}).`,
      okText: 'Tasdiqlash',
    });
    if (!ok) return;
    setBusy(r._id); setErr(null);
    try { await adminApi.approveMarkup(r._id); await load(); } catch (e) { setErr(e.message); await load(); } finally { setBusy(null); }
  };

  const reject = async (r) => {
    const res = await confirmWithReason(`${r.restaurantName} so‘rovi rad etilsinmi?`, 'Restoranga ko‘rinadigan sabab (ixtiyoriy)');
    if (!res) return;
    const reason = typeof res === 'string' ? res.trim() : '';
    setBusy(r._id); setErr(null);
    try { await adminApi.rejectMarkup(r._id, reason); await load(); } catch (e) { setErr(e.message); await load(); } finally { setBusy(null); }
  };

  return (
    <div className="min-w-0 flex-1 p-4 sm:p-6">
      <div className="mb-4">
        <h1 className="text-lg font-semibold text-ink sm:text-xl">Narx ustamasi so‘rovlari</h1>
        <p className="mt-0.5 text-xs text-muted sm:text-sm">
          Restoran yetkazishdagi narx ustamasini o‘zgartirmoqchi bo‘lsa, shu yerda tasdiqlanadi yoki rad etiladi
        </p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 sm:inline-grid sm:w-80">
        {[['pending', `Kutilmoqda${pending ? ` (${pending})` : ''}`], ['done', 'Tarix']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === k ? 'bg-brand-400/15 text-brand-600' : 'text-muted hover:bg-canvas'}`}>
            {label}
          </button>
        ))}
      </div>

      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      {loading ? <div className="py-10 text-center text-muted">Yuklanmoqda...</div>
        : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line py-12 text-center text-sm text-muted">
            {tab === 'pending' ? 'Kutilayotgan so‘rov yo‘q' : 'Tarix bo‘sh'}
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((r) => {
              const st = STATUS[r.status] || STATUS.pending;
              return (
                <li key={r._id} className={`min-w-0 rounded-xl border bg-surface p-4 ${focusId === r._id ? 'border-brand-400 ring-2 ring-brand-400/30' : 'border-line'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-base font-semibold text-ink">{r.restaurantName}</div>
                      <div className="text-xs text-muted">{dt(r.createdAt)}{r.requestedBy ? ` · ${r.requestedBy}` : ''}</div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span>
                  </div>

                  <div className="mt-3 flex items-center gap-2 text-lg font-semibold text-ink">
                    <span className="text-muted">{pct(r.currentPercent)}</span>
                    <i className="ti ti-arrow-right text-muted" />
                    <span className="text-brand-600">{pct(r.requestedPercent)}</span>
                    <span className={`ml-1 text-xs font-medium ${r.requestedPercent > r.currentPercent ? 'text-red-600' : 'text-emerald-600'}`}>
                      {r.requestedPercent > r.currentPercent ? '▲ oshiradi' : '▼ kamaytiradi'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    Zalda 10 000 so‘m → yetkazishda <b className="text-ink">{example(r.requestedPercent)}</b> so‘m (hozir {example(r.currentPercent)})
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    {r.phone
                      ? <a href={telHref(r.phone)} className="inline-flex items-center gap-1.5 rounded-lg bg-canvas px-3 py-2 font-medium text-ink"><i className="ti ti-phone" />{r.phone}</a>
                      : <span className="rounded-lg bg-canvas px-3 py-2 text-muted">Telefon raqami kiritilmagan</span>}
                  </div>

                  {r.status === 'pending' ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" disabled={busy === r._id} onClick={() => approve(r)}
                        className="rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">✅ Tasdiqlash</button>
                      <button type="button" disabled={busy === r._id} onClick={() => reject(r)}
                        className="rounded-lg border border-red-300 px-3 py-2.5 text-sm font-semibold text-red-600 disabled:opacity-50">❌ Rad etish</button>
                    </div>
                  ) : (
                    <div className="mt-3 text-xs text-muted">
                      {r.decidedBy ? `${r.decidedBy} · ` : ''}{dt(r.decidedAt)}{r.decidedVia === 'telegram' ? ' · Telegram' : ''}
                      {r.rejectReason ? <div className="mt-1 text-ink">Sabab: {r.rejectReason}</div> : null}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
