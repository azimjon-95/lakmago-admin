/*
 * Sovg'alar va Bonuslar — umumiy kichik komponentlar va yordamchilar (faqat shu bo'lim ichida).
 * Dizayn — mavjud admin tokenlari (surface/line/ink/muted/canvas/brand); yangi dizayn tizimi YO'Q.
 */
export const som = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/ /g, ' ');
const TZ = 'Asia/Tashkent';
export const dayStr = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
export const when = (v) => (v ? new Date(v).toLocaleString('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
export const dateOnly = (v) => (v ? new Date(v).toLocaleDateString('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');

export const PERIODS = [['all', 'Hammasi'], ['today', 'Bugun'], ['yesterday', 'Kecha'], ['7', 'Hafta'], ['30', 'Oy'], ['custom', 'Oraliq']];
export function periodRange(k, custom = {}) {
  const now = Date.now();
  if (k === 'today') return { from: dayStr(now), to: dayStr(now) };
  if (k === 'yesterday') { const y = dayStr(now - 86_400_000); return { from: y, to: y }; }
  if (k === '7' || k === '30') return { from: dayStr(now - (Number(k) - 1) * 86_400_000), to: dayStr(now) };
  if (k === 'custom') return { from: custom.from || '', to: custom.to || '' };
  return {};
}

export const discountLabel = (type, value) => (type === 'percent' ? `${value}%` : `${som(value)} so‘m`);

export const CODE_STATES = {
  active: ['Ishlatilmagan', 'bg-green-50 text-green-700'],
  used: ['Ishlatilgan', 'bg-blue-50 text-blue-700'],
  expired: ['Muddati tugagan', 'bg-amber-50 text-amber-800'],
  cancelled: ['Bekor qilingan', 'bg-gray-100 text-gray-600'],
};
export const CODE_FILTERS = [['', 'Barchasi'], ['unused', 'Ishlatilmagan'], ['used', 'Ishlatilgan'], ['expired', 'Muddati tugagan'], ['cancelled', 'Bekor qilingan']];

export const TX_TYPES = {
  cashback: ['Keshbek', 'text-green-700'],
  cashback_revert: ['Keshbek qaytarib olindi', 'text-red-600'],
  spend: ['Buyurtmada ishlatildi', 'text-ink'],
  spend_refund: ['Qaytarildi (bekor)', 'text-green-700'],
  admin_credit: ['Admin qo‘shdi', 'text-green-700'],
  admin_debit: ['Admin kamaytirdi', 'text-red-600'],
  expire: ['Muddati tugadi', 'text-amber-700'],
  restaurant_bonus: ['Restoran bonusi', 'text-green-700'],
};

export const Card = ({ k, v, sub, tone, wide }) => (
  <div className={`min-w-0 rounded-2xl border border-line bg-surface px-3.5 py-3 ${wide ? 'col-span-2' : ''}`}>
    <div className="text-[11px] leading-tight text-muted">{k}</div>
    <div className={`mt-0.5 truncate text-lg font-bold tabular-nums ${{ green: 'text-green-700', amber: 'text-amber-700', red: 'text-red-600', blue: 'text-blue-700' }[tone] || 'text-ink'}`}>{v}</div>
    {sub ? <div className="mt-0.5 text-[11px] leading-tight text-muted">{sub}</div> : null}
  </div>
);

export const Pill = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={`min-h-[36px] flex-none rounded-full border px-3 py-1 text-[13px] font-medium ${on ? 'border-brand-400 bg-brand-400/15 text-ink' : 'border-line text-muted'}`}>{children}</button>
);

export const Pills = ({ items, value, onChange }) => (
  <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
    {items.map(([k, l]) => <Pill key={k || 'all'} on={value === k} onClick={() => onChange(k)}>{l}</Pill>)}
  </div>
);

export const Section = ({ title, hint, right, children }) => (
  <section className="mt-5">
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {hint ? <p className="mt-0.5 text-[12px] leading-snug text-muted">{hint}</p> : null}
      </div>
      {right}
    </div>
    <div className="mt-2.5">{children}</div>
  </section>
);

export const Switch = ({ on, disabled, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange}
    className={`relative h-7 w-12 flex-none rounded-full transition-colors disabled:opacity-40 ${on ? 'bg-green-500' : 'bg-gray-300'}`}>
    <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
  </button>
);

export const Empty = ({ children }) => (
  <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{children}</div>
);

export const ErrorBox = ({ err, onRetry }) => (err ? (
  <div role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
    {err} {onRetry ? <button type="button" className="ml-1 underline" onClick={onRetry}>Qayta urinish</button> : null}
  </div>
) : null);

export const Pager = ({ page, pages, loading, onPage }) => (pages > 1 ? (
  <div className="mt-3 flex items-center justify-between gap-2">
    <button type="button" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)} className="min-h-[40px] rounded-xl border border-line px-4 text-sm disabled:opacity-30"><i className="ti ti-chevron-left" /> Oldingi</button>
    <span className="text-[12px] tabular-nums text-muted">{page} / {pages}</span>
    <button type="button" disabled={page >= pages || loading} onClick={() => onPage(page + 1)} className="min-h-[40px] rounded-xl border border-line px-4 text-sm disabled:opacity-30">Keyingi <i className="ti ti-chevron-right" /></button>
  </div>
) : null);

export const Skeleton = ({ n = 3, h = 'h-20' }) => (
  <div className="mt-3 grid gap-2">{Array.from({ length: n }, (_, i) => <div key={i} className={`${h} animate-pulse rounded-2xl bg-canvas`} />)}</div>
);

export const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1 block text-[13px] font-medium text-ink">{label}</span>
    {children}
    {hint ? <span className="mt-1 block text-[11px] leading-snug text-muted">{hint}</span> : null}
  </label>
);
export const inputCls = 'min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand-400';

/** Butun so'm kiritish: bo'sh joyli ko'rinish, faqat raqam */
export function MoneyInput({ value, onChange, placeholder, suffix = 'so‘m' }) {
  return (
    <div className="relative">
      <input inputMode="numeric" className={`${inputCls} pr-14 tabular-nums`} placeholder={placeholder}
        value={value ? som(value) : ''} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 10)) || 0)} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">{suffix}</span>
    </div>
  );
}

export const newRequestId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
