import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';
import { Empty, ErrorBox, Field, MoneyInput, Pager, Skeleton, inputCls, som, newRequestId } from './shared';
import { TransactionsList } from './TransactionsList';

/*
 * Mijoz bonus balanslari: ro'yxat (eng kattasidan), qidiruv (telefon/ism), mijozni ochsangiz — tarixi va
 * admin tuzatishi (qo'shish/kamaytirish, sabab majburiy, balans manfiyga tushmaydi, takroriy bosish ikki marta yozmaydi).
 */
export function WalletsTab({ isAdmin }) {
  const [q, setQ] = useState('');
  const [qLive, setQLive] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(null);
  const t = useRef(null);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try { setData(await adminApi.bonusWallets({ q, page })); } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, [q, page]);
  useEffect(() => { load(); }, [load]);

  const onSearch = (v) => {
    setQLive(v);
    clearTimeout(t.current);
    t.current = setTimeout(() => { setQ(v.trim()); setPage(1); }, 350);
  };

  if (open) return <WalletDetail user={open} isAdmin={isAdmin} onBack={() => { setOpen(null); load(); }} />;

  return (
    <div className="mt-3">
      <div className="relative">
        <i className="ti ti-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className={`${inputCls} pl-9`} placeholder="Telefon, @username yoki ism" value={qLive} onChange={(e) => onSearch(e.target.value)} aria-label="Mijoz qidirish" />
      </div>
      <p className="mt-1.5 text-[11.5px] text-muted">{q ? 'Qidiruv natijasi (balansi 0 bo‘lganlar ham)' : 'Balansi bor mijozlar — eng kattasidan'}</p>
      <ErrorBox err={err} onRetry={load} />
      {!data && !err && <Skeleton n={4} h="h-14" />}
      {data && (data.items.length === 0 ? <div className="mt-2"><Empty>{q ? 'Mijoz topilmadi' : 'Hali hech kimda bonus yo‘q'}</Empty></div> : (
        <ul className={`mt-2 grid grid-cols-1 gap-2 ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((u) => (
            <li key={u.id} className="min-w-0">
              <button type="button" onClick={() => setOpen(u)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3 text-left active:opacity-80">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-ink">{u.name || 'Mijoz'}</div>
                  <div className="truncate text-[12px] tabular-nums text-muted">{u.phone || '—'}</div>
                </div>
                <div className="flex-none text-right text-[15px] font-bold tabular-nums text-ink">{som(u.balance)} <span className="text-[11px] font-normal text-muted">so‘m</span></div>
                <i className="ti ti-chevron-right flex-none text-muted" />
              </button>
            </li>
          ))}
        </ul>
      ))}
      {data && <Pager page={data.page} pages={data.pages} loading={loading} onPage={setPage} />}
    </div>
  );
}

export function WalletDetail({ user, isAdmin, onBack }) {
  const [walletOff, setWalletOff] = useState(false);
  const [sent, setSent] = useState('');
  useEffect(() => { adminApi.bonusSettings().then((s) => setWalletOff(!s.walletEnabled)).catch(() => {}); }, []);
  const [balance, setBalance] = useState(user.balance);
  const [dir, setDir] = useState(1);
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reqId = useRef(newRequestId());

  const submit = async (e) => {
    e.preventDefault();
    setErr(null); setSent('');
    if (!(amount > 0)) return setErr('Summani kiriting');
    if (reason.trim().length < 3) return setErr('Sababini yozing');
    if (dir < 0 && amount > balance) return setErr('Balansdan ko‘p kamaytirib bo‘lmaydi');
    if (!await confirm({ title: `${dir > 0 ? '+' : '−'}${som(amount)} so‘m`, content: `${user.name || 'Mijoz'} balansi: ${som(balance)} → ${som(balance + dir * amount)} so‘m. Sabab: ${reason.trim()}${dir > 0 ? '. Mijozga xabar boradi.' : ''}`, okText: 'Tasdiqlash' })) return;
    setBusy(true);
    try {
      const r = await adminApi.adjustBonus({ userId: user.id, amount: dir * amount, reason: reason.trim(), requestId: reqId.current });
      setBalance(r.balance); setAmount(0); setReason(''); setReloadKey((k) => k + 1);
      reqId.current = newRequestId();
      if (r.notified) {
        const via = [r.notified.push > 0 && 'ilova bildirishnomasi', r.notified.telegram && 'Telegram bot'].filter(Boolean).join(' va ');
        setSent(via ? `Keshbek qo‘shildi. Xabar yuborildi: ${via}.` : 'Keshbek qo‘shildi, lekin xabar yetmadi: mijozda bildirishnoma yoqilmagan va botga yozib bo‘lmadi.');
      }
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} aria-label="Orqaga" className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line text-ink"><i className="ti ti-arrow-left text-lg" /></button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-ink">{user.name || 'Mijoz'}</div>
          <div className="truncate text-[12px] tabular-nums text-muted">{[user.phone, user.username && `@${user.username}`].filter(Boolean).join(', ') || '—'}</div>
        </div>
        <div className="flex-none text-right"><div className="text-[11px] text-muted">Balans</div><div className="text-lg font-bold tabular-nums text-ink">{som(balance)}</div></div>
      </div>

      {walletOff && <div role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">Balansdan to‘lash hozir o‘chiq: mijoz bu keshbekni ishlata olmaydi. «Sovg‘a-bonuslar» bo‘limidagi sozlamadan yoqing.</div>}
      {sent && <div role="status" className="mt-3 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-800">{sent}</div>}

      {isAdmin && (
        <form onSubmit={submit} className="mt-3 grid gap-3 rounded-2xl border border-line bg-surface p-3.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
            {[[1, 'Qo‘shish'], [-1, 'Kamaytirish']].map(([k, l]) => <button key={k} type="button" onClick={() => setDir(k)} className={`min-h-[40px] rounded-lg text-[13px] font-semibold ${dir === k ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{l}</button>)}
          </div>
          <Field label="Summa"><MoneyInput value={amount} onChange={setAmount} /></Field>
          <Field label="Sabab" hint="Tarixda saqlanadi"><input className={inputCls} value={reason} maxLength={200} placeholder="Masalan: shikoyat bo‘yicha kompensatsiya" onChange={(e) => setReason(e.target.value)} /></Field>
          {err && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{err}</div>}
          <button type="submit" disabled={busy} className="min-h-[48px] rounded-xl bg-brand-400 text-[15px] font-semibold text-brand-text disabled:opacity-50">{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
        </form>
      )}

      <h2 className="mt-5 text-[15px] font-semibold text-ink">Tarix</h2>
      <div className="mt-2"><TransactionsList userId={user.id} reloadKey={reloadKey} /></div>
    </div>
  );
}
