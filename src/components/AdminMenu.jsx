import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { adminApi } from '@/api';
import { countOrders } from '@/lib/restaurantView';
import { DEFAULT_QUICK, loadMenuPrefs, menuCategories, moveRoute, quickItems, saveMenuPrefs, searchMenu } from '@/lib/adminMenu';

const TINTS = [
  'bg-[#fdf0db] text-[#b65c07]', 'bg-[#e2f5e5] text-[#177a37]', 'bg-[#dfecfd] text-[#1660b8]', 'bg-[#efe5fd] text-[#6a34c4]',
];
const badge = (n) => n > 0 && (
  <span className="absolute -right-1 -top-1.5 flex h-[21px] min-w-[21px] items-center justify-center rounded-full bg-[#e5282a] px-1 text-[11px] font-bold text-white">{n > 99 ? '99+' : n}</span>
);

function Row({ item, count, hint, onPick }) {
  return (
    <NavLink to={item.to} end={item.end} onClick={() => onPick(item)} data-menu={item.to}
      className={({ isActive }) => `press flex min-h-[48px] items-center gap-3.5 rounded-xl px-3 ${isActive ? 'bg-[#fde3ad] text-[#5a3006]' : 'text-[#21180f]'}`}>
      <i className={`ti ${item.icon} text-[21px]`} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-medium">{item.label}</span>
        {hint && <span className="block truncate text-[11.5px] text-muted">{hint}</span>}
      </span>
      {count > 0 && <span className="rounded-full bg-[#e5282a] px-2 py-0.5 text-[11px] font-bold text-white">{count}</span>}
      <i className="ti ti-chevron-right flex-none text-[17px] text-[#a4560a]" />
    </NavLink>
  );
}

function Tile({ item, onPick }) {
  return (
    <NavLink to={item.to} end={item.end} onClick={() => onPick(item)} data-menu={item.to}
      className={({ isActive }) => `press flex min-h-[64px] min-w-0 flex-col items-center justify-start gap-1 rounded-2xl px-1 py-2.5 text-center shadow-[0_2px_10px_-4px_rgba(72,36,7,.18)] ${isActive ? 'bg-[#fde3ad]' : 'bg-white'}`}>
      <i className={`ti ${item.icon} text-[22px] text-[#c96a06]`} />
      <span className="max-w-full text-[11px] font-medium leading-[1.2] text-[#21180f] [overflow-wrap:anywhere]">{item.label}</span>
    </NavLink>
  );
}

