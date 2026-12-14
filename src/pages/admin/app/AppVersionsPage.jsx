import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import { AppUpdateLive } from './AppUpdateLive';

/*
 * ═══════════════════════════════════════════════════════════
 * ILOVA VERSIYALARI — markaziy versiya nazorati (iOS / Android)
 * ═══════════════════════════════════════════════════════════
 * Server: GET /api/admin/app-versions, PUT /api/admin/app-versions/:platform,
 *         POST /api/admin/app-versions/:platform/verify  (faqat admin).
 * Ilova GET /api/v1/app/version orqali shu siyosatni o'qiydi (lakmago-client lib/versionPolicy.js).
 *
 * Xavfsizlik qoidalari (serverda ham tekshiriladi):
 *   • oxirgi versiya do'konda BORLIGI tasdiqlanmaguncha e'lon qilinmaydi (iOS — Apple orqali avtomatik,
 *     Android — admin "Do'konda chiqarilganini tasdiqlayman" belgisi bilan);
 *   • minimal versiya do'kondagi tasdiqlangan versiyadan katta bo'lolmaydi (mijoz qulflanib qolmasin).
 */
const FIELD = 'inp !w-full min-w-0 max-w-full !text-base sm:!text-sm';
const VERSION_RE = /^v?\d{1,6}(\.\d{1,6}){0,2}(-[0-9A-Za-z.-]{1,32})?$/;
const PLATFORMS = [['ios', 'iPhone (App Store)', 'ti-brand-apple'], ['android', 'Android (Google Play)', 'ti-brand-android']];
const TYPES = [
  ['optional', 'Ixtiyoriy', 'Mijoz “Keyinroq” deb yopa oladi'],
  ['recommended', 'Tavsiya etiladi', 'Yopsa bo‘ladi, lekin ko‘proq eslatiladi'],
  ['mandatory', 'Majburiy', 'Yopib bo‘lmaydi — yangilamaguncha ishlamaydi'],
];
const LANGS = [['uz', 'O‘zbekcha (lotin)'], ['uzc', 'Ўзбекча (кирилл)'], ['ru', 'Русский']];
const EVENT_LABELS = {
  app_update_available: 'Yangilanish topildi', app_update_prompt_shown: 'Oyna ko‘rsatildi', app_update_accepted: 'Yangilashni bosdi',
  app_update_declined: 'Keyinroq', app_update_store_opened: 'Do‘kon ochildi', app_update_download_started: 'Yuklash boshlandi',
  app_update_download_completed: 'Yuklash tugadi', app_update_installed: 'O‘rnatildi', app_update_verified: 'Tasdiqlandi (yangi versiya ishga tushdi)',
  app_update_failed: 'Xato', app_version_check_started: 'Tekshiruv boshlandi', app_version_check_completed: 'Tekshiruv tugadi',
};
const SHOWN_EVENTS = ['app_update_prompt_shown', 'app_update_accepted', 'app_update_declined', 'app_update_store_opened', 'app_update_installed', 'app_update_verified', 'app_update_failed'];

