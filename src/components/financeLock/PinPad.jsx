import { useEffect, useRef } from 'react';
import { softVibrate } from '@/lib/haptic';

/*
 * 4 xonali PIN kiritish: katta nuqtalar + raqamli tugmalar (telefonda bosish oson, 64px), kompyuterda klaviatura ham ishlaydi.
 * Qiymat tashqarida saqlanadi; to'liq (4) bo'lganda `onComplete` chaqiriladi. `shake` — xato (nuqtalar chayqaladi).
 */
export function PinPad({ value, onChange, onComplete, disabled = false, shake = false, tone = 'dark' }) {
  const ref = useRef({ value, disabled });
  ref.current = { value, disabled };

  const press = (d) => {
    const { value: v, disabled: off } = ref.current;
    if (off || v.length >= 4) return;
    softVibrate('soft');
    const next = v + d;
    onChange(next);
    if (next.length === 4) onComplete?.(next);
  };
  const back = () => { if (!ref.current.disabled) onChange(ref.current.value.slice(0, -1)); };

  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dark = tone === 'dark';
  const keyCls = dark
    ? 'bg-white/10 text-white active:bg-white/25 hover:bg-white/15'
    : 'bg-canvas text-ink active:bg-line hover:bg-line/60';
  return (
    <div className="select-none">
      <div className={`mb-7 flex justify-center gap-4 ${shake ? 'fl-shake' : ''}`} role="img" aria-label={`${value.length} / 4 raqam kiritildi`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-4 w-4 rounded-full border-2 transition-all duration-150 ${
            i < value.length
              ? (shake ? 'scale-110 border-red-400 bg-red-400' : 'scale-110 border-brand-400 bg-brand-400')
              : (dark ? 'border-white/40' : 'border-ink/25')
          }`} />
        ))}
      </div>
      <div className="mx-auto grid max-w-[280px] grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" disabled={disabled} onClick={() => press(d)} aria-label={d}
            className={`h-16 rounded-full text-[26px] font-medium tabular-nums transition-colors disabled:opacity-40 ${keyCls}`}>{d}</button>
        ))}
        <span />
        <button type="button" disabled={disabled} onClick={() => press('0')} aria-label="0"
          className={`h-16 rounded-full text-[26px] font-medium tabular-nums transition-colors disabled:opacity-40 ${keyCls}`}>0</button>
        <button type="button" disabled={disabled || value.length === 0} onClick={back} aria-label="O‘chirish"
          className={`flex h-16 items-center justify-center rounded-full text-2xl transition-colors disabled:opacity-30 ${dark ? 'text-white/80 active:bg-white/20' : 'text-muted active:bg-line'}`}>
          <i className="ti ti-backspace" />
        </button>
      </div>
    </div>
  );
}
