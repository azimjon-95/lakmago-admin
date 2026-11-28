import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi } from '@/api';
import { getSocket, joinAdmin } from '@/lib/socket';
import { KIND_LABEL } from './restaurantMeta';
import { confirm, confirmWithReason, notify } from '@/components/ui/confirm';
import { Expandable } from '@/components/Expandable';
import { useDistricts, districtName } from '@/components/delivery/districts';



// Do'kon kategoriyalari — server services/storeRules.js bilan bir xil
const STORE_CATEGORIES = ['magazin_oziq', 'magazin_meva', 'magazin'];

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

export function RestaurantsPage() {
  const [list, setList] = useState([]);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [q, setQ] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();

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

  /*
   * Amaldan keyin ro'yxatni QAYTA YUKLAMAYMIZ — faqat o'sha kartaning maydonlarini joyida yangilaymiz
   * (server javobi bo'lsa u bilan, bo'lmasa o'zimiz bilgan o'zgarish bilan). Shunda skroll joyida turadi,
   * boshqa kartalar qayta chizilmaydi. Xato bo'lsa — hech narsa o'zgarmaydi va sabab ko'rsatiladi.
   */
  const patchRow = (id, fields) => setList((prev) => prev.map((x) => (x._id === id ? { ...x, ...fields } : x)));
  const [busyId, setBusyId] = useState(null);
  // Raqami ochib ko'rsatilgan kartalar (bosilganda ochiladi, qayta bosilsa yopiladi)
  const [shownPhones, setShownPhones] = useState(() => new Set());
  const togglePhone = (id) => setShownPhones((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const act = async (r, run) => {
    if (busyId) return;
    setBusyId(r._id);
    try { await run(); } catch (e) { notify({ title: 'Amal bajarilmadi', content: e?.message || 'Qayta urinib ko‘ring', tone: 'danger' }); } finally { setBusyId(null); }
  };
  const fromServer = (res) => (res && typeof res === 'object' && !Array.isArray(res) ? res : {});

  const toggleBlock = async (r) => {
    const action = r.isBlocked ? 'blokdan chiqarish' : 'BLOKLASH';
    const warn = r.isBlocked ? '' : ' Bloklansa mijozlarga taomlari bilan ko‘rinmaydi.';
    if (!await confirm({ title: `"${r.name}" ${action}?${warn}`, tone: r.isBlocked ? 'default' : 'danger', okText: r.isBlocked ? 'Chiqarish' : 'Bloklash' })) return;
    await act(r, async () => {
      await adminApi.toggleBlock(r._id, !r.isBlocked);
      patchRow(r._id, { isBlocked: !r.isBlocked });
    });
  };

  /*
   * VAQTINCHA YOPISH (Lokma admini): taomlar mijozga ko'rinib turadi, lekin buyurtma ham, stol bron ham
   * qabul qilinmaydi. Sabab ixtiyoriy (80 belgigacha) — kartada "Yopiq · sabab" ko'rinadi.
   * "Faol/Bloklash'dan FARQI: bloklash restoranni mijozlardan butunlay yashiradi.
   */
  const toggleClosure = async (r) => {
    if (r.manualClosed) {
      if (!await confirm({ title: `"${r.name}" qayta ochilsinmi?`, content: 'Mijozlar yana buyurtma va bron qila oladi.', okText: 'Ochish', tone: 'success' })) return;
      await act(r, async () => {
        await adminApi.setClosure(r._id, false);
        patchRow(r._id, { manualClosed: false, closedReason: '' });
      });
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
      const out = fromServer(await adminApi.setClosure(r._id, true, res.value || ''));
      patchRow(r._id, { manualClosed: true, closedReason: out.closedReason ?? (res.value || '').trim() });
    });
  };

  const remove = async (r) => {
    if (!await confirm({ title: `"${r.name}" o'chirilsinmi? Akkaunt ham o'chadi.`, tone: 'danger', okText: "O'chirish" })) return;
    await act(r, async () => {
      await adminApi.deleteRestaurant(r._id);
      setList((prev) => prev.filter((x) => x._id !== r._id));
    });
  };

  const resetPass = async (r) => {
    const p = await confirmWithReason(`"${r.name}" uchun yangi parol:`);
    if (!p) return;
    await act(r, async () => {
      await adminApi.resetPassword(r._id, p);
      notify({ title: 'Parol yangilandi', tone: 'success' });
    });
  };

  /*
   * Nom bo'yicha qidiruv — mahalliy filtr, so'rov yubormaydi.
   *
   * Ro'yxat kam sonli (odatda o'nlab, yuzlab emas) va socket
   * orqali jonli yangilanadi (yuqorida) — server bilan
   * sinxronlashtirish uchun so'rov qilish bu yerda ortiqcha
   * murakkablik bo'lardi.
   *
   * Login bo'yicha ham qidiriladi: admin ko'pincha "kim ega"
   * degan savol bilan qidiradi, nomni emas.
   */
  const norm = (s) => String(s || '').toLowerCase().trim();
  const query = norm(q);
  /*
   * Ikki bo'lim: Restoranlar (standart) va Market (do'konlar).
   * Do'kon qoidasi server bilan BIR XIL (lakmago-server services/storeRules.js):
   * turi "Magazin" (kind='shop') yoki kategoriyasi oziq-ovqat do'koni / meva-sabzavot.
   * Tanlangan bo'lim URL'da (?tab=market) — orqaga qaytganda saqlanadi.
   */
  const isStoreRow = (r) => r.kind === 'shop' || STORE_CATEGORIES.includes(r.category);
  const tab = searchParams.get('tab') === 'market' ? 'market' : 'food';
  const setTab = (next) => {
    const p = new URLSearchParams(searchParams);
    if (next === 'market') p.set('tab', 'market'); else p.delete('tab');
    setSearchParams(p, { replace: true });
  };
  const storeCount = list.filter(isStoreRow).length;
  const tabList = list.filter((r) => (tab === 'market' ? isStoreRow(r) : !isStoreRow(r)));
  /*
   * TUMAN FILTRI. Muassasaning tumani — `district` maydoni (har doim bor, standart 'pop'; kuryerlar ham shu
   * bo'yicha ishlaydi). Tanlov URL'da (?district=pop) — orqaga qaytganda saqlanadi. Sanoq joriy bo'lim
   * (Restoranlar/Market) ichida hisoblanadi.
   */
  const districts = useDistricts();
  const districtId = searchParams.get('district') || '';
  const setDistrict = (id) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('district', id); else next.delete('district');
    setSearchParams(next, { replace: true });
  };
  const distOf = (r) => r.district || 'pop';
  const countByDistrict = new Map();
  tabList.forEach((r) => countByDistrict.set(distOf(r), (countByDistrict.get(distOf(r)) || 0) + 1));
  // Muassasasi bor tumanlar oldinda, bo'shlari oxirida (xira)
  const sortedDistricts = [...districts].sort((a, b) => (countByDistrict.get(b.id) || 0) - (countByDistrict.get(a.id) || 0));
  const byDistrict = districtId ? tabList.filter((r) => distOf(r) === districtId) : tabList;
  const filtered = query
    ? byDistrict.filter((r) => norm(r.name).includes(query) || norm(r.ownerLogin).includes(query))
    : byDistrict;

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0">
      {/*
        MOBIL: sarlavha va "Qo'shish" bir qatorda, qidiruv
        pastda TO'LIQ kenglikda — bosh barmoq bilan urish uchun
        qulay maydon, mayda tugmalar orasiga siqilmagan.

        DESKTOP (sm:): uchtasi bitta qatorda. Qidiruv o'rtada,
        cheklangan kenglikda (max-w-xs) — sichqonli ekranda
        butun qatorni egallashi shart emas.
      */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
        <div className="flex items-center justify-between gap-3 sm:contents">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold text-ink">Muassasalar</h1>
            <p className="text-xs sm:text-sm text-muted mt-0.5">Restoran, kafe va magazinlarni boshqarish</p>
          </div>
          <button
            onClick={() => navigate('/restaurants/new')}
            className="bg-brand-400 text-brand-text font-medium px-4 py-2.5 rounded-xl hover:bg-brand-600 hover:text-white transition-colors flex items-center gap-2 flex-none whitespace-nowrap sm:order-3"
          >
            <i className="ti ti-plus" /> Yangi qo'shish
          </button>
        </div>

        <label className="relative flex-1 sm:max-w-xs sm:order-2">
          <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 text-muted text-base pointer-events-none" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nomi yoki login bo'yicha qidirish"
            className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-line bg-surface text-sm
                       text-ink placeholder:text-muted focus:outline-none focus:border-brand-400"
          />
          {q && (
            <button
              onClick={() => setQ('')}
              aria-label="Tozalash"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full
                         bg-canvas text-muted flex items-center justify-center hover:bg-line"
            >
              <i className="ti ti-x text-xs" />
            </button>
          )}
        </label>
      </div>

      {/* Bo'limlar: Restoranlar | Market */}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 sm:inline-grid sm:w-auto">
        {[
          { key: 'food', label: 'Restoranlar', icon: 'ti-tools-kitchen-2', count: list.length - storeCount },
          { key: 'market', label: 'Market', icon: 'ti-basket', count: storeCount },
        ].map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={() => setTab(x.key)}
            className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === x.key ? 'bg-brand-400 text-brand-text shadow-sm' : 'text-muted hover:text-ink hover:bg-canvas'}`}
          >
            <i className={`ti ${x.icon} text-base`} />
            {x.label}
            <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === x.key ? 'bg-white/40' : 'bg-canvas'}`}>
              {loading ? '…' : x.count}
            </span>
          </button>
        ))}
      </div>

      {/* Tuman tanlash: bosilsa faqat shu tuman muassasalari chiqadi. Mobilda yon tomonga suriladi. */}
      <div className="mb-4 -mx-4 sm:mx-0" data-testid="district-bar">
        <div className="flex gap-2 overflow-x-auto px-4 sm:px-0 pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setDistrict('')}
            aria-pressed={!districtId}
            className={`snap-start flex-none flex items-center gap-1.5 rounded-full border px-3.5 h-10 text-sm font-medium transition-colors ${
              !districtId ? 'bg-brand-400 border-brand-400 text-brand-text shadow-sm' : 'bg-surface border-line text-muted hover:text-ink'}`}
          >
            <i className="ti ti-map-2 text-base" />
            Barcha tumanlar
            <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${!districtId ? 'bg-white/40' : 'bg-canvas'}`}>{tabList.length}</span>
          </button>
          {sortedDistricts.map((d) => {
            const n = countByDistrict.get(d.id) || 0;
            const on = districtId === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setDistrict(on ? '' : d.id)}
                aria-pressed={on}
                data-district={d.id}
                className={`snap-start flex-none flex items-center gap-1.5 rounded-full border px-3.5 h-10 text-sm font-medium whitespace-nowrap transition-colors ${
                  on ? 'bg-brand-400 border-brand-400 text-brand-text shadow-sm'
                    : n ? 'bg-surface border-line text-ink hover:bg-canvas' : 'bg-surface border-line text-muted/60 hover:bg-canvas'}`}
              >
                {d.uz.replace(' tumani', '')}
                <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-white/40' : 'bg-canvas'}`}>{n}</span>
              </button>
            );
          })}
        </div>
        {districtId && (
          <p className="mt-2 px-4 sm:px-0 text-xs text-muted">
            {districtName(districts, districtId)} — {byDistrict.length} ta muassasa
          </p>
        )}
      </div>

      {err && <div className="mb-4 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</div>}

      {loading ? (
        <div className="text-muted text-sm py-10 text-center">Yuklanmoqda...</div>
      ) : (
        <div className="grid gap-3">
          {tabList.length === 0 && (
            <div className="text-center text-muted text-sm py-12 border border-dashed border-line rounded-xl">
              {tab === 'market'
                ? 'Hozircha do‘kon yo‘q. Qo‘shishda turini "Magazin" yoki kategoriyasini "Oziq-ovqat do‘koni" tanlang.'
                : 'Hozircha restoran yo‘q. "Yangi qo‘shish" tugmasini bosing.'}
            </div>
          )}
          {tabList.length > 0 && filtered.length === 0 && (
            <div className="text-center text-muted text-sm py-12 border border-dashed border-line rounded-xl">
              <i className="ti ti-search-off text-2xl mb-2 block" />
              {q ? `"${q}" bo'yicha hech narsa topilmadi` : `${districtName(districts, districtId)}da hozircha muassasa yo‘q`}
              {districtId && (
                <button type="button" onClick={() => setDistrict('')} className="mt-3 mx-auto flex items-center gap-1.5 h-10 px-4 rounded-xl border border-line text-ink hover:bg-canvas text-sm">
                  Barcha tumanlar
                </button>
              )}
            </div>
          )}
          {filtered.map((r) => {
            const busy = busyId === r._id;
            const accent = r.isBlocked ? 'border-l-red-400' : r.manualClosed ? 'border-l-amber-400' : r.isActive ? 'border-l-green-400' : 'border-l-gray-300';
            return (
            <div
              key={r._id}
              data-testid="rest-card"
              className={`bg-surface border border-line border-l-4 ${accent} rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3.5 lg:gap-4 min-w-0 overflow-hidden transition-opacity ${busy ? 'opacity-60 pointer-events-none' : ''} ${!r.isActive && !r.isBlocked ? 'bg-canvas/50' : ''}`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="w-12 h-12 rounded-2xl bg-brand-50 flex items-center justify-center flex-none">
                  <i className={`ti ${r.icon || 'ti-building-store'} text-2xl text-brand-600`} />
                </div>
                <div className="flex-1 min-w-0">
                  <button
                    onClick={() => navigate(`/restaurants/${r._id}`)}
                    className="font-semibold text-ink text-base leading-snug break-words text-left hover:text-brand-600 transition-colors"
                  >
                    {r.name}
                  </button>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 flex-none">
                      {KIND_LABEL[r.kind] || 'Restoran'}
                    </span>
                    {r.isBlocked ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-100 text-red-600 font-medium flex-none">🚫 Bloklangan</span>
                    ) : r.isActive ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-green-50 text-green-700 flex-none">Faol</span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 flex-none">Yashirin</span>
                    )}
                    {r.manualClosed && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium max-w-full break-words" data-testid="closed-badge">
                        ⏸ Yopiq{r.closedReason ? ` · ${r.closedReason}` : ''}
                      </span>
                    )}
                  </div>
                  <Expandable
                    text={r.cuisine}
                    className="text-sm text-muted mt-1.5 break-words"
                  />
                  <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-muted mt-1.5">
                    <span className="inline-flex items-center gap-1"><i className="ti ti-map-pin text-[13px]" />{districtName(districts, r.district || 'pop')}</span>
                    {r.ownerLogin && (
                      <span className="inline-flex items-center gap-1 break-all"><i className="ti ti-user text-[13px]" /><span className="font-mono text-ink">{r.ownerLogin}</span></span>
                    )}
                  </div>
                  {(() => {
                    const ph = normalizePhone(r.phone);
                    if (!ph) {
                      return (
                        <div className="mt-2.5 flex items-center gap-2 h-10 px-3 rounded-xl border border-dashed border-line text-xs text-muted" data-testid="phone-empty">
                          <i className="ti ti-phone-off text-base" /> Telefon raqami kiritilmagan
                        </div>
                      );
                    }
                    const open = shownPhones.has(r._id);
                    return (
                      <div className="mt-2.5 flex items-stretch gap-2 max-w-sm" data-testid="phone-row">
                        <a
                          href={`tel:${ph.tel}`}
                          aria-label={`${r.name}ga qo‘ng‘iroq qilish`}
                          title="Qo‘ng‘iroq qilish"
                          data-testid="call-btn"
                          className="h-11 w-11 flex-none rounded-xl bg-green-500 text-white flex items-center justify-center shadow-sm hover:bg-green-600 active:scale-95 transition"
                        >
                          <i className="ti ti-phone-call text-xl" />
                        </a>
                        <button
                          type="button"
                          onClick={() => togglePhone(r._id)}
                          aria-expanded={open}
                          data-testid="phone-toggle"
                          className={`flex-1 min-w-0 h-11 px-3 rounded-xl border flex items-center justify-between gap-2 text-sm transition active:scale-[.99] ${open ? 'border-green-300 bg-green-50 text-green-800' : 'border-line bg-surface text-muted hover:bg-canvas'}`}
                        >
                          <span className={`truncate ${open ? 'font-semibold tabular-nums tracking-wide select-all' : ''}`}>
                            {open ? ph.pretty : 'Raqamni ko‘rsatish'}
                          </span>
                          <i className={`ti ${open ? 'ti-eye-off' : 'ti-eye'} text-base flex-none`} />
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/*
                Amallar. MOBIL: ikki katta (44px) holat tugmasi matn bilan — bosh barmoqqa qulay; ularning ostida
                qolgan to'rt amal teng kenglikda. DESKTOP: bitta qatorda.
              */}
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:flex-none">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => toggleBlock(r)}
                    title={r.isBlocked ? 'Blokdan chiqarish' : 'Bloklash'}
                    data-testid="block-btn"
                    className={`h-11 px-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 active:scale-[.98] transition ${r.isBlocked ? 'border-red-300 bg-red-50 text-red-600' : 'border-line text-ink hover:bg-canvas'}`}
                  >
                    <i className={`ti ${r.isBlocked ? 'ti-ban' : 'ti-shield-x'} text-base`} />
                    {r.isBlocked ? 'Blokdan chiqarish' : 'Bloklash'}
                  </button>
                  <button
                    onClick={() => toggleClosure(r)}
                    title={r.manualClosed ? 'Qayta ochish (buyurtma va bron yana qabul qilinadi)' : 'Vaqtincha yopish (taomlar ko‘rinadi, buyurtma va bron yo‘q)'}
                    aria-label={r.manualClosed ? 'Qayta ochish' : 'Vaqtincha yopish'}
                    data-testid="closure-btn"
                    className={`h-11 px-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 active:scale-[.98] transition ${r.manualClosed ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-line text-ink hover:bg-canvas'}`}
                  >
                    <i className={`ti ${r.manualClosed ? 'ti-lock' : 'ti-lock-open'} text-base`} />
                    {r.manualClosed ? 'Ochish' : 'Yopish'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 lg:flex">
                  <button
                    onClick={() => navigate(`/restaurants/${r._id}/settings`)}
                    title="Sozlamalar (ish tartibi, xizmat haqi, bron)"
                    aria-label="Sozlamalar"
                    className="h-11 lg:w-11 rounded-xl border border-line hover:bg-canvas flex items-center justify-center text-muted active:scale-[.98] transition"
                  >
                    <i className="ti ti-settings text-lg" />
                  </button>
                  <button
                    onClick={() => resetPass(r)}
                    title="Parolni almashtirish"
                    aria-label="Parolni almashtirish"
                    className="h-11 lg:w-11 rounded-xl border border-line hover:bg-canvas flex items-center justify-center text-muted active:scale-[.98] transition"
                  >
                    <i className="ti ti-key text-lg" />
                  </button>
                  <button
                    onClick={() => remove(r)}
                    title="O'chirish"
                    aria-label="O'chirish"
                    className="h-11 lg:w-11 rounded-xl border border-line hover:bg-red-50 hover:border-red-200 flex items-center justify-center text-red-500 active:scale-[.98] transition"
                  >
                    <i className="ti ti-trash text-lg" />
                  </button>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