const toForm = (p) => ({
  latestVersion: p.latestVersion || '', latestBuild: p.latestBuild ? String(p.latestBuild) : '', minimumVersion: p.minimumVersion || '',
  storeUrl: p.storeUrl || '', updateType: p.updateType || 'optional', rolloutPercentage: String(p.rolloutPercentage ?? 100),
  enabled: p.enabled !== false, priority: String(p.priority || 0),
  releaseDate: p.releaseDate ? String(p.releaseDate).slice(0, 10) : '',
  notes: { uz: (p.releaseNotes?.uz || []).join('\n'), uzc: (p.releaseNotes?.uzc || []).join('\n'), ru: (p.releaseNotes?.ru || []).join('\n') },
});
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
const payload = (f) => ({
  latestVersion: f.latestVersion.trim(), latestBuild: f.latestBuild === '' ? 0 : Number(f.latestBuild), minimumVersion: f.minimumVersion.trim(),
  storeUrl: f.storeUrl.trim(), updateType: f.updateType, rolloutPercentage: Number(f.rolloutPercentage), enabled: f.enabled,
  priority: Number(f.priority) || 0, releaseDate: f.releaseDate || '',
  releaseNotes: { uz: lines(f.notes.uz), uzc: lines(f.notes.uzc), ru: lines(f.notes.ru) },
});
const fmtDate = (d) => (d ? new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' }) : '—');

export function AppVersionsPage() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('ios');
  const load = useCallback(() => adminApi.getAppVersions().then(setData).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0 max-w-4xl">
      <div className="mb-4">
        <h1 className="text-lg sm:text-xl font-semibold text-ink">Ilova versiyalari</h1>
        <p className="text-xs sm:text-sm text-muted mt-0.5">Qaysi versiya oxirgi, qaysi biri eng eskisi, yangilash ixtiyoriymi yoki majburiymi — shu yerdan boshqariladi. Do‘kon (App Store / Google Play) har 10 daqiqada avtomatik kuzatiladi — yangi versiya chiqsa mijozlarga oyna o‘zi chiqadi.</p>
      </div>
      <div className="mb-4 flex gap-1.5" role="tablist">
        {PLATFORMS.map(([k, l, ic]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-brand-400 text-brand-text' : 'bg-canvas text-muted'}`}>
            <i className={`ti ${ic}`} />{l}
          </button>
        ))}
      </div>
      {err ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">Yuklab bo‘lmadi: {err}</div>
        : !data ? <div className="py-8 text-center text-sm text-muted">Yuklanmoqda...</div>
          : (
            <div className="space-y-4">
              {/* Jonli kuzatuv: do'kon avtomatik, qurilmalar, qayta ko'rsatish (2026-12) */}
              <AppUpdateLive key={`live-${tab}`} platform={tab} policy={data[tab]} onSaved={load} />
              <PlatformForm key={tab + (data[tab]?.updatedAt || '')} platform={tab} policy={data[tab]} stats={data.stats?.[tab] || {}} onSaved={load} />
            </div>
          )}
    </div>
  );
}

