import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';

/*
 * ═══ ILOVA YANGILANISHI — JONLI KUZATUV (2026-12) ═══
 * Server: GET /api/admin/app-versions/live (har 10 s), POST /:platform/check-store, POST /:platform/prompt.
 * Do'kon (App Store / Google Play) serverda har 10 daqiqada tekshiriladi — yangi versiya chiqsa mijozlarga oyna
 * o'zi chiqadi. Bu yerda: nechta qurilma yangiladi, nechtasi oynani ko'rdi, rad etdi; qo'lda qayta ko'rsatish
 * va yangilamaganlarga bildirishnoma; avtomatik eslatma sozlamalari.
 */

const POLL_MS = 10_000;
const STORE_NAME = { ios: 'App Store', android: 'Google Play' };
const STATUS_TEXT = {
  ok: ['Kuzatilmoqda', 'text-green-700 bg-green-50'],
  unreachable: ['Do‘kon javob bermadi', 'text-amber-800 bg-amber-50'],
  no_app: ['Ilova do‘konda topilmadi', 'text-red-700 bg-red-50'],
  parse_failed: ['Versiyani o‘qib bo‘lmadi', 'text-amber-800 bg-amber-50'],
  disabled: ['Avtomatik kuzatuv o‘chiq', 'text-muted bg-canvas'],
};
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
function ago(d) {
  if (!d) return '—';
  const s = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return 'hozirgina';
  if (s < 3600) return `${Math.round(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.round(s / 3600)} soat oldin`;
  return new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
}
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function AppUpdateLive({ platform, policy, onSaved }) {
  const [all, setAll] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const timer = useRef(0);

  const load = useCallback(async () => {
    try { setAll(await adminApi.getAppVersionsLive()); setErr(''); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => {
    load();
    const tick = () => { if (document.visibilityState === 'visible') load(); };
    timer.current = setInterval(tick, POLL_MS);
    return () => clearInterval(timer.current);
  }, [load]);

  const s = all?.[platform];
  const run = async (key, fn) => {
    setBusy(key); setNote(''); setErr('');
    try { await fn(); await load(); } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };

  const checkNow = () => run('check', async () => {
    const r = await adminApi.checkAppStore(platform);
    setNote(r.status === 'ok'
      ? (r.released ? `${STORE_NAME[platform]}’da yangi versiya ${r.storeVersion} — mijozlarga oyna chiqadi.` : `${STORE_NAME[platform]}’da ${r.storeVersion} — yangi versiya yo‘q.`)
      : (STATUS_TEXT[r.status]?.[0] || r.status));
    onSaved?.();
  });

  const promptAll = async (withPush) => {
    const ok = await confirm({
      title: withPush ? 'Oyna va bildirishnoma yuborilsinmi?' : 'Oyna hammaga qayta ko‘rsatilsinmi?',
      content: withPush
        ? `Yangilamagan qurilmalarga ilova ochilganda oyna yana chiqadi va bildirishnoma ham yuboriladi (${fmt(s?.reachableByPush)} ta qurilmaga yetadi; bir versiya uchun ko‘pi bilan ${s?.autoResend?.maxTimes || 3} marta).`
        : '«Keyinroq» bosgan mijozlarga ham ilova ochilganda oyna yana chiqadi.',
      okText: 'Yuborish',
    });
    if (!ok) return;
    run(withPush ? 'push' : 'prompt', async () => {
      const r = await adminApi.promptAppUpdate(platform, { push: withPush });
      setNote(withPush && r.push
        ? `Oyna qayta yoqildi. Bildirishnoma: ${fmt(r.push.sent)} ta yuborildi${r.push.failed ? `, ${fmt(r.push.failed)} ta yetmadi` : ''}${r.push.targeted === 0 ? ' (yuboriladigan qurilma qolmadi)' : ''}.`
        : 'Oyna qayta yoqildi — mijozlar ilovani ochganda ko‘radi.');
    });
  };

  if (err && !s) return <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-red-600">Jonli kuzatuv yuklanmadi: {err}</div>;
  if (!s) return <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">Jonli kuzatuv yuklanmoqda...</div>;

  const known = s.devices - s.unknown;
  const st = STATUS_TEXT[s.storeWatch?.status] || (s.autoTrack ? ['Birinchi tekshiruv kutilmoqda', 'text-muted bg-canvas'] : STATUS_TEXT.disabled);

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid={`live-${platform}`} aria-label="Jonli kuzatuv">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" /></span>
            Jonli kuzatuv
          </h2>
          <p className="mt-0.5 text-xs text-muted">Har 10 soniyada yangilanadi · so‘nggi 30 kunda ochilgan qurilmalar</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st[1]}`}>{st[0]}</span>
      </div>

      {/* Do'kon */}
      <div className="mt-3 rounded-xl bg-canvas p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted">{STORE_NAME[platform]}’dagi versiya</div>
          <div className="text-lg font-bold text-ink tabular-nums" data-testid="store-version">{s.storeWatch?.storeVersion || '—'}</div>
          <div className="text-[11px] text-muted">
            Tekshirildi: {ago(s.storeWatch?.at)}{s.storeWatch?.detectedAt ? ` · yangi versiya aniqlangan: ${ago(s.storeWatch.detectedAt)}` : ''}
          </div>
        </div>
        <div className="text-right min-w-0">
          <div className="text-xs text-muted">Mijozlarga taklif qilinmoqda</div>
          <div className="text-lg font-bold text-ink tabular-nums">{s.latestVersion || '—'}</div>
        </div>
        <button type="button" onClick={checkNow} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 whitespace-nowrap" data-testid="check-store">
          <i className={`ti ${busy === 'check' ? 'ti-loader-2 animate-spin' : 'ti-refresh'}`} /> Hozir tekshirish
        </button>
      </div>
      {s.storeWatch?.status === 'parse_failed' && platform === 'android' && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Google Play sahifasi o‘zgargan bo‘lishi mumkin. Mijozlar baribir oynani ko‘radi — telefon Google Play’dan o‘zi tekshiradi.
          Kerak bo‘lsa versiyani pastda qo‘lda kiriting.
        </p>
      )}

      {/* Raqamlar */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile big label="Oxirgi versiyada" value={`${s.percentOnLatest}%`} sub={`${fmt(s.onLatest)} / ${fmt(known)} qurilma`} tone="text-green-700" testid="pct-latest" />
        <Tile label="Eski versiyada" value={fmt(s.behind)} sub={`${fmt(s.reachableByPush)} tasiga bildirishnoma yetadi`} tone={s.behind ? 'text-amber-700' : 'text-ink'} />
        <Tile label="Bugun yangiladi" value={fmt(s.updatedToday)} sub="so‘nggi 24 soatda" />
        <Tile label="Faol (24 soat)" value={fmt(s.active24h)} sub={`jami ${fmt(s.devices)} qurilma`} />
      </div>

      {/* Voronka */}
      {s.latestVersion && (
        <div className="mt-4">
          <div className="mb-2 text-xs font-medium text-ink">{s.latestVersion} uchun oyna natijasi</div>
          <div className="grid grid-cols-1 gap-1.5">
            <Bar label="Oynani ko‘rdi" n={s.seenPrompt} of={Math.max(s.seenPrompt, 1)} tone="bg-sky-500" />
            <Bar label="Do‘konni ochdi" n={s.storeOpened} of={s.seenPrompt} tone="bg-brand-400" />
            <Bar label="Yangiladi" n={s.updatedAfterPrompt} of={s.seenPrompt} tone="bg-green-500" />
            <Bar label="«Keyinroq» dedi" n={s.declined} of={s.seenPrompt} tone="bg-gray-400" />
            <Bar label="Bildirishnoma oldi" n={s.pushed} of={Math.max(s.behind + s.updatedAfterPrompt, s.pushed, 1)} tone="bg-violet-500" />
          </div>
        </div>
      )}

      {/* Versiyalar taqsimoti */}
      {s.byVersion?.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-xs font-medium text-ink">Versiyalar bo‘yicha</div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-canvas" role="img" aria-label="Versiyalar taqsimoti">
            {s.byVersion.map((v, i) => (
              <div key={v.version} title={`${v.version}: ${v.count}`} style={{ width: `${pct(v.count, s.devices)}%` }}
                className={v.version === s.latestVersion ? 'bg-green-500' : v.version === '?' ? 'bg-gray-300' : ['bg-amber-400', 'bg-amber-300', 'bg-orange-300', 'bg-red-300', 'bg-red-400'][Math.min(i, 4)]} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
            {s.byVersion.map((v) => (
              <span key={v.version} className={v.version === s.latestVersion ? 'font-semibold text-green-700' : ''}>
                {v.version === '?' ? 'noma’lum' : v.version}: {fmt(v.count)} ({pct(v.count, s.devices)}%)
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Amallar */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => promptAll(false)} disabled={Boolean(busy) || !s.latestVersion} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50" data-testid="prompt-all">
          <i className={`ti ${busy === 'prompt' ? 'ti-loader-2 animate-spin' : 'ti-bell-ringing'}`} /> Oynani hammaga qayta ko‘rsatish
        </button>
        <button type="button" onClick={() => promptAll(true)} disabled={Boolean(busy) || !s.latestVersion || !s.behind} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-400 px-3 py-2 text-xs font-semibold text-brand-text hover:bg-brand-600 hover:text-white disabled:opacity-50" data-testid="prompt-push">
          <i className={`ti ${busy === 'push' ? 'ti-loader-2 animate-spin' : 'ti-send'}`} /> Yangilamaganlarga bildirishnoma ham
        </button>
        {s.promptNonceAt && <span className="self-center text-[11px] text-muted">Oxirgi qayta ko‘rsatish: {ago(s.promptNonceAt)}</span>}
      </div>
      {(note || err) && <div className={`mt-2 rounded-lg px-3 py-2 text-xs ${err ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`} role="status">{err || note}</div>}

      <AutoSettings platform={platform} policy={policy} live={s} onSaved={() => { onSaved?.(); load(); }} />
    </section>
  );
}

function Tile({ label, value, sub, tone = 'text-ink', big = false, testid }) {
  return (
    <div className={`min-w-0 rounded-xl border border-line p-3 ${big ? 'bg-green-50/60' : ''}`} data-testid={testid}>
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`text-xl font-bold tabular-nums ${tone}`}>{value}</div>
      <div className="truncate text-[11px] text-muted">{sub}</div>
    </div>
  );
}

function Bar({ label, n, of, tone }) {
  const p = Math.min(100, pct(n, of));
  return (
    <div className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-2 text-xs">
      <span className="truncate text-ink">{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className={`h-full ${tone}`} style={{ width: `${p}%` }} /></div>
      <span className="w-16 text-right tabular-nums text-muted">{fmt(n)}{label !== 'Oynani ko‘rdi' ? ` · ${p}%` : ''}</span>
    </div>
  );
}

function AutoSettings({ platform, policy, live, onSaved }) {
  const init = () => ({
    autoTrack: live.autoTrack !== false,
    remindDays: String(live.remindDays || 2),
    enabled: live.autoResend?.enabled !== false,
    everyDays: String(live.autoResend?.everyDays || 3),
    maxTimes: String(live.autoResend?.maxTimes || 3),
  });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const dirty = JSON.stringify(f) !== JSON.stringify(init());
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const save = async () => {
    setBusy(true); setMsg('');
    try {
      await adminApi.saveAppVersion(platform, {
        autoTrack: f.autoTrack,
        remindDays: Number(f.remindDays),
        autoResend: { enabled: f.enabled, everyDays: Number(f.everyDays), maxTimes: Number(f.maxTimes) },
      });
      setMsg('Saqlandi');
      onSaved?.();
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  void policy;
  const num = 'inp !w-20 !text-base sm:!text-sm text-center';

  return (
    <details className="mt-4 rounded-xl border border-line p-3" data-testid="auto-settings">
      <summary className="cursor-pointer text-xs font-medium text-ink">Avtomatik sozlamalar</summary>
      <div className="mt-3 grid gap-3 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={f.autoTrack} onChange={set('autoTrack')} className="mt-0.5 h-4 w-4" />
          <span><span className="text-ink">Do‘konni avtomatik kuzatish</span><span className="block text-[11px] text-muted">{STORE_NAME[platform]}’da yangi versiya chiqsa — 10 daqiqa ichida mijozlarga oyna chiqadi, qo‘lda kiritish shart emas.</span></span>
        </label>
        <label className="flex flex-wrap items-center gap-2">
          <span className="text-ink">«Keyinroq» bosganga oyna yana</span>
          <input type="number" min={1} max={30} value={f.remindDays} onChange={set('remindDays')} className={num} aria-label="Necha kundan keyin" />
          <span className="text-ink">kundan keyin chiqadi</span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={f.enabled} onChange={set('enabled')} className="mt-0.5 h-4 w-4" />
          <span><span className="text-ink">Yangilamaganlarga avtomatik bildirishnoma</span><span className="block text-[11px] text-muted">Faqat 10:00–20:00 (Toshkent), bildirishnomaga ruxsat bergan qurilmalarga.</span></span>
        </label>
        {f.enabled && (
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <span>har</span>
            <input type="number" min={1} max={30} value={f.everyDays} onChange={set('everyDays')} className={num} aria-label="Har necha kunda" />
            <span>kunda, bir versiya uchun ko‘pi bilan</span>
            <input type="number" min={1} max={10} value={f.maxTimes} onChange={set('maxTimes')} className={num} aria-label="Necha marta" />
            <span>marta</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button type="button" onClick={save} disabled={busy || !dirty} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-400 px-3 py-2 text-xs font-semibold text-brand-text hover:bg-brand-600 hover:text-white disabled:opacity-50">{busy ? 'Saqlanmoqda...' : 'Saqlash'}</button>
          {msg && <span className={`text-xs ${msg === 'Saqlandi' ? 'text-green-700' : 'text-red-600'}`}>{msg}</span>}
        </div>
      </div>
    </details>
  );
}
