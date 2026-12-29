import { useCallback, useEffect, useRef, useState } from 'react';
import { panelApi } from '@/api';
import { getSocket } from '@/lib/socket';
import { useAuth } from '@/store/auth';
import { playSound, stopSound } from '@/lib/soundQueue';
import { soundAllowed } from '@/lib/notifSettings';
import { resolveNotification } from '@/lib/notificationCenter';
import { REMIND_MS, usePendingReservations, visibleOf } from '@/lib/pendingReservations';

const REASONS = ['Stol band', 'Shu vaqtda ishlamaymiz', 'Joy yetarli emas'];
const TRUST = {
  risk: ['Ehtiyot bo‘ling: oldin bekor qilgan', 'text-red-600'],
  new: ['Yangi mijoz', 'text-blue-600'],
  ok: ['Ishonchli mijoz', 'text-green-600'],
};

/**
 * YANGI STOL BRONI — panelning istalgan sahifasida chiqadigan oyna (telefonda pastdan, kompyuterda o'rtada).
 * Javob berilmasa yoki «Keyinroq» bosilsa — 3 daqiqadan keyin bron ohangi bilan yana chiqadi. Birinchi ovozni bildirishnoma
 * markazi chaladi (lib/notificationCenter); panelga kirishda jim — oyna ko'rinadi, ovoz chalinmaydi.
 */
export function ReservationAlert() {
  const role = useAuth((s) => s.user?.role);
  const authed = useAuth((s) => s.status) === 'authed';
  const enabled = authed && role === 'restaurant';
  const { list, snoozed, now, setList, tick, snooze, drop, reset } = usePendingReservations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const lastRing = useRef(Date.now());

  const load = useCallback(async () => {
    try { setList(await panelApi.getAppReservations()); } catch { /* internet zaif — oxirgi ro'yxat qoladi, keyingi aylanishda yana */ }
  }, [setList]);

  useEffect(() => {
    if (!enabled) { reset(); return undefined; }
    load();
    const socket = getSocket();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    const events = ['reservation:new', 'reservation:update', 'connect'];
    events.forEach((e) => socket.on(e, load));
    document.addEventListener('visibilitychange', onVisible);
    // Soket uzilgan bo'lsa tez-tez, ishlab tursa siyrak
    let n = 0;
    const timer = setInterval(() => {
      n += 1; tick();
      if (document.visibilityState === 'visible' && (!socket.connected || n % 4 === 0)) load();
    }, 15_000);
    return () => {
      events.forEach((e) => socket.off(e, load));
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [enabled, load, reset, tick]);

  const visible = enabled ? visibleOf(list, snoozed, now) : [];
  const head = visible[0];

  // Yangi bron oynaga chiqqanda sanoq yangidan; keyin javobsiz turgan har 3 daqiqada ohang qaytadi
  useEffect(() => { setError(''); setRejecting(false); lastRing.current = Date.now(); }, [head?.id]);
  useEffect(() => {
    if (!head || Date.now() - lastRing.current < REMIND_MS) return;
    lastRing.current = Date.now();
    if (soundAllowed('reservation')) playSound('reservations', 'HIGH');
  }, [now, head]);
  // «Keyinroq»dan qaytgan bron: oyna ohang bilan chiqadi
  const wasSnoozed = head && snoozed[head.id];
  useEffect(() => { if (wasSnoozed && soundAllowed('reservation')) playSound('reservations', 'HIGH'); }, [wasSnoozed, head?.id]);

  if (!head) return null;

  const decide = async (status, reason = '') => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await panelApi.updateReservationStatus(head.id, status, reason);
      resolveNotification('reservation', head.id, status === 'confirmed' ? 'ACCEPTED' : 'CANCELLED');
      stopSound();
      drop(head.id);
      load();
    } catch (e) {
      if (e.status === 409) { drop(head.id); load(); } else setError(e.message || 'Yuborilmadi. Internetni tekshirib, qayta bosing.');
    } finally { setBusy(false); }
  };
  const later = () => { stopSound(); snooze(visible.map((r) => r.id)); };
  const trust = TRUST[head.trust];

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Yangi stol broni" data-testid="reservation-alert">
      <div className="flex max-h-[92vh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl">
        <div className="flex flex-none items-center gap-3 bg-[#7C33F2] px-5 py-4 text-white">
          <i className="ti ti-calendar-check text-3xl" />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-bold">Yangi stol broni</div>
            {visible.length > 1 && <div className="text-sm text-white/85">Yana {visible.length - 1} ta javob kutmoqda</div>}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div>
            <div className="text-2xl font-bold tabular-nums text-ink">{head.date} · {head.time}</div>
            <div className="text-lg font-semibold text-[#7C33F2]">{head.guests} kishi</div>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words text-base font-semibold text-ink">{head.name || 'Mijoz'}</span>
            {trust && <span className={`flex-none text-xs font-medium ${trust[1]}`}>{trust[0]}</span>}
          </div>
          {head.phone && (
            <a href={`tel:${head.phone}`} className="flex min-h-[48px] items-center gap-2.5 rounded-xl border border-line px-4 text-base font-semibold text-ink">
              <i className="ti ti-phone text-green-600" /> {head.phone}
            </a>
          )}
          {head.note && <p className="whitespace-pre-wrap break-words rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">{head.note}</p>}
          {head.preOrder?.length > 0 && (
            <div className="text-sm text-ink">
              <div className="mb-1 font-semibold">Oldindan buyurtma</div>
              {head.preOrder.map((d, i) => <div key={i}>{d.quantity}× {d.name}</div>)}
            </div>
          )}
          {error && <p className="text-sm font-medium text-red-600" role="alert">{error}</p>}
        </div>

        <div className="flex-none space-y-2 border-t border-line px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
          {rejecting ? (
            <>
              <div className="text-sm text-muted">Rad etish sababi (mijozga yuboriladi)</div>
              {REASONS.map((r) => (
                <button key={r} type="button" disabled={busy} onClick={() => decide('rejected', r)} className="min-h-[46px] w-full rounded-xl border border-red-300 px-4 text-left text-[15px] font-medium text-red-600 disabled:opacity-50">{r}</button>
              ))}
              <button type="button" onClick={() => setRejecting(false)} className="min-h-[44px] w-full text-sm font-medium text-muted">Orqaga</button>
            </>
          ) : (
            <>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => setRejecting(true)} className="min-h-[52px] flex-1 rounded-xl border border-red-300 text-[15px] font-semibold text-red-600 disabled:opacity-50">Rad etish</button>
                <button type="button" disabled={busy} onClick={() => decide('confirmed')} className="min-h-[52px] flex-[1.6] rounded-xl bg-green-600 text-[15px] font-semibold text-white disabled:opacity-50">{busy ? 'Yuborilmoqda…' : 'Qabul qilish'}</button>
              </div>
              <button type="button" onClick={later} className="min-h-[44px] w-full text-sm font-medium text-muted">Keyinroq (3 daqiqadan keyin eslatadi)</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
