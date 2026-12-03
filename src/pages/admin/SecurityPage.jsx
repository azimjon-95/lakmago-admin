import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/api';

/*
 * ═══ API XAVFSIZLIK — MONITOR NATIJALARI (faqat bosh admin) ═══
 * Server: GET /admin/security/summary (lakmago-server docs/API-XAVFSIZLIK.md).
 * Maqsad: "enforce" ga o'tishdan OLDIN rasmiy ilovalar xato bermayotganini ko'rish. Rejimlar .env da.
 */
const TYPE_LABELS = {
  browser_direct: 'API brauzer manzil satridan ochildi',
  ai_agent: 'AI-agent (GPTBot, ClaudeBot…)',
  script_client: 'Skript / dasturchi asbobi (curl, python…)',
  headless: 'Avtomatlashtirilgan brauzer',
  bot: 'Bot / krauler',
  foreign_origin: 'Begona saytdan so‘rov',
  no_credential: 'Isbotsiz so‘rov (token ham, ilova sessiyasi ham yo‘q)',
  bad_client_session: 'Yaroqsiz/eskirgan ilova sessiyasi',
  bad_bearer: 'Yaroqsiz token',
  unsigned: 'Imzosiz so‘rov',
  bad_signature: 'Noto‘g‘ri imzo',
  stale_signature: 'Eski vaqt belgisi (soat farqi?)',
  replay: 'Qayta yuborilgan so‘rov (replay)',
  scrape: 'Katalog skaneri aniqlandi',
  scrape_blocked: 'Skaner bloklandi',
  client_type_mismatch: 'Rol ↔ kanal mos emas',
  refresh_device_mismatch: 'Refresh boshqa qurilmadan',
  refresh_reuse: 'Panel refresh qayta ishlatildi (o‘g‘irlik belgisi)',
  bad_initdata: 'Telegram initData yaroqsiz',
  attest_ok: 'Ilova attestatsiyasi o‘tdi',
  attest_fail: 'Ilova attestatsiyasi o‘tmadi',
  events_dropped: 'Hodisalar chegarasi (hujum belgisi)',
};
const MODE_STYLE = {
  off: 'bg-gray-100 text-gray-600',
  monitor: 'bg-amber-100 text-amber-800',
  enforce: 'bg-emerald-100 text-emerald-800',
};
const MODE_ROWS = [
  ['clientGate', 'Katalogni yopish (isbot talab)', 'SECURITY_CLIENT_GATE'],
  ['signature', 'So‘rov imzosi', 'SECURITY_SIGNATURE'],
  ['scrapeGuard', 'Skaner bloki', 'SECURITY_SCRAPE_GUARD'],
  ['clientType', 'Rol ↔ kanal', 'SECURITY_CLIENT_TYPE'],
  ['deviceBinding', 'Refresh ↔ qurilma', 'SECURITY_DEVICE_BINDING'],
];
const RANGES = [[1, '1 soat'], [24, '24 soat'], [168, '7 kun']];
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU').replace(/,/g, ' ');

