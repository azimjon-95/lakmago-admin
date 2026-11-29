import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { confirm, notify } from '@/components/ui/confirm';

/*
 * ═══════════════════════════════════════════════════════════
 * RESTORAN ILOVASI (LGO Business, Android) — versiyalar va tarqatish
 * ═══════════════════════════════════════════════════════════
 *
 * Server: lakmago-server controllers/appRelease.js (faqat bosh admin).
 *  • Yangi APK yuklanadi → server o'zi o'qiydi: paket, versiya, imzo. Boshqa kalit / eski versiya — rad.
 *  • Restoran botida «📲 Android ilova» tugmasi har doim ENG YANGI versiyani yuboradi.
 *  • Yangi versiyada (tanlansa) eski versiyani olgan/o'rnatgan restoranlarga «Yangilash» xabari ketadi.
 *  • "O'rnatdi" — ilova o'zi bildiradi (telefon ro'yxatdan o'tganda versiyasi bilan); "Yuklab oldi" — bot/havola.
 */

const STATUS = {
  current: { label: 'Eng yangi', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', icon: 'ti-circle-check' },
  outdated: { label: 'Eski versiya', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', icon: 'ti-alert-triangle' },
  downloaded: { label: 'Yuklab oldi, o‘rnatmagan', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', icon: 'ti-download' },
  none: { label: 'Yuklab olmagan', cls: 'bg-canvas text-muted', icon: 'ti-circle-dashed' },
};
const VIA = { bot: 'bot tugmasi', notice: 'yangilanish xabari', link: 'havola' };
const FILTERS = ['all', 'current', 'outdated', 'downloaded', 'none'];

const mb = (n) => `${(Number(n || 0) / 1024 / 1024).toFixed(1)} MB`;
const fmt = (d) => (d ? new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const short = (sha) => (sha ? `${sha.slice(0, 4)}…${sha.slice(-4)}` : '—');

export function RestaurantAppPage() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');

  const load = useCallback((silent) => {
    if (!silent) setErr('');
    return adminApi.getAppReleases().then(setData).catch((e) => setErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.restaurants || [])
      .filter((r) => filter === 'all' || r.status === filter)
      .filter((r) => !s || r.name.toLowerCase().includes(s));
  }, [data, filter, q]);

  const latest = data?.latest;
  const totals = data?.totals || {};

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0 max-w-5xl" data-testid="restaurant-app-page">
      <div className="mb-5">
        <h1 className="text-lg sm:text-xl font-semibold text-ink">Restoran ilovasi (Android)</h1>
        <p className="text-xs sm:text-sm text-muted mt-0.5">
          LGO Business — restoran botidagi «📲 Android ilova» tugmasi orqali tarqatiladi. Yangi fayl yuklasangiz — yangi versiya.
        </p>
      </div>

      {err && <div className="mb-4 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-600">{err}</div>}

      <section className="mb-6 grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="text-xs font-medium text-muted">Joriy versiya</div>
          {latest ? (
            <>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-ink">v{latest.versionName}</span>
                <span className="text-xs text-muted">kod {latest.versionCode} · {mb(latest.size)}</span>
              </div>
              <div className="mt-2 space-y-1 text-xs text-muted">
                <div>Yuklangan: {fmt(latest.createdAt)}</div>
                <div className="flex items-center gap-1"><i className="ti ti-shield-check text-emerald-600" /> Imzo: <code className="font-mono text-ink">{short(latest.certSha256)}</code> (rasmiy kalit)</div>
                {latest.notifiedAt && <div>Xabar: {fmt(latest.notifiedAt)} — {latest.notifyStats?.sent || 0} ta yetdi{latest.notifyStats?.failed ? `, ${latest.notifyStats.failed} ta yetmadi` : ''}</div>}
                {latest.notes && <div className="whitespace-pre-line text-ink/80">«{latest.notes}»</div>}
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">{data ? 'Hali APK yuklanmagan. Birinchi versiyani yuklang — shundan keyin bot tugmasi ishlaydi.' : 'Yuklanmoqda…'}</p>
          )}
        </div>
        <UploadCard latest={latest} next={data?.next} onDone={() => load(true)} />
      </section>

      <section className="mb-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Restoranlar</h2>
          <input className="inp !w-full sm:!w-56 !text-base sm:!text-sm" placeholder="Restoran nomi…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist">
          {FILTERS.map((f) => {
            const n = f === 'all' ? (data?.restaurants?.length || 0) : (totals[f] || 0);
            const on = filter === f;
            return (
              <button key={f} type="button" role="tab" aria-selected={on} onClick={() => setFilter(f)}
                className={`flex-none rounded-full px-3 py-1.5 text-xs font-semibold transition ${on ? 'bg-ink text-surface' : 'bg-canvas text-muted'}`}>
                {f === 'all' ? 'Hammasi' : STATUS[f].label} <span className="opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {rows.map((r) => <RestaurantRow key={r.id} r={r} latest={latest} />)}
          {data && !rows.length && <p className="text-sm text-muted">Mos restoran yo‘q.</p>}
        </div>
      </section>

      <Releases releases={data?.releases || []} onChange={() => load(true)} />
    </div>
  );
}

function RestaurantRow({ r, latest }) {
  const st = STATUS[r.status];
  return (
    <div className={`rounded-2xl border border-line bg-surface p-3.5 ${r.active ? '' : 'opacity-60'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-ink">{r.name}</div>
          <div className="text-[11px] text-muted">
            {r.staff ? `${r.staff} ta xodim botga ulangan` : 'Botga hech kim ulanmagan'}{r.active ? '' : ' · nofaol'}
          </div>
        </div>
        <span className={`inline-flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>
          <i className={`ti ${st.icon}`} />{st.label}
        </span>
      </div>
      <dl className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-xl bg-canvas px-2.5 py-2">
          <dt className="text-muted">O‘rnatilgan</dt>
          <dd className="font-semibold text-ink">
            {r.installed ? `v${r.installed.version}` : '—'}
            {r.installed && latest && r.status === 'outdated' && <span className="font-normal text-amber-600"> → v{latest.versionName}</span>}
          </dd>
          {r.installed && <dd className="text-muted">{r.installed.devices} telefon · {fmt(r.installed.lastSeen)}</dd>}
        </div>
        <div className="rounded-xl bg-canvas px-2.5 py-2">
          <dt className="text-muted">Oxirgi yuklab olish</dt>
          <dd className="font-semibold text-ink">{r.downloaded ? `v${r.downloaded.versionName}` : '—'}</dd>
          {r.downloaded && <dd className="text-muted">{fmt(r.downloaded.at)} · {VIA[r.downloaded.via] || r.downloaded.via}{r.downloaded.count > 1 ? ` · jami ${r.downloaded.count}` : ''}</dd>}
        </div>
      </dl>
    </div>
  );
}

function UploadCard({ latest, next, onDone }) {
  const input = useRef(null);
  const ctrl = useRef(null);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState('idle'); // idle | uploading | checked | saving
  const [uploadId, setUploadId] = useState('');
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [audience, setAudience] = useState(latest ? 'updaters' : 'all');

  useEffect(() => { setAudience(latest ? 'updaters' : 'all'); }, [latest]);
  useEffect(() => () => ctrl.current?.abort(), []);

  const reset = () => {
    ctrl.current?.abort();
    setFile(null); setPhase('idle'); setProgress(0); setUploadId(''); setInfo(null); setError(''); setNotes('');
    if (input.current) input.current.value = '';
  };

  const pick = async (f) => {
    if (!f) return;
    setError(''); setInfo(null); setFile(f);
    if (!/\.apk$/i.test(f.name)) { setError('Faqat .apk fayl yuklang'); return; }
    setPhase('uploading');
    ctrl.current = new AbortController();
    try {
      const id = await adminApi.uploadApk(f, { onProgress: setProgress, signal: ctrl.current.signal });
      const res = await adminApi.checkApk(id);
      setUploadId(id); setInfo(res.info); setPhase('checked');
    } catch (e) {
      if (e.status === -1) return;
      setError(e.message); setPhase('idle');
    }
  };

  const publish = async () => {
    if (phase !== 'checked') return;
    const who = audience === 'all' ? 'botga ulangan BARCHA xodimlarga' : audience === 'updaters' ? 'eski versiyani olgan/o‘rnatgan restoranlarga' : 'hech kimga xabar yuborilmaydi';
    const ok = await confirm({
      title: `v${info.versionName} ni chop etish?`,
      content: `Bot shu daqiqadan yangi versiyani beradi; ${who}.`,
      okText: 'Chop etish',
    });
    if (!ok) return;
    setPhase('saving');
    try {
      await adminApi.createAppRelease({ uploadId, notes, notify: audience });
      notify(`v${info.versionName} chop etildi`, 'success');
      reset();
      onDone();
    } catch (e) {
      setError(e.message); setPhase('checked');
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-4" data-testid="apk-upload">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-ink">{latest ? 'Yangi versiya yuklash' : 'Birinchi versiyani yuklash'}</div>
        {file && phase !== 'saving' && <button type="button" className="text-xs font-semibold text-muted" onClick={reset}>Bekor qilish</button>}
      </div>

      {phase === 'idle' && (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line px-4 py-6 text-center transition hover:border-brand-400">
          <i className="ti ti-brand-android text-2xl text-emerald-600" />
          <span className="text-sm font-semibold text-ink">APK faylni tanlang</span>
          <span className="text-[11px] text-muted">Release build, rasmiy kalit bilan imzolangan</span>
          {next && (
            <span className="mt-1.5 rounded-lg bg-canvas px-2.5 py-1 text-[11px] text-ink" data-testid="apk-next">
              Keyingi build: <code className="font-mono font-semibold">VERSION_CODE={next.versionCode}</code>, <code className="font-mono font-semibold">VERSION_NAME={next.versionName}</code>
            </span>
          )}
          <input ref={input} type="file" accept=".apk,application/vnd.android.package-archive" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}

      {phase === 'uploading' && (
        <div className="py-3">
          <div className="mb-1.5 flex justify-between text-xs text-muted"><span className="truncate">{file?.name}</span><span>{Math.round(progress * 100)}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-400 transition-[width]" style={{ width: `${progress * 100}%` }} /></div>
          <div className="mt-1.5 text-[11px] text-muted">{progress >= 1 ? 'Tekshirilmoqda: paket, versiya, imzo…' : 'Yuklanmoqda…'}</div>
        </div>
      )}

      {(phase === 'checked' || phase === 'saving') && info && (
        <div className="space-y-3">
          <div className="rounded-xl bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            <div className="font-semibold"><i className="ti ti-circle-check" /> v{info.versionName} (kod {info.versionCode}) · {mb(info.size)}</div>
            <div>Paket {info.packageName} · imzo {short(info.certSha256)} — rasmiy kalit bilan mos</div>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink">Nima yangi (xodimlarga ko‘rsatiladi, ixtiyoriy)</span>
            <textarea className="inp !w-full !text-base sm:!text-sm" rows={2} maxLength={600} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Masalan: buyurtma signali tezroq keladi" />
          </label>
          <fieldset>
            <legend className="mb-1 text-xs font-medium text-ink">Botda xabar</legend>
            <div className="grid gap-1.5">
              {[
                ['updaters', 'Eski versiyadagilarga «Yangilash»', 'Avval yuklab olgan yoki o‘rnatgan restoranlar'],
                ['all', 'Barcha xodimlarga', 'Birinchi e’lon yoki muhim yangilanish uchun'],
                ['none', 'Xabarsiz', 'Faqat bot tugmasi yangi versiyani beradi'],
              ].map(([v, l, d]) => (
                <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 ${audience === v ? 'border-brand-400 bg-brand-400/10' : 'border-line'}`}>
                  <input type="radio" name="aud" className="mt-0.5" checked={audience === v} onChange={() => setAudience(v)} />
                  <span><span className="block text-sm font-semibold text-ink">{l}</span><span className="block text-[11px] text-muted">{d}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" disabled={phase === 'saving'} onClick={publish}
            className="w-full rounded-xl bg-brand-400 py-3 text-sm font-semibold text-brand-text transition active:scale-[0.99] disabled:opacity-60">
            {phase === 'saving' ? 'Saqlanmoqda…' : `v${info.versionName} ni chop etish`}
          </button>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
          {phase === 'idle' && file && <button type="button" className="ml-2 font-semibold underline" onClick={reset}>Boshqa fayl</button>}
        </div>
      )}
    </div>
  );
}

function Releases({ releases, onChange }) {
  if (!releases.length) return null;
  const currentId = releases.find((r) => r.active)?.id;
  const toggle = async (r) => {
    const off = r.active;
    if (off && !(await confirm({ title: `v${r.versionName} ni qaytarib olish?`, content: 'Bot bu versiyani boshqa bermaydi (oldingi faol versiya beriladi). O‘rnatilgan telefonlarga ta’sir qilmaydi.', okText: 'Qaytarib olish', tone: 'danger' }))) return;
    try { await adminApi.setAppReleaseActive(r.id, !off); onChange(); } catch (e) { notify(e.message, 'danger'); }
  };
  const resend = async (r, audience) => {
    if (!(await confirm({ title: 'Xabarni yuborish?', content: audience === 'all' ? 'Botga ulangan barcha xodimlarga.' : 'Eski versiyani olgan/o‘rnatgan restoranlarga.', okText: 'Yuborish' }))) return;
    try { await adminApi.notifyAppRelease(r.id, audience); notify('Xabar yuborilmoqda', 'success'); setTimeout(onChange, 4000); } catch (e) { notify(e.message, 'danger'); }
  };
  return (
    <section>
      <h2 className="mb-2.5 text-sm font-semibold text-ink">Versiyalar tarixi</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {releases.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink">
                v{r.versionName} <span className="text-xs font-normal text-muted">kod {r.versionCode}</span>
                {!r.active && <span className="ml-1.5 rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-600">qaytarib olingan</span>}
                {r.id === currentId && <span className="ml-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">joriy</span>}
              </div>
              <div className="text-[11px] text-muted">{fmt(r.createdAt)} · {mb(r.size)} · {r.downloads} marta yuklandi ({r.restaurants} restoran)</div>
            </div>
            <div className="flex gap-1.5">
              {r.id === currentId && <button type="button" className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink" onClick={() => resend(r, 'updaters')}>Yangilashga chaqirish</button>}
              {r.id === currentId && <button type="button" className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink" onClick={() => resend(r, 'all')}>Hammaga</button>}
              <button type="button" className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${r.active ? 'bg-red-500/10 text-red-600' : 'bg-emerald-500/10 text-emerald-700'}`} onClick={() => toggle(r)}>
                {r.active ? 'Qaytarib olish' : 'Qayta yoqish'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
