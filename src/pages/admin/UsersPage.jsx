import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { useAuth } from '@/store/auth';
import { WalletDetail } from './bonus/WalletsTab';
import { ErrorBox, inputCls, som } from './bonus/shared';

/* Mijozlar: telefon, @username yoki ism-familiya bo'yicha qidiruv. Mijoz ochilsa — balans, keshbek berish va tarix. */
export function UsersPage() {
  const isAdmin = useAuth((s) => s.user?.role === 'admin');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [err, setErr] = useState(null);
  const [open, setOpen] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    let stale = false;                       // eski qidiruv javobi yangisini bosib ketmasin
    setErr(null);
    adminApi.getUsers({ q })
      .then((r) => { if (!stale) setUsers(r); })
      .catch((e) => { if (!stale) setErr(e.message); });
    return () => { stale = true; };
  }, [q, tick]);

  const back = useCallback(() => { setOpen(null); setTick((n) => n + 1); }, []);
  const name = (u) => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || 'Mijoz';

  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 flex-1 p-4 sm:p-6">
      {open ? <WalletDetail user={open} isAdmin={isAdmin} onBack={back} /> : (
        <>
          <h1 className="text-xl font-semibold text-ink">Mijozlar</h1>
          <p className="mb-3 text-sm text-muted">Mijozni toping va keshbek bilan rag‘batlantiring</p>
          <div className="relative">
            <i className="ti ti-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-9`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Telefon, @username yoki ism" aria-label="Mijoz qidirish" />
          </div>
          <ErrorBox err={err} onRetry={() => setTick((n) => n + 1)} />
          {!users && !err && <div className="py-10 text-center text-sm text-muted">Yuklanmoqda...</div>}
          {users && users.length === 0 && <div className="py-12 text-center text-sm text-muted">{q ? 'Mijoz topilmadi' : 'Hozircha mijoz yo‘q'}</div>}
          {users && users.length > 0 && (
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {users.map((u) => (
                <li key={u._id}>
                  <button type="button" onClick={() => setOpen({ id: u._id, name: name(u), phone: u.phone || '', username: u.username || '', balance: Math.trunc(u.bonusBalance || 0) })}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-canvas">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-ink">{name(u)}</div>
                      <div className="truncate text-[12px] tabular-nums text-muted">{[u.phone, u.username && `@${u.username}`].filter(Boolean).join(', ') || 'Telegram mijoz'}</div>
                    </div>
                    {u.bonusBalance > 0 && <div className="flex-none text-[13px] font-semibold tabular-nums text-ink">{som(u.bonusBalance)} so‘m</div>}
                    <i className="ti ti-chevron-right flex-none text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
