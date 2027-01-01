import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi } from '@/api';
import { useAuth } from '@/store/auth';
import { PaymentModeSheet } from './PaymentModeSheet';
import { getSocket, joinAdmin } from '@/lib/socket';
import { confirm, confirmWithReason } from '@/components/ui/confirm';
import { useDistricts, districtName } from '@/components/delivery/districts';
import { SORTS, countOrders, countStats, filterAndSort, loadPrefs, openState, savePrefs } from '@/lib/restaurantView';
import { RestaurantCard } from './restaurants/RestaurantCard';
import { Sheet, Toast } from './restaurants/parts';

/*
 * Telefon raqamini tel: havola va chiroyli ko'rinishga keltiradi.
 * Qabul qilinadi: "+998 90 123-45-67", "998901234567", "901234567", "90 123 45 67".
 * 9 raqamli bo'lsa O'zbekiston kodi (+998) qo'shiladi; boshqa uzunlikdagi raqam o'zgartirilmaydi (faqat tozalanadi).
 */
export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return null;
  let full = digits;
  if (digits.length === 9) full = `998${digits}`;
  const tel = `+${full}`;
  const pretty = full.length === 12 && full.startsWith('998')
    ? `+998 ${full.slice(3, 5)} ${full.slice(5, 8)} ${full.slice(8, 10)} ${full.slice(10, 12)}`
    : tel;
  return { tel, pretty };
}

const STATS = [
  { id: 'all', label: 'Jami', icon: 'ti-building-store', box: 'bg-[#e4f7e6]', ic: 'text-[#1f9a46]', text: 'text-[#14692f]' },
  { id: 'active', label: 'Faol', icon: 'ti-circle-check', box: 'bg-[#e3f6ee]', ic: 'text-[#1f9a46]', text: 'text-[#14692f]' },
  { id: 'closed', label: 'Yopiq', icon: 'ti-player-pause', box: 'bg-[#fdefd8]', ic: 'text-[#d97706]', text: 'text-[#8a4b08]' },
  { id: 'problem', label: 'Muammo', icon: 'ti-alert-triangle', box: 'bg-[#fde6e6]', ic: 'text-[#d92d20]', text: 'text-[#8f1d14]' },
];
const TYPES = [['all', 'Hammasi'], ['food', 'Restoranlar'], ['market', 'Market']];

