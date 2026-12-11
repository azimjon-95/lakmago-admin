import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';
import { Img } from '@/components/Img';
import { BotCampaignComposer } from './BotCampaignComposer';

/*
 * ═══ BOT MIJOZLARI — reklama tarixi va jonli holat ═══
 * Yuborish serverda fonda ketadi; bu yerda har 3 soniyada holat yangilanadi (faqat faol kampaniya bo'lsa).
 */

const STATUS = {
  sending: ['Yuborilmoqda', 'bg-blue-50 text-blue-700', 'ti-loader-2 animate-spin'],
  done: ['Yuborildi', 'bg-green-50 text-green-700', 'ti-circle-check'],
  cancelled: ['To‘xtatildi', 'bg-gray-100 text-gray-600', 'ti-player-stop'],
  failed: ['Xato', 'bg-red-50 text-red-700', 'ti-alert-triangle'],
  recalling: ['Qaytarib olinmoqda', 'bg-amber-50 text-amber-700', 'ti-loader-2 animate-spin'],
  recalled: ['Qaytarib olindi', 'bg-gray-100 text-gray-600', 'ti-arrow-back-up'],
};
const KIND_ICON = { text: 'ti-align-left', photo: 'ti-photo', video: 'ti-video', album: 'ti-photos' };
const KIND_LABEL = { text: 'Matn', photo: 'Rasm', video: 'Video', album: 'Albom' };
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
const fmtTime = (d) => (d ? new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const isActive = (c) => c.status === 'sending' || c.status === 'recalling';

export function BotCampaignsPanel() {
  const [audience, setAudience] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [composing, setComposing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const [a, list] = await Promise.all([adminApi.botCampaignAudience(), adminApi.botCampaigns()]);
      setAudience(a); setItems(list); setLoadErr('');
    } catch (e) {
      setLoadErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Faol kampaniya bo'lsa — jonli holat
  const anyActive = items.some(isActive);
  useEffect(() => {
    if (!anyActive) return undefined;
    const t = setInterval(() => { adminApi.botCampaigns().then(setItems).catch(() => {}); }, 3000);
    return () => clearInterval(t);
  }, [anyActive]);
  // Tugagach auditoriyani yangilaymiz (bloklaganlar soni o'zgaradi)
  useEffect(() => { if (!anyActive && items.length) adminApi.botCampaignAudience().then(setAudience).catch(() => {}); }, [anyActive, items.length]);

  const act = async (c, fn) => {
    setBusyId(c._id);
    try { await fn(); await load(); } catch (e) { alert(e.message); } finally { setBusyId(null); }
  };
  const cancel = async (c) => {
    if (await confirm({ title: 'Yuborish to‘xtatilsinmi?', content: `${fmt(c.stats?.sent)} ta mijozga allaqachon yetgan. Qolganlarga yuborilmaydi.`, okText: 'To‘xtatish', tone: 'warning' })) act(c, () => adminApi.cancelBotCampaign(c._id));
  };
  const recall = async (c) => {
    if (await confirm({ title: 'Reklama qaytarib olinsinmi?', content: `${fmt((c.stats?.sent || 0) - (c.stats?.recalled || 0))} ta mijozning chatidan bu xabar o‘chiriladi. Buni bekor qilib bo‘lmaydi.`, okText: 'Qaytarib olish', tone: 'danger' })) act(c, () => adminApi.recallBotCampaign(c._id));
  };
  const remove = async (c) => {
    if (await confirm({ title: 'Tarixdan o‘chirilsinmi?', content: 'Mijozlarga yuborilgan xabarlar o‘chmaydi — faqat bu yozuv va statistika.', okText: 'O‘chirish', tone: 'danger' })) act(c, () => adminApi.deleteBotCampaign(c._id));
  };

  const busy = items.find(isActive);

  return (
    <div data-testid="bot-campaigns">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-stretch mb-4">
        <div className="bg-surface border border-line rounded-xl p-4 flex items-center gap-4 flex-wrap">
          <div className="w-11 h-11 rounded-xl bg-brand-100 flex items-center justify-center flex-none"><i className="ti ti-robot text-xl text-brand-text" /></div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-ink">Asosiy bot obunachilari</div>
            <p className="text-xs text-muted mt-0.5 leading-relaxed">Botda /start bosgan mijozlarning shaxsiy chatiga reklama. Botni bloklaganlarga yuborilmaydi; ular /start bossa — yana oladi.</p>
          </div>
          <div className="flex gap-5">
            <div><div className="text-xl font-semibold text-ink tabular-nums" data-testid="aud-reachable">{audience ? fmt(audience.reachable) : '—'}</div><div className="text-[11px] text-muted">yetadi</div></div>
            <div><div className="text-xl font-semibold text-muted tabular-nums">{audience ? fmt(audience.unreachable) : '—'}</div><div className="text-[11px] text-muted">bloklagan</div></div>
          </div>
        </div>
        <button onClick={() => setComposing(true)} disabled={!audience || Boolean(busy) || audience.botReady === false} data-testid="bc-new"
          title={busy ? 'Avvalgi reklama tugashini kuting' : ''}
          className="bg-brand-400 text-brand-text font-medium px-5 py-3 rounded-xl hover:bg-brand-600 hover:text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5">
          <i className="ti ti-speakerphone" /> Yangi reklama
        </button>
      </div>
      {audience?.botReady === false && <div className="mb-4 text-sm bg-amber-50 text-amber-800 rounded-xl px-4 py-3">Bot sozlanmagan (serverda TELEGRAM_BOT_TOKEN yo‘q).</div>}
      {loadErr && <div className="mb-4 text-sm bg-red-50 text-red-700 rounded-xl px-4 py-3">{loadErr}</div>}

      {loading ? (
        <div className="text-muted text-sm py-10 text-center">Yuklanmoqda...</div>
      ) : items.length === 0 ? (
        <div className="text-center text-muted text-sm py-12 border border-dashed border-line rounded-xl">
          Hali reklama yuborilmagan. «Yangi reklama» — matn, rasm, video yoki albomni tugmalar bilan yuboring.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {items.map((c) => <CampaignCard key={c._id} c={c} busy={busyId === c._id} onCancel={() => cancel(c)} onRecall={() => recall(c)} onRemove={() => remove(c)} />)}
        </div>
      )}

      {composing && <BotCampaignComposer audience={audience} onClose={() => setComposing(false)} onCreated={(created) => { setItems((l) => [created, ...l]); load(); }} />}
    </div>
  );
}

function Stat({ label, value, tone = 'text-ink' }) {
  return <div className="min-w-0"><div className={`text-base font-semibold tabular-nums ${tone}`}>{fmt(value)}</div><div className="text-[11px] text-muted">{label}</div></div>;
}

function CampaignCard({ c, busy, onCancel, onRecall, onRemove }) {
  const s = c.stats || {};
  const [label, cls, icon] = STATUS[c.status] || STATUS.done;
  const total = Math.max(s.total || 0, s.processed || 0, 1);
  const pct = c.status === 'recalling'
    ? Math.round(((s.recalled || 0) / Math.max(s.sent || 1, 1)) * 100)
    : Math.min(100, Math.round(((s.processed || 0) / total) * 100));
  const thumb = c.media?.find((m) => m.type === 'photo' && m.url)?.url;
  const plain = String(c.text || '').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

  return (
    <article className="bg-surface border border-line rounded-xl p-4 min-w-0" data-testid="campaign-card">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-14 h-14 rounded-lg overflow-hidden bg-canvas flex items-center justify-center flex-none border border-line">
          {thumb ? <Img src={thumb} w={160} className="w-full h-full object-cover" /> : <i className={`ti ${KIND_ICON[c.kind]} text-2xl text-muted`} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-sm font-semibold text-ink truncate max-w-full">{c.title || 'Reklama'}</div>
            <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 inline-flex items-center gap-1 ${cls}`}><i className={`ti ${icon}`} /> {label}</span>
          </div>
          <div className="text-[11px] text-muted mt-0.5">
            {KIND_LABEL[c.kind]}{c.kind === 'album' ? ` (${c.media?.length} rasm)` : ''}{c.buttons?.length ? ` · ${c.buttons.length} tugma` : ''} · {fmtTime(c.createdAt)}{c.createdByName ? ` · ${c.createdByName}` : ''}
          </div>
          {plain && <p className="text-[12px] text-ink/80 mt-1 line-clamp-2 break-words">{plain}</p>}
        </div>
      </div>

      {(isActive(c) || s.processed > 0) && (
        <div className="mt-3">
          <div className="h-2 rounded-full bg-canvas overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full transition-[width] duration-500 ${c.status === 'recalling' ? 'bg-amber-400' : c.status === 'failed' ? 'bg-red-400' : 'bg-brand-400'}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="grid grid-cols-4 gap-2 mt-2.5">
            <Stat label="yetdi" value={s.sent} tone="text-green-700" />
            <Stat label="bloklagan" value={s.unreachable} tone="text-muted" />
            <Stat label="xato" value={s.failed} tone={s.failed ? 'text-red-600' : 'text-muted'} />
            {c.status === 'recalling' || c.status === 'recalled'
              ? <Stat label="o‘chirildi" value={s.recalled} tone="text-amber-700" />
              : <Stat label={c.status === 'sending' ? `/ ${fmt(s.total)}` : 'ko‘rildi'} value={s.processed} />}
          </div>
        </div>
      )}

      {c.error && <div className="mt-3 text-[12px] text-red-700 bg-red-50 rounded-lg px-3 py-2">{c.error}</div>}
      {c.failures?.length > 0 && !c.error && (
        <details className="mt-2 text-[12px] text-muted">
          <summary className="cursor-pointer">Xatolar sababi</summary>
          <ul className="mt-1 space-y-0.5">{c.failures.map((f) => <li key={f.error}>• {f.error} — {fmt(f.count)}</li>)}</ul>
        </details>
      )}

      <div className="flex gap-2 mt-3 flex-wrap justify-end">
        {c.status === 'sending' && (
          <button onClick={onCancel} disabled={busy} className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 text-sm hover:bg-amber-50 disabled:opacity-50"><i className="ti ti-player-stop" /> To‘xtatish</button>
        )}
        {c.canRecall && (
          <button onClick={onRecall} disabled={busy} className="px-3 py-1.5 rounded-lg border border-line text-ink text-sm hover:bg-canvas disabled:opacity-50" title="Telegram 48 soat ichida ruxsat beradi"><i className="ti ti-arrow-back-up" /> Qaytarib olish</button>
        )}
        {!isActive(c) && (
          <button onClick={onRemove} disabled={busy} className="px-3 py-1.5 rounded-lg text-muted text-sm hover:bg-canvas hover:text-red-600 disabled:opacity-50"><i className="ti ti-trash" /> Tarixdan o‘chirish</button>
        )}
      </div>
    </article>
  );
}
