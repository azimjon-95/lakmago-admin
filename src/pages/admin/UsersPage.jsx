import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import { useAuth } from '@/store/auth';
import { WalletDetail } from './bonus/WalletsTab';
import { ErrorBox, inputCls, som } from './bonus/shared';
import { customerStats, filterCustomers, fromUser, mergeCustomers } from '@/lib/customerList';

const FILTERS = [['all', 'Hammasi'], ['bonus', 'Keshbekli'], ['new', 'Yangi, 7 kun'], ['phone', 'Telefonli']];
const MAX_WALLET_PAGES = 40;          // 1200 ta balansli mijoz; undan ko'pi bo'lsa summa «+» bilan
const SHOW_LIMIT = 200;

/* Balansi bor barcha mijozlar (server balans bo'yicha kamayish tartibida, 30 tadan beradi). */
async function loadWallets() {
  const first = await adminApi.bonusWallets({ page: 1 });
  const items = [...first.items];
  const last = Math.min(first.pages, MAX_WALLET_PAGES);
  for (let p = 2; p <= last; p += 5) {
    const batch = await Promise.all(Array.from({ length: Math.min(5, last - p + 1) }, (_, i) => adminApi.bonusWallets({ page: p + i })));
    batch.forEach((r) => items.push(...r.items));
  }
  return { items, total: first.total };
}

/* Ko'rsatkich = filtr: raqam bosilsa ro'yxat shu guruhga qisqaradi. */
function Monitor({ stats, value, onChange }) {
  return (
    <div className="mt-2 overflow-hidden rounded-2xl bg-ink text-white">
      <div className="flex items-baseline justify-between gap-3 px-3.5 pt-2.5">
        <span className="text-[12px] text-white/60">Mijozlardagi keshbek</span>
        <span className="text-[17px] font-bold tabular-nums">{stats ? `${som(stats.bonusTotal)}${stats.bonusPartial ? '+' : ''} so‘m` : '—'}</span>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-px border-t border-white/10 bg-white/10" role="group" aria-label="Filtr">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => onChange(id)} aria-pressed={value === id}
            className={`min-h-[52px] min-w-0 px-1 py-1.5 ${value === id ? 'bg-brand-400 text-brand-text' : 'bg-ink active:opacity-80'}`}>
            <span className="block text-[16px] font-bold leading-tight tabular-nums">{stats?.[id] ?? '—'}</span>
            <span className={`block truncate text-[11px] ${value === id ? '' : 'text-white/60'}`}>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* Mijozlar: telefon, @username yoki ism-familiya bo'yicha qidiruv. Mijoz ochilsa — balans, keshbek berish va tarix. */
export function UsersPage() {
  const isAdmin = useAuth((s) => s.user?.role === 'admin');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);               // qidiruv natijasi
  const [base, setBase] = useState(null);                 // { wallets, walletTotal, latest, total }
  const [err, setErr] = useState(null);
  const [open, setOpen] = useState(null);
  const [tick, setTick] = useState(0);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    let stale = false;
    setErr(null);
    Promise.all([loadWallets(), adminApi.getUsers(), adminApi.getStats().catch(() => null)])
      .then(([w, latest, st]) => { if (!stale) setBase({ wallets: w.items, walletTotal: w.total, latest: latest.map(fromUser), total: st?.users ?? null }); })
      .catch((e) => { if (!stale) setErr(e.message); });
    return () => { stale = true; };
  }, [tick]);

  useEffect(() => {
    let stale = false;                                    // eski qidiruv javobi yangisini bosib ketmasin
    setFound(null);
    if (q) {
      adminApi.getUsers({ q })
        .then((r) => { if (!stale) setFound(r.map(fromUser)); })
        .catch((e) => { if (!stale) setErr(e.message); });
    }
    return () => { stale = true; };
  }, [q, tick]);

  const stats = useMemo(() => (base ? customerStats(base) : null), [base]);
  const rows = useMemo(() => {
    const src = q ? found && mergeCustomers([], found) : base && mergeCustomers(base.wallets, base.latest);
    return src ? filterCustomers(src, filter) : null;
  }, [q, found, base, filter]);

  const back = useCallback(() => { setOpen(null); setTick((n) => n + 1); }, []);
  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 flex-1 p-4 sm:p-6">
      {open ? <WalletDetail user={open} isAdmin={isAdmin} onBack={back} /> : (
        <>
          <h1 className="text-xl font-semibold text-ink">Mijozlar</h1>
          <Monitor stats={stats} value={filter} onChange={setFilter} />
          <div className="relative mt-2">
            <i className="ti ti-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-9`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Telefon, @username yoki ism" aria-label="Mijoz qidirish" />
          </div>
          <ErrorBox err={err} onRetry={() => setTick((n) => n + 1)} />
          {!rows && !err && <div className="py-10 text-center text-sm text-muted">Yuklanmoqda...</div>}
          {rows && rows.length === 0 && <div className="py-12 text-center text-sm text-muted">{q || filter !== 'all' ? 'Mijoz topilmadi' : 'Hozircha mijoz yo‘q'}</div>}
          {rows && rows.length > 0 && (
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {rows.slice(0, SHOW_LIMIT).map((u) => (
                <li key={u.id}>
                  <button type="button" onClick={() => setOpen(u)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-canvas">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-ink">{u.name}</div>
                      <div className="truncate text-[12px] tabular-nums text-muted">{[u.phone, u.username && `@${u.username}`].filter(Boolean).join(', ') || 'Telegram mijoz'}</div>
                    </div>
                    {u.balance > 0 && <div className="flex-none text-[13px] font-semibold tabular-nums text-ink">{som(u.balance)} so‘m</div>}
                    <i className="ti ti-chevron-right flex-none text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {rows && (rows.length > SHOW_LIMIT || (!q && filter !== 'bonus' && base?.total > base?.latest.length)) && (
            <p className="mt-2 text-center text-[12px] text-muted">Keshbeklilar va oxirgi 100 mijoz ko‘rsatilgan. Qolganini qidiruvdan toping.</p>
          )}
        </>
      )}
    </div>
  );
}