function QuickEditor({ all, nameOf, routes, view, onRoutes, onView, onReset, onClose }) {
  const chosen = quickItems(routes, all);
  const others = all.filter((i) => !routes.includes(i.to));
  const btn = 'press flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-line bg-white disabled:opacity-30';
  return (
    <div className="absolute inset-0 z-10 flex items-end bg-black/45 animate-[fadeIn_.2s_ease]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Tez kirishni tahrirlash" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85%] w-full flex-col rounded-t-[26px] bg-[#fff9f0] animate-[slideUp_.23s_cubic-bezier(.32,.72,0,1)]">
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <h2 className="text-base font-bold">Tez kirish</h2>
          <button type="button" onClick={onClose} className="press h-11 rounded-xl bg-[#ee8a00] px-5 text-sm font-semibold text-white">Tayyor</button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {chosen.map((item, i) => (
            <div key={item.to} data-quick-row={item.to} className="flex items-center gap-2 py-1">
              <i className={`ti ${item.icon} w-6 flex-none text-xl text-[#c96a06]`} />
              <span className="min-w-0 flex-1 text-sm leading-tight">{nameOf(item)}</span>
              <button type="button" className={btn} disabled={i === 0} aria-label={`${nameOf(item)}: yuqoriga`} onClick={() => onRoutes(moveRoute(routes, item.to, -1))}><i className="ti ti-arrow-up" /></button>
              <button type="button" className={btn} disabled={i === chosen.length - 1} aria-label={`${nameOf(item)}: pastga`} onClick={() => onRoutes(moveRoute(routes, item.to, 1))}><i className="ti ti-arrow-down" /></button>
              <button type="button" className={`${btn} text-red-600`} aria-label={`${nameOf(item)}: olib tashlash`} onClick={() => onRoutes(routes.filter((to) => to !== item.to))}><i className="ti ti-minus" /></button>
            </div>
          ))}
          {others.length > 0 && <p className="mb-1 mt-3 text-sm font-semibold">Qo‘shish</p>}
          <div className="flex flex-wrap gap-2">
            {others.map((item) => (
              <button key={item.to} type="button" data-add={item.to} onClick={() => onRoutes([...routes, item.to])}
                className="press flex h-11 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[13px]">
                <i className="ti ti-plus text-[#c96a06]" />{nameOf(item)}
              </button>
            ))}
          </div>
          <p className="mb-1 mt-4 text-sm font-semibold">Menyu ko‘rinishi</p>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f0eae1] p-1">
            {[['grid', 'Plitka'], ['list', 'Ro‘yxat']].map(([id, label]) => (
              <button key={id} type="button" data-view={id} aria-pressed={view === id} onClick={() => onView(id)}
                className={`press h-11 rounded-lg text-sm font-medium ${view === id ? 'bg-[#ee8a00] text-white' : ''}`}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={onReset} className="press mt-3 h-11 w-full text-sm text-muted underline">Boshlang‘ich holatga qaytarish</button>
        </div>
      </div>
    </div>
  );
}

/**
 * Admin telefon menyusi. `itemsOf(domain)` — ruxsat bo'yicha filtrlangan bandlar (Sidebar beradi).
 */
export function AdminMenu({ userId, domains, currentDomain, itemsOf, initials, title, subtitle, unread, onLogout, onClose, brand }) {
  const location = useLocation();
  const [prefs, setPrefs] = useState(() => loadMenuPrefs(userId));
  const set = (patch) => setPrefs((p) => ({ ...p, ...patch }));
  useEffect(() => { saveMenuPrefs(userId, prefs); }, [userId, prefs]);

  const domain = domains.length > 1 ? prefs.domain || currentDomain : currentDomain;
  const items = itemsOf(domain);
  const categories = menuCategories(items, domain);
  const routes = prefs.quick[domain];
  const quick = quickItems(routes, items);
  const results = searchMenu(categories, prefs.q);
  // Bir xil nomli bandlar (ikkita «Ilova versiyalari») bo'lim nomi bilan ajratiladi
  const nameOf = (item) => (items.filter((i) => i.label === item.label).length > 1
    ? `${item.label} (${categories.find((c) => c.items.includes(item))?.title})` : item.label);
  const searching = prefs.q.trim() !== '';

  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const close = useCallback(() => { setClosing(true); closeTimer.current = setTimeout(onClose, 200); }, [onClose]);

  // Boshqa sahifaga o'tilganda menyu yopiladi (Sidebar), joriy sahifa bandi bosilganda ham
  const pick = (item) => {
    saveMenuPrefs(userId, { ...prefs, q: '' });
    if (item.to === location.pathname) close();
  };

  const canOrders = items.some((i) => i.to === '/orders');
  const [orders, setOrders] = useState(0);
  useEffect(() => {
    let alive = true;
    if (canOrders) adminApi.getLiveOrders().then((o) => { if (alive) setOrders(Object.values(countOrders(o)).reduce((a, b) => a + b, 0)); }).catch(() => {});
    return () => { alive = false; };
  }, [canOrders]);
  const countOf = (to) => (to === '/orders' ? orders : to === '/support' ? unread : 0);

  const toggle = (id) => set({ closed: prefs.closed.includes(id) ? prefs.closed.filter((x) => x !== id) : [...prefs.closed, id] });
  const card = 'rounded-[22px] bg-white/70 p-2 shadow-[0_4px_16px_-10px_rgba(72,36,7,.35)] ring-1 ring-[#f1e7d8]';

  return (
    <div data-testid="admin-menu" role="dialog" aria-modal="true" aria-label="Menyu"
      className={`lg:hidden fixed inset-0 z-50 flex flex-col bg-[#482407] text-[#21180f] transition duration-200 ${closing ? 'translate-y-full opacity-0' : 'animate-[slideUp_.23s_cubic-bezier(.32,.72,0,1)]'}`}>
      <div className="flex flex-none items-center justify-between gap-3 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        {brand}
        <div className="flex gap-2">
          {items.some((i) => i.to === '/support') && (
            <NavLink to="/support" onClick={() => pick({ to: '/support' })} aria-label={`Xabarlar${unread ? `, ${unread} ta o‘qilmagan` : ''}`} className="press relative flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
              <i className="ti ti-bell text-[22px]" />
              {unread > 0 && <span data-testid="bell-count" className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#482407] bg-[#e5282a] px-1 text-[11px] font-bold leading-none">{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
          )}
          <button type="button" onClick={close} aria-label="Yopish" data-testid="menu-close" className="press flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"><i className="ti ti-x text-[22px]" /></button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[28px] bg-[#fff9f0]">
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3.5 pb-3 pt-3">
          {domains.length > 1 && (
            <div role="tablist" aria-label="Soha" className="grid grid-cols-2 rounded-2xl bg-[#f0eae1]">
              {domains.map((d) => (
                <button key={d.key} type="button" role="tab" aria-selected={domain === d.key} data-domain={d.key} onClick={() => set({ domain: d.key, q: '' })}
                  className={`press flex h-11 min-w-0 items-center justify-center gap-2 rounded-2xl px-1 text-[13px] font-semibold transition-colors duration-150 ${domain === d.key ? 'bg-gradient-to-b from-[#f7a01b] to-[#ee8300] text-white shadow' : 'text-[#21180f]'}`}>
                  <i className={`ti ${d.key === 'wedding' ? 'ti-building-castle' : 'ti-building-store'} text-xl max-[359px]:hidden`} />
                  <span className="truncate">{d.key === 'wedding' ? 'To‘yxona' : 'Restoran / Do‘kon'}</span>
                </button>
              ))}
            </div>
          )}

          <label className="relative block">
            <i className="ti ti-search pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted" />
            <input type="search" enterKeyHint="search" value={prefs.q} onChange={(e) => set({ q: e.target.value })} data-testid="menu-search"
              placeholder="Menyu bo‘yicha qidirish..." aria-label="Menyu bo‘yicha qidirish"
              className="h-12 w-full rounded-full border border-[#eee3d3] bg-white pl-11 pr-11 text-sm outline-none focus:border-[#f5a21b] focus:ring-2 focus:ring-[#f5a21b]/25 [&::-webkit-search-cancel-button]:hidden" />
            {prefs.q && <button type="button" onClick={() => set({ q: '' })} aria-label="Tozalash" className="press absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-muted"><i className="ti ti-x" /></button>}
          </label>

          {searching ? (
            <div className={card} data-testid="menu-results">
              {results.map(({ item, category }) => <Row key={item.to} item={item} hint={category} count={countOf(item.to)} onPick={pick} />)}
              {!results.length && (
                <div className="py-10 text-center" data-testid="menu-empty">
                  <i className="ti ti-search-off text-4xl text-[#d8a863]" />
                  <p className="mt-2 text-sm font-semibold">Hech narsa topilmadi</p>
                  <p className="mt-1 px-4 text-[12.5px] text-muted">Boshqa so‘z bilan qidirib ko‘ring, masalan «kuryer» yoki «keshbek».</p>
                </div>
              )}
            </div>
          ) : (
            <>
              <section className={card} aria-label="Tez kirish">
                <div className="flex items-center justify-between pl-2">
                  <h3 className="flex items-center gap-2.5 text-[15px] font-bold"><i className="ti ti-star text-[22px] text-[#e08200]" />Tez kirish</h3>
                  <button type="button" data-testid="quick-edit" onClick={() => setEditing(true)} className="press flex h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold shadow-sm ring-1 ring-[#f1e7d8]">
                    <i className="ti ti-pencil text-base" />Tahrirlash
                  </button>
                </div>
                {quick.length ? (
                  <div className="mt-2 grid grid-cols-4 gap-2" data-testid="quick-grid">
                    {quick.map((item, i) => (
                      <NavLink key={item.to} to={item.to} end={item.end} onClick={() => pick(item)} data-quick={item.to}
                        className={`press relative flex min-h-[66px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-0.5 ${TINTS[i % TINTS.length]}`}>
                        <i className={`ti ${item.icon} text-[24px]`} />
                        <span className="max-w-full truncate text-[11.5px] max-[359px]:text-[9.5px] font-semibold text-[#21180f]">{item.label}</span>
                        {badge(countOf(item.to))}
                      </NavLink>
                    ))}
                  </div>
                ) : <p className="px-2 py-3 text-[13px] text-muted">Bo‘sh. «Tahrirlash» orqali bo‘lim qo‘shing.</p>}
              </section>

              {categories.map((c) => {
                const open = !prefs.closed.includes(c.id);
                const asList = prefs.view === 'list' || c.layout === 'list';
                return (
                  <section key={c.id} className={card} data-category={c.id}>
                    <button type="button" aria-expanded={open} onClick={() => toggle(c.id)} className="press flex h-11 w-full items-center gap-3 rounded-2xl bg-[#fdf2e2]/70 px-2.5 text-left">
                      <i className={`ti ${c.icon} text-[24px] text-[#e08200]`} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{c.title}</span>
                      <i className={`ti ti-chevron-down text-lg text-[#8a4b08] transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
                    </button>
                    <div className={`grid transition-[grid-template-rows,visibility] duration-200 ${open ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}>
                      <div className="min-h-0 overflow-hidden">
                        <div className={asList ? 'space-y-0.5 pt-1.5' : 'grid grid-cols-4 gap-1.5 pt-2'}>
                          {c.items.map((item) => (asList
                            ? <Row key={item.to} item={item} count={countOf(item.to)} onPick={pick} />
                            : <Tile key={item.to} item={item} onPick={pick} />))}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </>
          )}
        </div>

        <div className="flex flex-none items-center gap-3 border-t border-[#f1e7d8] bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[#5c3a1e] font-bold text-white">{initials}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold">{title}</span>
            <span className="block truncate text-[12.5px] text-muted">{subtitle}</span>
          </span>
          <button type="button" onClick={onLogout} data-testid="menu-logout" className="press flex h-11 flex-none items-center gap-1.5 rounded-full border border-[#f3dcdc] px-4 text-sm font-semibold text-[#d92d20]">
            <i className="ti ti-logout text-lg" />Chiqish
          </button>
        </div>
      </div>

      {editing && (
        <QuickEditor all={items} nameOf={nameOf} routes={routes} view={prefs.view} onView={(view) => set({ view })}
          onRoutes={(next) => set({ quick: { ...prefs.quick, [domain]: next } })}
          onReset={() => set({ quick: { ...prefs.quick, [domain]: DEFAULT_QUICK[domain] }, view: 'grid', closed: [] })}
          onClose={() => setEditing(false)} />
      )}
    </div>
  );
}
