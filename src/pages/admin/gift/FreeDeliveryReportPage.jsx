import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { adminApi } from '@/api';

/*
 * ═══ TEKIN YETKAZISH AKSIYASI — BATAFSIL STATISTIKA ═══
 * Faqat o'qiydi (server: GET /admin/gift-bonuses/:id/report). Bu yerda hech narsa hisoblanmaydi/yozilmaydi —
 * barcha raqamlar serverdagi Order va Ledger yozuvlaridan.
 *
 * Qoida (mijoz uchun):  taomlar summasi ≥ shart → yetkazish TEKIN (restoran mijozga tekin yetkazadi, LokmaGo restoranga
 * yetkazish pulini to'laydi);  shartdan past → yetkazish PULLIK;  bitta mijoz cheklangan marta (standart 2) foydalanadi,
 * keyin yana PULLIK.
 */
const som = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/ /g, ' ');
const TZ = 'Asia/Tashkent';
const dayStr = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);   // YYYY-MM-DD (Toshkent)
const when = (v) => (v ? new Date(v).toLocaleString('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');

const PERIODS = [['all', 'Hammasi'], ['today', 'Bugun'], ['7', '7 kun'], ['30', '30 kun']];
const periodRange = (k) => {
  const now = new Date();
  if (k === 'today') return { from: dayStr(now), to: dayStr(now) };
  if (k === '7' || k === '30') return { from: dayStr(new Date(now.getTime() - (Number(k) - 1) * 86_400_000)), to: dayStr(now) };
  return {};
};

// Oddiy so'zlar: nima bo'ldi va pulni kim oladi
const STATE = {
  compensated: ['To‘langan', 'bg-green-50 text-green-700'],
  awaiting_settlement: ['To‘lov kutilmoqda', 'bg-red-50 text-red-700'],
  subsidy: ['Kuryerga to‘langan', 'bg-blue-50 text-blue-700'],
  in_progress: ['Yo‘lda', 'bg-amber-50 text-amber-800'],
};
const STATE_FILTERS = [['', 'Hammasi'], ['compensated', 'To‘langan'], ['subsidy', 'Kuryerga'], ['in_progress', 'Yo‘lda'], ['awaiting_settlement', 'Kutilmoqda']];
const REASON = {
  below_min: ['Summa yetmagan', 'bg-amber-50 text-amber-800'],
  limit_used: ['Mijoz limiti tugagan', 'bg-purple-50 text-purple-700'],
  above_max: ['Yuqori chegaradan oshgan', 'bg-gray-100 text-gray-600'],
  other: ['Boshqa shart', 'bg-gray-100 text-gray-600'],
};
const REASON_FILTERS = [['', 'Hammasi'], ['below_min', 'Summa yetmagan'], ['limit_used', 'Limit tugagan'], ['other', 'Boshqa']];

const Card = ({ k, v, sub, tone, wide }) => (
  <div className={`min-w-0 rounded-2xl border border-line bg-surface px-3.5 py-3 ${wide ? 'col-span-2' : ''}`}>
    <div className="text-[11px] leading-tight text-muted">{k}</div>
    <div className={`mt-0.5 truncate text-lg font-bold tabular-nums ${tone === 'green' ? 'text-green-700' : tone === 'amber' ? 'text-amber-700' : tone === 'red' ? 'text-red-600' : tone === 'blue' ? 'text-blue-700' : 'text-ink'}`}>{v}</div>
    {sub ? <div className="mt-0.5 text-[11px] leading-tight text-muted">{sub}</div> : null}
  </div>
);
const Pill = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={`min-h-[36px] flex-none rounded-full border px-3 py-1 text-[13px] font-medium ${on ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{children}</button>
);
const Section = ({ title, hint, children }) => (
  <section className="mt-5">
    <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
    {hint ? <p className="mt-0.5 text-[12px] leading-snug text-muted">{hint}</p> : null}
    <div className="mt-2.5">{children}</div>
  </section>
);

export function FreeDeliveryReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [period, setPeriod] = useState('all');
  const [tab, setTab] = useState('free');
  const [page, setPage] = useState(1);
  const [restaurantId, setRestaurantId] = useState('');
  const [state, setState] = useState('');
  const [reason, setReason] = useState('');
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      setData(await adminApi.getFreeDeliveryReport(id, { ...periodRange(period), tab, page, restaurantId, state: tab === 'free' ? state : '', reason: tab === 'paid' ? reason : '' }));
    } catch (e) { setErr(e.message || 'Yuklab bo‘lmadi'); } finally { setLoading(false); }
  }, [id, period, tab, page, restaurantId, state, reason]);
  useEffect(() => { load(); }, [load]);

  const resetPage = (fn) => (v) => { fn(v); setPage(1); };
  const rule = data?.rule;
  const t = data?.totals;
  const paid = data?.paid;
  const cu = data?.customers;
  const restName = useMemo(() => (data?.byRestaurant || []).find((r) => r.restaurantId === restaurantId)?.restaurant, [data, restaurantId]);

  return (
    <div className="w-full min-w-0 max-w-full flex-1 overflow-x-hidden p-3 pb-24 sm:p-6">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => navigate('/gift-bonuses')} aria-label="Orqaga" className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-line text-ink active:opacity-70"><i className="ti ti-arrow-left text-lg" /></button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-ink">Tekin yetkazish — statistika</h1>
          <p className="truncate text-[12px] text-muted">{rule ? `${rule.name} · ${som(rule.minAmount)} so‘mdan${rule.perCustomerTotal ? ` · mijozga ${rule.perCustomerTotal} marta` : ''}` : 'Yuklanmoqda…'}</p>
        </div>
      </div>

      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
        {PERIODS.map(([k, l]) => <Pill key={k} on={period === k} onClick={() => resetPage(setPeriod)(k)}>{l}</Pill>)}
      </div>

      {err && <div role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{err} <button className="ml-1 underline" onClick={load}>Qayta urinish</button></div>}
      {!data && !err && <div className="mt-3 grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-canvas" />)}</div>}

      {data && (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          {/* Qoida qisqacha */}
          <div className="mt-3 rounded-2xl bg-canvas px-3.5 py-3 text-[13px] leading-relaxed text-ink">
            <b>{som(rule.minAmount)} so‘mdan</b> oshsa — yetkazish <b>tekin</b> (restoran o‘zi tekin yetkazadi, uni <b>LokmaGo to‘laydi</b>).
            Undan past — yetkazish <b>pullik</b>.{rule.perCustomerTotal ? <> Bitta mijoz <b>{rule.perCustomerTotal} marta</b> foydalanadi, keyin yana <b>pullik</b>.</> : null}
          </div>

          {/* Jamlama */}
          <div className="mt-3 grid grid-cols-2 gap-2 [&>*]:min-w-0">
            <Card k="Tekin yetkazishlar" v={`${t.orders} ta`} sub={`${t.customers} ta turli mijoz`} />
            <Card k="Mijozlar to‘lamagan yetkazish" v={`${som(t.waived)} so‘m`} sub="Jami — LokmaGo to‘laydi" />
            <Card k="Restoranlarga to‘landi" v={`${som(t.compensated)} so‘m`} tone="green" sub="Restoran hisobiga qo‘shilgan" />
            <Card k="LokmaGo kuryeriga to‘landi" v={`${som(t.subsidy)} so‘m`} tone="blue" sub="Kuryerimiz yetkazgan buyurtmalar" />
            <Card k="Hali yetkazilmagan" v={`${som(t.inProgress)} so‘m`} tone="amber" sub="Yetkazilgach to‘lanadi" />
            <Card k="To‘lanishi kutilmoqda" v={`${som(t.awaitingSettlement)} so‘m`} tone={t.awaitingSettlement > 0 ? 'red' : undefined} sub={t.awaitingSettlement > 0 ? 'Yetkazilgan, lekin pul hali yozilmagan' : 'Hammasi to‘langan'} />
          </div>

          {/* Restoranlar */}
          <Section title="Qaysi restoranga qancha" hint="Restoran tekin yetkazadi — yetkazish pulini unga LokmaGo to‘laydi. Restoranni bossangiz, uning buyurtmalari ochiladi.">
            {data.byRestaurant.length === 0 ? <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Bu davrda tekin yetkazish bo‘lmagan</div> : (
              <ul className="grid grid-cols-1 gap-2">
                {data.byRestaurant.map((r) => (
                  <li key={r.restaurantId} className="min-w-0">
                    <button type="button" onClick={() => { setTab('free'); setRestaurantId(restaurantId === r.restaurantId ? '' : r.restaurantId); setPage(1); }}
                      className={`w-full rounded-2xl border bg-surface px-3.5 py-3 text-left active:opacity-80 ${restaurantId === r.restaurantId ? 'border-brand-400' : 'border-line'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 truncate font-semibold text-ink">{r.restaurant}</div>
                        <div className="flex-none text-right text-sm font-bold tabular-nums text-ink">{som(r.waived)} so‘m</div>
                      </div>
                      <div className="mt-0.5 text-[12px] text-muted">{r.orders} ta tekin yetkazish</div>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                        <span className="text-green-700">To‘landi: <b className="tabular-nums">{som(r.compensated)}</b></span>
                        {r.subsidy > 0 && <span className="text-blue-700">Kuryerga: <b className="tabular-nums">{som(r.subsidy)}</b></span>}
                        {r.inProgress > 0 && <span className="text-amber-700">Yo‘lda: <b className="tabular-nums">{som(r.inProgress)}</b></span>}
                        {r.awaitingSettlement > 0 && <span className="text-red-600">Kutilmoqda: <b className="tabular-nums">{som(r.awaitingSettlement)}</b></span>}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Mijozlar */}
          <Section title="Mijozlar" hint={cu.limit ? `Bitta mijoz ko‘pi bilan ${cu.limit} marta tekin oladi.` : 'Mijozga limit qo‘yilmagan.'}>
            <div className="grid grid-cols-3 gap-2 [&>*]:min-w-0">
              <Card k="Jami mijoz" v={`${cu.customers}`} />
              <Card k="1 marta" v={`${cu.once}`} />
              <Card k={cu.limit ? `${cu.limit}/${cu.limit} (tugagan)` : 'Ko‘p marta'} v={`${cu.limit ? cu.atLimit : cu.between}`} tone={cu.atLimit ? 'amber' : undefined} />
            </div>
          </Section>

          {/* Pullik qolganlar */}
          <Section title="Pullik qolgan yetkazishlar" hint="Shu restoranlardagi yetkazish buyurtmalari, tekin bo‘lmaganlari va sababi. Summa — mijoz to‘lagan yetkazish puli.">
            <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
              <Card k={`${som(rule.minAmount)} dan past`} v={`${paid.below_min.orders} ta`} sub={`${som(paid.below_min.fees)} so‘m`} tone="amber" />
              <Card k="Mijoz limiti tugagan" v={`${paid.limit_used.orders} ta`} sub={`${paid.limit_used.customers || 0} mijoz · ${som(paid.limit_used.fees)} so‘m`} />
              {paid.other.orders > 0 && <Card wide k="Boshqa shartlar (to‘lov turi, kanal, vaqt oynasi…)" v={`${paid.other.orders} ta`} sub={`${som(paid.other.fees)} so‘m`} />}
            </div>
          </Section>

          {/* Buyurtmalar ro'yxati */}
          <Section title="Buyurtmalar">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
              {[['free', `Tekin bo‘lganlar (${t.orders})`], ['paid', `Pullik qolganlar (${paid.total.orders})`]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => { setTab(k); setPage(1); }} className={`min-h-[40px] rounded-lg px-2 text-[13px] font-semibold ${tab === k ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{l}</button>
              ))}
            </div>
            <div className="-mx-3 mt-2.5 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
              {tab === 'free'
                ? STATE_FILTERS.map(([k, l]) => <Pill key={k || 'all'} on={state === k} onClick={() => resetPage(setState)(k)}>{l}</Pill>)
                : REASON_FILTERS.map(([k, l]) => <Pill key={k || 'all'} on={reason === k} onClick={() => resetPage(setReason)(k)}>{l}</Pill>)}
            </div>
            {restaurantId && (
              <button type="button" onClick={() => resetPage(setRestaurantId)('')} className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-brand-400/15 px-3 text-[12px] font-medium text-ink">
                <i className="ti ti-building-store" /> {restName || 'Restoran'} <i className="ti ti-x" />
              </button>
            )}

            {data.list.rows.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">Hozircha buyurtma yo‘q</div>
            ) : (
              <ul className="mt-3 grid grid-cols-1 gap-2">
                {data.list.rows.map((o) => tab === 'free' ? (
                  <li key={o.id} className="min-w-0 rounded-2xl border border-line bg-surface px-3.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink">{o.restaurant} <span className="font-normal text-muted">{o.number}</span></div>
                        <div className="flex min-w-0 gap-1.5 text-[12px] text-muted"><span className="min-w-0 truncate">{o.customer.name || 'Mijoz'}</span>{o.customer.phone ? <span className="flex-none tabular-nums">· {o.customer.phone}</span> : null}</div>
                      </div>
                      <div className="flex-none text-right">
                        <div className="text-sm font-bold tabular-nums text-green-700">{som(o.waived)}</div>
                        <div className="text-[11px] text-muted">tekin yetkazish</div>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${(STATE[o.state] || STATE.in_progress)[1]}`}>{(STATE[o.state] || STATE.in_progress)[0]}</span>
                      {o.useLimit > 0 && <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink">{o.useNo}-marta{o.useNo >= o.useLimit ? ' (oxirgisi)' : ''}</span>}
                    </div>
                    <div className="mt-1.5 text-[11px] leading-snug text-muted">Taom {som(o.amount)} · {when(o.createdAt)} · {o.courierParty === 'lokma' ? 'LokmaGo kuryeri' : 'Restoran kuryeri'}</div>
                  </li>
                ) : (
                  <li key={o.id} className="min-w-0 rounded-2xl border border-line bg-surface px-3.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink">{o.restaurant} <span className="font-normal text-muted">{o.number}</span></div>
                        <div className="flex min-w-0 gap-1.5 text-[12px] text-muted"><span className="min-w-0 truncate">{o.customer.name || 'Mijoz'}</span>{o.customer.phone ? <span className="flex-none tabular-nums">· {o.customer.phone}</span> : null}</div>
                      </div>
                      <div className="flex-none text-right">
                        <div className="text-sm font-bold tabular-nums text-ink">{som(o.fee)}</div>
                        <div className="text-[11px] text-muted">mijoz to‘ladi</div>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${(REASON[o.reason] || REASON.other)[1]}`}>{(REASON[o.reason] || REASON.other)[0]}</span>
                      {o.reason === 'below_min' && o.missing > 0 && <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] text-ink">yana {som(o.missing)} so‘m kerak edi</span>}
                    </div>
                    <div className="mt-1.5 text-[11px] leading-snug text-muted">Taom {som(o.amount)} · {when(o.createdAt)}</div>
                  </li>
                ))}
              </ul>
            )}

            {data.list.pages > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="min-h-[40px] rounded-xl border border-line px-4 text-sm disabled:opacity-30"><i className="ti ti-chevron-left" /> Oldingi</button>
                <span className="text-[12px] tabular-nums text-muted">{data.list.page} / {data.list.pages}</span>
                <button type="button" disabled={page >= data.list.pages || loading} onClick={() => setPage((p) => p + 1)} className="min-h-[40px] rounded-xl border border-line px-4 text-sm disabled:opacity-30">Keyingi <i className="ti ti-chevron-right" /></button>
              </div>
            )}
            {data.capped && <p className="mt-2 text-[11px] text-amber-700">Ma‘lumot juda ko‘p — eng yangi {som(20000)} ta buyurtma hisobga olindi. Aniqroq natija uchun davrni qisqartiring.</p>}
          </Section>
        </div>
      )}
    </div>
  );
}
