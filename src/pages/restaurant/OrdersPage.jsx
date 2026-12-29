import { useState, useEffect, useCallback, useRef } from 'react';
import { RefusalModal } from '@/components/RefusalModal';
import { RejectReasonModal } from '@/components/RejectReasonModal';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { panelApi } from '@/api';
import { getSocket, joinRestaurant } from '@/lib/socket';
import { useAuth } from '@/store/auth';
import { confirm } from '@/components/ui/confirm';
import { resolveNotification } from '@/lib/notificationCenter';
import { Img } from '@/components/Img';
import { useTempFlag, useTempValue } from '@/hooks/useTempFlag';
import { OrdersBillingTabs } from '@/components/restaurant/OrdersBillingTabs';
import { LokmaCourierBar } from '@/components/restaurant/LokmaCourierBar';
import { LokmaPromos } from '@/components/restaurant/LokmaPromos';
import { DeviceFarNote } from '@/components/restaurant/DeviceFarNote';

const som = (n) => (n ?? 0).toLocaleString('ru-RU').replace(/,/g, ' ');

/*
 * Status oqimi SODDALASHTIRILDI (talab bo'yicha): restoran uchun
 * FAQAT 3 ta amal tugmasi — "tayyorlanmoqda" kabi oraliq
 * bosqichlar YO'Q.
 *
 *   pending  → (Qabul qildim)      → accepted
 *   accepted → (Taom tayyor)       → ready      [preparing CHETLAB OTILADI]
 *   ready    → (Kuryer olib ketdi) → delivering
 *
 * 'preparing' Order modelida hali ham mavjud enum qiymati —
 * MUVOZANATSIZLIK BO'LMASLIGI uchun sxemadan olib tashlanmadi
 * (eski buyurtmalar shu holatda qolgan bo'lishi mumkin), lekin
 * ENDI hech qanday tugma orqali bu holatga o'tilmaydi va undan
 * "Taom tayyor" bosilsa to'g'ridan-to'g'ri 'ready'ga o'tadi
 * (pastdagi getNextStatus() orqali).
 */
const flow = {
  pending: { label: 'Yangi buyurtma', color: '#E24B4A', next: 'accepted', nextLabel: 'Qabul qildim', glow: true },
  accepted: { label: 'Qabul qilindi', color: '#EF9F27', next: 'ready', nextLabel: 'Taom tayyor' },
  // Eski buyurtmalar hali shu holatda bo'lishi mumkin — ko'rsatiladi,
  // lekin bu holatga YANGI o'tish yo'q (yuqoridagi accepted endi
  // to'g'ridan-to'g'ri 'ready'ga o'tadi)
  preparing: { label: 'Tayyorlanmoqda', color: '#6BA8F0', next: 'ready', nextLabel: 'Taom tayyor' },
  ready: { label: 'Tayyor', color: '#5DCAA5', next: 'delivering', nextLabel: 'Kuryer olib ketdi' },
  delivering: { label: 'Kuryer yo‘lda', color: '#9B8FE0', next: null, nextLabel: 'Mijoz qabul qilishini kuting' },
  delivered: { label: 'Yetkazildi', color: '#5DCAA5', next: null },
  cancelled: { label: 'Bekor qilindi', color: '#9A9A96', next: null },
};

/*
 * OLIB KETISH uchun alohida matnlar.
 *
 * Ilgari `flow` fulfillment'ni hisobga olmasdi va mijoz o'zi
 * olib ketadigan buyurtmada ham "Kuryer olib ketdi" chiqardi —
 * hech qanday kuryer yo'q bo'lsa ham. Xodim chalkashardi.
 *
 * Holatlar o'zgarmaydi (server bir xil), faqat MATN boshqa:
 * bazani ikkiga bo'lish o'rniga ko'rinishni moslaymiz.
 */
const PICKUP_FLOW = {
  ready: { nextLabel: 'Mijoz olib ketdi' },
  // nextLabel ATAYLAB tozalanadi: next=null bo'lgani uchun
  // tugma chizilmaydi, lekin qoldiq matn boshqa joyda
  // ishlatilib qolmasin ("mijoz qabul qilishini kuting" —
  // olib ketishda mijoz allaqachon qabul qilgan)
  delivering: { label: 'Olib ketildi', nextLabel: null },
  delivered: { label: 'Olib ketildi', nextLabel: null },
};

const isPickup = (o) => o.fulfillment === 'pickup';

/** Holat ma'lumoti — olib ketish bo'lsa matnlar almashadi. */
function metaOf(o) {
  const base = flow[o.status] || {};
  if (!isPickup(o)) return base;
  return { ...base, ...(PICKUP_FLOW[o.status] || {}) };
}

const ORDERS_KEY = ['panel', 'orders'];

