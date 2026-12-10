import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi } from '@/api';
import { ImageUpload } from '@/components/ImageUpload';
import { confirm } from '@/components/ui/confirm';
import { DistrictScopePicker } from '@/components/DistrictScopePicker';
import { districtLabel } from '@/components/delivery/districts';

/*
 * ═══ LOKMAGO SOVG'A-BONUSI — ADMIN BOSHQARUVI ═══
 * Buyurtma summasi shartdan oshsa, mijozga taomga QO'SHIB sovg'a beriladi (masalan 100 000 so'mdan 1 l Coca-Cola).
 * Sovg'ani RESTORAN bepul beradi; uning puli buyurtma yetkazilgach LokmaGo hisobidan restoranga QOPLANADI.
 * Bu sahifada: qoida yaratish/tahrirlash, yoqish/o'chirish, kimlarga va qachon, limit va byudjet, statistika.
 */
const MAX_ACTIVE = 5;
const KINDS = [['restaurant', 'Restoran'], ['choyxona', 'Choyxona'], ['cafe', 'Kafe'], ['fastfood', 'Fast food'], ['club', 'Klub'], ['shop', 'Do‘kon']];
const FOOD = ['restaurant', 'choyxona', 'cafe', 'fastfood', 'club'];
const PAYS = [['cash', 'Naqd'], ['click', 'Click'], ['payme', 'Payme'], ['paynet', 'Paynet'], ['uzum', 'Uzum']];
// Buyurtma qayerdan berilganda (server services/clientChannel.js). 'app' = iOS + Android ilova
const CHANNELS = [['app', 'Ilova (iOS + Android)'], ['ios', 'Faqat iPhone'], ['android', 'Faqat Android'], ['telegram', 'Telegram'], ['web', 'Sayt']];
const CHANNEL_SHORT = { app: 'Ilovada', ios: 'iPhone', android: 'Android', telegram: 'Telegram', web: 'Sayt' };
const DAYS = [[1, 'Du'], [2, 'Se'], [3, 'Ch'], [4, 'Pa'], [5, 'Ju'], [6, 'Sh'], [0, 'Ya']];
const AMOUNT_CHIPS = [50_000, 100_000, 150_000, 200_000, 300_000];
const STEPS = [['gift', 'Sovg‘a'], ['cond', 'Shart'], ['when', 'Cheklov']];
const STEPS_FD = [['gift', 'Aksiya'], ['cond', 'Shart'], ['when', 'Muddat']];
// Aksiya davomiyligi: boshlanishdan (yoki hozirdan) shuncha kun
const DURATIONS = [[3, '3 kun'], [7, '1 hafta'], [14, '2 hafta'], [30, '1 oy']];
const isFD = (r) => r?.reward === 'free_delivery';
/** Hudud jumlasi: tanlanmagan — bo'sh; tanlangan — " (faqat Pop tumani, Chust tumani hududida)" */
/** Kimlarga: restoranlar + hudud (bitta tushunarli ibora) */
function whoText(r) {
  const ds = (r?.districtIds || []).map(districtLabel).join(', ');
  if (r.scope === 'include') return `${r.restaurantIds.length} ta tanlangan restoranda${districtsText(r)}`;
  if (r.scope === 'exclude') return ds ? `${ds} hududidagi ${r.restaurantIds.length} ta restorandan tashqari barcha restoranlarda` : `${r.restaurantIds.length} ta restorandan tashqari barcha joyda`;
  return ds ? `${ds} hududidagi barcha restoranlarda` : 'barcha restoranlarda';
}
export const districtsText = (r) => ((r?.districtIds || []).length ? ` (faqat ${r.districtIds.map(districtLabel).join(', ')} hududida)` : '');
const FIELD = 'inp !w-full min-w-0 max-w-full !text-base sm:!text-sm';

const EMPTY = {
  reward: 'gift', name: '', itemName: '', imageUrl: '', quantity: 1, reimburse: 0, minAmount: 100_000, maxAmount: 0, basis: 'menu',
  active: false, scope: 'all', restaurantIds: [], kinds: [...FOOD], fulfillments: ['delivery', 'pickup'], paymentMethods: [], channels: [], districtIds: [],
  startsAt: '', endsAt: '', weekdays: [], hourFrom: '', hourTo: '',
  perCustomerPerDay: 0, perCustomerTotal: 0, perDeviceTotal: 0, dailyLimit: 0, totalLimit: 0, budget: 0,
};
/*
 * TEKIN YETKAZISH aksiyasi: summa shartdan oshsa mijozdan yetkazish puli olinmaydi; LokmaGo to'laydi.
 * Bitta mijozga standart 2 marta — mijozga AYTILMAYDI (limit tugagach aksiya unga shunchaki ko'rinmaydi).
 */
const EMPTY_FD = { ...EMPTY, reward: 'free_delivery', itemName: 'Tekin yetkazib berish', fulfillments: ['delivery'], perCustomerTotal: 2 };

const som = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\u00a0/g, ' ');
const digits = (s) => String(s ?? '').replace(/\D/g, '');
const spaced = (s) => digits(s).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const toLocal = (d) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
const num = (v) => Number(digits(v)) || 0;