export function RestaurantsPage() {
  const [list, setList] = useState([]);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const isMainAdmin = useAuth((s) => s.user?.role === 'admin');
  const [payOpen, setPayOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [prefs, setPrefs] = useState(() => loadPrefs(searchParams));
  const set = (patch) => setPrefs((p) => ({ ...p, ...patch }));
  useEffect(() => { savePrefs(prefs); }, [prefs]);
  // Eski havoladagi parametr bir marta o'qiladi, keyin URL tozalanadi (tanlov xotirada saqlanadi)
  useEffect(() => { if (searchParams.toString()) setSearchParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * `silent` — fon rejimida yangilash: "Yuklanmoqda..." ko'rsatilmaydi va ro'yxat DOM'dan olinmaydi,
   * shuning uchun sahifa o'rnidan qimirlamaydi (skroll saqlanadi). Faqat birinchi yuklash spinner ko'rsatadi.
   */
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setList(await adminApi.getRestaurants());
      setErr(null);
    } catch (e) {
      setErr(e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /*
   * Real-time: restoran qo'shilsa/o'zgarsa ro'yxat yangilanadi.
   *
   * DIQQAT — payload UCH XIL shaklda keladi (server kodida
   * tekshirildi):
   *   1) to'liq restoran obyekti  — admin.js
   *   2) { _id }                  — restaurantPanel.js, deliveryCheck.js
   *   3) { _id, deleted: true }   — o'chirilganda
   *
   * Shuning uchun ko'r-ko'rona `setState(payload)` qilib
   * bo'lmaydi: 2-holatda restoranning barcha maydonlari
   * o'chib, ro'yxatda bo'sh qator qolardi.
   *
   * Qaror:
   *   to'liq obyekt -> joyida almashtiramiz, SO'ROVSIZ
   *   deleted       -> ro'yxatdan olib tashlaymiz, SO'ROVSIZ
   *   faqat {_id}   -> boshqa iloj yo'q, qayta so'raymiz
   *                    (lekin 300 ms debounce bilan)
   */
  useEffect(() => {
    const socket = getSocket();
    joinAdmin();

    let timer = null;
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => load(true), 300);
    };

    const onUpdate = (payload) => {
      const id = payload?._id;
      if (!id) { refreshSoon(); return; }

      if (payload.deleted) {
        setList((prev) => prev.filter((r) => r._id !== id));
        return;
      }

      // "To'liq obyekt" belgisi: _id dan boshqa maydonlar ham bor
      const isFull = Object.keys(payload).length > 1;
      if (!isFull) { refreshSoon(); return; }

      setList((prev) => {
        const known = prev.some((r) => r._id === id);
        // Yangi restoran qo'shilgan — ro'yxat tartibi serverda
        // hisoblanadi, shuning uchun qayta so'raymiz
        if (!known) { refreshSoon(); return prev; }
        return prev.map((r) => (r._id === id ? { ...r, ...payload } : r));
      });
    };

    socket.on('restaurant:update', onUpdate);
    return () => {
      clearTimeout(timer);
      socket.off('restaurant:update', onUpdate);
    };
  }, [load]);

  /* Faol buyurtmalar soni (kartadagi qizil belgi). Ruxsati yo'q xodimda so'rov rad etiladi — belgi shunchaki chiqmaydi. */
  const [orderCounts, setOrderCounts] = useState({});
  useEffect(() => {
    const socket = getSocket();
    let timer = null;
    let alive = true;
    const pull = () => adminApi.getLiveOrders().then((o) => { if (alive) setOrderCounts(countOrders(o)); }).catch(() => {});
    const soon = () => { clearTimeout(timer); timer = setTimeout(pull, 400); };
    pull();
    socket.on('order:new', soon);
    socket.on('order:update', soon);
    return () => { alive = false; clearTimeout(timer); socket.off('order:new', soon); socket.off('order:update', soon); };
  }, []);

  // "Yopiq" yorlig'i ish vaqtiga bog'liq — daqiqada bir qayta chiziladi
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);

  const [toast, setToast] = useState(null);
  const say = useCallback((text, ok = true) => setToast({ id: Date.now(), text, ok }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);

  /*
   * Amaldan keyin ro'yxatni QAYTA YUKLAMAYMIZ — faqat o'sha kartaning maydonlari yangilanadi (skroll joyida turadi).
   * Toggle darhol o'zgaradi (optimistik), server rad etsa avvalgi holatga qaytadi.
   */
  const patchRow = (id, fields) => setList((prev) => prev.map((x) => (x._id === id ? { ...x, ...fields } : x)));
  const [busyId, setBusyId] = useState(null);
  const act = async (r, run, success, rollback) => {
    if (busyId) return;
    setBusyId(r._id);
    try { await run(); say(success); } catch (e) { rollback?.(); say(`Bajarilmadi: ${e?.message || 'qayta urinib ko‘ring'}`, false); } finally { setBusyId(null); }
  };
  const fromServer = (res) => (res && typeof res === 'object' && !Array.isArray(res) ? res : {});

  const toggleBlock = async (r) => {
    const action = r.isBlocked ? 'blokdan chiqarish' : 'BLOKLASH';
    const warn = r.isBlocked ? '' : ' Bloklansa mijozlarga taomlari bilan ko‘rinmaydi.';
    if (!await confirm({ title: `"${r.name}" ${action}?${warn}`, tone: r.isBlocked ? 'default' : 'danger', okText: r.isBlocked ? 'Chiqarish' : 'Bloklash' })) return;
    await act(r, async () => {
      await adminApi.toggleBlock(r._id, !r.isBlocked);
      patchRow(r._id, { isBlocked: !r.isBlocked });
    }, r.isBlocked ? 'Blokdan chiqarildi' : 'Bloklandi');
  };

  /*
   * VAQTINCHA YOPISH (Lokma admini): taomlar mijozga ko'rinib turadi, lekin buyurtma ham, stol bron ham
   * qabul qilinmaydi. Sabab ixtiyoriy (80 belgigacha). Bloklashdan farqi: bloklash butunlay yashiradi.
   */
  const toggleClosure = async (r) => {
    if (busyId) return;
    const before = { manualClosed: Boolean(r.manualClosed), closedReason: r.closedReason || '' };
    const rollback = () => patchRow(r._id, before);
    if (r.manualClosed) {
      if (!await confirm({ title: `"${r.name}" qayta ochilsinmi?`, content: 'Mijozlar yana buyurtma va bron qila oladi.', okText: 'Ochish', tone: 'success' })) return;
      await act(r, async () => {
        patchRow(r._id, { manualClosed: false, closedReason: '' });
        await adminApi.setClosure(r._id, false);
      }, 'Qayta ochildi', rollback);
      return;
    }
    const res = await confirm({
      title: `"${r.name}" vaqtincha yopilsinmi?`,
      content: 'Taomlari mijozga ko‘rinib turadi, lekin buyurtma va bron qabul qilinmaydi. Qayta ochmaguncha yopiq turadi.',
      input: true, allowEmpty: true, maxLength: 80, inputPlaceholder: 'Qisqa sabab, masalan: Texnik ishlar (ixtiyoriy)',
      okText: 'Yopish', tone: 'warning',
    });
    if (!res) return;
    await act(r, async () => {
      patchRow(r._id, { manualClosed: true, closedReason: (res.value || '').trim() });
      const out = fromServer(await adminApi.setClosure(r._id, true, res.value || ''));
      if (out.closedReason !== undefined) patchRow(r._id, { closedReason: out.closedReason });
    }, 'Vaqtincha yopildi', rollback);
  };

  const remove = async (r) => {
    if (!await confirm({ title: `"${r.name}" o'chirilsinmi? Akkaunt ham o'chadi.`, tone: 'danger', okText: "O'chirish" })) return;
    await act(r, async () => {
      await adminApi.deleteRestaurant(r._id);
      setList((prev) => prev.filter((x) => x._id !== r._id));
      setMoreId(null);
    }, 'O‘chirildi');
  };

  const resetPass = async (r) => {
    const p = await confirmWithReason(`"${r.name}" uchun yangi parol:`);
    if (!p) return;
    await act(r, () => adminApi.resetPassword(r._id, p), 'Parol yangilandi');
  };

  const districts = useDistricts();
  const [allDistricts, setAllDistricts] = useState(false);
  const [sheet, setSheet] = useState(null); // 'filter' | 'sort'
  const [moreId, setMoreId] = useState(null);
  const more = list.find((r) => r._id === moreId);

  const stats = countStats(list);
  const countByDistrict = new Map();
  list.forEach((r) => countByDistrict.set(r.district || 'pop', (countByDistrict.get(r.district || 'pop') || 0) + 1));
  const sortedDistricts = [...districts].sort((a, b) => (countByDistrict.get(b.id) || 0) - (countByDistrict.get(a.id) || 0));
  // Yopiq turgan ro'yxatda faqat muassasasi bor (yoki tanlangan) tumanlar; tugma bilan hammasi ochiladi
  const chips = allDistricts ? sortedDistricts : sortedDistricts.filter((d) => countByDistrict.get(d.id) || d.id === prefs.district);
  const filtered = useMemo(() => filterAndSort(list, prefs, orderCounts), [list, prefs, orderCounts]);
  const activeFilters = (prefs.status !== 'all') + (prefs.type !== 'all');
  const restricted = list.filter((r) => r.paymentMode && r.paymentMode !== 'all').length;
  const clearAll = () => set({ q: '', district: '', status: 'all', type: 'all' });

  const chipCls = (on) => `press flex h-11 flex-none snap-start items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-medium ${
    on ? 'bg-[#ffa514] text-[#2c1400] shadow-[0_4px_10px_-4px_rgba(255,140,0,.6)]' : 'border border-line bg-surface text-ink'}`;
  const countCls = (on) => `rounded-full px-2 py-0.5 text-[11px] tabular-nums ${on ? 'bg-white/45' : 'bg-[#f4f0ea]'}`;

  return (
    <div className="min-w-0 flex-1 bg-[#f8f4ef]">
      {/* Telefonda qo'ng'ir sarlavhaning davomi: yumaloq yuqori burchakli och varaq */}
      <div className="bg-[#4a2410] lg:hidden" aria-hidden="true"><div className="h-6 rounded-t-[28px] bg-[#f8f4ef]" /></div>

      <div className="mx-auto max-w-6xl px-3.5 pb-4 sm:px-6 lg:pt-6">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[18px] font-bold leading-tight text-ink sm:text-2xl">Mening muassasalarim</h1>
            <p className="mt-0.5 text-[12.5px] text-muted">Restoran, kafe va do‘konlar</p>
          </div>
          <button type="button" data-testid="add-btn" onClick={() => navigate('/restaurants/new')}
            className="press flex h-12 flex-none items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-gradient-to-b from-[#fb9415] to-[#ee7a00] px-3.5 text-[13.5px] font-semibold text-white shadow-[0_8px_16px_-8px_rgba(238,122,0,.8)]">
            <i className="ti ti-plus text-lg" />Yangi qo‘shish
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-4 gap-2 rounded-[22px] bg-surface p-2 shadow-[0_6px_18px_-10px_rgba(74,36,16,.25)]">
          {STATS.map((x) => (
            <button key={x.id} type="button" data-stat={x.id} aria-pressed={prefs.status === x.id} onClick={() => set({ status: prefs.status === x.id ? 'all' : x.id })}
              className={`press flex min-w-0 flex-col items-center rounded-2xl py-2.5 ${x.box} ${x.id !== 'all' && prefs.status === x.id ? 'ring-2 ring-[#4a2410]' : ''}`}>
              <span className="flex items-center gap-1.5">
                <i className={`ti ${x.icon} text-[20px] ${x.ic}`} />
                <span className="text-[19px] font-bold leading-none tabular-nums text-ink">{loading ? '…' : stats[x.id]}</span>
              </span>
              <span className={`mt-1 text-[12px] font-medium ${x.text}`}>{x.label}</span>
            </button>
          ))}
        </div>

        <div className="mt-3.5 flex gap-2">
          <label className="relative min-w-0 flex-1">
            <i className="ti ti-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-muted" />
            <input type="search" enterKeyHint="search" value={prefs.q} onChange={(e) => set({ q: e.target.value })} data-testid="search"
              placeholder="Nomi, login yoki manzil bo‘yicha qidirish" aria-label="Qidirish"
              className={`h-12 w-full rounded-2xl border border-line bg-surface pl-10 ${prefs.q ? 'pr-10' : 'pr-1'} text-[13px] text-ink shadow-sm placeholder:text-[12.5px] placeholder:text-muted focus:border-[#ffa514] focus:outline-none [&::-webkit-search-cancel-button]:hidden`} />
            {prefs.q && (
              <button type="button" onClick={() => set({ q: '' })} aria-label="Tozalash" className="press absolute right-0 top-0 flex h-12 w-11 items-center justify-center text-muted"><i className="ti ti-x" /></button>
            )}
          </label>
          <button type="button" data-testid="filter-btn" onClick={() => setSheet('filter')} aria-label={`Filtr${activeFilters ? `, ${activeFilters} ta tanlangan` : ''}`}
            className={`press relative flex h-12 w-12 flex-none items-center justify-center rounded-2xl border shadow-sm ${activeFilters ? 'border-[#ffa514] bg-[#fff1d6]' : 'border-line bg-surface'}`}>
            <i className="ti ti-adjustments-horizontal text-xl text-ink" />
            {activeFilters > 0 && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#ee7a00] text-[11px] font-bold text-white">{activeFilters}</span>}
          </button>
        </div>

        <div className="mt-3 flex items-start gap-2" data-testid="district-bar">
          <div className={`flex min-w-0 flex-1 gap-2 pb-1 ${allDistricts ? 'flex-wrap' : 'snap-x overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'}`}>
            <button type="button" aria-pressed={!prefs.district} onClick={() => set({ district: '' })} className={chipCls(!prefs.district)}>
              <i className="ti ti-map-pin text-base" />Barcha tumanlar<span className={countCls(!prefs.district)}>{list.length}</span>
            </button>
            {chips.map((d) => {
              const on = prefs.district === d.id;
              return (
                <button key={d.id} type="button" data-district={d.id} aria-pressed={on} onClick={() => set({ district: on ? '' : d.id })} className={chipCls(on)}>
                  <i className="ti ti-map-pin text-base" />{d.uz.replace(' tumani', '')}<span className={countCls(on)}>{countByDistrict.get(d.id) || 0}</span>
                </button>
              );
            })}
          </div>
          <button type="button" data-testid="district-more" aria-expanded={allDistricts} aria-label="Barcha tumanlarni ko‘rsatish" onClick={() => setAllDistricts((v) => !v)}
            className="press flex h-11 w-11 flex-none items-center justify-center rounded-2xl border border-line bg-surface">
            <i className={`ti ti-chevron-down text-lg transition-transform ${allDistricts ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-1.5">
          <div className="flex flex-none rounded-2xl bg-surface p-0.5 shadow-sm">
            {[['grid', 'ti-layout-grid', 'Kartalar ko‘rinishi'], ['list', 'ti-menu-2', 'Ro‘yxat ko‘rinishi']].map(([id, icon, label]) => (
              <button key={id} type="button" data-view={id} aria-label={label} aria-pressed={prefs.view === id} onClick={() => set({ view: id })}
                className={`press flex h-11 w-11 items-center justify-center rounded-[14px] transition-colors duration-200 ${prefs.view === id ? 'bg-[#ee7a00] text-white' : 'text-ink'}`}>
                <i className={`ti ${icon} text-xl`} />
              </button>
            ))}
          </div>
          {isMainAdmin && (
            <button type="button" data-testid="pay-mode-open" disabled={loading} onClick={() => setPayOpen(true)} aria-label={`To‘lov usuli${restricted ? `, ${restricted} tasida cheklangan` : ''}`}
              className="press relative flex h-12 flex-none items-center gap-1 rounded-2xl bg-surface px-2 text-[12px] font-medium text-ink shadow-sm">
              <i className="ti ti-wallet text-lg" />To‘lov
              {restricted > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white">{restricted}</span>}
            </button>
          )}
          <button type="button" data-testid="sort-btn" onClick={() => setSheet('sort')}
            className="press ml-auto flex h-12 min-w-0 items-center gap-1 rounded-2xl bg-surface px-2 text-[12px] font-medium text-ink shadow-sm">
            <i className="ti ti-arrows-sort flex-none text-lg" /><span className="truncate">{SORTS.find((s) => s.id === prefs.sort)?.label || SORTS[0].label}</span><i className="ti ti-chevron-down flex-none" />
          </button>
        </div>

        {err && (
          <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            <span className="min-w-0 break-words">{err}</span>
            <button type="button" onClick={() => load()} className="press h-11 flex-none rounded-lg bg-white px-3 font-medium">Qayta urinish</button>
          </div>
        )}

        {loading ? (
          <div className="mt-3.5 grid gap-3" aria-label="Yuklanmoqda">
            {[0, 1, 2].map((i) => <div key={i} className="h-36 animate-pulse rounded-[18px] bg-surface" />)}
          </div>
        ) : (
          <div key={prefs.view} className={`animate-fade mt-3.5 grid gap-3 ${prefs.view === 'grid' ? 'xl:grid-cols-2' : ''}`}>
            {filtered.length === 0 && !err && (
              <div className="col-span-full rounded-2xl border border-dashed border-[#d8cfc2] py-10 text-center text-sm text-muted">
                <i className="ti ti-search-off mb-2 block text-2xl" />
                {list.length === 0 ? 'Hozircha muassasa yo‘q. «Yangi qo‘shish» tugmasini bosing.' : 'Bu tanlov bo‘yicha muassasa topilmadi'}
                {list.length > 0 && <button type="button" onClick={clearAll} className="press mx-auto mt-3 block h-11 rounded-xl border border-line bg-surface px-4 text-ink">Filtrlarni tozalash</button>}
              </div>
            )}
            {filtered.map((r) => (
              <RestaurantCard key={r._id} r={r} view={prefs.view} district={districtName(districts, r.district || 'pop')}
                orders={orderCounts[r._id] || 0} pending={busyId === r._id}
                onToggle={() => toggleClosure(r)}
                onOpen={() => navigate(`/restaurants/${r._id}`)}
                onMenu={() => navigate(`/restaurants/${r._id}`)}
                onOrders={() => navigate(`/orders?restaurant=${r._id}`)}
                onSettings={() => navigate(`/restaurants/${r._id}/settings`)}
                onMore={() => setMoreId(r._id)} />
            ))}
          </div>
        )}
      </div>

      {payOpen && <PaymentModeSheet list={list} onClose={() => setPayOpen(false)} onDone={() => { setPayOpen(false); load(true); say('To‘lov usuli saqlandi'); }} />}

      {sheet === 'sort' && (
        <Sheet title="Saralash" onClose={() => setSheet(null)}>
          {SORTS.map((s) => (
            <button key={s.id} type="button" data-sort={s.id} onClick={() => { set({ sort: s.id }); setSheet(null); }}
              className={`press flex h-12 w-full items-center justify-between rounded-xl px-3 text-sm ${prefs.sort === s.id ? 'bg-[#fff1d6] font-semibold' : ''}`}>
              {s.label}{prefs.sort === s.id && <i className="ti ti-check text-lg text-[#c96a06]" />}
            </button>
          ))}
        </Sheet>
      )}

      {sheet === 'filter' && (
        <Sheet title="Filtr" onClose={() => setSheet(null)}>
          <p className="mb-2 text-sm font-semibold">Holati</p>
          <div className="flex flex-wrap gap-2">
            {STATS.map((x) => <button key={x.id} type="button" data-status={x.id} aria-pressed={prefs.status === x.id} onClick={() => set({ status: x.id })} className={chipCls(prefs.status === x.id)}>{x.id === 'all' ? 'Hammasi' : x.label}</button>)}
          </div>
          <p className="mb-2 mt-4 text-sm font-semibold">Turi</p>
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([id, label]) => <button key={id} type="button" data-type={id} aria-pressed={prefs.type === id} onClick={() => set({ type: id })} className={chipCls(prefs.type === id)}>{label}</button>)}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => set({ status: 'all', type: 'all' })} className="press h-12 rounded-xl border border-line text-sm font-medium">Tozalash</button>
            <button type="button" onClick={() => setSheet(null)} className="press h-12 rounded-xl bg-[#ee7a00] text-sm font-semibold text-white">{filtered.length} tasini ko‘rsatish</button>
          </div>
        </Sheet>
      )}

      {more && (
        <Sheet title={more.name} onClose={() => setMoreId(null)}>
          <dl className="divide-y divide-line text-sm">
            {[['Tuman', districtName(districts, more.district || 'pop')], ['Manzil', more.address], ['Login', more.ownerLogin],
              ['Oshxona', more.cuisine], ['Ish vaqti', more.openTime && more.closeTime ? `${more.openTime} – ${more.closeTime}` : ''],
              ['Hozir', openState(more) === 'open' ? 'Ochiq' : 'Yopiq'], ['Faol buyurtmalar', String(orderCounts[more._id] || 0)]]
              .filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2"><dt className="flex-none text-muted">{k}</dt><dd className="min-w-0 break-words text-right text-ink">{v}</dd></div>
              ))}
          </dl>
          <div className="mt-3 grid gap-2">
            {normalizePhone(more.phone) && (
              <a href={`tel:${normalizePhone(more.phone).tel}`} data-testid="call-btn" className="press flex h-12 items-center justify-center gap-2 rounded-xl bg-green-600 text-sm font-semibold text-white">
                <i className="ti ti-phone-call text-lg" />{normalizePhone(more.phone).pretty}
              </a>
            )}
            <button type="button" onClick={() => navigate(`/restaurants/${more._id}`)} className="press h-12 rounded-xl border border-line text-sm font-medium">Menyu va bronlar</button>
            <button type="button" data-testid="block-btn" disabled={busyId === more._id} onClick={() => toggleBlock(more)} className="press h-12 rounded-xl border border-line text-sm font-medium disabled:opacity-50">
              <i className="ti ti-ban mr-1.5" />{more.isBlocked ? 'Blokdan chiqarish' : 'Bloklash'}
            </button>
            <button type="button" data-testid="pass-btn" disabled={busyId === more._id} onClick={() => resetPass(more)} className="press h-12 rounded-xl border border-line text-sm font-medium disabled:opacity-50">
              <i className="ti ti-key mr-1.5" />Parolni almashtirish
            </button>
            <button type="button" data-testid="delete-btn" disabled={busyId === more._id} onClick={() => remove(more)} className="press h-12 rounded-xl border border-red-200 text-sm font-medium text-red-600 disabled:opacity-50">
              <i className="ti ti-trash mr-1.5" />O‘chirish
            </button>
          </div>
        </Sheet>
      )}

      <Toast toast={toast} />
    </div>
  );
}