export function RestaurantOrdersPage() {
  const restaurant = useAuth((s) => s.restaurant);
  const [flashId, flashOrder] = useTempValue(5000);
  const knownIds = useRef(new Set());
  const qc = useQueryClient();

  /*
   * REACT QUERY (2026-08 optimizatsiya).
   *
   * Avval useState + setInterval(25s) edi — sahifadan chiqib
   * qaytilsa ro'yxat NOLDAN yuklanardi (bo'sh ekran + kutish).
   * Endi kesh bor: qaytganda darhol ko'rinadi.
   *
   * MUHIM: optimistik yangilashlar (buyurtma holatini o'zgartirish)
   * saqlab qolindi. Buning uchun `setOrders` nomi o'zgartirilmadi —
   * u endi React Query keshiga yozadi. Shu tufayli quyidagi 5 ta
   * chaqiruv joyi O'ZGARISHSIZ ishlaydi: kod o'zgarishi minimal,
   * xato ehtimoli kam.
   */
  const { data: ordersRaw, isLoading: loading } = useQuery({
    queryKey: ORDERS_KEY,
    queryFn: async () => {
      const data = await panelApi.getOrders();
      // Server kutilmagan shakl qaytarsa sahifa yiqilmasin
      const list = Array.isArray(data) ? data : [];
      list.forEach((o) => knownIds.current.add(o._id));
      return list;
    },
    /*
     * ZAXIRA polling (30s -> 120s).
     *
     * Socket allaqachon ASOSIY manba: 'order:new' va
     * 'order:update' keshni to'g'ridan-to'g'ri yangilaydi
     * (pastda), API qayta chaqirilmaydi. Ya'ni 30 soniya
     * hech narsa qo'shmasdi — u faqat socket butunlay
     * uzilib qolgan holat uchun kerak.
     */
    refetchInterval: () => (getSocket().connected ? 120_000 : 15_000),   // soket uzilgan (zaif internet) — tez-tez
  });
  const orders = Array.isArray(ordersRaw) ? ordersRaw : [];

  // Keshga yozuvchi shim — eski setOrders(...) chaqiruvlari bilan
  // bir xil imzo (qiymat yoki funksiya qabul qiladi)
  const setOrders = useCallback((updater) => {
    qc.setQueryData(ORDERS_KEY, (prev = []) => (
      typeof updater === 'function' ? updater(prev) : updater
    ));
  }, [qc]);

  const load = useCallback(() => {
    qc.invalidateQueries({ queryKey: ORDERS_KEY });
  }, [qc]);

  useEffect(() => {
    load();
    const socket = getSocket();
    joinRestaurant(restaurant?._id);

    const onNew = (order) => {
      setOrders((prev) => {
        if (prev.find((o) => o._id === order._id)) return prev;
        return [order, ...prev];
      });
      // Ovoz endi markaziy bildirishnoma tizimida (lib/notificationCenter).
      // Bu yerda faqat kartani yoritamiz.
      if (!knownIds.current.has(order._id)) {
        knownIds.current.add(order._id);
        flashOrder(order._id);
      }
    };
    /*
     * BIRLASHTIRISH, almashtirish emas: server ba'zan qisqa bo'lak yuboradi
     * ({ _id, status } — kuryer topshirdi; { _id, isPaid } — naqd avto-to'landi).
     * Almashtirilsa karta mijoz, taom va summalarini yo'qotib, keyingi ro'yxat
     * yangilanishigacha (120 s) bo'sh qolardi. To'liq buyurtmada natija avvalgidek.
     */
    const onUpdate = (order) => {
      setOrders((prev) => prev.map((o) => (o._id === order._id ? { ...o, ...order } : o)));
    };
    // Uzilish paytida kelgan buyurtmalar ulanish tiklanishi bilan ro'yxatga chiqadi (avval 2 daqiqagacha ko'rinmasdi)
    socket.on('connect', load);
    socket.on('order:new', onNew);
    socket.on('order:update', onUpdate);

    // Polling YO'Q — React Query o'zi refetchInterval bilan
    // yangilaydi (yuqorida, 120s). Avval bu yerda alohida
    // setInterval(25s) bor edi; React Query qo'shilgach ikkalasi
    // birga ishlab, so'rovlar IKKI BARAVAR ko'p ketardi.
    return () => {
      socket.off('connect', load);
      socket.off('order:new', onNew);
      socket.off('order:update', onUpdate);
    };
  }, [restaurant]);

  // Ayni paytda so'rov ketayotgan buyurtmalar — takror bosishni bloklaydi
  const [busyIds, setBusyIds] = useState(() => new Set());

  const advance = async (o) => {
    const next = flow[o.status]?.next;
    if (!next) return;
    // Tugma ikki marta bosilsa ikkinchi so'rov ketmaydi
    if (busyIds.has(o._id)) return;
    setBusyIds((prev) => new Set(prev).add(o._id));

    // Optimistik yangilash
    setOrders((prev) => prev.map((x) => (x._id === o._id ? { ...x, status: next } : x)));
    // Bildirishnoma panelida alohida bosish shart emas — bu
    // yerda haqiqiy amal bajarilishi bilan u ham yopiladi va
    // ovoz to'xtaydi
    resolveNotification('order', o._id, 'ACCEPTED');
    try {
      await panelApi.updateOrderStatus(o._id, next);
    } catch {
      load();
    } finally {
      setBusyIds((prev) => {
        const n = new Set(prev);
        n.delete(o._id);
        return n;
      });
    }
  };

  

  /*
   * Rad etish (qabul qilinmagan buyurtma) — sabab tanlanadi va buyurtmaga yoziladi
   * ("Mijoz telefonga javob bermadi", "Mijoz tasdiqlamadi" va h.k. — restoran boti bilan bir xil ro'yxat).
   */
  const [rejecting, setRejecting] = useState(null);
  const cancel = (o) => setRejecting(o);
  const doReject = async (o, reason) => {
    setRejecting(null);
    setOrders((prev) => prev.map((x) => (x._id === o._id ? { ...x, status: 'cancelled' } : x)));
    resolveNotification('order', o._id, 'CANCELLED');
    try { await panelApi.updateOrderStatus(o._id, 'cancelled', reason); } catch { load(); }
  };

  // Kuryerga yuborish — modal ochiladi, haqiqiy yuborish shu
  // modal ichida (CourierDispatchModal)
  const [dispatchingOrder, setDispatchingOrder] = useState(null);
  /*
   * Yetkazish rejimi (LokmaGo admini belgilaydi): 'own' | 'lokma' | 'both'. Eski serverda endpoint yo'q (404) —
   * unda hech narsa o'zgarmaydi (kartada qo'shimcha blok chiqmaydi).
   */
  const { data: courierCfg } = useQuery({
    queryKey: ['panel-courier-settings'],
    queryFn: () => panelApi.getCourierSettings(),
    staleTime: 20 * 1000,
    // lokma/both: kuryer smenada bormi — har 30 s (yo'q bo'lsa yangi buyurtmalarni restoran o'zi yetkazadi)
    refetchInterval: (q) => (q.state.data?.courierNow ? 30 * 1000 : false),
    retry: false,
  });
  // "Mijoz rad etdi" oynasi
  const [refusing, setRefusing] = useState(null);

  // Faol buyurtmalar tepada, yakunlangan/bekor pastda
  const active = orders.filter((o) => !['delivered', 'cancelled'].includes(o.status));
  const done = orders.filter((o) => ['delivered', 'cancelled'].includes(o.status));
  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0">
      <CourierNowBanner cfg={courierCfg} />
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold text-ink flex items-center gap-2 flex-wrap">
            Buyurtmalar
            {pendingCount > 0 && (
              <span className="text-xs font-semibold bg-red-500 text-white px-2 py-0.5 rounded-full animate-pulse">
                {pendingCount} yangi
              </span>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-0.5 truncate">{restaurant?.name}</p>
        </div>
        <div className="flex flex-none items-center gap-3">
          {/*
            Ovoz tugmasi endi shu yerda emas — markaziy
            bildirishnoma panelida (qo'ng'iroq belgisi →
            Sozlamalar). Bu yerdagisi haqiqiy ovozga bog'liq
            emas edi, faqat chalkashlik keltirardi.
          */}
          <span className="flex items-center gap-2 text-sm text-green-600">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /> Jonli
          </span>
        </div>
      </div>

      <LokmaPromos />
      <OrdersBillingTabs />

      {loading ? (
        <div className="text-muted text-sm py-10 text-center">Yuklanmoqda...</div>
      ) : (
        <>
          <div className="grid gap-3">
            {active.length === 0 && (
              <div className="text-center text-muted text-sm py-12 border border-dashed border-line rounded-xl">
                Faol buyurtma yo'q. Yangi buyurtma kelganda signal chalinadi va shu yerda ko'rinadi.
              </div>
            )}
            {active.map((o) => (
              <OrderCard key={o._id} order={o} flash={flashId === o._id} busy={busyIds.has(o._id)} onAdvance={advance} onCancel={cancel} onDispatch={setDispatchingOrder} onRefuse={setRefusing} courierMode={courierCfg?.courierMode} onReload={load} />
            ))}
          </div>

          {done.length > 0 && (
            <>
              <div className="text-sm font-medium text-muted mt-6 mb-3">Yakunlangan</div>
              <div className="grid gap-2">
                {done.slice(0, 10).map((o) => (
                  <div key={o._id} className="bg-surface border border-line rounded-xl p-3 flex items-center gap-3 opacity-70">
                    <span className="text-xs px-2 py-0.5 rounded-full flex-none" style={{ background: `${flow[o.status]?.color}20`, color: flow[o.status]?.color }}>
                      {flow[o.status]?.label}
                    </span>
                    <span className="text-sm text-ink truncate flex-1 min-w-0">{o.items?.map((i) => `${i.name}×${i.quantity}`).join(', ')}{o.bonusItems?.length > 0 && <span className="text-amber-700"> · 🎁 {o.bonusItems.map((g) => g.itemName).join(', ')}</span>}</span>
                    <span className="text-sm font-medium text-ink flex-none whitespace-nowrap">{som(o.total)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {rejecting && (
        <RejectReasonModal order={rejecting} onClose={() => setRejecting(null)} onPick={(reason) => doReject(rejecting, reason)} />
      )}
      {refusing && (
        <RefusalModal
          order={refusing}
          onClose={() => setRefusing(null)}
          onSent={(r) => {
            // Standart rejimda server buyurtmani DARHOL bekor qiladi va yangi `status` ni qaytaradi (eski server — qaytarmaydi)
            setOrders((prev) => prev.map((x) => (x._id === refusing._id ? { ...x, cancelRequest: r.cancelRequest, ...(r.status ? { status: r.status } : {}) } : x)));
            setRefusing(null);
          }}
        />
      )}
      {dispatchingOrder && (
        <CourierDispatchModal
          order={dispatchingOrder}
          onClose={() => setDispatchingOrder(null)}
          onSent={() => { setDispatchingOrder(null); load(); }}
        />
      )}
    </div>
  );
}

/*
 * NAQD BUYURTMA — MIJOZ BILAN TASDIQLASH.
 * Restoran naqd buyurtmani mijoz bilan gaplashmasdan qabul qilib, taom tayyor bo'lganda
 * mijozni topa olmay qolardi (faqat naqdda). Shuning uchun YANGI naqd buyurtmada to'lov
 * turi katta ko'rsatiladi va "Qabul qildim" tepasida "mijoz bilan gaplashib tasdiqlatib
 * oling" yoziladi. Qabul qilish imkoni saqlanadi (xohlasa qabul qiladi).
 * "To'lov qabul qilindi" tugmasi YO'Q: naqd to'lov buyurtma yakunlanganda server
 * tomonidan AVTOMATIK "to'langan" bo'ladi.
 */
/**
 * LokmaGo kuryeri hozir bormi (faqat 'lokma'/'both' rejimi; server: services/courierAvailability.js).
 * Yo'q bo'lsa yangi buyurtmalar restoranning o'z narxida keladi va ularni restoran o'zi yetkazadi.
 */
export function CourierNowBanner({ cfg }) {
  const now = cfg?.courierNow;
  if (!now) return null;
  if (now.available) {
    const names = (now.couriers || []).slice(0, 3).join(', ');
    return (
      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-green-200 bg-green-50 px-3.5 py-2.5 text-[13px] text-green-900" data-testid="courier-now" data-available="true">
        <span className="mt-1 h-2 w-2 flex-none rounded-full bg-green-500" />
        <span><b>LokmaGo kuryeri smenada{names ? `: ${names}` : ''}</b> — yangi buyurtmalarni kuryer olib ketadi.</span>
      </div>
    );
  }
  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900" data-testid="courier-now" data-available="false">
      <i className="ti ti-motorbike mt-0.5 text-base" />
      <span><b>Hozir LokmaGo kuryeri smenada yo‘q</b> — yangi buyurtmalarni o‘zingiz, o‘z yetkazish narxingizda yetkazasiz. Yetkazish puli sizga.</span>
    </div>
  );
}

export function OrderCard({ order: o, flash, busy, onAdvance, onCancel, onDispatch, onRefuse, courierMode, onReload }) {
  // LokmaGo kuryeri yetkazadi: «Kuryerga yuborish» va «Yo'lda» restoranda YO'Q — kuryer taomni olganda o'zi belgilaydi
  const lokmaDelivers = o.fulfillment === 'delivery' && o.courierParty === 'lokma';
  const isCash = o.paymentMethod === 'cash';
  const needsCashConfirm = o.status === 'pending' && isCash;
  const customerPhone = o.phone || o.customer?.phone || '';
  // LokmaGo kuryeri oldi → «Kuryerga topshirildi» («Kuryer yo'lda» emas — restoran uchun jarayon shu yerda tugadi)
  const meta = lokmaDelivers && o.status === 'delivering' ? { ...metaOf(o), label: 'Kuryerga topshirildi' } : metaOf(o);
  // To'g'ridan-to'g'ri bekor qilish faqat qabul qilinmagan buyurtmaga (rad etish).
  // Qabul qilingandan keyin — "Mijoz rad etdi" (LokmaGo admini tasdiqlaydi).
  const canCancel = o.status === 'pending';
  const canRefuse = ['accepted', 'preparing', 'ready', 'delivering'].includes(o.status);
  const refusePending = o.cancelRequest?.status === 'pending';
  // Qancha vaqt o'tgani — daqiqa/soat/kun bilan
  const elapsedMin = Math.floor((Date.now() - new Date(o.createdAt).getTime()) / 60000);
  const elapsed = elapsedMin < 60
    ? `${elapsedMin} daq`
    : elapsedMin < 1440
      ? `${Math.floor(elapsedMin / 60)} soat`
      : `${Math.floor(elapsedMin / 1440)} kun`;

  return (
    <div
      className={`bg-surface border rounded-xl overflow-hidden transition-all ${
        flash || o.status === 'pending' ? 'border-red-400 ring-2 ring-red-400/20' : 'border-line'
      }`}
    >
      {/* Sarlavha */}
      <div className="p-4 flex items-start justify-between gap-2 border-b border-line">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ background: `${meta.color}20`, color: meta.color }}>
            {meta.label}
          </span>
          <span className="text-xs text-muted whitespace-nowrap">
            {new Date(o.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
            {elapsedMin > 0 && ` · ${elapsed} oldin`}
          </span>
        </div>
        <div className="text-right flex-none">
          <div className="font-semibold text-ink whitespace-nowrap">{som(o.total)} so'm</div>
                    {/* To'lov: yangi NAQD buyurtmada KATTA va alohida; qolgan holatda kichik */}
          {needsCashConfirm ? (
            <div
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-3 py-1 text-base font-extrabold tracking-wide text-amber-800"
              data-testid="cash-badge"
            >
              <i className="ti ti-cash text-lg" />
              NAQD
            </div>
          ) : (
            <div className={`text-[11px] font-medium ${o.isPaid ? 'text-green-600' : 'text-amber-600'}`} data-testid="pay-line">
              {isCash ? '💵 Naqd' : '💳 Karta'}
              {' · '}
              {lokmaDelivers && isCash
                ? (['delivering', 'delivered'].includes(o.status) ? 'kuryerdan olindi' : 'kuryerdan olasiz')
                : o.isPaid ? "To'langan" : isCash ? "topshirilganda to'lanadi" : "To'lanmagan"}
            </div>
          )}
        </div>
      </div>

      {/* ===== ASOSIY KO'RSATKICH — restoran adashmasligi uchun ===== */}
      <div className={`px-4 py-3 flex items-center gap-3 ${
        o.fulfillment === 'pickup' ? 'bg-violet-50' : 'bg-blue-50'
      }`}>
        <i className={`ti ${o.fulfillment === 'pickup' ? 'ti-shopping-bag' : 'ti-bike'} text-2xl flex-none ${
          o.fulfillment === 'pickup' ? 'text-violet-700' : 'text-blue-700'
        }`} />
        <div className="min-w-0 flex-1">
          <div className={`font-semibold text-sm ${
            o.fulfillment === 'pickup' ? 'text-violet-800' : 'text-blue-800'
          }`}>
            {o.fulfillment === 'pickup' ? "MIJOZ O'ZI OLIB KETADI" : 'YETKAZIB BERISH'}
          </div>
          <div className={`text-xs mt-0.5 ${
            o.fulfillment === 'pickup' ? 'text-violet-700' : 'text-blue-700'
          }`}>
            {o.timingMode === 'scheduled' && o.scheduledFor ? (
              <>
                <b>{new Date(o.scheduledFor).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</b>
                {new Date(o.scheduledFor).toDateString() !== new Date().toDateString()
                  ? ` · ${new Date(o.scheduledFor).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}`
                  : ' (bugun)'}
                {o.fulfillment === 'pickup' ? ' ga mijoz keladi' : ' ga yetkazish'}
              </>
            ) : (
              /*
                "mijoz kutmoqda" faqat taom hali berilmagan
                bo'lsa o'rinli. Mijoz olib ketgandan keyin
                (delivering/delivered) u hech kimni kutmayapti.
              */
              <>
                Imkon qadar tez
                {isPickup(o) && !['delivering', 'delivered', 'cancelled'].includes(o.status)
                  ? ' — mijoz kutmoqda'
                  : ''}
              </>
            )}
          </div>
        </div>
        {/* Belgilangan vaqtga qancha qolgani */}
        {o.timingMode === 'scheduled' && o.scheduledFor && (
          <div className="text-right flex-none">
            <div className="text-[10px] text-muted">qoldi</div>
            <div className={`text-sm font-bold ${
              (new Date(o.scheduledFor) - Date.now()) / 60000 < 30 ? 'text-red-600' : 'text-ink'
            }`}>
              {(() => {
                const min = Math.round((new Date(o.scheduledFor) - Date.now()) / 60000);
                if (min < 0) return "o'tdi";
                if (min < 60) return `${min} daq`;
                return `${Math.floor(min / 60)} soat`;
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Taomlar */}
      <div className="p-4">
        {o.items?.map((it, idx) => (
          <div key={idx} className="flex justify-between text-sm py-0.5">
            <span className="text-ink">{it.name} <span className="text-muted">×{it.quantity}</span>
              {it.note && <span className="text-amber-600 text-xs"> · {it.note}</span>}
            </span>
            <span className="text-muted">{som(it.unitPrice * it.quantity)}</span>
          </div>
        ))}
        {/* Mijozning ixtiyoriy izohi (savatda yozgan) — olib ketish va yetkazishda ham ko'rinadi */}
        {o.customerNote && (
          <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5" role="note" data-testid="customer-note">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
              <i className="ti ti-message-2 text-sm" /> Mijoz izohi
            </div>
            <div className="mt-1 whitespace-pre-line break-words text-sm text-ink">{o.customerNote}</div>
          </div>
        )}
        {/* LokmaGo sovg'a-bonusi: taomga QO'SHIB mijozga BEPUL beriladi, puli LokmaGo tomonidan qoplanadi */}
        {o.bonusItems?.length > 0 && (
          <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5" role="note">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
              <i className="ti ti-gift text-sm" /> Sovg‘a — mijozga bepul qo‘shib bering
            </div>
            {o.bonusItems.map((g, i) => (
              <div key={i} className="mt-1 flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-ink">{g.quantity}× {g.itemName}</span>
                {g.reimburse > 0 && <span className="whitespace-nowrap text-xs text-green-700">+{som(g.reimburse * g.quantity)} so‘m LokmaGo qoplaydi</span>}
              </div>
            ))}
            <p className="mt-1 text-[11px] leading-snug text-amber-900/80">Mijozdan pul olinmaydi. Buyurtma yetkazilgach summa hisobingizga qo‘shiladi.</p>
          </div>
        )}
        {/* LokmaGo tekin yetkazish aksiyasi: kuryer mijozdan yetkazish puli SO'RAMASIN; restoran kuryerida LokmaGo qoplaydi */}
        {o.freeDelivery?.amount > 0 && o.fulfillment === 'delivery' && (
          <div className="mt-2 rounded-xl border border-green-300 bg-green-50 px-3 py-2.5" role="note">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-green-800">
              <i className="ti ti-truck-delivery text-sm" /> Tekin yetkazish — mijozdan yetkazish puli olinmaydi
            </div>
            <p className="mt-1 text-[11px] leading-snug text-green-900/80">
              {o.courierParty === 'lokma'
                ? 'LokmaGo aksiyasi — yetkazishni LokmaGo kuryeri bajaradi.'
                : `LokmaGo aksiyasi: ${som(o.freeDelivery.amount)} so‘m yetkazish puli buyurtma yetkazilgach hisobingizga qo‘shiladi.`}
            </p>
          </div>
        )}
        {/* Hisob taqsimoti — bonus yoki qo'shimcha haq bo'lsa */}
        {(o.deliveryFee > 0 || o.serviceFee > 0 || o.bonusUsed > 0) && (
          <div className="mt-2 pt-2 border-t border-line text-xs text-muted">
            <div className="flex justify-between py-0.5">
              <span>Taomlar</span><span>{som(o.subtotal)}</span>
            </div>
            {o.deliveryFee > 0 && (
              <div className="flex justify-between py-0.5">
                <span>Yetkazish</span><span>{som(o.deliveryFee)}</span>
              </div>
            )}
            {o.serviceFee > 0 && (
              <div className="flex justify-between py-0.5">
                <span>Xizmat haqi</span><span>{som(o.serviceFee)}</span>
              </div>
            )}
            {o.bonusUsed > 0 && (
              <div className="flex justify-between py-0.5 text-green-600">
                <span>Bonus bilan to'landi</span><span>−{som(o.bonusUsed)}</span>
              </div>
            )}
            <div className="flex justify-between py-1 mt-1 border-t border-line font-semibold text-ink">
              <span>Mijoz to'laydi</span><span>{som(o.total)} so'm</span>
            </div>
          </div>
        )}

        

        {/* ===== MIJOZ MA'LUMOTLARI ===== */}
        <div className="mt-2 pt-3 border-t border-line">
          {/* Ism va aloqa */}
          <div className="flex items-center gap-2.5 mb-2">
            {o.customer?.photoUrl ? (
              <Img
                src={o.customer.photoUrl} w={64}
                className="w-8 h-8 rounded-full object-cover flex-none"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-brand-50 flex items-center justify-center flex-none">
                <i className="ti ti-user text-brand-600 text-sm" />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-ink truncate">
                {o.customer?.name || 'Mijoz'}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {(o.phone || o.customer?.phone) && (
                  <a
                    href={`tel:${o.phone || o.customer.phone}`}
                    className="text-xs font-medium text-brand-600 hover:underline whitespace-nowrap"
                  >
                    {o.phone || o.customer.phone}
                  </a>
                )}
                {o.customer?.username && (
                  <a
                    href={`https://t.me/${o.customer.username}`}
                    target="_blank" rel="noreferrer"
                    className="text-xs text-blue-600 hover:underline inline-flex min-w-0 items-center gap-1"
                  >
                    <i className="ti ti-brand-telegram text-[11px] flex-none" />
                    <span className="truncate">@{o.customer.username}</span>
                  </a>
                )}
              </div>
            </div>

            {/* Qo'ng'iroq */}
            {(o.phone || o.customer?.phone) && (
              <a
                href={`tel:${o.phone || o.customer.phone}`}
                className="flex-none w-9 h-9 rounded-lg bg-green-50 text-green-700 flex items-center justify-center hover:bg-green-100"
                title="Qo'ng'iroq qilish"
              >
                <i className="ti ti-phone" />
              </a>
            )}
          </div>

          {/* Manzil — faqat yetkazishda. Olib ketish tepada
              katta harflar bilan allaqachon yozilgan. */}
          {o.fulfillment !== 'pickup' && (
          <div className="flex items-start gap-2 text-xs text-muted">
            <i className="ti ti-map-pin mt-0.5 flex-none" />
            <div className="flex-1 min-w-0">
              {(
                <>
                  <div className="break-words text-ink">
                    {o.address || 'Manzil ko\'rsatilmagan'}
                  </div>
                  {o.addressNote && (
                    <div className="mt-0.5">{o.addressNote}</div>
                  )}
                  {/* Xaritada ko'rish */}
                  {o.addressLat && o.addressLng && (
                    <a
                      href={`https://yandex.uz/maps/?pt=${o.addressLng},${o.addressLat}&z=17&l=map`}
                      target="_blank" rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1.5 text-brand-600 hover:underline font-medium"
                    >
                      <i className="ti ti-map-2 text-[13px]" />
                      Xaritada ko'rish
                    </a>
                  )}
                </>
              )}
            </div>
          </div>
          )}
        </div>
      </div>

            {/* Mijoz manzildan uzoqda (≥500 m) — pishirishdan oldin aniqlash */}
      <DeviceFarNote order={o} />

            {/* NAQD: mijoz bilan tasdiqlash ogohlantirishi — aynan "Qabul qildim" tepasida */}
      {needsCashConfirm && (
        <div className="mx-4 mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3" role="note" data-testid="cash-warning">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <i className="ti ti-alert-triangle text-lg" />
            To'lov turi: NAQD
          </div>
          <p className="mt-1 text-[13px] leading-snug text-amber-900">
            Shuning uchun <b>mijoz bilan gaplashib, buyurtmani tasdiqlatib oling</b>, keyin qabul qiling.
          </p>
          {customerPhone && (
            <a
              href={`tel:${customerPhone}`}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
              data-testid="cash-call"
            >
              <i className="ti ti-phone" />
              Mijozga qo'ng'iroq: {customerPhone}
            </a>
          )}
        </div>
      )}

      {/* Kim yetkazadi: LokmaGo kuryeri holati / 'both' rejimida tanlov */}
      <LokmaCourierBar order={o} courierMode={courierMode} onChanged={onReload} />

      {/* Amal tugmalari */}
      {meta.next && (
        <div className="px-4 pb-4 flex gap-2">
          {/*
            TAYYOR + YETKAZISH — oddiy status o'zgartirish o'rniga
            kuryer tanlash modalini ochamiz. Haqiqiy "delivering"
            holatiga o'tish ENDI kuryer taklifni QABUL QILGANDA
            avtomatik bo'ladi (services/courierDispatch.js), admin
            bu yerda faqat KIMLARGA yuborishni tanlaydi.

            Olib ketish (pickup) buyurtmalarida kuryer kerak emas —
            ular eski, oddiy tugma bilan davom etadi.
          */}
          {o.status === 'ready' && lokmaDelivers ? (
            /*
             * Tayyor → restoranda bosiladigan amal YO'Q (o'chirilgan tugma): kuryer «Oldim» bosganda buyurtma o'zi
             * «Kuryerga topshirildi» bo'ladi. Ichida kuryer necha daqiqada kelishi — joylashuvidan, jonli (soket, server: lokmaFlow).
             */
            <button type="button" disabled aria-live="polite" data-testid="courier-wait"
              className="min-w-0 flex-1 truncate rounded-xl bg-canvas py-3 text-center text-sm font-semibold text-muted cursor-not-allowed">
              {o.lokmaFlow?.atRestaurant || o.lokmaCourier?.atRestaurant
                ? '🛵 Kuryer restoranda — taomni bering'
                : (o.lokmaFlow?.etaMin ?? o.lokmaCourier?.etaMin) > 0
                  ? <>⏳ Kuryer kutilmoqda · <span className="tabular-nums text-ink">~{o.lokmaFlow?.etaMin ?? o.lokmaCourier?.etaMin} daq</span></>
                  : o.lokmaCourier?.assigned ? '⏳ Kuryer kutilmoqda' : '🔎 LokmaGo kuryeri kutilmoqda'}
            </button>
          ) : o.status === 'ready' && o.fulfillment === 'delivery' ? (
            <button
              onClick={() => onDispatch(o)}
              disabled={busy}
              className="min-w-0 flex-1 truncate rounded-xl py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
              style={{ background: meta.color }}
            >
              {busy ? '...' : "\ud83d\udeb4 Kuryerga yuborish"}
            </button>
          ) : (
            <button
              onClick={async () => {
                /*
                 * OLIB KETISHDA PUL OLINGANINI TEKSHIRAMIZ.
                 *
                 * Naqd buyurtmada mijoz kelib taomni oladi va SHU YERDA to'laydi.
                 * "Olib ketdi" bosilishi bilan buyurtma yopiladi va u ro'yxatdan
                 * chiqadi, naqd to'lov esa AVTOMATIK "to'langan" deb qayd etiladi —
                 * shuning uchun bir marta so'raymiz.
                 *
                 * Yetkazishda bunday tekshiruv KERAK EMAS: u yerda pulni kuryer
                 * oladi, restoran emas.
                 */
                if (isPickup(o) && o.status === 'ready' && o.paymentMethod === 'cash' && !o.isPaid) {
                  const ok = await confirm({
                    title: 'Naqd to‘lov olindimi?',
                    content: `${som(o.total)} so'm · naqd. `
                      + 'Mijoz taomni oldi va pulni to‘ladimi? '
                      + 'Tasdiqlansa buyurtma yopiladi va “to‘langan” deb qayd etiladi.',
                    tone: 'warning',
                    okText: 'Ha, oldi va to‘ladi',
                  });
                  if (!ok) return;
                }
                onAdvance(o);
              }}
              disabled={busy}
              className="min-w-0 flex-1 truncate rounded-xl py-3 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
              style={{ background: meta.color }}
            >
              {busy ? '...' : meta.nextLabel}
            </button>
          )}
          {canCancel && (
            <button onClick={() => onCancel(o)} className="flex-none rounded-xl border border-line px-4 py-3 text-sm text-muted hover:bg-red-50 hover:text-red-600">
              Bekor
            </button>
          )}
          {canRefuse && !refusePending && onRefuse && (
            <button onClick={() => onRefuse(o)} title="Mijoz buyurtmadan voz kechdi" className="flex-none rounded-xl border border-red-200 px-3 py-3 text-sm text-red-600 hover:bg-red-50">
              <i className="ti ti-user-x" /> <span className="hidden sm:inline">Mijoz rad etdi</span>
            </button>
          )}
        </div>
      )}
      {canRefuse && refusePending && (
        <div className="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          <i className="ti ti-hourglass" /> Bekor qilish so‘rovi yuborilgan — LokmaGo admini ko‘rib chiqmoqda
        </div>
      )}
      {canRefuse && o.cancelRequest?.status === 'rejected' && (
        <div className="mx-4 mb-3 rounded-xl bg-canvas px-3 py-2 text-xs text-muted">
          <i className="ti ti-info-circle" /> Admin bekor qilishni rad etdi — buyurtmani davom ettiring
        </div>
      )}
      {/*
        'delivering' holati ikki xil ma'noni bildiradi:

          yetkazish   — kuryer yo'lda, mijoz hali olmagan
          olib ketish — mijoz taomni QO'LGA OLDI, jarayon tugadi

        Ilgari ikkalasiga bir xil matn chiqardi va olib ketishda
        "kuryer yo'lda, mijoz qabul qilishini kuting" deb turardi —
        hech qanday kuryer yo'q, mijoz esa allaqachon ketgan.
      */}
      {!meta.next && o.status === 'delivering' && (
        <div className="px-4 pb-4">
          {isPickup(o) ? (
            <div className="text-center text-sm text-green-700 bg-green-50 py-2.5 rounded-lg">
              ✓ Mijoz olib ketdi — buyurtma yakunlandi
            </div>
          ) : (
            <div className="text-center text-sm text-purple-600 bg-purple-50 py-2.5 rounded-lg" data-testid="delivering-note">
              {lokmaDelivers
                ? <>🛵 {o.lokmaCourier?.name || 'Kuryer'} mijozga yetkazmoqda</>
                : <>🛵 {o.courierName || 'Kuryer'} yo'lda — mijoz qabul qilishini kuting</>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Kuryerga yuborish modali — BOSQICH 1 (2026-08, ulashish orqali).
 *
 * Hozircha LokmaGo'da ro'yxatdan o'tgan ishchi kuryerlar yo'q —
 * shuning uchun ro'yxatdan tanlash O'RNIGA: bitta havola
 * yaratiladi, restoran/admin uni O'ZINING shaxsiy Telegram/
 * WhatsApp akkaunti orqali xohlagan odam(lar)ga ulashadi.
 * Bir nechta odamga forward qilinishi mumkin — birinchi
 * "Qabul qilaman" bosgani buyurtmani oladi (server: atomik
 * yozuv, services/courierDispatch.js).
 */
function CourierDispatchModal({ order, onClose, onSent }) {
  const [loading, setLoading] = useState(true);
  const [urls, setUrls] = useState(null);   // { link, telegram, whatsapp }
  const [err, setErr] = useState(null);
  const [copied, flashCopied] = useTempFlag(2000);

  useEffect(() => {
    panelApi.createDeliveryLink(order._id)
      .then((res) => { setUrls(res); setLoading(false); })
      .catch((e) => { setErr(e.message); setLoading(false); });
  }, [order._id]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(urls.link);
      flashCopied();
    } catch {
      // Clipboard ruxsati yo'q bo'lsa — jim, foydalanuvchi qo'lda nusxalaydi
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl bg-white p-5 max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-semibold text-ink">Kuryerga yuborish</h2>
          <button onClick={onClose} className="text-muted text-xl leading-none">&times;</button>
        </div>
        <p className="text-sm text-muted mb-5">
          {order.dineInNumber || `#${String(order._id).slice(-6)}`} — havolani xohlagan kuryeringizga
          Telegram yoki WhatsApp orqali yuboring. Birinchi qabul qilgani buyurtmani oladi.
        </p>

        {loading ? (
          <div className="py-8 text-center text-sm text-muted">Havola tayyorlanmoqda...</div>
        ) : err ? (
          <div className="text-sm text-red-600 mb-3">{err}</div>
        ) : (
          <>
            <div className="mb-5 flex flex-col gap-2.5">
              <a
                href={urls.telegram}
                target="_blank" rel="noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl bg-[#2AABEE] py-3.5 text-sm font-semibold text-white"
              >
                <i className="ti ti-brand-telegram text-lg" /> Telegram orqali yuborish
              </a>
              <a
                href={urls.whatsapp}
                target="_blank" rel="noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3.5 text-sm font-semibold text-white"
              >
                <i className="ti ti-brand-whatsapp text-lg" /> WhatsApp orqali yuborish
              </a>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2.5">
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{urls.link}</span>
              <button onClick={copyLink} className="flex-none rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-ink border border-line">
                {copied ? "Nusxalandi \u2713" : 'Nusxalash'}
              </button>
            </div>

            <button onClick={onSent} className="mt-5 w-full rounded-xl bg-brand-400 py-3 text-sm font-semibold text-brand-text">
              Tushunarli
            </button>
          </>
        )}
      </div>
    </div>
  );
}