/** Qoida — bitta tushunarli jumlada (admin nima yozganini aniq ko'rsin) */
export function describe(r) {
  if (isFD(r)) return describeFD(r);
  const amount = r.basis === 'paid' ? 'chegirmalardan keyin taomlar summasi' : 'taomlar narxi';
  const range = r.maxAmount > 0 ? `${som(r.minAmount)} dan ${som(r.maxAmount)} so‘mgacha` : `${som(r.minAmount)} so‘mdan oshgan`;
  const who = whoText(r);
  const pay = r.reimburse > 0
    ? `LokmaGo restoranga har bir dona uchun ${som(r.reimburse)} so‘m to‘laydi.`
    : 'Restoranga qoplash belgilanmagan (0 so‘m) — restoran o‘z hisobidan beradi.';
  const ch = (r.channels || []).map((k) => CHANNEL_SHORT[k] || k);
  const where = ch.length ? ` (faqat: ${ch.join(', ')} orqali berilgan buyurtma)` : '';
  const dev = r.perDeviceTotal > 0 ? ` Bitta qurilmaga ko‘pi bilan ${r.perDeviceTotal} marta.` : '';
  const text = `${who} ${amount} ${range} buyurtmaga${where} ${r.quantity} × ${r.itemName || 'sovg‘a'} bepul qo‘shiladi. ${pay}${dev}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function describeFD(r) {
  const amount = r.basis === 'paid' ? 'chegirmalardan keyin taomlar summasi' : 'taomlar narxi';
  const range = r.maxAmount > 0 ? `${som(r.minAmount)} dan ${som(r.maxAmount)} so‘mgacha` : `${som(r.minAmount)} so‘mdan oshgan`;
  const who = whoText(r);
  const ch = (r.channels || []).map((k) => CHANNEL_SHORT[k] || k);
  const where = ch.length ? ` (faqat: ${ch.join(', ')} orqali)` : '';
  const limit = r.perCustomerTotal > 0 ? ` Bitta mijozga ko‘pi bilan ${r.perCustomerTotal} marta (mijozga aytilmaydi).` : ' Mijozga cheklovsiz.';
  const text = `${who} ${amount} ${range} buyurtmaga${where} yetkazib berish TEKIN — mijozdan yetkazish puli olinmaydi, uni LokmaGo to‘laydi.${limit}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Tugashiga 5 kun" / "3 kundan keyin boshlanadi" — aksiya davomiyligi kartada ko'rinsin */
export function timeLeft(r, now = new Date()) {
  const day = 86_400_000;
  if (r.startsAt && new Date(r.startsAt) > now) return `${Math.max(1, Math.ceil((new Date(r.startsAt) - now) / day))} kundan keyin boshlanadi`;
  if (!r.endsAt) return null;
  const left = new Date(r.endsAt) - now;
  if (left <= 0) return null;
  if (left < day) return `Tugashiga ${Math.max(1, Math.ceil(left / 3_600_000))} soat`;
  return `Tugashiga ${Math.ceil(left / day)} kun`;
}

function statusOf(r) {
  if (!r.active) return ['O‘chirilgan', 'bg-gray-100 text-gray-600'];
  if (r.live) return ['Mijozlarga ko‘rinmoqda', 'bg-green-50 text-green-700'];
  if (r.startsAt && new Date(r.startsAt) > new Date()) return ['Boshlanishi kutilmoqda', 'bg-amber-50 text-amber-700'];
  if (r.endsAt && new Date(r.endsAt) <= new Date()) return ['Muddati tugagan', 'bg-red-50 text-red-600'];
  return ['Hozir vaqti emas', 'bg-amber-50 text-amber-700']; // hafta kuni / soat oynasidan tashqari
}

export function GiftBonusPage({ embedded = false } = {}) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setErr(null);
    try { setItems(await adminApi.getGiftBonuses()); } catch (e) { setErr(e.message); setItems((p) => p ?? []); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const activeCount = (items || []).filter((p) => p.active).length;

  const act = async (id, fn) => { setBusyId(id); setErr(null); try { await fn(); await load(); } catch (e) { setErr(e.message); } finally { setBusyId(null); } };
  const toggle = (r) => act(r.id, () => adminApi.updateGiftBonus(r.id, { active: !r.active }));
  const duplicate = (r) => act(r.id, () => adminApi.createGiftBonus({ ...pick(r), name: `${r.name} (nusxa)`, active: false }));
  const remove = async (r) => {
    if (!await confirm({ title: 'Bonus o‘chirilsinmi?', content: 'Hali hech bir buyurtmada ishlatilmagan bo‘lsa o‘chiriladi. Ishlatilgan bo‘lsa — uni shunchaki o‘chirib qo‘ying.', okText: 'O‘chirish', tone: 'danger' })) return;
    act(r.id, () => adminApi.deleteGiftBonus(r.id));
  };

  return (
    <div className={embedded ? 'mt-3 min-w-0' : 'min-w-0 flex-1 p-3 sm:p-6'}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {!embedded && <h1 className="text-xl font-semibold text-ink">Sovg‘a-bonuslar</h1>}
          {!embedded && <p className="mt-0.5 max-w-xl text-sm text-muted">Buyurtma summasi shartdan oshsa: taomga <b>qo‘shib bepul sovg‘a</b> (masalan 1 l Coca-Cola) yoki <b>tekin yetkazib berish</b>. Ikkalasining puli ham <b>LokmaGo hisobidan</b> — restoran zarar ko‘rmaydi.</p>}
        </div>
        <div className="flex flex-none flex-wrap gap-2">
          <button onClick={() => setEdit({ ...EMPTY_FD })} className="rounded-xl border border-brand-400 bg-brand-400/10 px-4 py-2.5 text-sm font-semibold text-ink active:opacity-80"><i className="ti ti-truck-delivery" /> Tekin yetkazish</button>
          <button onClick={() => setEdit({ ...EMPTY })} className="rounded-xl bg-brand-400 px-4 py-2.5 text-sm font-semibold text-brand-text active:opacity-80"><i className="ti ti-plus" /> Yangi sovg‘a</button>
        </div>
      </div>

      {err && <div role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{err}</div>}
      {activeCount >= MAX_ACTIVE && <div className="mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">Bir vaqtda ko‘pi bilan {MAX_ACTIVE} ta bonus yoqilishi mumkin.</div>}

      {items === null ? (
        <div className="grid gap-3">{[0, 1].map((i) => <div key={i} className="h-44 animate-pulse rounded-2xl bg-canvas" />)}</div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <div className="text-4xl">🎁</div>
          <p className="mt-2 text-sm text-muted">Hali bonus yo‘q. Birinchisini yarating — masalan “100 000 so‘mdan 1 l Coca-Cola” yoki “100 000 so‘mdan tekin yetkazish”.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={() => setEdit({ ...EMPTY_FD })} className="rounded-xl border border-brand-400 px-4 py-2.5 text-sm font-semibold text-ink">Tekin yetkazish</button>
            <button onClick={() => setEdit({ ...EMPTY })} className="rounded-xl bg-brand-400 px-4 py-2.5 text-sm font-semibold text-brand-text">Yangi sovg‘a</button>
          </div>
        </div>
      ) : (
        <ul className="grid gap-3">
          {items.map((r) => <RuleCard key={r.id} r={r} busy={busyId === r.id} canOn={r.active || activeCount < MAX_ACTIVE} onToggle={() => toggle(r)} onEdit={() => setEdit(toForm(r))} onCopy={() => duplicate(r)} onDelete={() => remove(r)} onReport={() => navigate(`/gift-bonuses/${r.id}/report`)} />)}
        </ul>
      )}
      {edit && <Editor initial={edit} activeCount={activeCount} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

const pick = (r) => ({
  reward: isFD(r) ? 'free_delivery' : 'gift', name: r.name, itemName: r.itemName, imageUrl: r.imageUrl || '', quantity: r.quantity, reimburse: r.reimburse, minAmount: r.minAmount, maxAmount: r.maxAmount, basis: r.basis,
  scope: r.scope, restaurantIds: r.restaurantIds || [], kinds: r.kinds, fulfillments: r.fulfillments, paymentMethods: r.paymentMethods || [], channels: r.channels || [], districtIds: r.districtIds || [],
  startsAt: r.startsAt || null, endsAt: r.endsAt || null, weekdays: r.weekdays || [], hourFrom: r.hourFrom ?? null, hourTo: r.hourTo ?? null,
  perCustomerPerDay: r.perCustomerPerDay, perCustomerTotal: r.perCustomerTotal, perDeviceTotal: r.perDeviceTotal || 0, dailyLimit: r.dailyLimit, totalLimit: r.totalLimit, budget: r.budget,
});
/** Tur almashtirilganda saqlanadigan umumiy maydonlar (nom, shart, kimlarga, qachon, cheklovlar) */
const pickCommon = (s) => ({
  name: s.name, minAmount: s.minAmount, maxAmount: s.maxAmount, basis: s.basis, active: s.active, scope: s.scope, restaurantIds: s.restaurantIds,
  kinds: s.kinds, paymentMethods: s.paymentMethods, channels: s.channels, districtIds: s.districtIds || [], startsAt: s.startsAt, endsAt: s.endsAt, weekdays: s.weekdays,
  hourFrom: s.hourFrom, hourTo: s.hourTo, perCustomerPerDay: s.perCustomerPerDay, perDeviceTotal: s.perDeviceTotal, dailyLimit: s.dailyLimit, totalLimit: s.totalLimit, budget: s.budget,
});
/** datetime-local qiymati (mahalliy vaqt, 'YYYY-MM-DDTHH:mm') */
const localNow = () => toLocal(new Date());
const addDays = (local, d) => toLocal(new Date(new Date(local).getTime() + d * 86_400_000));
/** Boshlanishdan (bo'sh bo'lsa hozirdan) d kun */
export const withDuration = (s, d) => { const start = s.startsAt || localNow(); return { ...s, startsAt: start, endsAt: addDays(start, d) }; };
export const durationOf = (s) => {
  if (!s.startsAt || !s.endsAt) return null;
  const d = (new Date(s.endsAt) - new Date(s.startsAt)) / 86_400_000;
  return Number.isInteger(Math.round(d * 1000) / 1000) ? Math.round(d) : null;
};
const toForm = (r) => ({ ...EMPTY, ...(isFD(r) ? EMPTY_FD : {}), ...r, startsAt: toLocal(r.startsAt), endsAt: toLocal(r.endsAt), hourFrom: r.hourFrom ?? '', hourTo: r.hourTo ?? '' });

function RuleCard({ r, busy, canOn, onToggle, onEdit, onCopy, onDelete, onReport }) {
  const [label, cls] = statusOf(r);
  const fd = isFD(r);
  const left = r.active ? timeLeft(r) : null;
  const s = r.stats;
  const spent = s.compensated + s.pending;
  const pct = r.budget > 0 ? Math.min(100, Math.round((spent / r.budget) * 100)) : 0;
  return (
    <li className={`min-w-0 rounded-2xl border border-line bg-surface p-3.5 sm:p-4 ${r.active ? '' : 'opacity-85'}`}>
      <div className="flex items-start gap-3">
        <button onClick={onEdit} className={`flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-2xl text-3xl ${fd ? 'bg-green-50' : 'bg-amber-50'}`} aria-label="Tahrirlash">
          {fd ? '🚚' : r.imageUrl ? <img src={r.imageUrl} alt="" className="h-full w-full object-contain" /> : '🎁'}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-semibold text-ink">{r.name}</div>
              <div className="truncate text-sm text-muted">{fd ? `Tekin yetkazish · ${som(r.minAmount)} so‘mdan` : `${r.quantity} × ${r.itemName}`}</div>
            </div>
            <Switch on={r.active} disabled={busy || !canOn} onChange={onToggle} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>
            {left && <span className="inline-flex rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink"><i className="ti ti-clock mr-1" />{left}</span>}
            {fd && r.perCustomerTotal > 0 && <span className="inline-flex rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink">Mijozga {r.perCustomerTotal} marta</span>}
            {(r.districtIds || []).length > 0 && <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700" data-testid="gift-card-districts"><i className="ti ti-map-pin mr-1" />{r.districtIds.map(districtLabel).join(', ')}</span>}
          </div>
        </div>
      </div>

      <p className="mt-3 rounded-xl bg-canvas px-3 py-2.5 text-[13px] leading-snug text-ink">{describe(r)}</p>

      {fd ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat k="Tekin yetkazishlar" v={`${s.given} ta`} />
          <Stat k="Turli mijozlar" v={`${s.customers || 0} ta`} />
          <Stat k="LokmaGo to‘ladi (yetkazilgan)" v={`${som(s.compensated)} so‘m`} tone="green" />
          <Stat k="Yo‘lda (yetkazilsa to‘lanadi)" v={`${som(s.pending)} so‘m`} tone="amber" />
        </dl>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat k="Berildi" v={`${s.given} ta`} />
          <Stat k="Yetkazildi" v={`${s.delivered} ta`} />
          <Stat k="Restoranlarga to‘langan" v={`${som(s.compensated)} so‘m`} tone="green" />
          <Stat k="Yo‘lda (yetkazilsa qoplanadi)" v={`${som(s.pending)} so‘m`} tone="amber" />
        </dl>
      )}

      {fd && onReport && (
        <button type="button" onClick={onReport}
          className="mt-3 flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-3.5 py-2.5 text-left active:opacity-80">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-green-600 text-white"><i className="ti ti-chart-bar text-lg" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">Batafsil statistika</span>
            <span className="block truncate text-[12px] text-muted">Restoranlar, buyurtmalar va mijozlar bo‘yicha</span>
          </span>
          <i className="ti ti-chevron-right text-lg text-green-700" />
        </button>
      )}

      {r.budget > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[11px] text-muted"><span>Byudjet</span><span>{som(spent)} / {som(r.budget)} so‘m ({pct}%)</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${pct}%` }} /></div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <IconBtn icon="ti-pencil" label="Tahrirlash" onClick={onEdit} />
        <IconBtn icon="ti-copy" label="Nusxa" onClick={onCopy} disabled={busy} />
        <IconBtn icon="ti-trash" label="O‘chirish" onClick={onDelete} disabled={busy} danger />
      </div>
    </li>
  );
}

const Stat = ({ k, v, tone }) => (
  <div className="min-w-0 rounded-xl border border-line px-2.5 py-2">
    <dt className="truncate text-[10px] leading-tight text-muted">{k}</dt>
    <dd className={`truncate text-sm font-semibold tabular-nums ${tone === 'green' ? 'text-green-700' : tone === 'amber' ? 'text-amber-700' : 'text-ink'}`}>{v}</dd>
  </div>
);
function Switch({ on, onChange, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onChange}
      className={`relative h-6 w-11 flex-none rounded-full transition-colors disabled:opacity-40 ${on ? 'bg-green-500' : 'bg-gray-300'}`}>
      <span className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  );
}
function IconBtn({ icon, label, onClick, disabled, danger }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm disabled:opacity-30 ${danger ? 'border-red-200 text-red-600' : 'border-line text-ink'}`}>
      <i className={`ti ${icon}`} /> {label}
    </button>
  );
}
const Chip = ({ on, onClick, children, tone = 'brand' }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={`min-h-[40px] rounded-full border px-3.5 py-1.5 text-sm font-medium ${on ? (tone === 'green' ? 'border-green-500 bg-green-50 text-green-700' : 'border-brand-400 bg-brand-400/15 text-ink') : 'border-line text-muted'}`}>{children}</button>
);
const Label = ({ children, hint }) => (
  <div className="mb-1.5"><div className="text-sm font-semibold text-ink">{children}</div>{hint && <div className="text-xs leading-snug text-muted">{hint}</div>}</div>
);

/*
 * ── Tahrirlovchi ──
 * Telefonda: butun ekran, 3 qadam (Sovg'a · Shart · Cheklov), "Keyingi"; tepada qoida jumlasi har doim ko'rinadi.
 * Kompyuterda: hamma qadam bir sahifada.
 */
function Editor({ initial, activeCount, onClose, onSaved }) {
  const isNew = !initial.id;
  const [f, setF] = useState(initial);
  const fd = isFD(f);
  const steps = fd ? STEPS_FD : STEPS;
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [rests, setRests] = useState(null);
  const [q, setQ] = useState('');
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const toggleIn = (k, v) => setF((s) => ({ ...s, [k]: s[k].includes(v) ? s[k].filter((x) => x !== v) : [...s[k], v] }));

  useEffect(() => { if (f.scope !== 'all' && !rests) adminApi.getRestaurants().then((r) => setRests(Array.isArray(r) ? r : (r.restaurants || []))).catch(() => setRests([])); }, [f.scope, rests]);

  const rule = useMemo(() => ({ ...f, minAmount: Number(f.minAmount) || 0, maxAmount: Number(f.maxAmount) || 0, reimburse: Number(f.reimburse) || 0, quantity: Number(f.quantity) || 1 }), [f]);
  const canActivate = f.active || initial.active || activeCount < MAX_ACTIVE;
  const maxBad = rule.maxAmount > 0 && rule.maxAmount <= rule.minAmount;
  const hourBad = (f.hourFrom === '') !== (f.hourTo === '') || (f.hourFrom !== '' && Number(f.hourFrom) === Number(f.hourTo));
  const problems = {
    gift: f.name.trim().length < 2 ? 'Bonus nomini yozing' : !fd && f.itemName.trim().length < 2 ? 'Sovg‘a nomini yozing (masalan: 1 l Coca-Cola)' : null,
    cond: maxBad ? 'Yuqori chegara pastki chegaradan katta bo‘lsin'
      : f.scope !== 'all' && !f.restaurantIds.length ? 'Restoranlarni tanlang yoki “Hammasi”ni tanlang'
      : !f.kinds.length ? 'Kamida bitta muassasa turini tanlang' : !fd && !f.fulfillments.length ? 'Yetkazish yoki olib ketishdan kamida bittasini tanlang' : null,
    when: hourBad ? 'Vaqt oynasida ikkala soatni kiriting (va ular bir xil bo‘lmasin)'
      : f.startsAt && f.endsAt && new Date(f.endsAt) <= new Date(f.startsAt) ? 'Tugash vaqti boshlanishdan keyin bo‘lsin' : null,
  };
  const firstBad = steps.findIndex(([k]) => problems[k]);
  const go = (n) => { setErr(null); setStep(n); };
  const next = () => { const k = steps[step][0]; if (problems[k]) { setErr(problems[k]); return; } go(Math.min(2, step + 1)); };
  const last = step === 2;
  const show = (n) => (step === n ? 'block' : 'hidden sm:block');

  const save = async () => {
    if (firstBad >= 0) { go(firstBad); setErr(problems[steps[firstBad][0]]); return; }
    setBusy(true); setErr(null);
    const body = {
      ...pick(f), quantity: rule.quantity, reimburse: rule.reimburse, minAmount: rule.minAmount, maxAmount: rule.maxAmount,
      /*
       * Tekin yetkazishda sovg'a nomi YUBORILMAYDI (yangi server uni o'zi qo'yadi). Eski (yangilanmagan) server
       * turini bilmaydi — nomsiz so'rovni rad etadi, oddiy "sovg'a" qoidasi bo'lib saqlanib qolmaydi.
       */
      name: f.name.trim(), itemName: fd ? '' : (f.itemName || '').trim(), active: Boolean(f.active),
      startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null, endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
      hourFrom: f.hourFrom === '' ? null : Number(f.hourFrom), hourTo: f.hourTo === '' ? null : Number(f.hourTo),
    };
    try { if (isNew) await adminApi.createGiftBonus(body); else await adminApi.updateGiftBonus(initial.id, body); onSaved(); } catch (e) {
      setErr(fd && /Sovg‘a nomini/.test(e.message || '') ? 'Server hali tekin yetkazishni bilmaydi — serverni yangilab (pull + restart), keyin qayta saqlang.' : e.message);
      setBusy(false);
    }
  };

  const list = (rests || []).filter((x) => !q || (x.name || '').toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="flex h-[100dvh] w-full min-w-0 max-w-2xl flex-col overflow-hidden bg-surface sm:h-auto sm:max-h-[92vh] sm:rounded-3xl">
        <div className="flex flex-none items-center gap-2 border-b border-line px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
          <button onClick={onClose} aria-label="Orqaga" className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-ink active:bg-canvas sm:hidden"><i className="ti ti-arrow-left text-xl" /></button>
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{fd ? (isNew ? 'Yangi tekin yetkazish aksiyasi' : 'Tekin yetkazishni tahrirlash') : (isNew ? 'Yangi sovg‘a-bonus' : 'Bonusni tahrirlash')}</h2>
          <button onClick={onClose} aria-label="Yopish" className="hidden text-muted sm:block"><i className="ti ti-x text-xl" /></button>
        </div>

        <div className="flex flex-none gap-1.5 border-b border-line px-3 py-2.5 sm:hidden" role="tablist">
          {steps.map(([k, l], i) => {
            const on = step === i; const bad = problems[k] && i < step;
            return (
              <button key={k} role="tab" aria-selected={on} onClick={() => go(i)} className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold ${on ? 'bg-brand-400 text-brand-text' : 'bg-canvas text-muted'}`}>
                <span className={`flex h-5 w-5 flex-none items-center justify-center rounded-full text-[11px] ${on ? 'bg-white/70 text-ink' : bad ? 'bg-red-500 text-white' : i < step ? 'bg-green-500 text-white' : 'bg-white text-muted'}`}>{bad ? '!' : i < step ? '✓' : i + 1}</span>
                <span className="truncate">{l}</span>
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-5">
          {/* Qoida jumlasi — har doim */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Qoida</div>
            <p className="mt-0.5 text-[13px] leading-snug text-ink">{describe(rule)}</p>
          </div>

          {/* 1. SOVG'A / AKSIYA */}
          <div className={`min-w-0 space-y-5 ${show(0)}`}>
            {isNew && (
              <fieldset className="min-w-0" data-testid="reward-type">
                <Label hint="Yaratilgandan keyin turini o‘zgartirib bo‘lmaydi">Bonus turi</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[['gift', '🎁 Sovg‘a', 'Taomga qo‘shib bepul narsa'], ['free_delivery', '🚚 Tekin yetkazish', 'Mijozdan yetkazish puli olinmaydi']].map(([v, l, d]) => (
                    <button key={v} type="button" aria-pressed={(f.reward || 'gift') === v}
                      onClick={() => setF((s) => (v === 'free_delivery' ? { ...EMPTY_FD, ...pickCommon(s) } : { ...EMPTY, ...pickCommon(s), itemName: '' }))}
                      className={`rounded-xl border p-3 text-left ${(f.reward || 'gift') === v ? 'border-brand-400 bg-brand-400/10 ring-1 ring-brand-400/40' : 'border-line'}`}>
                      <div className="text-sm font-semibold text-ink">{l}</div><div className="text-xs leading-snug text-muted">{d}</div>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <label className="block min-w-0">
              <Label hint="Faqat siz uchun, mijoz ko‘rmaydi">{fd ? 'Aksiya nomi' : 'Bonus nomi'}</Label>
              <input className={FIELD} value={f.name} maxLength={80} onChange={(e) => set('name')(e.target.value)} placeholder={fd ? 'Tekin yetkazish — 100 ming' : 'Kola bonusi — 100 ming'} />
            </label>
            {fd && (
              <>
                <label className="block min-w-0" data-testid="fd-per-customer">
                  <Label hint="Mijozga aytilmaydi: shuncha marta ishlatgach, u uchun aksiya shunchaki ko‘rinmaydi (tugadi deb o‘ylaydi). 0 = cheksiz">Bitta mijozga necha marta</Label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 3, 5].map((n) => <Chip key={n} on={Number(f.perCustomerTotal) === n} onClick={() => set('perCustomerTotal')(n)}>{n} marta</Chip>)}
                    <input className={`${FIELD} !w-28`} inputMode="numeric" value={f.perCustomerTotal ? String(f.perCustomerTotal) : ''} onChange={(e) => set('perCustomerTotal')(num(e.target.value))} placeholder="Cheksiz" aria-label="Bitta mijozga necha marta" />
                  </div>
                </label>
                <div className="rounded-xl bg-canvas px-3.5 py-3 text-xs leading-relaxed text-muted">
                  <b className="text-ink">Hisob qanday:</b> mijoz yetkazish uchun <b>0 so‘m</b> to‘laydi, taom narxi va restoran komissiyasi o‘zgarmaydi.
                  {' '}Restoran <b>o‘z kuryeri</b> bilan yetkazsa — buyurtma yetkazilgach yetkazish narxi <b>restoran balansiga qo‘shiladi</b> (naqdda komissiya qarzidan ayriladi, yetmasa LokmaGo restoranga o‘tkazadi).
                  {' '}<b>LokmaGo kuryeri</b> yetkazsa — kuryer ulushini LokmaGo to‘laydi. Bekor qilingan buyurtma uchun to‘lov yo‘q.
                  {' '}Restoranning o‘zi tekin yetkazayotgan buyurtmada aksiya ishlatilmaydi (mijoz limiti kamaymaydi).
                </div>
              </>
            )}
            {!fd && (<>
            <label className="block min-w-0">
              <Label hint="Mijoz savatda va buyurtmada shunday ko‘radi">Sovg‘a nomi</Label>
              <input className={FIELD} value={f.itemName} maxLength={60} onChange={(e) => set('itemName')(e.target.value)} placeholder="1 l Coca-Cola" />
            </label>
            <div className="min-w-0">
              <ImageUpload value={f.imageUrl} onChange={set('imageUrl')} folder="banners" label="Sovg‘a rasmi (ixtiyoriy)" aspect="1/1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label hint="Bitta buyurtmaga">Nechta dona</Label>
                <div className="flex items-center overflow-hidden rounded-xl border border-line">
                  <button type="button" onClick={() => set('quantity')(Math.max(1, (Number(f.quantity) || 1) - 1))} className="h-11 w-11 flex-none text-xl text-ink active:bg-canvas" aria-label="Kamaytirish">−</button>
                  <div className="min-w-0 flex-1 text-center text-base font-semibold tabular-nums">{f.quantity}</div>
                  <button type="button" onClick={() => set('quantity')(Math.min(5, (Number(f.quantity) || 1) + 1))} className="h-11 w-11 flex-none text-xl text-ink active:bg-canvas" aria-label="Ko‘paytirish">+</button>
                </div>
              </div>
              <label className="block min-w-0">
                <Label hint="Bitta dona uchun, so‘m">LokmaGo restoranga to‘laydi</Label>
                <input className={FIELD} inputMode="numeric" value={f.reimburse ? spaced(f.reimburse) : ''} onChange={(e) => set('reimburse')(num(e.target.value))} placeholder="12 000" />
              </label>
            </div>
            <div className="rounded-xl bg-canvas px-3.5 py-3 text-xs leading-relaxed text-muted">
              <b className="text-ink">Hisob qanday:</b> buyurtma yetkazilgach, restoran balansiga <b>{som(rule.reimburse * rule.quantity)} so‘m</b> qo‘shiladi (naqd ham, karta ham). Mijoz sovg‘a uchun to‘lamaydi. Bekor qilingan buyurtma uchun qoplash yo‘q.
            </div>
            </>)}
          </div>

          {/* 2. SHART */}
          <div className={`min-w-0 space-y-5 ${show(1)}`}>
            <div className="min-w-0">
              <Label hint={fd ? 'Shu summadan boshlab (shu summaning o‘zi ham) yetkazish tekin' : 'Shu summadan boshlab (shu summaning o‘zi ham) sovg‘a beriladi'}>Buyurtma summasi (so‘m)</Label>
              <input className={FIELD} inputMode="numeric" value={f.minAmount ? spaced(f.minAmount) : ''} onChange={(e) => set('minAmount')(num(e.target.value))} placeholder="100 000" />
              <div className="mt-2 flex flex-wrap gap-1.5">{AMOUNT_CHIPS.map((a) => <Chip key={a} on={Number(f.minAmount) === a} onClick={() => set('minAmount')(a)}>{som(a)}</Chip>)}</div>
            </div>
            <label className="block min-w-0">
              <Label hint="Bo‘sh = yuqori chegara yo‘q. Masalan faqat 300 000 gacha">Eng ko‘pi bilan (ixtiyoriy)</Label>
              <input className={`${FIELD} ${maxBad ? '!border-red-400' : ''}`} inputMode="numeric" value={f.maxAmount ? spaced(f.maxAmount) : ''} onChange={(e) => set('maxAmount')(num(e.target.value))} placeholder="Cheklovsiz" />
            </label>
            <fieldset className="min-w-0">
              <Label hint="Qaysi summa shart bilan solishtiriladi">Summa hisobi</Label>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {[['menu', 'Taomlar narxi', 'Aksiya va chegirmadan OLDIN — mijoz savatda aniq ko‘radi (tavsiya)'], ['paid', 'Chegirmadan keyin', 'Mijoz taomlar uchun haqiqatda to‘laydigan summa']].map(([v, l, d]) => (
                  <button key={v} type="button" aria-pressed={f.basis === v} onClick={() => set('basis')(v)} className={`rounded-xl border p-3 text-left ${f.basis === v ? 'border-brand-400 bg-brand-400/10 ring-1 ring-brand-400/40' : 'border-line'}`}>
                    <div className="text-sm font-semibold text-ink">{l}</div><div className="text-xs leading-snug text-muted">{d}</div>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="min-w-0">
              <Label>Qaysi restoranlarda</Label>
              <div className="flex flex-wrap gap-1.5">
                {[['all', 'Hammasida'], ['include', 'Faqat tanlanganlarda'], ['exclude', 'Tanlanganlardan tashqari']].map(([v, l]) => <Chip key={v} on={f.scope === v} onClick={() => set('scope')(v)}>{l}</Chip>)}
              </div>
              {f.scope !== 'all' && (
                <div className="mt-3 min-w-0 rounded-2xl border border-line p-2.5">
                  <input className={FIELD} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restoran qidirish..." />
                  <div className="mt-1 text-xs text-muted">Tanlandi: <b className="text-ink">{f.restaurantIds.length}</b> ta</div>
                  <div className="mt-2 max-h-56 overflow-y-auto">
                    {rests === null ? <div className="py-4 text-center text-sm text-muted">Yuklanmoqda...</div> : list.length === 0 ? <div className="py-4 text-center text-sm text-muted">Topilmadi</div> : list.map((x) => {
                      const id = String(x._id || x.id); const on = f.restaurantIds.includes(id);
                      return (
                        <label key={id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-2 active:bg-canvas">
                          <input type="checkbox" checked={on} onChange={() => toggleIn('restaurantIds', id)} className="h-5 w-5 accent-orange-500" />
                          <span className="min-w-0 flex-1 truncate text-sm text-ink">{x.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </fieldset>

            <fieldset className="min-w-0"><Label hint="Do‘konlar (market) standart holatda kirmaydi">Muassasa turi</Label>
              <div className="flex flex-wrap gap-1.5">{KINDS.map(([k, l]) => <Chip key={k} on={f.kinds.includes(k)} onClick={() => toggleIn('kinds', k)}>{l}</Chip>)}</div>
            </fieldset>
            {!fd && (
            <fieldset className="min-w-0"><Label>Buyurtma turi</Label>
              <div className="flex flex-wrap gap-1.5">{[['delivery', 'Yetkazib berish'], ['pickup', 'Olib ketish']].map(([k, l]) => <Chip key={k} on={f.fulfillments.includes(k)} onClick={() => toggleIn('fulfillments', k)}>{l}</Chip>)}</div>
            </fieldset>
            )}
            <fieldset className="min-w-0"><Label hint="Hech biri tanlanmasa — hamma to‘lov turi">To‘lov turi</Label>
              <div className="flex flex-wrap gap-1.5">{PAYS.map(([k, l]) => <Chip key={k} on={f.paymentMethods.includes(k)} onClick={() => toggleIn('paymentMethods', k)}>{l}</Chip>)}</div>
            </fieldset>
            <DistrictScopePicker
              testId="gift-districts"
              label="Qaysi hududlarda"
              value={f.districtIds || []}
              onChange={(districtIds) => setF((s) => ({ ...s, districtIds }))}
              hintAll="Hamma hududdagi restoranlarda amal qiladi."
              hintSome="Faqat tanlangan hududdagi restoranlardan berilgan buyurtmaga. Boshqa hududdagi mijozga savatda ham ko‘rinmaydi va LokmaGo hisobidan to‘lanmaydi."
            />
            <fieldset className="min-w-0" data-testid="gift-channels">
              <Label hint="Hech biri tanlanmasa — hamma joyda. “Ilova” — mijozlarni ilovani yuklab olishga undash uchun">Qayerdan buyurtma berilganda</Label>
              <div className="flex flex-wrap gap-1.5">{CHANNELS.map(([k, l]) => <Chip key={k} on={(f.channels || []).includes(k)} onClick={() => toggleIn('channels', k)}>{l}</Chip>)}</div>
              {(f.channels || []).some((k) => k === 'app' || k === 'ios' || k === 'android') && (
                <p className="mt-2 text-xs leading-snug text-muted">
                  Ilovaning eski versiyalari (yangilanmagan) bu sovg‘ani olmaydi. Bir telefonda bir necha akkaunt ochib qayta olishning oldini olish uchun
                  “Cheklov” bo‘limida <b>bitta qurilmaga</b> limitini qo‘ying (masalan 1).
                </p>
              )}
            </fieldset>
          </div>

          {/* 3. CHEKLOV */}
          <div className={`min-w-0 space-y-5 ${show(2)}`}>
            <fieldset className="min-w-0">
              <Label hint="Bo‘sh qoldirsangiz — yoqilgandan to o‘chirilguncha">{fd ? 'Aksiya davomiyligi' : 'Qachon amal qilsin (ixtiyoriy)'}</Label>
              <div className="mb-3 flex flex-wrap gap-1.5" data-testid="durations">
                {DURATIONS.map(([d, l]) => <Chip key={d} on={durationOf(f) === d} onClick={() => setF((s) => withDuration(s, d))}>{l}</Chip>)}
                <Chip on={!f.endsAt} onClick={() => setF((s) => ({ ...s, endsAt: '' }))}>Muddatsiz</Chip>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Boshlanishi</span><input type="datetime-local" className={FIELD} value={f.startsAt} onChange={(e) => set('startsAt')(e.target.value)} /></label>
                <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Tugashi</span><input type="datetime-local" className={FIELD} value={f.endsAt} onChange={(e) => set('endsAt')(e.target.value)} /></label>
              </div>
            </fieldset>
            <fieldset className="min-w-0"><Label hint="Hech biri tanlanmasa — har kuni">Hafta kunlari</Label>
              <div className="flex flex-wrap gap-1.5">{DAYS.map(([d, l]) => <Chip key={d} on={f.weekdays.includes(d)} onClick={() => toggleIn('weekdays', d)}>{l}</Chip>)}</div>
            </fieldset>
            <fieldset className="min-w-0">
              <Label hint="Toshkent vaqti. Bo‘sh = kun bo‘yi. 22 dan 6 gacha — tun ham kiradi">Kun ichida soat</Label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Dan (0–23)</span><input className={`${FIELD} ${hourBad ? '!border-red-400' : ''}`} inputMode="numeric" value={f.hourFrom} onChange={(e) => set('hourFrom')(digits(e.target.value).slice(0, 2))} placeholder="11" /></label>
                <label className="block min-w-0"><span className="mb-1 block text-xs text-muted">Gacha (1–24)</span><input className={`${FIELD} ${hourBad ? '!border-red-400' : ''}`} inputMode="numeric" value={f.hourTo} onChange={(e) => set('hourTo')(digits(e.target.value).slice(0, 2))} placeholder="23" /></label>
              </div>
            </fieldset>

            <fieldset className="min-w-0">
              <Label hint="0 yoki bo‘sh = cheklovsiz. Suiste’molni oldini oladi">Cheklovlar</Label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[['perCustomerPerDay', 'Bir mijozga kuniga (buyurtma)'], ...(fd ? [] : [['perCustomerTotal', 'Bir mijozga jami (buyurtma)']]), ['perDeviceTotal', 'Bitta qurilmaga jami (faqat ilova)'], ['dailyLimit', 'Kuniga jami (barcha mijozga)'], ['totalLimit', 'Umuman jami (buyurtma)']].map(([k, l]) => (
                  <label key={k} className="block min-w-0"><span className="mb-1 block text-xs text-muted">{l}</span>
                    <input className={FIELD} inputMode="numeric" value={f[k] ? String(f[k]) : ''} onChange={(e) => set(k)(num(e.target.value))} placeholder="Cheklovsiz" />
                  </label>
                ))}
              </div>
              <label className="mt-3 block min-w-0"><span className="mb-1 block text-xs text-muted">{fd ? 'Umumiy byudjet — LokmaGo yetkazish uchun shuncha to‘lagach aksiya o‘zi to‘xtaydi (so‘m)' : 'Umumiy byudjet — LokmaGo restoranlarga shuncha to‘lagach bonus o‘zi to‘xtaydi (so‘m)'}</span>
                <input className={FIELD} inputMode="numeric" value={f.budget ? spaced(f.budget) : ''} onChange={(e) => set('budget')(num(e.target.value))} placeholder="Cheklovsiz" />
              </label>
            </fieldset>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas px-4 py-3.5">
              <div className="min-w-0"><div className="text-sm font-semibold text-ink">Mijozlarga ko‘rsatish</div>
                <div className="text-xs leading-snug text-muted">{canActivate ? (f.active ? 'Saqlangach darhol amal qiladi' : 'O‘chiq: qoralama bo‘lib saqlanadi') : `Allaqachon ${MAX_ACTIVE} ta bonus yoqilgan`}</div></div>
              <Switch on={f.active} disabled={!canActivate} onChange={() => set('active')(!f.active)} />
            </div>
          </div>

          {err && <div role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm leading-snug text-red-700">{err}</div>}
        </div>

        <div className="flex flex-none gap-2 border-t border-line bg-surface px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          {step > 0 ? <button onClick={() => go(step - 1)} className="h-12 flex-none rounded-xl border border-line px-5 text-sm font-semibold text-ink sm:hidden">Orqaga</button>
            : <button onClick={onClose} className="h-12 flex-none rounded-xl border border-line px-5 text-sm font-semibold text-muted sm:hidden">Bekor</button>}
          <button onClick={onClose} className="hidden h-12 flex-none rounded-xl border border-line px-5 text-sm font-semibold text-muted sm:block">Bekor qilish</button>
          {!last && isNew && <button onClick={next} className="h-12 min-w-0 flex-1 rounded-xl bg-brand-400 text-sm font-semibold text-brand-text active:opacity-80 sm:hidden">Keyingi <i className="ti ti-arrow-right" /></button>}
          <button onClick={save} disabled={busy} className={`h-12 min-w-0 flex-1 rounded-xl bg-brand-400 text-sm font-semibold text-brand-text active:opacity-80 disabled:opacity-40 ${!last && isNew ? 'hidden sm:block' : ''}`}>{busy ? 'Saqlanmoqda...' : 'Saqlash'}</button>
        </div>
      </div>
    </div>
  );
}
