import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '@/api';
import { getSocket, joinSecurity, leaveSecurity } from '@/lib/socket';

/*
 * ═══════════════════════════════════════════════════════════
 * JONLI MONITORING — tezlik, yuk, xatolar va xavfsizlik hodisalari
 * ═══════════════════════════════════════════════════════════
 * Server: GET /api/admin/monitoring/live (+ socket 'security' xonasi: 'monitor:tick' har 5 s, 'security:incident' darhol).
 * Faqat bosh admin. Socket uzilsa — har 15 s so'rov bilan yangilanadi.
 * Xavfsizlik hodisasi = rasmiy ilovalardan tashqari manba (AI-agent, skript, begona sayt, brauzerdan to'g'ridan-to'g'ri,
 * skaner...). Kim (IP, taxminiy joy, provayder, akkaunt), qachon, nima so'radi, ma'lumot berildimi.
 */
const SEV = {
  critical: ['Jiddiy', 'bg-red-600 text-white'],
  high: ['Yuqori', 'bg-orange-500 text-white'],
  medium: ['O‘rta', 'bg-amber-200 text-amber-900'],
};
const REASON = {
  ai_agent: 'AI-agent', script_client: 'Skript', headless: 'Avtomat brauzer', bot: 'Bot', foreign_origin: 'Begona sayt',
  browser_direct: 'Brauzerdan to‘g‘ridan-to‘g‘ri', scrape: 'Katalogni yig‘ish', scrape_blocked: 'Skaner bloki', replay: 'Qayta yuborish',
  bad_signature: 'Soxta imzo', client_type_mismatch: 'Token boshqa ilovada', refresh_reuse: 'O‘g‘irlangan refresh',
  refresh_device_mismatch: 'Token boshqa qurilmada', no_credential: 'Isbotsiz', unsigned: 'Imzosiz', bad_client_session: 'Yaroqsiz sessiya',
  stale_signature: 'Eski imzo', bad_bearer: 'Yaroqsiz token', bad_initdata: 'Soxta Telegram',
};
const fmtT = (t) => (t ? new Date(t).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
const msTone = (ms) => (ms >= 3000 ? 'text-red-600' : ms >= 1000 ? 'text-amber-600' : 'text-ink');

export function MonitoringPage() {
  const [minutes, setMinutes] = useState(15);
  const [m, setM] = useState(null);
  const [err, setErr] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [incFilter, setIncFilter] = useState('open');
  const [live, setLive] = useState(false);
  const [flash, setFlash] = useState(null);
  const [history, setHistory] = useState(null);
  const [hours, setHours] = useState(24);
  const lastTick = useRef(0);
  const lastLoad = useRef(0);

  const load = useCallback(() => adminApi.monitoringLive(minutes).then((d) => { setM(d); setErr(null); }).catch((e) => setErr(e.message)), [minutes]);
  const loadInc = useCallback(() => adminApi.securityIncidents(incFilter).then((d) => setIncidents(d.items || [])).catch(() => {}), [incFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadInc(); }, [loadInc]);
  useEffect(() => { adminApi.monitoringHistory(hours).then(setHistory).catch(() => setHistory(null)); }, [hours]);

  // Jonli: socket; uzilsa 15 s da so'rov
  useEffect(() => {
    const s = getSocket();
    joinSecurity();
    const onTick = (d) => {
      lastTick.current = Date.now(); setLive(true);
      if (minutes === 15) setM((old) => ({ ...(old || {}), ...d }));               // jonli paket 15 daqiqalik oyna
      else if (Date.now() - lastLoad.current > 10_000) { lastLoad.current = Date.now(); load(); } // boshqa oyna — so'rov bilan
    };
    const onInc = (inc) => {
      if (!inc) return;
      setIncidents((list) => {
        const rest = list.filter((x) => x.id !== inc.id);
        if (incFilter === 'open' && inc.status !== 'open') return rest;
        return [inc, ...rest].slice(0, 100);
      });
      if (inc.leaked) setFlash(inc);
    };
    s.on('monitor:tick', onTick);
    s.on('security:incident', onInc);
    const poll = setInterval(() => {
      if (Date.now() - lastTick.current > 12_000) { setLive(false); load(); }
    }, 15_000);
    return () => { s.off('monitor:tick', onTick); s.off('security:incident', onInc); leaveSecurity(); clearInterval(poll); };
  }, [load, minutes, incFilter]);

  const resolve = async (inc, status) => {
    try {
      const d = await adminApi.updateSecurityIncident(inc.id, { status });
      setIncidents((list) => (incFilter === 'open' && status === 'resolved' ? list.filter((x) => x.id !== inc.id) : list.map((x) => (x.id === inc.id ? d : x))));
    } catch (e) { setErr(e.message); }
  };

  if (err && !m) return <div className="p-6"><div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">Yuklab bo‘lmadi: {err}</div></div>;
  if (!m) return <div className="p-6 text-sm text-muted">Yuklanmoqda...</div>;

  const t = m.totals || {};
  const sys = m.system || {};
  const openCount = incidents.filter((i) => i.status === 'open').length;
  const leakedOpen = incidents.filter((i) => i.status === 'open' && i.leaked).length;

  return (
    <div className="flex-1 min-w-0 max-w-6xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-ink sm:text-xl">
            Jonli monitoring
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${live ? 'bg-green-100 text-green-700' : 'bg-canvas text-muted'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-green-600' : 'bg-muted'}`} />{live ? 'jonli' : 'har 15 s'}
            </span>
          </h1>
          <p className="mt-0.5 text-xs text-muted sm:text-sm">API qayerda sekin, qayerda xato, yuk qayerga tushyapti va kim rasmiy ilovalardan tashqari ma‘lumot olmoqchi.</p>
        </div>
        <div className="flex gap-1 rounded-xl border border-line bg-surface p-1" role="tablist">
          {[5, 15, 60].map((x) => (
            <button key={x} type="button" aria-pressed={minutes === x} onClick={() => setMinutes(x)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${minutes === x ? 'bg-brand-400/15 text-brand-600' : 'text-muted'}`}>{x === 60 ? '1 soat' : `${x} daq`}</button>
          ))}
        </div>
      </div>

      {flash && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
          <i className="ti ti-alert-octagon mt-0.5 text-lg" />
          <div className="min-w-0 flex-1"><b>Ma‘lumot berildi:</b> {flash.who} — {flash.ip}{flash.geo?.city ? `, ${flash.geo.city}` : ''} · {flash.dataResponses} javob, ~{flash.dataRecords} yozuv</div>
          <button type="button" onClick={() => setFlash(null)} aria-label="Yopish" className="text-red-700"><i className="ti ti-x" /></button>
        </div>
      )}

      {/* Asosiy ko'rsatkichlar */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <Kpi label="So‘rov / s" value={t.rps ?? 0} />
        <Kpi label="95% javob" value={`${t.p95 ?? 0} ms`} tone={msTone(t.p95)} />
        <Kpi label="Server xatosi" value={`${t.errRate ?? 0}%`} sub={`${t.e5 || 0} ta 5xx`} tone={t.errRate >= 2 ? 'text-red-600' : 'text-ink'} />
        <Kpi label="Server qotishi" value={`${sys.lagP99 ?? 0} ms`} sub="event-loop p99" tone={sys.lagP99 >= 200 ? 'text-red-600' : sys.lagP99 >= 50 ? 'text-amber-600' : 'text-ink'} />
        <Kpi label="CPU" value={`${sys.cpu ?? 0}%`} sub={`yuklama ${sys.load1 ?? 0}/${sys.cores ?? '?'}`} />
        <Kpi label="Xotira" value={`${sys.rss ?? 0} MB`} sub={`baza: ${sys.db || '?'}`} tone={sys.db && sys.db !== 'ok' ? 'text-red-600' : 'text-ink'} />
        <Kpi label="Ochiq hodisa" value={openCount} sub={leakedOpen ? `${leakedOpen} tasida ma‘lumot berilgan` : 'ma‘lumot berilmagan'} tone={leakedOpen ? 'text-red-600' : openCount ? 'text-amber-600' : 'text-green-700'} />
      </div>

      {/* Muammo joylari */}
      <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-ink">Muammo joylari</h2>
        {m.hotspots?.length ? (
          <ul className="mt-2 space-y-1.5">
            {m.hotspots.map((h) => (
              <li key={`${h.kind}:${h.key}`} className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${h.level === 'red' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>
                <i className={`ti ${{ slow: 'ti-hourglass-high', errors: 'ti-bug', load: 'ti-weight', eventloop: 'ti-cpu', cpu: 'ti-cpu', db: 'ti-database-off', 'client-slow': 'ti-device-mobile' }[h.kind] || 'ti-alert-triangle'} mt-0.5`} />
                <span className="min-w-0 break-words">{h.text}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">Hozircha muammo yo‘q: sekin yo‘l, xato yoki qotish aniqlanmadi.</p>}
        <MiniChart series={m.series || []} />
      </section>

      {/* Xavfsizlik hodisalari */}
      <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5" data-testid="incidents">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Xavfsizlik hodisalari</h2>
          <div className="flex gap-1">
            {[['open', 'Ochiq'], ['all', 'Hammasi']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setIncFilter(k)} aria-pressed={incFilter === k}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${incFilter === k ? 'bg-ink text-white' : 'bg-canvas text-muted'}`}>{l}</button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-muted">Rasmiy ilovalardan tashqari manba aniqlanganda shu yerga va Telegram'ga darhol keladi. Joylashuv IP bo‘yicha (shahar / provayder), GPS emas; VPN bo‘lsa — VPN serveri.</p>
        {incidents.length === 0
          ? <div className="mt-3 rounded-xl border border-dashed border-line py-6 text-center text-sm text-muted">Hodisa yo‘q.</div>
          : <ul className="mt-3 space-y-2">{incidents.map((i) => <Incident key={i.id} i={i} onResolve={resolve} />)}</ul>}
      </section>

      {/* Server yo'llari */}
      <RoutesCard m={m} />

      {/* Ilovalar ko'zi bilan */}
      <ClientCard c={m.client || {}} />

      {/* Tarix */}
      <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Tarix</h2>
          <div className="flex gap-1">
            {[[6, '6 soat'], [24, '24 soat'], [168, '7 kun']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setHours(k)} aria-pressed={hours === k}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${hours === k ? 'bg-ink text-white' : 'bg-canvas text-muted'}`}>{l}</button>
            ))}
          </div>
        </div>
        {history?.points?.length ? <MiniChart series={history.points.map((p) => ({ at: p.at, n: p.n, p95: p.p95, e5: p.e5 }))} tall /> : <p className="mt-2 text-sm text-muted">Hali tarix yo‘q (server har daqiqa yozadi).</p>}
      </section>
    </div>
  );
}

function Kpi({ label, value, sub, tone = 'text-ink' }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`mt-0.5 text-lg font-bold tabular-nums ${tone}`}>{value}</div>
      {sub && <div className="truncate text-[10px] text-muted">{sub}</div>}
    </div>
  );
}

/** Daqiqalar bo'yicha: ustunlar — so'rovlar soni, chiziq — 95% javob vaqti, qizil — server xatolari */
function MiniChart({ series, tall }) {
  const W = 600; const H = tall ? 140 : 90;
  const { bars, line, errs, maxN, maxP } = useMemo(() => {
    const maxN0 = Math.max(1, ...series.map((s) => s.n || 0));
    const maxP0 = Math.max(100, ...series.map((s) => s.p95 || 0));
    const bw = W / Math.max(1, series.length);
    return {
      maxN: maxN0, maxP: maxP0,
      bars: series.map((s, i) => ({ x: i * bw + 1, w: Math.max(1, bw - 2), h: ((s.n || 0) / maxN0) * (H - 12) })),
      errs: series.map((s, i) => ({ x: i * bw + 1, w: Math.max(1, bw - 2), h: s.n ? ((s.e5 || 0) / maxN0) * (H - 12) : 0 })),
      line: series.map((s, i) => `${i * bw + bw / 2},${H - 4 - ((s.p95 || 0) / maxP0) * (H - 16)}`).join(' '),
    };
  }, [series, H]);
  if (!series.length) return null;
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="So‘rovlar va javob vaqti">
        {bars.map((b, i) => <rect key={i} x={b.x} y={H - b.h} width={b.w} height={b.h} rx="1.5" className="fill-brand-400/35" />)}
        {errs.map((b, i) => (b.h ? <rect key={`e${i}`} x={b.x} y={H - b.h} width={b.w} height={b.h} rx="1.5" className="fill-red-500" /> : null))}
        <polyline points={line} fill="none" strokeWidth="2" className="stroke-ink" strokeLinejoin="round" />
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        <span><span className="mr-1 inline-block h-2 w-3 rounded-sm bg-brand-400/40 align-middle" />so‘rovlar (eng ko‘pi {maxN})</span>
        <span><span className="mr-1 inline-block h-0.5 w-3 bg-ink align-middle" />95% javob (eng ko‘pi {maxP} ms)</span>
        <span><span className="mr-1 inline-block h-2 w-3 rounded-sm bg-red-500 align-middle" />server xatolari</span>
      </div>
    </div>
  );
}

function Incident({ i, onResolve }) {
  const [open, setOpen] = useState(false);
  const [label, cls] = SEV[i.severity] || SEV.medium;
  const g = i.geo || {};
  const place = [g.city, g.region, g.country].filter(Boolean).join(', ');
  const reasons = Object.entries(i.reasons || {}).sort((a, b) => b[1] - a[1]);
  return (
    <li className={`rounded-xl border p-3 ${i.leaked ? 'border-red-200 bg-red-50/50' : 'border-line'}`}>
      <button type="button" onClick={() => setOpen((x) => !x)} className="flex w-full flex-wrap items-start gap-x-3 gap-y-1 text-left" aria-expanded={open}>
        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${cls}`}>{label}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{i.who}</span>
          <span className="block text-xs text-muted">
            <span className="font-mono">{i.ip}</span>{place ? ` · ${place}` : ''}{g.isp ? ` · ${g.isp}` : ''}{g.proxy ? ' · VPN/proksi' : ''}{g.hosting ? ' · server' : ''}
          </span>
        </span>
        <span className="text-right text-xs">
          <span className={`block font-semibold ${i.leaked ? 'text-red-700' : 'text-green-700'}`}>{i.leaked ? `Berildi: ${i.dataResponses} javob` : 'Berilmadi'}</span>
          <span className="block text-muted">{fmtT(i.lastAt)}</span>
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2 border-t border-line pt-3 text-xs text-ink">
          <Row k="Qachon">{fmtT(i.firstAt)} — {fmtT(i.lastAt)}</Row>
          <Row k="So‘rovlar">{i.requests} ta · {i.blocked} bloklandi · {i.dataResponses} tasida ma‘lumot{ i.dataResponses ? ` (${kb(i.dataBytes)}, ~${i.dataRecords} yozuv)` : ''}</Row>
          {i.users?.length > 0 && <Row k="Akkaunt">{i.users.map((u) => [u.name, u.phone, u.username && `@${u.username}`, u.telegramId && `tg ${u.telegramId}`, u.role].filter(Boolean).join(' · ')).join('; ')}</Row>}
          {(g.lat != null && g.lon != null) && (
            <Row k="Taxminiy nuqta">
              <a className="font-semibold text-brand-600 underline" href={`https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=10/${g.lat}/${g.lon}`} target="_blank" rel="noopener noreferrer">{g.lat}, {g.lon}</a>
              <span className="text-muted"> (IP bo‘yicha, shahar darajasida)</span>
            </Row>
          )}
          {g.asn && <Row k="Tarmoq">{g.asn} {g.org && g.org !== g.isp ? `· ${g.org}` : ''}</Row>}
          <Row k="Sabab">{reasons.map(([k, n]) => `${REASON[k] || k} ×${n}`).join(', ')}</Row>
          {i.agents?.length > 0 && <Row k="Agent">{i.agents.join(', ')}</Row>}
          {i.origins?.length > 0 && <Row k="Sayt">{i.origins.join(', ')}</Row>}
          {i.userAgents?.[0] && <Row k="User-Agent"><span className="break-all font-mono text-[11px]">{i.userAgents[0]}</span></Row>}
          {i.paths?.length > 0 && (
            <div>
              <div className="mb-1 text-muted">Nima so‘radi</div>
              <ul className="space-y-0.5 font-mono text-[11px]">
                {i.paths.slice(0, 10).map((p) => <li key={p.path} className="flex justify-between gap-2"><span className="break-all">{p.path}</span><span className="shrink-0">×{p.count}{p.data ? ` · ${p.data} javob` : ''}</span></li>)}
              </ul>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            {i.status === 'open'
              ? <button type="button" onClick={() => onResolve(i, 'resolved')} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white">Ko‘rib chiqildi — yopish</button>
              : <button type="button" onClick={() => onResolve(i, 'open')} className="rounded-lg bg-canvas px-3 py-1.5 text-xs font-semibold text-ink">Qayta ochish</button>}
          </div>
        </div>
      )}
    </li>
  );
}
const Row = ({ k, children }) => <div className="grid grid-cols-[92px_1fr] gap-2"><span className="text-muted">{k}</span><span className="min-w-0 break-words">{children}</span></div>;

const ROUTE_TABS = [
  ['slowest', 'Eng sekin', 'p95'], ['errors', 'Xatolar', 'e5'], ['heaviest', 'Og‘irlik', 'loadSec'], ['busiest', 'Eng ko‘p', 'n'],
];
function RoutesCard({ m }) {
  const [tab, setTab] = useState('slowest');
  const rows = m[tab] || [];
  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Server yo‘llari</h2>
        <div className="flex flex-wrap gap-1">
          {ROUTE_TABS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k}
              className={`rounded-lg px-3 py-1 text-xs font-semibold ${tab === k ? 'bg-ink text-white' : 'bg-canvas text-muted'}`}>{l}</button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-[11px] text-muted">{{ slowest: '95% so‘rov shu vaqtdan tez tugaydi — kattasi sekin joy.', errors: '5xx — server xatosi, 4xx — so‘rov xatosi (ruxsat, topilmadi...).', heaviest: 'Server jami qancha vaqtini shu yo‘lga sarfladi — yuk qayerga tushyapti.', busiest: 'Eng ko‘p chaqirilgan yo‘llar.' }[tab]}</p>
      {rows.length === 0 ? <p className="mt-3 text-sm text-muted">Ma‘lumot yo‘q.</p> : (
        <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[560px] text-xs">
            <thead><tr className="text-left text-muted"><th className="py-1.5 font-medium">Yo‘l</th><th className="text-right font-medium">So‘rov</th><th className="text-right font-medium">o‘rtacha</th><th className="text-right font-medium">p95</th><th className="text-right font-medium">p99</th><th className="text-right font-medium">5xx</th><th className="text-right font-medium">4xx</th><th className="text-right font-medium">yuk, s</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-line">
                  <td className="max-w-[260px] truncate py-1.5 font-mono" title={r.key}>{r.key}</td>
                  <td className="text-right tabular-nums">{r.n}</td>
                  <td className="text-right tabular-nums">{r.avg}</td>
                  <td className={`text-right font-semibold tabular-nums ${msTone(r.p95)}`}>{r.p95}</td>
                  <td className={`text-right tabular-nums ${msTone(r.p99)}`}>{r.p99}</td>
                  <td className={`text-right tabular-nums ${r.e5 ? 'font-semibold text-red-600' : ''}`}>{r.e5}</td>
                  <td className="text-right tabular-nums">{r.e4}</td>
                  <td className="text-right tabular-nums">{r.loadSec}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {m.slowLog?.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-xs font-semibold text-ink">Sekin so‘rovlar (≥ {m.slowMs} ms)</div>
          <ul className="space-y-1">
            {m.slowLog.slice(0, 12).map((x, k) => (
              <li key={`${x.at}-${k}`} className="flex flex-wrap justify-between gap-2 rounded-lg bg-canvas px-2.5 py-1.5 font-mono text-[11px]">
                <span className="min-w-0 break-all">{x.key}</span>
                <span className="shrink-0"><b className={msTone(x.ms)}>{x.ms} ms</b> · {x.status} · {x.channel || '—'} · {fmtT(x.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function ClientCard({ c }) {
  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-ink">Ilovalar ko‘zi bilan</h2>
      <p className="mt-1 text-[11px] text-muted">Mijoz haqiqatan qancha kutgani (tarmoq + server). Sekin va xato so‘rovlar hammasi, qolgani 20% namuna.</p>
      {!c.byChannel?.length ? <p className="mt-3 text-sm text-muted">Hali o‘lchov kelmadi (yangi ilova versiyasi yuborishni boshlaydi).</p> : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {c.byChannel.map((r) => (
              <div key={r.key} className="rounded-xl bg-canvas p-3">
                <div className="text-xs font-semibold text-ink">{{ ios: 'iPhone', android: 'Android', telegram: 'Telegram', web: 'Veb' }[r.key] || r.key}</div>
                <div className={`text-lg font-bold tabular-nums ${msTone(r.p95)}`}>{r.p95} ms</div>
                <div className="text-[10px] text-muted">95% · {r.n} o‘lchov · {r.e5} xato</div>
              </div>
            ))}
          </div>
          {c.slowest?.length > 0 && (
            <ul className="mt-3 space-y-1">
              {c.slowest.slice(0, 8).map((r) => (
                <li key={r.key} className="flex justify-between gap-2 rounded-lg bg-canvas px-2.5 py-1.5 font-mono text-[11px]">
                  <span className="min-w-0 break-all">{r.key}</span><span className={`shrink-0 font-semibold ${msTone(r.p95)}`}>p95 {r.p95} ms</span>
                </li>
              ))}
            </ul>
          )}
          {c.slowLog?.length > 0 && (
            <ul className="mt-3 space-y-1">
              {c.slowLog.slice(0, 8).map((x, k) => (
                <li key={`${x.at}-${k}`} className="flex flex-wrap justify-between gap-2 px-1 text-[11px] text-muted">
                  <span className="min-w-0 break-all font-mono">{x.key}</span>
                  <span className="shrink-0"><b className={msTone(x.ms)}>{x.ms} ms</b>{x.net ? ` · ${x.net}` : ''}{x.ver ? ` · v${x.ver}` : ''} · {fmtT(x.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
