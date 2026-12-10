import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '@/api';
import { useAuth } from '@/store/auth';
import { confirm } from '@/components/ui/confirm';
import { Card, ErrorBox, PERIODS, Pills, Section, Skeleton, Switch, inputCls, periodRange, som } from './shared';
import { PromoBatchesTab } from './PromoBatchesTab';
import { PromoCodesList } from './PromoCodesList';
import { CashbackTab } from './CashbackTab';
import { WalletsTab } from './WalletsTab';
import { TransactionsList } from './TransactionsList';

/*
 * ═══ SOVG'ALAR VA BONUSLAR ═══ (TZ: Bonus & Rewards System)
 * Promokodlar va partiyalar, keshbek, mijoz bonus balanslari, tarix va umumiy statistika.
 * Chegirma va keshbekni LokmaGo moliyalashtiradi — restoran o'z taomining to'liq summasini oladi.
 * Hammasi standart O'CHIQ: mijozga faqat shu yerdan yoqilgandan keyin ko'rinadi. Pul/kod o'zgartirish — faqat admin.
 */
const TABS = [['stats', 'Statistika'], ['batches', 'Partiyalar'], ['codes', 'Promokodlar'], ['cashback', 'Keshbek'], ['wallets', 'Balanslar'], ['history', 'Tarix']];

export function BonusesPage() {
  const [sp, setSp] = useSearchParams();
  const tab = TABS.some(([k]) => k === sp.get('tab')) ? sp.get('tab') : 'stats';
  const setTab = (k) => setSp((p) => { const n = new URLSearchParams(p); n.set('tab', k); return n; }, { replace: true });
  const isAdmin = useAuth((s) => s.user?.role === 'admin');

  return (
    <div className="w-full min-w-0 max-w-3xl flex-1 overflow-x-hidden p-3 pb-24 sm:p-6">
      <h1 className="text-xl font-semibold text-ink">Sovg‘alar va Bonuslar</h1>
      <p className="mt-0.5 text-[13px] leading-snug text-muted">Promokodlar, keshbek va mijoz bonus balansi. Chegirmalarni <b>LokmaGo</b> to‘laydi — restoran taomining to‘liq summasini oladi.</p>

      <div role="tablist" className="-mx-3 mt-3 flex gap-1.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={`min-h-[40px] flex-none rounded-xl px-3.5 text-[13px] font-semibold ${tab === k ? 'bg-brand-400 text-brand-text' : 'bg-canvas text-muted'}`}>{l}</button>
        ))}
      </div>

      {tab === 'stats' && <StatsTab isAdmin={isAdmin} />}
      {tab === 'batches' && <PromoBatchesTab isAdmin={isAdmin} />}
      {tab === 'codes' && <div className="mt-3"><PromoCodesList isAdmin={isAdmin} withBatchFilter /></div>}
      {tab === 'cashback' && <CashbackTab isAdmin={isAdmin} />}
      {tab === 'wallets' && <WalletsTab isAdmin={isAdmin} />}
      {tab === 'history' && <div className="mt-3"><TransactionsList /></div>}
    </div>
  );
}

function StatsTab({ isAdmin }) {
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
