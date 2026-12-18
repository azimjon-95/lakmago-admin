import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { softVibrate } from '@/lib/haptic';
import { useFinanceLock } from '@/store/financeLock';
import { PinPad } from './PinPad';

const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const when = (d) => (d ? new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/**
 * MOLIYA QULFI oynasi. Holatlar: yuklanmoqda → PIN yo'q (BIR MARTA yaratish: kiriting + takrorlang) → qulflangan (PIN kiriting; xato: qolgan urinishlar,
 * blok: orqaga sanoq) → ochiq (qolgan vaqt, «Qulflash», tarix). Qorong'i «seyf» ko'rinish; telefonda pastdan, kompyuterda markazda.
 */
export function FinanceLockModal({ onClose, onOpenHistory }) {
  const { token, expiresAt, via, unlock, lock } = useFinanceLock();
  const [status, setStatus] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState('');            // yaratishda: birinchi kiritilgan PIN
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shake, setShake] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(() => adminApi.financeLockStatus()
    .then((s) => { setStatus(s); setLoadErr(''); if (s.lockedUntil) setLockedUntil(new Date(s.lockedUntil).getTime()); })
    .catch((e) => setLoadErr(e.message || 'Holatni yuklab bo‘lmadi')), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { const onKey = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey); }, [onClose]);

  const unlocked = Boolean(token) && expiresAt > now;
  const blockedSec = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const remain = Math.max(0, Math.ceil((expiresAt - now) / 1000));

  const bad = (msg) => { setErr(msg); setShake(true); setPin(''); softVibrate('medium'); setTimeout(() => setShake(false), 500); };

  const submit = async (value) => {
    setBusy(true); setErr('');
    try {
      if (status && !status.hasPin) {
        if (!first) { setFirst(value); setPin(''); setBusy(false); return; }          // 1-qadam tugadi — takrorlash
        if (first !== value) { setFirst(''); bad('PIN\'lar mos kelmadi. Qaytadan kiriting'); setBusy(false); return; }
        await adminApi.financeLockSetup(value);
        await load();
        const r = await adminApi.financeLockUnlock(value);                             // yaratgach darhol ochiladi
        unlock(r); setPin(''); setFirst('');
      } else {
        const r = await adminApi.financeLockUnlock(value);
        unlock(r); setPin('');
      }
      softVibrate('success');
    } catch (e) {
      const d = e.data || {};
      if (d.code === 'LOCKED') { setLockedUntil(Date.now() + (d.retryAfterSec || 900) * 1000); bad(''); }
      else if (d.code === 'WRONG_PIN') bad(`PIN noto‘g‘ri. Qolgan urinish: ${d.attemptsLeft ?? '—'}`);
      else if (d.code === 'PIN_EXISTS') { setFirst(''); setPin(''); await load(); setErr('PIN allaqachon yaratilgan. Uni kiriting'); }
      else bad(e.message || 'Xatolik');
    }
    setBusy(false);
  };

  const creating = status && !status.hasPin;
  const title = unlocked ? 'Qulf ochiq' : creating ? (first ? 'PIN\'ni takrorlang' : 'PIN yarating') : 'Moliya qulfi';
  const sub = unlocked ? 'Tuzatishlar yoqilgan' : creating
    ? (first ? 'Xuddi shu 4 raqamni yana kiriting' : '4 xonali PIN. U BIR MARTA yaratiladi')
    : 'Tuzatish uchun 4 xonali PIN kiriting';

  return (
    <div onClick={onClose} className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Moliya qulfi">
      <div onClick={(e) => e.stopPropagation()} className="ios26-sheet relative w-full max-w-[420px] overflow-hidden rounded-t-[28px] bg-gradient-to-b from-[#5a2d08] via-[#411E00] to-[#2a1300] px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-5 text-white shadow-2xl sm:rounded-[28px]">
        <button type="button" onClick={onClose} aria-label="Yopish" className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-lg text-white/80 hover:bg-white/20"><i className="ti ti-x" /></button>

        <div className="mx-auto mt-2 flex flex-col items-center text-center">
          <div className={`flex h-[72px] w-[72px] items-center justify-center rounded-[22px] ${unlocked ? 'fl-ring bg-green-500/20 text-green-300' : 'bg-brand-400/20 text-brand-400'}`}>
            <i className={`ti ${unlocked ? 'ti-lock-open' : 'ti-lock'} text-[38px]`} />
          </div>
          <h2 className="mt-4 text-[22px] font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 max-w-[290px] text-[13.5px] leading-snug text-white/65">{sub}</p>
        </div>

        <div className="mt-6 min-h-[360px]">
          {loadErr && (
            <div className="rounded-2xl bg-red-500/15 p-4 text-center text-sm text-red-200">
              {loadErr}
              <button type="button" onClick={load} className="mt-3 block w-full rounded-xl bg-white/10 py-2.5 font-medium">Qayta urinish</button>
            </div>
          )}
          {!loadErr && !status && <div className="py-16 text-center text-sm text-white/60">Yuklanmoqda…</div>}

          {!loadErr && status && unlocked && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-white/10 p-4 text-center">
                <div className="text-[12px] text-white/60">Ruxsat tugashiga</div>
                <div className="mt-1 text-[34px] font-semibold tabular-nums tracking-tight">{mmss(remain)}</div>
                {via === 'backup' && <div className="mt-1 text-[12px] text-amber-300">Zahira PIN bilan ochilgan</div>}
              </div>
              <ul className="space-y-2 rounded-2xl bg-white/5 p-4 text-[13px] leading-snug text-white/75">
                <li className="flex gap-2"><i className="ti ti-check mt-0.5 text-green-300" />Restoranlar kartasida «Balansni tuzatish» ochildi</li>
                <li className="flex gap-2"><i className="ti ti-history mt-0.5 text-brand-400" />Har o‘zgarish «oldin → keyin», sabab va kim qilgani bilan yoziladi</li>
                <li className="flex gap-2"><i className="ti ti-shield-lock mt-0.5 text-brand-400" />Eski yozuvlar o‘zgarmaydi — tuzatish yangi yozuv bo‘lib qo‘shiladi</li>
              </ul>
              <button type="button" onClick={() => { lock(); onClose(); }} className="h-12 w-full rounded-2xl bg-white/10 text-[15px] font-semibold hover:bg-white/15"><i className="ti ti-lock mr-1.5" />Qulflash</button>
              <button type="button" onClick={() => { onClose(); onOpenHistory?.(); }} className="h-12 w-full rounded-2xl bg-brand-400 text-[15px] font-semibold text-brand-text"><i className="ti ti-history mr-1.5" />O‘zgarishlar tarixi</button>
            </div>
          )}

          {!loadErr && status && !unlocked && (
            <>
              {blockedSec > 0 ? (
                <div className="rounded-2xl bg-red-500/15 px-4 py-10 text-center">
                  <i className="ti ti-hourglass text-3xl text-red-300" />
                  <div className="mt-3 text-[15px] font-medium text-red-100">Ko‘p xato urinish</div>
                  <div className="mt-1 text-[32px] font-semibold tabular-nums">{mmss(blockedSec)}</div>
                  <div className="mt-1 text-[12.5px] text-white/60">Shundan keyin qayta urinib ko‘ring</div>
                </div>
              ) : (
                <>
                  <PinPad value={pin} onChange={setPin} onComplete={submit} disabled={busy} shake={shake} />
                  <div className="mt-4 min-h-[40px] text-center text-[13.5px] text-red-300" role="alert">{err}</div>
                  {creating && !first && (
                    <p className="mt-1 text-center text-[12px] leading-snug text-white/50">PIN keyin o‘zgartirilmaydi va qayta yaratilmaydi. Uni faqat ishonchli odam biladi. Unutilsa — serverdagi zahira PIN ishlaydi.</p>
                  )}
                  {!creating && status.pinSetAt && (
                    <p className="mt-1 text-center text-[12px] text-white/45">PIN yaratilgan: {when(status.pinSetAt)}{status.pinSetByName ? ` · ${status.pinSetByName}` : ''}</p>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
