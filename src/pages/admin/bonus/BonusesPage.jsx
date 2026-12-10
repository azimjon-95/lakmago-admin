import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '@/api';
import { useAuth } from '@/store/auth';
import { confirm } from '@/components/ui/confirm';
import { Card, ErrorBox, PERIODS, Pill, Pills, Section, Skeleton, Switch, inputCls, periodRange, som } from './shared';
import { PromoBatchesTab } from './PromoBatchesTab';
import { PromoCodesList } from './PromoCodesList';
import { CashbackTab } from './CashbackTab';
import { WalletsTab } from './WalletsTab';
import { TransactionsList } from './TransactionsList';

const GiftBonusPage = lazy(() => import('@/pages/admin/gift/GiftBonusPage').then((m) => ({ default: m.GiftBonusPage })));

/*
 * ═══ SOVG'A-BONUSLAR (yagona bo'lim) ═══
 * Bitta joyda: sovg'a/tekin yetkazish aksiyalari, promokodlar, keshbek, mijoz bonus balansi.
 * Chegirma va keshbekni LokmaGo moliyalashtiradi — restoran o'z taomining to'liq summasini oladi.
 * Promokod/keshbek/balans standart O'CHIQ: mijozga faqat "Umumiy" tabidan yoqilgandan keyin ko'rinadi. Pul/kod o'zgartirish — faqat admin.
 */
const SECTIONS = [
  { key: 'overview', icon: 'ti-layout-dashboard', label: 'Umumiy', hint: 'Yoqish/o‘chirish tugmalari va xarajat statistikasi.' },
  { key: 'gift', icon: 'ti-gift', label: 'Sovg‘a', hint: 'Buyurtma summasi shartdan oshsa — bepul sovg‘a yoki tekin yetkazish.' },
  { key: 'promo', icon: 'ti-ticket', label: 'Promokod', hint: 'Bir martalik kodlar: partiya yarating, kodlarni tarqating, ishlatilishini kuzating.', subs: [['batches', 'Partiyalar'], ['codes', 'Barcha kodlar']] },
  { key: 'cashback', icon: 'ti-coin', label: 'Keshbek', hint: 'Buyurtma yetkazilgach mijoz balansiga qaytariladigan pul.' },
  { key: 'wallet', icon: 'ti-wallet', label: 'Balans', hint: 'Mijozlarning bonus balansi va har bir o‘zgarish tarixi.', subs: [['wallets', 'Balanslar'], ['history', 'Tarix']] },
];
// Eski havolalar (?tab=batches va h.k.) ishlashda davom etadi
const LEGACY = { stats: ['overview'], batches: ['promo', 'batches'], codes: ['promo', 'codes'], wallets: ['wallet', 'wallets'], history: ['wallet', 'history'] };