function PlatformForm({ platform, policy, stats, onSaved }) {
  const [f, setF] = useState(() => toForm(policy));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [vr, setVr] = useState(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const isIos = platform === 'ios';
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setNote = (l) => (e) => setF((s) => ({ ...s, notes: { ...s.notes, [l]: e.target.value } }));

  const latestChanged = f.latestVersion.trim() !== (policy.latestVersion || '');
  const verified = policy.storeVerified;

  const problem = useMemo(() => {
    const v = f.latestVersion.trim(); const m = f.minimumVersion.trim();
    if (v && !VERSION_RE.test(v)) return 'Oxirgi versiya noto‘g‘ri (masalan 1.2.0)';
    if (m && !VERSION_RE.test(m)) return 'Minimal versiya noto‘g‘ri (masalan 1.0.5)';
    if (f.latestBuild !== '' && !/^\d{1,9}$/.test(f.latestBuild)) return 'Build raqami butun son bo‘lishi kerak';
    const r = Number(f.rolloutPercentage);
    if (!Number.isInteger(r) || r < 0 || r > 100) return 'Rollout 0 dan 100 gacha butun son';
    if (f.updateType === 'mandatory' && !v && !policy.latestVersion) return 'Majburiy yangilash uchun oxirgi versiyani kiriting';
    for (const [l] of LANGS) { const n = lines(f.notes[l]); if (n.length > 6) return '“Nimalar yangi” — har tilda ko‘pi bilan 6 qator'; }
    return null;
  }, [f, policy.latestVersion]);

  const checkStore = async () => {
    setVr({ loading: true });
    try { setVr(await adminApi.verifyAppVersion(platform, { version: f.latestVersion.trim(), storeUrl: f.storeUrl.trim() })); }
    catch (e) { setVr({ status: 'error', message: e.message }); }
  };

  const save = async () => {
    if (problem) { setMsg({ err: true, text: problem }); return; }
    const minUp = f.minimumVersion.trim() && f.minimumVersion.trim() !== (policy.minimumVersion || '');
    if ((minUp || (f.updateType === 'mandatory' && policy.updateType !== 'mandatory')) &&
      !window.confirm('Eski versiyadagi mijozlar yangilamaguncha ilovadan foydalana olmaydi (buyurtma ham bera olmaydi). Davom etasizmi?')) return;
    setBusy(true); setMsg(null);
    try {
      await adminApi.saveAppVersion(platform, { ...payload(f), confirmStoreRelease: confirmRelease });
      setMsg({ text: 'Saqlandi. Ilovalarga ~1 daqiqada yetib boradi.' }); setConfirmRelease(false);
      await onSaved();
    } catch (e) {
      setMsg({ err: true, text: e.message });
    }
    setBusy(false);
  };

  const rollout = Number(f.rolloutPercentage);
  const needManual = latestChanged && f.latestVersion.trim();

  return (
    <div className="space-y-4" data-testid={`ver-${platform}`}>
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Versiyalar</h2>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input type="checkbox" checked={f.enabled} onChange={set('enabled')} className="h-4 w-4" />
            Tekshiruv yoqilgan
          </label>
        </div>
        {!f.enabled && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">O‘chiq: ilovalar yangilanish taklif qilmaydi va hech kimni bloklamaydi.</p>}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Oxirgi versiya</span>
            <input className={FIELD} value={f.latestVersion} onChange={set('latestVersion')} placeholder="1.1.2" inputMode="decimal" autoCapitalize="none" /></label>
          <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">{isIos ? 'Build (CFBundleVersion)' : 'Build (versionCode)'}</span>
            <input className={FIELD} value={f.latestBuild} onChange={set('latestBuild')} placeholder="112" inputMode="numeric" /></label>
          <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Eng eski ruxsat etilgan versiya</span>
            <input className={FIELD} value={f.minimumVersion} onChange={set('minimumVersion')} placeholder="1.0.5" inputMode="decimal" autoCapitalize="none" /></label>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted">Versiyalar raqam bo‘yicha taqqoslanadi (1.10.0 — 1.9.0 dan yangi). Minimaldan eski ilova doim majburiy yangilanadi.</p>

        <label className="mt-3 block min-w-0"><span className="mb-1 block text-xs text-muted">{isIos ? 'App Store havolasi' : 'Google Play havolasi'}</span>
          <input className={FIELD} value={f.storeUrl} onChange={set('storeUrl')} inputMode="url" autoCapitalize="none"
            placeholder={isIos ? 'https://apps.apple.com/uz/app/lokma-go/id1234567890' : 'https://play.google.com/store/apps/details?id=lokma.uz'} /></label>

        <div className="mt-3 rounded-xl bg-canvas p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">Do‘kondagi holat:</span>
            {verified ? (
              <span className="text-green-700"><i className="ti ti-circle-check" /> {verified.version} tasdiqlangan ({verified.source === 'itunes' ? 'Apple orqali' : 'admin tasdig‘i'}, {fmtDate(verified.at)})</span>
            ) : <span className="text-muted">hali tasdiqlanmagan</span>}
          </div>
          {isIos && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={checkStore} disabled={vr?.loading || !f.latestVersion.trim() || !f.storeUrl.trim()}
                className="rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-ink ring-1 ring-line disabled:opacity-50">
                {vr?.loading ? 'Tekshirilmoqda…' : 'App Store’da tekshirish'}
              </button>
              {vr && !vr.loading && (
                <span className={vr.status === 'ok' ? 'text-green-700' : 'text-amber-700'}>
                  {vr.status === 'ok' && `✓ Do‘konda bor (${vr.storeVersion})`}
                  {vr.status === 'behind' && `Do‘konda hali ${vr.storeVersion} — ${f.latestVersion} chiqmagan`}
                  {vr.status === 'unreachable' && 'Apple javob bermadi — keyinroq urinib ko‘ring'}
                  {vr.status === 'no_app' && 'Ilova topilmadi — havolani tekshiring'}
                  {vr.status === 'error' && vr.message}
                </span>
              )}
            </div>
          )}
          {(needManual && (!isIos || vr?.status === 'unreachable')) && (
            <label className="mt-2 flex items-start gap-2 text-ink">
              <input type="checkbox" checked={confirmRelease} onChange={(e) => setConfirmRelease(e.target.checked)} className="mt-0.5 h-4 w-4" />
              <span>{isIos ? 'Apple tekshirib bo‘lmadi, lekin' : 'Google Play ochiq tekshirilmaydi:'} <b>{f.latestVersion}</b> do‘konda chiqarilganini o‘zim ko‘rib tasdiqlayman</span>
            </label>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-ink">Yangilash turi</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {TYPES.map(([k, l, d]) => (
            <label key={k} className={`cursor-pointer rounded-xl border p-3 ${f.updateType === k ? 'border-brand-400 bg-brand-400/10' : 'border-line'}`}>
              <input type="radio" name={`t-${platform}`} className="sr-only" checked={f.updateType === k} onChange={() => setF((s) => ({ ...s, updateType: k }))} />
              <div className="text-sm font-semibold text-ink">{l}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-muted">{d}</div>
            </label>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Bosqichma-bosqich (rollout), %</span>
            <input className={FIELD} value={f.rolloutPercentage} onChange={set('rolloutPercentage')} inputMode="numeric" /></label>
          <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Chiqarilgan sana</span>
            <input type="date" className={FIELD} value={f.releaseDate} onChange={set('releaseDate')} /></label>
          <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Muhimlik (0–10)</span>
            <input className={FIELD} value={f.priority} onChange={set('priority')} inputMode="numeric" /></label>
        </div>
        <input type="range" min="0" max="100" step="5" value={Number.isFinite(rollout) ? rollout : 0} onChange={(e) => setF((s) => ({ ...s, rolloutPercentage: e.target.value }))} className="mt-3 w-full" aria-label="Rollout" />
        <p className="text-[11px] leading-snug text-muted">Yangilanish taklifi qurilmalarning shuncha foiziga chiqadi (har qurilma doim bir guruhda). Majburiy minimal versiyaga rollout ta’sir qilmaydi.</p>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-ink">Nimalar yangi</h2>
        <p className="mt-0.5 text-xs text-muted">Har qatorga bittadan (ko‘pi bilan 6 ta, har biri 120 belgigacha). Oynada mijoz tiliga qarab ko‘rinadi.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {LANGS.map(([l, label]) => (
            <label key={l} className="block min-w-0"><span className="mb-1 block text-xs text-muted">{label}</span>
              <textarea className={`${FIELD} !h-28 resize-y`} value={f.notes[l]} onChange={setNote(l)} /></label>
          ))}
        </div>
      </section>

      {msg && <div className={`rounded-lg px-3 py-2 text-sm ${msg.err ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>{msg.text}</div>}
      <button type="button" onClick={save} disabled={busy} className="rounded-xl bg-brand-400 px-5 py-2.5 text-sm font-semibold text-brand-text disabled:opacity-50">
        {busy ? 'Saqlanmoqda…' : 'Saqlash'}
      </button>

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-ink">Oxirgi 30 kun</h2>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SHOWN_EVENTS.map((k) => (
            <div key={k} className="rounded-xl bg-canvas p-3">
              <div className="text-lg font-bold text-ink">{stats[k] || 0}</div>
              <div className="text-[11px] leading-snug text-muted">{EVENT_LABELS[k]}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">“Tasdiqlandi” — mijoz yangilab ilovani qayta ochganda yangi versiya haqiqatan ishlayotgani aniqlangan.</p>
      </section>
    </div>
  );
}
