import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import { confirm, notify } from '@/components/ui/confirm';

/*
 * ═══════════════════════════════════════════════════════════
 * ILOVA VERSIYALARI — restoran va kuryer (LGO Business, Google Play)
 * ═══════════════════════════════════════════════════════════
 * Server: controllers/staffAppUpdate.js (faqat bosh admin).
 *  1. Yangi versiya Google Play'ga chiqqach shu yerda e'lon qilinadi: versiya nomi, build raqami, Play havola, «nimalar yangi».
 *  2. Ilova ochilganda xodimga oyna chiqadi; «majburiy» belgilansa yangilamaguncha ishlamaydi.
 *  3. Xohlasangiz push yuboriladi (yangilamaganlarga yoki hammaga).
 *  4. Kim yangiladi / yangilamadi: qurilma o'z build raqamini bildiradi.
 */

const STATE = {
  updated: { label: 'Yangiladi', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', icon: 'ti-circle-check' },
  outdated: { label: 'Yangilamagan', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', icon: 'ti-alert-triangle' },
  unknown: { label: 'Noma‘lum', cls: 'bg-canvas text-muted', icon: 'ti-help-circle' },
};
const ROLE = { restaurant: 'Restoran', courier: 'Kuryer' };
const fmt = (d) => (d ? new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const NOTIFY_LABEL = { none: 'Push yubormaslik', outdated: 'Yangilamaganlarga push', all: 'Hammaga push' };

export function StaffAppVersionsPage() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [selId, setSelId] = useState('');

  const load = useCallback(() => adminApi.getStaffReleases().then((d) => { setData(d); setErr(''); return d; }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (data?.current && !selId) setSelId(data.current._id); }, [data, selId]);

  const sel = useMemo(() => data?.releases?.find((r) => r._id === selId) || data?.current || null, [data, selId]);

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0 max-w-5xl" data-testid="staff-app-versions-page">
      <div className="mb-5">
        <h1 className="text-lg sm:text-xl font-semibold text-ink">Ilova versiyalari (restoran va kuryer)</h1>
        <p className="text-xs sm:text-sm text-muted mt-0.5">
          LGO Business Google Play&apos;ga yangi versiya chiqqach shu yerda e‘lon qiling: xodimlarga oyna chiqadi, xohlasangiz push ketadi, kim yangilaganini ko‘rasiz.
        </p>
      </div>
      {err && <div className="mb-4 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-600">{err}</div>}

      <section className="mb-6 grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <Current release={data?.current} summary={data?.summary} loaded={!!data} />
        <PublishCard current={data?.current} defaultPlayUrl={data?.defaultPlayUrl} onDone={(id) => { setSelId(''); load().then(() => id && setSelId(id)); }} />
      </section>

      {sel && <Status release={sel} releases={data?.releases || []} onSelect={setSelId} onChanged={load} />}
    </div>
  );
}

function Counts({ title, c }) {
  const total = c?.total || 0;
  const pct = total ? Math.round((c.updated / total) * 100) : 0;
  return (
    <div className="rounded-xl bg-canvas px-3 py-2.5">
      <div className="flex items-baseline justify-between"><span className="text-xs font-semibold text-ink">{title}</span><span className="text-[11px] text-muted">{total} ta</span></div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${pct}%` }} /></div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 text-[11px]">
        <span className="text-emerald-700 dark:text-emerald-300">Yangiladi {c?.updated || 0}</span>
        <span className="text-amber-700 dark:text-amber-300">Yangilamagan {c?.outdated || 0}</span>
        <span className="text-muted">Noma‘lum {c?.unknown || 0}</span>
      </div>
    </div>
  );
}

function Current({ release, summary, loaded }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="text-xs font-medium text-muted">Joriy e‘lon</div>
      {release ? (
        <>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-ink">v{release.versionName}</span>
            <span className="text-xs text-muted">build {release.versionCode}{release.mandatory ? ' · majburiy' : ''}</span>
          </div>
          <div className="mt-2 space-y-1 text-xs text-muted">
            <div>E‘lon: {fmt(release.createdAt)}</div>
            {release.push?.count > 0 && <div>Push: {release.push.count} marta · oxirgisi {fmt(release.push.lastAt)} — {release.push.sent} ta yetdi{release.push.failed ? `, ${release.push.failed} ta yetmadi` : ''}</div>}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Counts title="Restoranlar" c={summary?.restaurant} />
            <Counts title="Kuryerlar" c={summary?.courier} />
          </div>
        </>
      ) : <p className="mt-2 text-sm text-muted">{loaded ? 'Hali e‘lon qilinmagan. O‘ngdagi shakldan birinchisini yarating.' : 'Yuklanmoqda…'}</p>}
    </div>
  );
}

function PublishCard({ current, defaultPlayUrl, onDone }) {
  const [f, setF] = useState({ versionName: '', versionCode: '', playUrl: '', apkUrl: '', notes: '', mandatory: false, notify: 'outdated' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setF((p) => (p.playUrl ? p : { ...p, playUrl: current?.playUrl || defaultPlayUrl || '' })); }, [current, defaultPlayUrl]);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const lines = f.notes.split('\n').map((l) => l.trim()).filter(Boolean);
    const who = f.notify === 'none' ? 'push yuborilmaydi' : f.notify === 'all' ? 'HAMMA restoran va kuryerlarga push ketadi' : 'yangilamagan restoran va kuryerlarga push ketadi';
    const ok = await confirm({
      title: `v${f.versionName.trim()} ni e‘lon qilish?`,
      content: `Ilova ochilganda xodimlarga oyna chiqadi${f.mandatory ? ' va yangilamaguncha ishlamaydi' : ''}; ${who}. Google Play'da versiya haqiqatan chiqqanini tekshirdingizmi?`,
      okText: 'E‘lon qilish',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await adminApi.createStaffRelease({ versionName: f.versionName.trim(), versionCode: Number(f.versionCode), playUrl: f.playUrl.trim(), apkUrl: f.apkUrl.trim(), notes: lines, mandatory: f.mandatory, notify: f.notify });
      notify(r.push ? `E‘lon qilindi. Push: ${r.push.sent}/${r.push.total} yetdi` : 'E‘lon qilindi', 'success');
      setF((p) => ({ ...p, versionName: '', versionCode: '', apkUrl: '', notes: '', mandatory: false }));
      onDone(r.release?._id);
    } catch (er) { setError(er.message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-surface p-4 space-y-3" data-testid="staff-release-form">
      <div className="text-sm font-semibold text-ink">Yangi versiya e‘lon qilish</div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[11px] text-muted">Versiya nomi
          <input className="inp mt-1 !text-base sm:!text-sm" placeholder="1.2.0" value={f.versionName} onChange={set('versionName')} required inputMode="decimal" />
        </label>
        <label className="block text-[11px] text-muted">Build raqami (versionCode)
          <input className="inp mt-1 !text-base sm:!text-sm" placeholder={current ? String(current.versionCode + 1) : '26122123'} value={f.versionCode} onChange={set('versionCode')} required inputMode="numeric" />
        </label>
      </div>
      <label className="block text-[11px] text-muted">Google Play havolasi
        <input className="inp mt-1 !text-base sm:!text-sm" value={f.playUrl} onChange={set('playUrl')} required />
      </label>
      <label className="block text-[11px] text-muted">APK havolasi (ixtiyoriy — oynada «APK yuklab olish» tugmasi chiqadi)
        <input className="inp mt-1 !text-base sm:!text-sm" placeholder="https://…/lgo-business-1.2.0.apk" value={f.apkUrl} onChange={set('apkUrl')} inputMode="url" />
        <span className="mt-1 block text-[10px]">https bilan boshlanib .apk bilan tugashi kerak. APK Google Play&apos;dagi bilan bir xil kalitda imzolangan bo‘lsin, aks holda mavjud ilovaning ustiga o‘rnatilmaydi.</span>
      </label>
      <label className="block text-[11px] text-muted">Nimalar yangi (har qator — bitta band, ko‘pi bilan 8 ta)
        <textarea className="inp mt-1 min-h-[96px] !text-base sm:!text-sm" placeholder={'Hisobot yangilandi: naqd va karta alohida\nKirish 30 kunda bir marta so‘raladi'} value={f.notes} onChange={set('notes')} />
      </label>
      <label className="flex items-start gap-2 text-xs text-ink">
        <input type="checkbox" className="mt-0.5" checked={f.mandatory} onChange={set('mandatory')} />
        <span>Majburiy (eski versiya ishlamaydi — yangilamaguncha ilova bloklanadi). Faqat Google Play&apos;da versiya hamma uchun chiqqan bo‘lsa belgilang.</span>
      </label>
      <label className="block text-[11px] text-muted">Xabar
        <select className="inp mt-1 !text-base sm:!text-sm" value={f.notify} onChange={set('notify')}>
          {Object.entries(NOTIFY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {error && <div className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-600">{error}</div>}
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Yuborilmoqda…' : 'E‘lon qilish'}</button>
    </form>
  );
}

function Status({ release, releases, onSelect, onChanged }) {
  const [role, setRole] = useState('all');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => adminApi.getStaffReleaseStatus(release._id, role).then((d) => { setSt(d); setErr(''); }).catch((e) => setErr(e.message)), [release._id, role]);
  useEffect(() => { setSt(null); load(); }, [load]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (st?.rows || []).filter((r) => filter === 'all' || r.state === filter)
      .filter((r) => !s || `${r.name} ${r.login} ${r.phone}`.toLowerCase().includes(s));
  }, [st, filter, q]);

  const roleTotals = (k) => ((k === 'all' ? Object.values(st?.summary || {}) : [st?.summary?.[k]]).filter(Boolean).reduce((a, c) => ({ total: a.total + c.total, updated: a.updated + c.updated, outdated: a.outdated + c.outdated, unknown: a.unknown + c.unknown }), { total: 0, updated: 0, outdated: 0, unknown: 0 }));
  const t = roleTotals(role);

  const send = async (audience) => {
    const roles = role === 'all' ? ['restaurant', 'courier'] : [role];
    const who = roles.map((r) => ROLE[r].toLowerCase()).join(' va ');
    const ok = await confirm({
      title: audience === 'all' ? `Hammaga (${who}) push yuborish?` : `Yangilamaganlarga (${who}) push yuborish?`,
      content: `v${release.versionName} haqida bildirishnoma ketadi. Bir e‘lon uchun push'lar orasida kamida 5 daqiqa bo‘lishi kerak.`,
      okText: 'Yuborish',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await adminApi.notifyStaffRelease(release._id, { audience, roles });
      notify(`Push: ${r.sent}/${r.total} yetdi${r.failed ? `, ${r.failed} ta yetmadi` : ''}`, r.sent ? 'success' : 'default');
      onChanged(); load();
    } catch (e) { notify(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <section className="mb-6" data-testid="staff-status">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Kim yangiladi — v{release.versionName} (build {release.versionCode})</h2>
        <select className="inp !w-auto !text-base sm:!text-sm" value={release._id} onChange={(e) => onSelect(e.target.value)} aria-label="E‘lon tanlash">
          {releases.map((r) => <option key={r._id} value={r._id}>v{r.versionName} · {r.versionCode}</option>)}
        </select>
      </div>
      {err && <div className="mb-3 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-600">{err}</div>}

      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="tablist">
        {['all', 'restaurant', 'courier'].map((k) => (
          <button key={k} type="button" role="tab" aria-selected={role === k} onClick={() => setRole(k)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${role === k ? 'bg-ink text-surface' : 'bg-canvas text-muted'}`}>{k === 'all' ? 'Hammasi' : `${ROLE[k]}lar`}</button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        {['all', 'outdated', 'unknown', 'updated'].map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${filter === k ? 'bg-ink text-surface' : 'bg-canvas text-muted'}`}>
            {k === 'all' ? 'Barchasi' : STATE[k].label} <span className="opacity-70">{k === 'all' ? t.total : t[k]}</span>
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="inp !w-full sm:!w-56 !text-base sm:!text-sm" placeholder="Ism, login yoki telefon…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" disabled={busy} onClick={() => send('outdated')} className="rounded-xl bg-brand-500 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"><i className="ti ti-send" /> Yangilamaganlarga push</button>
        <button type="button" disabled={busy} onClick={() => send('all')} className="rounded-xl bg-canvas px-3 py-2 text-xs font-semibold text-ink disabled:opacity-60">Hammaga push</button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((r) => <Row key={`${r.role}-${r.id}`} r={r} release={release} />)}
        {st && !rows.length && <p className="text-sm text-muted">Mos hisob yo‘q.</p>}
        {!st && !err && <p className="text-sm text-muted">Yuklanmoqda…</p>}
      </div>
      {st?.truncated && <p className="mt-2 text-[11px] text-muted">Ro‘yxat 3000 tagacha ko‘rsatiladi.</p>}
      <p className="mt-3 text-[11px] text-muted">Holat qurilma bildirgan build raqamidan olinadi: telefon ilovani ochgach ma‘lum bo‘ladi. «Noma‘lum» — eski versiya hali build raqamini yubormagan yoki 60 kundan beri ochilmagan.</p>
    </section>
  );
}

function Row({ r, release }) {
  const st = STATE[r.state];
  return (
    <div className="rounded-2xl border border-line bg-surface p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-ink">{r.name || '—'}</div>
          <div className="truncate text-[11px] text-muted">{ROLE[r.role]}{r.login ? ` · ${r.login}` : ''}{r.phone ? ` · ${r.phone}` : ''}</div>
        </div>
        <span className={`inline-flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}><i className={`ti ${st.icon}`} />{st.label}</span>
      </div>
      <div className="mt-2 text-[11px] text-muted">
        O‘rnatilgan: <span className="font-semibold text-ink">{r.appVersion ? `v${r.appVersion}` : '—'}{r.appBuild ? ` (${r.appBuild})` : ''}</span>
        {r.state === 'outdated' && <span className="text-amber-600"> → v{release.versionName}</span>}
        <span> · {r.devicesUpdated}/{r.devices} telefon yangi · {fmt(r.lastSeen)}</span>
      </div>
    </div>
  );
}
