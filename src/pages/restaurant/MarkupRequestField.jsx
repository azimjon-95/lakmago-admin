import { useCallback, useEffect, useState } from 'react';
import { panelApi } from '@/api';
import { getSocket } from '@/lib/socket';

/*
 * Yetkazish uchun narx ustamasi — restoran uni O'ZI o'zgartira olmaydi.
 * Foizni tanlaydi → "So'rov yuborish" → LokmaGo admini tasdiqlaydi yoki rad etadi (server: services/markupRequests.js).
 * Kutilayotgan so'rov bo'lsa yangisi yuborilmaydi (avval qaytarib olish mumkin).
 */
const CHIPS = [0, 1, 2, 3, 5, 7, 10];
const pct = (n) => `${Math.round(Number(n) * 100) / 100}%`;
const example = (p) => Math.round(10000 * (1 + Number(p) / 100)).toLocaleString('ru-RU');
const dt = (d) => (d ? new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

export function MarkupRequestField({ isStore }) {
  const [state, setState] = useState(null);       // { currentPercent, pending, last }
  const [want, setWant] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [old, setOld] = useState(false);          // server hali yangilanmagan (404) — eski holat

  const load = useCallback(async () => {
    try {
      const s = await panelApi.getMarkupRequest();
      setState(s); setOld(false);
      setWant((w) => (w === '' ? s.currentPercent : w));
    } catch (e) {
      if (e.status === 404) setOld(true);
      else setErr(e.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Qaror chiqqanda (admin panel yoki Telegram) darhol yangilansin
  useEffect(() => {
    let s; const on = () => load();
    try { s = getSocket(); s.on('markup:update', on); } catch { /* socket yo'q — qo'lda yangilanadi */ }
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { try { s?.off('markup:update', on); } catch { /* */ } document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  if (old) {
    return <div className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted">Narx ustamasi bo‘limi yangilanmoqda. Birozdan keyin qayta urinib ko‘ring.</div>;
  }
  if (!state) return <div className="text-sm text-muted">Yuklanmoqda...</div>;

  const current = state.currentPercent;
  const pending = state.pending;
  const wantNum = want === '' ? NaN : Number(want);
  const valid = Number.isFinite(wantNum) && wantNum >= 0 && wantNum <= 100;
  const changed = valid && wantNum !== current;

  const send = async () => {
    setBusy(true); setErr(null);
    try { setState(await panelApi.sendMarkupRequest(wantNum)); } catch (e) { setErr(e.message); await load(); } finally { setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true); setErr(null);
    try { setState(await panelApi.cancelMarkupRequest()); setWant(current); } catch (e) { setErr(e.message); await load(); } finally { setBusy(false); }
  };

  const last = state.last;
  const showLast = !pending && last && (Date.now() - new Date(last.decidedAt).getTime() < 3 * 24 * 3600 * 1000);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between rounded-lg bg-canvas px-3 py-2 text-sm">
        <span className="text-muted">Amaldagi ustama</span>
        <b className="text-ink">{pct(current)}</b>
      </div>

      {pending ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <div className="font-semibold">⏳ So‘rov yuborildi: {pct(pending.currentPercent)} → {pct(pending.requestedPercent)}</div>
          <div className="mt-1 text-xs leading-relaxed">
            LokmaGo tekshirib chiqib tasdiqlaydi yoki rad etadi. Iltimos, kuting — natija shu yerda ko‘rinadi.
            Hozircha ustama <b>{pct(current)}</b> bo‘lib turadi. ({dt(pending.createdAt)})
          </div>
          <button type="button" disabled={busy} onClick={cancel}
            className="mt-2 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 disabled:opacity-50">
            So‘rovni qaytarib olish
          </button>
        </div>
      ) : (
        <>
          {showLast && (
            <div className={`mb-2 rounded-lg px-3 py-2 text-xs leading-relaxed ${last.status === 'approved' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
              {last.status === 'approved'
                ? `✅ So‘rovingiz tasdiqlandi: ustama ${pct(last.requestedPercent)} (${dt(last.decidedAt)})`
                : `❌ So‘rovingiz (${pct(last.requestedPercent)}) rad etildi (${dt(last.decidedAt)})${last.rejectReason ? `. Sabab: ${last.rejectReason}` : ''}`}
            </div>
          )}
          <div className="mb-1 text-xs text-muted">Qaysi foizga o‘zgartirmoqchisiz?</div>
          <div className="flex flex-wrap gap-2">
            {CHIPS.map((p) => (
              <button key={p} type="button" onClick={() => setWant(p)}
                className={`min-w-[52px] rounded-lg border px-3 py-2 text-sm font-medium ${
                  Number(want) === p && want !== ''
                    ? 'border-brand-400 bg-brand-400/15 text-brand-600'
                    : 'border-line text-muted hover:bg-canvas'}`}>
                {p}%{p === current ? ' •' : ''}
              </button>
            ))}
            <input type="number" inputMode="decimal" min="0" max="100" step="0.5" value={want}
              onChange={(e) => setWant(e.target.value)}
              className="w-20 rounded-lg border border-line bg-canvas px-3 py-2 text-sm" placeholder="Boshqa" />
          </div>

          {valid && (
            <div className="mt-2 rounded-lg bg-canvas px-3 py-2 text-xs text-muted">
              {isStore ? 'Do‘konda' : 'Zalda'} <b className="text-ink">10 000</b> so‘m bo‘lgan {isStore ? 'mahsulot' : 'taom'} yetkazishda{' '}
              <b className="text-brand-600">{example(wantNum)}</b> so‘m ko‘rinadi
              {changed ? <> (hozir {example(current)})</> : null}
            </div>
          )}

          <button type="button" disabled={!changed || busy} onClick={send}
            className="mt-3 w-full rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40 sm:w-auto">
            {busy ? 'Yuborilmoqda...' : 'So‘rov yuborish'}
          </button>
          <div className="mt-1.5 text-xs text-muted">
            Ustama darhol o‘zgarmaydi: LokmaGo so‘rovni tekshirib chiqib tasdiqlaydi yoki rad etadi.
          </div>
        </>
      )}
      {err && <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
    </div>
  );
}