export function BonusesPage() {
  const [sp, setSp] = useSearchParams();
  const raw = sp.get('tab');
  const [legacyTab, legacySub] = LEGACY[raw] || [];
  const sec = SECTIONS.find((x) => x.key === (legacyTab || raw)) || SECTIONS[0];
  const sub = sec.subs ? (sec.subs.some(([k]) => k === (sp.get('sub') || legacySub)) ? (sp.get('sub') || legacySub) : sec.subs[0][0]) : null;
  const go = (tab, s) => setSp(() => { const n = new URLSearchParams(); n.set('tab', tab); if (s) n.set('sub', s); return n; }, { replace: true });
  const isAdmin = useAuth((s) => s.user?.role === 'admin');

  return (
    <div className="w-full min-w-0 max-w-4xl flex-1 overflow-x-hidden p-3 pb-24 sm:p-6">
      <h1 className="text-xl font-semibold text-ink">Sovg‘a-bonuslar</h1>
      <p className="mt-0.5 text-[13px] leading-snug text-muted">Sovg‘a, promokod, keshbek va bonus balansi — hammasi shu yerda. Chegirmalarni <b>LokmaGo</b> to‘laydi, restoran taomining to‘liq summasini oladi.</p>

      <div role="tablist" className="-mx-3 mt-3 grid grid-cols-5 gap-1 px-3 sm:mx-0 sm:px-0">
        {SECTIONS.map((x) => (
          <button key={x.key} role="tab" aria-selected={sec.key === x.key} type="button" onClick={() => go(x.key, x.subs?.[0][0])}
            className={`flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[11px] font-semibold leading-tight sm:flex-row sm:gap-1.5 sm:text-[13px] ${sec.key === x.key ? 'bg-brand-400 text-brand-text' : 'bg-canvas text-muted active:opacity-70'}`}>
            <i className={`ti ${x.icon} text-xl sm:text-base`} />
            <span className="max-w-full truncate">{x.label}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-muted">{sec.hint}</p>

      {sec.subs && (
        <div role="tablist" className="mt-2 flex gap-2">
          {sec.subs.map(([k, l]) => <Pill key={k} on={sub === k} onClick={() => go(sec.key, k)}>{l}</Pill>)}
        </div>
      )}

      {sec.key === 'overview' && <StatsTab isAdmin={isAdmin} goTo={go} />}
      {sec.key === 'gift' && <Suspense fallback={<Skeleton n={2} />}><GiftBonusPage embedded /></Suspense>}
      {sec.key === 'promo' && sub === 'batches' && <PromoBatchesTab isAdmin={isAdmin} />}
      {sec.key === 'promo' && sub === 'codes' && <div className="mt-3"><PromoCodesList isAdmin={isAdmin} withBatchFilter /></div>}
      {sec.key === 'cashback' && <CashbackTab isAdmin={isAdmin} />}
      {sec.key === 'wallet' && sub === 'wallets' && <WalletsTab isAdmin={isAdmin} />}
      {sec.key === 'wallet' && sub === 'history' && <div className="mt-3"><TransactionsList /></div>}
    </div>
  );
}

function StatsTab({ isAdmin, goTo }) {
  const [period, setPeriod] = useState('all');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    if (period === 'custom' && (!custom.from || !custom.to)) return;
    setLoading(true); setErr(null);
    try { setData(await adminApi.bonusOverview(periodRange(period, custom))); } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, [period, custom]);
  useEffect(() => { load(); }, [load]);

  const toggle = async (key, label) => {
    const next = !data.settings[key];
    if (next && !await confirm({ title: `${label} yoqilsinmi?`, content: 'Mijozlar ilovada darhol ko‘radi. Chegirma va bonuslar LokmaGo hisobidan to‘lanadi.', okText: 'Yoqish' })) return;
    setBusy(key);
    try {
      const s = await adminApi.updateBonusSettings({ [key]: next });
      setData((d) => ({ ...d, settings: s }));
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };

  const p = data?.promo;
  const c = data?.cashback;
  const f = data?.finance;
  return (
    <div className={loading && data ? 'opacity-60 transition-opacity' : ''}>
      {data && (
        <div className="mt-3 grid gap-2 rounded-2xl border border-line bg-surface p-3.5">
          {[['promoEnabled', 'Promokodlar', 'Checkout’da promokod maydoni'], ['walletEnabled', 'Bonus balansidan to‘lash', 'Mijoz balansini buyurtmada ishlatadi']].map(([k, l, h]) => (
            <div key={k} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">{l}</div>
                <div className="text-[12px] text-muted">{data.settings[k] ? 'Yoqilgan — mijozlar ko‘radi' : h}</div>
              </div>
              <Switch on={data.settings[k]} disabled={!isAdmin || busy === k} label={l} onChange={() => toggle(k, l)} />
            </div>
          ))}
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink">Keshbek</div>
              <div className="text-[12px] text-muted">{data.settings.cashback?.enabled ? `Yoqilgan — ${data.settings.cashback.type === 'percent' ? `${data.settings.cashback.value}%` : `${som(data.settings.cashback.value)} so‘m`}` : '“Keshbek” bo‘limidan sozlanadi'}</div>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${data.settings.cashback?.enabled ? 'bg-green-50 text-green-700' : 'bg-canvas text-muted'}`}>{data.settings.cashback?.enabled ? 'Yoqilgan' : 'O‘chiq'}</span>
          </div>
          {!isAdmin && <p className="text-[11px] text-muted">Yoqish/o‘chirish faqat bosh admin uchun.</p>}
        </div>
      )}
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[['ti-ticket', 'Promokod yaratish', 'promo', 'batches'], ['ti-coin', 'Keshbek sozlash', 'cashback'], ['ti-gift', 'Yangi sovg‘a', 'gift']].map(([ic, l, t, sb]) => (
          <button key={t} type="button" onClick={() => goTo(t, sb)} className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-surface px-1 text-center text-[12px] font-semibold leading-tight text-ink active:opacity-70">
            <i className={`ti ${ic} text-xl text-brand-500`} />{l}
          </button>
        ))}
      </div>

      <div className="mt-3"><Pills items={PERIODS} value={period} onChange={setPeriod} /></div>
      {period === 'custom' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input type="date" aria-label="Boshlanish" className={inputCls} value={custom.from} onChange={(e) => setCustom((x) => ({ ...x, from: e.target.value }))} />
          <input type="date" aria-label="Tugash" className={inputCls} value={custom.to} onChange={(e) => setCustom((x) => ({ ...x, to: e.target.value }))} />
        </div>
      )}
      <ErrorBox err={err} onRetry={load} />
      {!data && !err && <Skeleton n={4} />}

      {data && (
        <>
          <Section title="Promokodlar" hint="Kodlar soni — davrdan qat’i nazar; berilgan chegirma — tanlangan davrda">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*]:min-w-0">
              <Card k="Jami yaratilgan" v={som(p.total)} />
              <Card k="Ishlatilgan" v={som(p.used)} tone="blue" />
              <Card k="Ishlatilmagan" v={som(p.unused)} tone="green" />
              <Card k="Muddati tugagan" v={som(p.expired)} tone={p.expired ? 'amber' : undefined} />
              <Card k="Bekor qilingan" v={som(p.cancelled)} />
              <Card k="Berilgan chegirma" v={`${som(p.discountGiven)} so‘m`} sub={`${som(p.orders)} ta buyurtma`} />
            </div>
          </Section>

          <Section title="Keshbek va bonus balansi">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*]:min-w-0">
              <Card k="Berilgan keshbek" v={`${som(c.given)} so‘m`} tone="green" />
              <Card k="Mijozlar balansida" v={`${som(c.walletTotal)} so‘m`} sub={`${som(c.walletUsers)} ta mijoz · hozir`} />
              <Card k="Buyurtmada ishlatilgan" v={`${som(c.spent)} so‘m`} sub="Qaytarilganlari ayirilgan" />
              <Card k="Qaytarib olingan keshbek" v={`${som(c.reverted)} so‘m`} sub="Bekor qilingan buyurtmalar" />
              <Card k="Muddati tugagan" v={`${som(c.expired)} so‘m`} />
              <Card k="Admin: + / −" v={`${som(c.adminCredit)} / ${som(c.adminDebit)}`} />
            </div>
          </Section>

          <Section title="Moliya — LokmaGo xarajati" hint="Yetkazilgan buyurtmalar bo‘yicha LokmaGo restoranlarga qoplagan summa">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*]:min-w-0">
              <Card k="Promokodlar kompensatsiyasi" v={`${som(f.promoCompensation)} so‘m`} />
              <Card k="Bonus balansi kompensatsiyasi" v={`${som(f.bonusCompensation)} so‘m`} />
              <Card k="Jami bonus xarajati" v={`${som(f.total)} so‘m`} tone="red" sub={`${som(f.orders)} ta buyurtma`} />
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
