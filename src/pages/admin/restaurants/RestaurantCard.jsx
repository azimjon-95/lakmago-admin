import { PAYMENT_MODES } from '../PaymentModeSheet';
import { CATEGORIES, KIND_LABEL } from '../restaurantMeta';
import { openState } from '@/lib/restaurantView';
import { Toggle } from './parts';

const STATE_LABEL = { manual: 'Yopiq', dayoff: 'Yopiq · Dam olish', hours: 'Yopiq' };
const iconOf = (r) => r.icon || CATEGORIES.find((c) => c.value === r.category)?.icon || 'ti-building-store';

function Action({ icon, label, badge, onClick, testid }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid}
      className="press relative flex h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-line bg-surface text-ink">
      <i className={`ti ${icon} text-[19px] text-[#4a4a46]`} />
      <span className="max-w-full truncate px-0.5 text-[11.5px] font-medium leading-none">{label}</span>
      {badge > 0 && (
        <span className="absolute -top-2 right-1.5 flex h-[21px] min-w-[21px] items-center justify-center rounded-full bg-[#e5282a] px-1 text-[11px] font-bold text-white">{badge > 99 ? '99+' : badge}</span>
      )}
    </button>
  );
}

export function RestaurantCard({ r, view, district, orders, pending, onToggle, onOpen, onMenu, onOrders, onSettings, onMore }) {
  const state = openState(r);
  const accepting = !r.manualClosed;
  const accent = r.isBlocked ? 'border-l-red-500' : accepting ? 'border-l-[#ffc21a]' : 'border-l-[#c3c9d2]';
  const compact = view === 'list';
  const closedText = STATE_LABEL[state] && (state === 'manual' && r.closedReason ? `Yopiq · ${r.closedReason}` : STATE_LABEL[state]);
  const pay = r.paymentMode && r.paymentMode !== 'all' && PAYMENT_MODES.find((m) => m.id === r.paymentMode)?.title;

  return (
    <article data-testid="rest-card" className={`min-w-0 rounded-[18px] border-l-[5px] ${accent} bg-surface shadow-[0_6px_18px_-8px_rgba(74,36,16,.28)] transition-[box-shadow,transform] duration-100 ${compact ? 'p-2.5' : 'p-3.5'}`}>
      <div className="flex items-start gap-2.5">
        <button type="button" onClick={onOpen} aria-label={`${r.name} — batafsil sahifa`}
          className={`press flex flex-none items-center justify-center rounded-2xl bg-[#fdebd3] ${compact ? 'h-11 w-11' : 'h-[46px] w-[46px]'}`}>
          <i className={`ti ${iconOf(r)} text-[#c96a06] ${compact ? 'text-2xl' : 'text-[26px]'}`} />
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onOpen} className="press block max-w-full break-words text-left text-[14.5px] font-bold leading-tight text-ink">{r.name}</button>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className="rounded-full bg-[#fdebd3] px-2 py-0.5 text-[11px] font-medium text-[#a4560a]">{KIND_LABEL[r.kind] || 'Restoran'}</span>
            {r.isBlocked ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">Bloklangan</span>
              : r.isActive ? <span className="rounded-full bg-[#e2f7e6] px-2 py-0.5 text-[11px] font-semibold text-[#1f7a3a]">Faol</span>
                : <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">Yashirin</span>}
            {closedText && (
              <span data-testid="closed-badge" className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#fdefcf] px-2 py-0.5 text-[11px] font-semibold text-[#7c2d12]">
                <i className="ti ti-player-pause-filled text-[10px] text-[#47617a]" /><span className="break-words">{closedText}</span>
              </span>
            )}
            {pay && <span data-testid="pay-mode-badge" className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">{pay}</span>}
          </div>
          {!compact && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted">
              <span className="inline-flex items-center gap-1"><i className="ti ti-map-pin text-[14px]" />{district}</span>
              {r.ownerLogin && <span className="inline-flex min-w-0 items-center gap-1"><i className="ti ti-user text-[14px]" /><span className="break-all font-mono text-ink">{r.ownerLogin}</span></span>}
            </div>
          )}
        </div>
        <div className="-mr-2.5 -mt-2 flex flex-none items-center">
          <Toggle on={accepting} pending={pending} onClick={onToggle} label={accepting ? `${r.name}: vaqtincha yopish` : `${r.name}: qayta ochish`} />
          <button type="button" onClick={onOpen} aria-label="Muassasa sahifasini ochish" className="press flex h-11 w-7 items-center justify-center text-ink"><i className="ti ti-chevron-right text-xl" /></button>
        </div>
      </div>
      {!compact && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          <Action testid="act-orders" icon="ti-shopping-bag" label="Buyurtmalar" badge={orders} onClick={onOrders} />
          <Action testid="act-menu" icon="ti-book" label="Menyu" onClick={onMenu} />
          <Action testid="act-settings" icon="ti-settings" label="Sozlamalar" onClick={onSettings} />
          <Action testid="act-more" icon="ti-dots" label="Batafsil" onClick={onMore} />
        </div>
      )}
      {compact && (
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[12px] text-muted">{district}{r.ownerLogin ? ` · ${r.ownerLogin}` : ''}{orders > 0 ? ` · ${orders} ta buyurtma` : ''}</span>
          <button type="button" onClick={onMore} data-testid="act-more" className="press h-11 flex-none rounded-xl border border-line px-4 text-[12px] font-medium text-ink">Batafsil</button>
        </div>
      )}
    </article>
  );
}