export function SecurityPage() {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setErr(null); setLoading(true);
    try { setData(await adminApi.securitySummary(hours)); } catch (e) { setErr(e.status === 404 ? 'Server hali yangilanmagan — xavfsizlik qatlami yo‘q.' : e.message); } finally { setLoading(false); }
  }, [hours]);
  useEffect(() => { load(); }, [load]);

  const st = data?.state;
  const officialNoise = (data?.byClient || []).filter((c) => /^(ios|android|telegram|web)/.test(c.client)).reduce((a, c) => a + c.count, 0);

  return (
    <div className="min-w-0 flex-1 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-ink sm:text-xl">API xavfsizlik</h1>
          <p className="mt-0.5 text-xs text-muted sm:text-sm">Ilova bo‘lmagan so‘rovlar, imzo xatolari va skanerlar. Rejimlar server .env faylida.</p>
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1">
          {RANGES.map(([h, label]) => (
            <button key={h} type="button" onClick={() => setHours(h)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${hours === h ? 'bg-brand-400/15 text-brand-600' : 'text-muted hover:bg-canvas'}`}>{label}</button>
          ))}
        </div>
      </div>

      {err && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      {loading && !data ? <div className="py-10 text-center text-muted">Yuklanmoqda...</div> : data && (
        <div className="space-y-4">
          <section className="rounded-xl border border-line bg-surface p-4">
            <h2 className="mb-3 text-sm font-semibold text-ink">Rejimlar</h2>
            <ul className="divide-y divide-line">
              {MODE_ROWS.map(([k, label, env]) => (
                <li key={k} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="text-sm text-ink">{label}</div>
                    <div className="truncate font-mono text-[11px] text-muted">{env}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${MODE_STYLE[st?.[k]] || MODE_STYLE.off}`}>{st?.[k] || '—'}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-4">
              <div className="rounded-lg bg-canvas px-3 py-2">Panel tokeni: <b className="text-ink">{st?.panelAccessTtl}</b></div>
              <div className="rounded-lg bg-canvas px-3 py-2">Mijoz tokeni: <b className="text-ink">{st?.customerAccessTtl}</b></div>
              <div className="rounded-lg bg-canvas px-3 py-2">CORS qat’iy: <b className="text-ink">{st?.corsStrict ? 'ha' : 'yo‘q'}</b></div>
              <div className="rounded-lg bg-canvas px-3 py-2">Imzo siri: <b className={st?.signatureSecretSet ? 'text-emerald-700' : 'text-amber-700'}>{st?.signatureSecretSet ? 'alohida' : 'JWT’dan'}</b></div>
            </div>
          </section>

          <section className="grid grid-cols-3 gap-2">
            {[['Hodisalar', data.total], ['Bloklangan', data.blocked], ['Turli IP', data.distinctIps]].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-line bg-surface p-3">
                <div className="text-xs text-muted">{l}</div>
                <div className="mt-1 text-xl font-semibold text-ink">{fmt(v)}</div>
              </div>
            ))}
          </section>

          {st?.clientGate !== 'enforce' && (
            <div className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${officialNoise > 0 ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}`}>
              {officialNoise > 0
                ? <>Rasmiy ilova kanallaridan <b>{fmt(officialNoise)}</b> ta hodisa bor (pastda versiyalar bo‘yicha). Enforce yoqilsa shu mijozlar 401 oladi — avval ularni eski versiyadan yangilang.</>
                : <>Rasmiy ilova kanallaridan hodisa yo‘q — enforce’ga o‘tishga tayyorgarlik yaxshi. (Kamida 1–2 kun kuzating.)</>}
            </div>
          )}

          <section className="rounded-xl border border-line bg-surface p-4">
            <h2 className="mb-2 text-sm font-semibold text-ink">Turlar bo‘yicha</h2>
            {data.byType.length === 0 ? <div className="py-4 text-center text-sm text-muted">Hodisa yo‘q</div> : (
              <ul className="divide-y divide-line">
                {data.byType.map((t) => (
                  <li key={`${t.type}-${t.action}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 text-ink">{TYPE_LABELS[t.type] || t.type}{t.action === 'blocked' && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[11px] text-red-700">blok</span>}</span>
                    <b className="shrink-0 text-ink">{fmt(t.count)}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="min-w-0 rounded-xl border border-line bg-surface p-4">
              <h2 className="mb-2 text-sm font-semibold text-ink">Kanal va versiya</h2>
              <ul className="divide-y divide-line">
                {data.byClient.map((c) => (
                  <li key={c.client} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 truncate font-mono text-xs text-ink">{c.client}</span><b className="shrink-0">{fmt(c.count)}</b>
                  </li>
                ))}
              </ul>
            </section>
            <section className="min-w-0 rounded-xl border border-line bg-surface p-4">
              <h2 className="mb-2 text-sm font-semibold text-ink">Eng ko‘p yo‘llar</h2>
              <ul className="divide-y divide-line">
                {data.topPaths.map((p) => (
                  <li key={`${p.type}${p.path}`} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs text-ink">{p.path}</div>
                      <div className="text-[11px] text-muted">{TYPE_LABELS[p.type] || p.type}</div>
                    </div>
                    <b className="shrink-0 text-sm">{fmt(p.count)}</b>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {data.topIps.length > 0 && (
            <section className="rounded-xl border border-line bg-surface p-4">
              <h2 className="mb-1 text-sm font-semibold text-ink">Eng faol manbalar</h2>
              <p className="mb-2 text-xs text-muted">IP xom saqlanmaydi — faqat iz (bir manbadan kelganini ko‘rish uchun).</p>
              <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {data.topIps.map((i) => (
                  <li key={i.ipHash} className="flex justify-between rounded-lg bg-canvas px-3 py-1.5 font-mono text-xs"><span>{i.ipHash}</span><b>{fmt(i.count)}</b></li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
