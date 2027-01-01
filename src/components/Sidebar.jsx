import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/store/auth";
import { adminApi } from "@/api";
import { confirm } from "@/components/ui/confirm";
import { AdminMenu } from "@/components/AdminMenu";
import { getSocket, joinAdmin } from "@/lib/socket";
import { unreadTotal } from "@/lib/adminMenu";
import { useOwnerInbox } from "@/store/ownerInbox";
import { OwnerBell } from "@/pages/owner/inbox/OwnerBell";
import { useStoppedCount } from "@/hooks/useStoppedCount";
import { usePendingTransfers } from "@/hooks/usePendingTransfers";
import { useDineInStatus } from "@/hooks/useDineInStatus";


// =======================
// ADMIN MENU
// =======================

/*
 * ADMIN MENYUSI — bo'limlar bo'yicha (group). Bir xil `group`dagi ketma-ket bandlar bitta sarlavha ostida chiqadi;
 * `group` yo'q — sarlavhasiz (oxirgi blok). Tartib: ASOSIY → MOLIYA → MARKETING → OPERATSIYALAR → JAMOA → pastki blok.
 * Mobil pastki panelda dastlabki 4 ta band ko'rinadi (Boshqaruv, Buyurtmalar, Muassasalar, Daromad), qolgani "Ko'proq"da.
 */
const adminNav = [
  // ── ASOSIY ──
  { group: "Asosiy", to: "/", icon: "ti-layout-dashboard", label: "Boshqaruv", end: true, page: "dashboard" },
  { group: "Asosiy", to: "/orders", icon: "ti-clipboard-list", label: "Buyurtmalar", page: "orders" },
  { group: "Asosiy", to: "/restaurants", icon: "ti-building-store", label: "Muassasalar", page: "restaurants" },

  // ── MOLIYA ──
  { group: "Moliya", to: "/revenue", icon: "ti-cash", label: "Daromad", page: "revenue" },
  { group: "Moliya", to: "/billing", icon: "ti-report-money", label: "Moliya", page: "billing" },

  // ── MARKETING & KONTENT ──
  // Mijoz qidirish va keshbek berish
  { group: "Marketing & kontent", to: "/users", icon: "ti-users", label: "Mijozlar", page: "settings", adminOnly: true },
  { group: "Marketing & kontent", to: "/banners", icon: "ti-photo", label: "Bannerlar", page: "banners" },
  // Mijoz ilovasi ochilganda chiqadigan reklama oynalari (navbat bilan, kuniga bir marta)
  { group: "Marketing & kontent", to: "/promo-modals", icon: "ti-sparkles", label: "Reklama oynalari", page: "banners" },
  // Sovg'a-bonuslar (yagona bo'lim): sovg'a/tekin yetkazish, promokod, keshbek, mijoz balansi. Sovg'a: buyurtma summasi shartdan oshsa taomga qo'shib bepul sovg'a (puli restoranga qoplanadi)
  { group: "Marketing & kontent", to: "/gift-bonuses", icon: "ti-gift", label: "Sovg‘a-bonuslar", page: "banners" },
  // Yaqin manzil minimalkasi: restorandan N km gacha — past minimal buyurtma (tanlangan restoranlarga)
  { group: "Marketing & kontent", to: "/taxi-delivery", icon: "ti-car", label: "Taksi yetkazish", page: "taxi-delivery", adminOnly: true },
  { group: "Marketing & kontent", to: "/near-min-rules", icon: "ti-map-pin", label: "Yaqin minimalka", page: "near-min-rules", adminOnly: true },
  // Mijoz ilovasi: majburiy yangilash, do'kon havolalari, buyurtmalar qayerdan (iOS/Android/Telegram/sayt)
  { group: "Marketing & kontent", to: "/app-settings", icon: "ti-device-mobile", label: "Mijoz ilovasi", page: "app-settings", adminOnly: true },
  { group: "Marketing & kontent", to: "/app-versions", icon: "ti-rocket", label: "Ilova versiyalari", page: "app-versions", adminOnly: true },
  { group: "Marketing & kontent", to: "/app-icons", icon: "ti-photo-star", label: "Ilova ikonkasi", page: "app-icons", adminOnly: true },
  { group: "Marketing & kontent", to: "/promo-admin", icon: "ti-speakerphone", label: "Mijoz jalb qilish", page: "marketing" },
  { group: "Marketing & kontent", to: "/catalog", icon: "ti-package", label: "Katalog", page: "catalog" },
  { group: "Marketing & kontent", to: "/market-categories", icon: "ti-category", label: "Market kategoriyalari", page: "market-categories" },

  // ── OPERATSIYALAR ──
  { group: "Operatsiyalar", to: "/courier-accounts", icon: "ti-moped", label: "LokmaGo kuryerlari", page: "couriers" },
  { group: "Operatsiyalar", to: "/dine-in-admin", icon: "ti-armchair", label: "Dine-in", page: "dinein" },
  // Botga ulangan restoranlar va ularga xabar yuborish
  { group: "Operatsiyalar", to: "/bot", icon: "ti-brand-telegram", label: "Restoran botlari", page: "bot", adminOnly: true },
  // Restoran Android ilovasi (LGO Business): APK versiyalari, kim yuklab oldi / o'rnatdi
  { group: "Operatsiyalar", to: "/restaurant-app", icon: "ti-brand-android", label: "Restoran ilovasi", page: "bot", adminOnly: true },
  // Restoran + kuryer ilovasi (Google Play): yangi versiya e'loni, push, kim yangiladi
  { group: "Operatsiyalar", to: "/staff-app-versions", icon: "ti-refresh-dot", label: "Ilova versiyalari", page: "bot", adminOnly: true },
  { group: "Operatsiyalar", to: "/groups", icon: "ti-send", label: "Guruhlar", page: "groups" },
  { group: "Operatsiyalar", to: "/support", icon: "ti-message-circle", label: "Xabarlar", page: "notifications" },

  // ── JAMOA ──
  // faqat 'admin' — hech qanday bo'lim (department) ko'rmaydi
  { group: "Jamoa", to: "/staff", icon: "ti-users-group", label: "Xodimlar", page: "staff", adminOnly: true },

  // ── pastki blok (sarlavhasiz): Sozlamalar eng pastda ──
  { to: "/monitoring", icon: "ti-activity-heartbeat", label: "Jonli monitoring", page: "settings", adminOnly: true },
  { to: "/security", icon: "ti-shield-lock", label: "API xavfsizlik", page: "settings", adminOnly: true },
  { to: "/markup-requests", icon: "ti-percentage", label: "Narx ustamasi so'rovlari", page: "billing" },
  { to: "/incidents", icon: "ti-user-x", label: "Muammoli mijozlar", page: "orders" },
  { to: "/morning-checks", icon: "ti-sunrise", label: "Ertalabki tekshiruv", page: "restaurants" },
  { to: "/settings", icon: "ti-settings", label: "Sozlamalar", page: "settings" },
];

/**
 * Tekis ro'yxatni ketma-ket bir xil `group`li bo'laklarga ajratadi (rollar bo'yicha filtrlangandan keyin):
 * bo'sh qolgan bo'lim sarlavhasi chiqmaydi. `group` yo'q bandlar sarlavhasiz blok bo'ladi
 * (restoran/to'yxona menyulari shunday — ular avvalgidek bitta ro'yxat).
 */
export function groupNav(items) {
  const out = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.title === (it.group || null)) last.items.push(it);
    else out.push({ title: it.group || null, items: [it] });
  }
  return out;
}



// =======================
// RESTAURANT MENU
// =======================

const restaurantNav = [
  {
    to: "/",
    icon: "ti-clipboard-list",
    label: "Buyurtmalar",
    end:true,
  },
  {
    to: "/menu",
    icon:"ti-book",
    label:"Menyu",
  },
  {
    to:"/stop-list",
    icon:"ti-ban",
    label:"Stop List",
    badge:"stopped"
  },
  {
    to:"/notifications",
    icon:"ti-bell-ringing",
    label:"Bildirishnomalar",
  },
  {
    to:"/menu-transfer",
    icon:"ti-transfer",
    label:"Ko'chirish",
    badge:"transfers"
  },
  {
    to:"/dine-in-live",
    foodOnly:true,
    icon:"ti-bell-ringing",
    label:"Zal buyurtmalari",
    dineInOnly:true
  },
  {
    to:"/dine-in",
    foodOnly:true,
    icon:"ti-armchair",
    label:"Dine-in"
  },
  {
    to:"/dine-in-history",
    foodOnly:true,
    icon:"ti-history",
    label:"Zal tarixi",
    dineInOnly:true
  },
  {
    to:"/kiosk-links",
    foodOnly:true,
    icon:"ti-device-tablet",
    label:"Kiosk linklar",
    dineInOnly:true
  },
  {
    to:"/reservations",
    foodOnly:true,
    icon:"ti-calendar-check",
    label:"Bronlar"
  },
  {
    to:"/promotion",
    icon:"ti-speakerphone",
    label:"Mijoz jalb qilish"
  },
  {
    to:"/banner",
    icon:"ti-photo",
    label:"Banner"
  },
  {
    to:"/telegram",
    icon:"ti-brand-telegram",
    label:"Telegram"
  },
  {
    to:"/profile",
    icon:"ti-settings",
    label:"Sozlamalar"
  }
];




// =======================
// TO'YXONALAR MENYUSI (alohida server — lokma-toyxonalar-server)
// =======================
const weddingNav = [
  { to: "/weddings", icon: "ti-layout-dashboard", label: "Boshqaruv", end: true },
  { to: "/weddings/venues", icon: "ti-building-castle", label: "To'yxonalar" },
  { to: "/weddings/bookings", icon: "ti-calendar-event", label: "Bronlar" },
  { to: "/weddings/payments", icon: "ti-receipt", label: "Oylik to'lovlar" },
  { to: "/weddings/videographers", icon: "ti-video", label: "Videochilar" },
  { to: "/weddings/corteges", icon: "ti-car", label: "Kortejlar" },
];

/*
 * SOHA TANLASH: "Restoran / Do'konlar" (LokmaGo) yoki "To'yxonalar".
 * Soha URL'dan aniqlanadi (/weddings/* — to'yxonalar), shuning uchun
 * sahifa yangilansa ham, havola ulashilsa ham to'g'ri soha ochiladi.
 * Tanlanganda o'sha sohaning bosh sahifasiga o'tiladi — boshqa sohaning
 * sahifalari yuklanmaydi, ularning ma'lumoti so'ralmaydi.
 */
/*
 * TO'YXONA EGASI (role 'venue_owner') — faqat o'z to'yxonasi CRM'i.
 * Boshqa hech qanday bo'lim ko'rinmaydi; server ham ruxsat bermaydi.
 */
const ownerNav = [
  { to: "/", icon: "ti-calendar-month", label: "Kalendar", end: true },
  { to: "/reservations", icon: "ti-list-check", label: "Bronlar", badge: "inbox" },
  { to: "/finance", icon: "ti-report-money", label: "Kirim-chiqim" },
  { to: "/employees", icon: "ti-users", label: "Ishchilar" },
];

const DOMAINS = [
  { key: "lokma", label: "Restoran/Do'kon", icon: "ti-tools-kitchen-2", home: "/" },
  { key: "wedding", label: "To'yxona", icon: "ti-building-castle", home: "/weddings" },
];

function DomainSwitch({ domain, onPick }) {
  return (
    <div className="grid grid-cols-[1.3fr_1fr] gap-1 rounded-[14px] bg-white/[0.07] p-1" role="tablist" aria-label="Soha">
      {DOMAINS.map((d) => {
        const on = d.key === domain;
        return (
          <button
            key={d.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onPick(d)}
            className={`flex min-h-[40px] items-center justify-center rounded-[10px] px-1.5 py-2 text-[12.5px] font-semibold leading-tight transition-colors ${
              on ? "bg-brand-400 text-brand-text shadow-sm" : "text-white/60 hover:text-white active:bg-white/10"}`}
          >
            {/* Ikonkasiz: 280 px sidebar'da ikkala yorliq to'liq sig'sin ("Restoran/Do'kon" · "To'yxona") */}
            <span className="truncate">{d.label}</span>
          </button>
        );
      })}
    </div>
  );
}


// =======================
// COMPONENT
// =======================


export function Sidebar(){

const user = useAuth((s)=>s.user);
const restaurant = useAuth((s)=>s.restaurant);
const logout = useAuth((s)=>s.logout);


const isAdmin = user?.role==="admin";
const isStaff = user?.role==="staff";
// Admin va xodim (staff) — ikkalasi ham "boshqaruv" turidagi
// menyudan foydalanadi (restaurantNav emas), lekin xodim faqat
// o'z bo'limiga tegishli bandlarni ko'radi.
const isAdminLike = isAdmin || isStaff;

// Dine-in tasdiqlanmaguncha zal bo'limlari ko'rinmaydi
const {isActive: dineInActive}=useDineInStatus(user?.role==="restaurant");

// Soha (faqat admin uchun): URL /weddings/* bo'lsa — to'yxonalar
const loc = useLocation();
const navigateTo = useNavigate();
const domain = isAdmin && loc.pathname.startsWith("/weddings") ? "wedding" : "lokma";
const pickDomain = (d) => {
  if (d.key === domain) return;
  try { localStorage.setItem("admin_domain", d.key); } catch { /* bloklangan */ }
  navigateTo(d.home);
};

const isOwner = user?.role === "venue_owner";
// Do'kon (Market) — Dine-in, zal va stol bron bo'limlari yo'q (server: isStore)
const isStoreVenue = user?.role === "restaurant" && Boolean(restaurant?.isStore);
const allowed = (list) => list
  .filter((item) => !item.dineInOnly || dineInActive)
  .filter((item) => !(item.foodOnly && isStoreVenue))
  // Xodim (staff): faqat serverdan kelgan allowedPages ro'yxatidagi
  // sahifalar, va hech qachon adminOnly (Xodimlar) bandi
  .filter((item) => {
    if (!isStaff) return true;
    if (item.adminOnly) return false;
    if (!item.page) return true;
    return user?.allowedPages?.includes(item.page);
  });
const nav = allowed(isOwner ? ownerNav : domain === "wedding" ? weddingNav : isAdminLike ? adminNav : restaurantNav);

// Mobilda pastda 4 ta, qolgani "Ko'proq" da
const MOBILE_TABS = 4;
const primaryNav = nav.slice(0, MOBILE_TABS);
const moreNav = nav.slice(MOBILE_TABS);
// Bo'limlar (sarlavha + bandlar) — kompyuter va telefon menyusi uchun
const navGroups = groupNav(nav);
// Sarlavhasiz oxirgi blok (admin: Muammoli mijozlar, Ertalabki tekshiruv, Sozlamalar) kompyuterda skroll
// maydonidan TASHQARIDA, akkaunt kartasi tepasida turadi — ro'yxat uzun bo'lsa ham Sozlamalar doim ko'rinadi.
const pinnedGroup = navGroups.length > 1 && !navGroups[navGroups.length - 1].title ? navGroups[navGroups.length - 1] : null;
const scrollGroups = pinnedGroup ? navGroups.slice(0, -1) : navGroups;


// To'yxona egasi: javob kutayotgan yangi mijoz so'rovlari soni (boshqa rollarda 0)
const inboxCount = useOwnerInbox((s) => s.summary.counts.new);
const {count: stoppedCount}=useStoppedCount(user?.role==="restaurant");
const {count: transferCount}=usePendingTransfers(user?.role==="restaurant");

// "Ko'proq" ichidagi bildirishnomalar yig'indisi
const moreBadge = moreNav.reduce((sum, item) => {
  if (item.badge === "stopped") return sum + stoppedCount;
  if (item.badge === "transfers") return sum + transferCount;
  if (item.badge === "inbox") return sum + inboxCount;
  return sum;
}, 0);



const location = useLocation();

const [open,setOpen]=useState(false);

// O'qilmagan mijoz xabarlari — qo'ng'iroqchadagi qizil nuqta (ruxsati yo'q xodimda so'rov yuborilmaydi)
const canSupport = isAdmin || (isStaff && Boolean(user?.allowedPages?.includes("notifications")));
const [unread,setUnread]=useState(0);
useEffect(()=>{
  if (!canSupport) return undefined;
  let alive = true;
  let seq = 0; // eski so'rov javobi yangisini bosib ketmasin
  const pull = () => {
    const mine = ++seq;
    adminApi.getSupportChats(false)
      .then((res)=>{ if (alive && mine === seq) setUnread(unreadTotal(res)); })
      .catch(()=>{});
  };
  pull();
  // Admin xonasi: busiz xabar hodisalari faqat ayrim sahifalar ochilgandan keyin kelardi
  joinAdmin();
  const socket = getSocket();
  // "connect" va oynaga qaytish — uzilish/fonda o'tkazib yuborilgan xabarlar uchun
  const events = ["connect","support:message","support:read","support:changed","support:resolved"];
  events.forEach((e)=>socket.on(e,pull));
  const onVisible = () => { if (document.visibilityState === "visible") pull(); };
  document.addEventListener("visibilitychange", onVisible);
  return ()=>{ alive=false; events.forEach((e)=>socket.off(e,pull)); document.removeEventListener("visibilitychange", onVisible); };
},[canSupport, location.pathname]);

// Chiqish: admin va xodimda tasdiqlash bilan (tasodifiy bosishdan himoya)
const askLogout = async () => {
  if (await confirm({ title: "Paneldan chiqasizmi?", okText: "Chiqish", tone: "danger" })) logout();
};



useEffect(()=>{

 setOpen(false);

},[location.pathname]);



useEffect(()=>{

document.body.style.overflow=open ? "hidden" : "";

return ()=>{
 document.body.style.overflow="";
}

},[open]);




const title =
isAdmin
?"Administrator"
:user?.role==="venue_owner"
?(user?.firstName || "To'yxona")
:isStaff
?(user?.firstName || "Xodim")
:restaurant?.name || "Restoran";



const subtitle =
isAdmin
?"Dastur egasi"
:user?.role==="venue_owner"
?"To'yxona boshqaruvi"
:isStaff
?(user?.departmentLabel || "Xodim")
:"Restoran paneli";



const initials =
(
isAdmin
?"AD"
:user?.role==="venue_owner"
?(user?.firstName || "TO")
:isStaff
?(user?.firstName || "X")
:(restaurant?.name || "R")
)
.slice(0,2)
.toUpperCase();





// =======================
// NAV ITEM
// =======================


/*
 * Yo'l -> chunk yuklovchi.
 *
 * Sahifalar App.jsx da lazy() bilan bo'lingan, ya'ni chunk
 * faqat BOSILGANDAN keyin yuklana boshlaydi va foydalanuvchi
 * spinner ko'radi. Sichqoncha bandga TEKKANDA yuklashni
 * boshlasak, bosilgunga qadar (odatda 200-400 ms) chunk
 * allaqachon keshda bo'ladi va o'tish bir zumda ko'rinadi.
 *
 * Faqat TEZ-TEZ ishlatiladigan sahifalar: hammasini oldindan
 * yuklash lazy bo'linishning ma'nosini yo'qotardi.
 *
 * import() ni brauzer o'zi keshlaydi, shuning uchun takror
 * hover qo'shimcha so'rov yubormaydi.
 */
const PREFETCH = {
  '/': () => import('@/pages/restaurant/OrdersPage'),
  '/menu': () => import('@/pages/restaurant/MenuPage'),
  '/dine-in': () => import('@/pages/restaurant/DineInPage'),
  '/stop-list': () => import('@/pages/restaurant/StopListPage'),
  '/notifications': () => import('@/pages/restaurant/NotificationSettingsPage'),
  '/orders': () => import('@/pages/admin/OrdersMonitorPage'),
  '/restaurants': () => import('@/pages/admin/RestaurantsPage'),
};

const prefetched = new Set();

const prefetch = (to) => {
  if (prefetched.has(to)) return;
  const load = PREFETCH[to];
  if (!load) return;
  prefetched.add(to);
  // Xato bo'lsa jim o'tamiz — bu shunchaki optimallashtirish,
  // haqiqiy yuklash baribir bosilganda amalga oshadi
  load().catch(() => prefetched.delete(to));
};

const NavItem=({item,onClick})=>(

<NavLink

to={item.to}

end={item.end}

onClick={onClick}

onMouseEnter={()=>prefetch(item.to)}

onTouchStart={()=>prefetch(item.to)}

className={({isActive})=>

`
group
flex
items-center
gap-3
px-3
py-3
rounded-xl
text-sm
transition-all

${
isActive

?
"bg-brand-400 text-brand-text shadow"

:

"text-[#D9B98C] hover:bg-white/5 hover:text-white"

}

`

}

>


<i

className={`
ti
${item.icon}
text-xl
transition-transform
group-hover:scale-110
`}

/>


<span className="flex-1 truncate">

{item.label}

</span>



{
item.badge==="stopped" && stoppedCount>0 &&

<span className="badge">

{stoppedCount}

</span>
}



{
item.badge==="inbox" && inboxCount>0 &&

<span className="badge">

{inboxCount}

</span>
}



{
item.badge==="transfers" && transferCount>0 &&

<span className="badge">

{transferCount}

</span>
}


</NavLink>

);





/* Pastki panel bandi */
const tabCls=(isActive)=>
  isAdminLike
    ? `press mx-0.5 my-1.5 flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl ${
        isActive ? "bg-gradient-to-b from-[#9a5612] to-[#7a3f0c] text-[#ffb21a] shadow-inner" : "text-[#f3e4d2]"}`
    : `flex-1 flex flex-col items-center justify-center gap-1 py-2 transition-opacity active:opacity-60 ${
        isActive ? "text-brand-100" : "text-[#D9B98C]"}`;

const MobileTab=({item,badge})=>(
  <NavLink
    to={item.to}
    end={item.end}
    className={({isActive})=>tabCls(isActive)}
  >
    <div className="relative">
      <i className={`ti ${item.icon} text-[21px]`}/>
      {badge>0 && (
        <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
          {badge}
        </span>
      )}
    </div>
    <span className="text-[10px] max-[359px]:text-[8.5px] font-medium leading-none truncate max-w-[68px]">
      {item.label}
    </span>
  </NavLink>
);


/* "Ko'proq" varag'idagi qator.
   Avval katta plitkalar edi: bitta ekranga 6 ta band sig'ardi,
   qolganini surib topish kerak edi. Guruhlangan ro'yxatda
   hammasi bir ko'rinishda va nishonga tegish osonroq. */
const MobileRow=({item,onClick,badge})=>(
  <NavLink
    to={item.to}
    end={item.end}
    onClick={onClick}
    className={({isActive})=>
      `flex items-center gap-3 px-3.5 py-2.5 transition-colors active:bg-white/10 ${
        isActive ? "bg-brand-400/15" : ""
      }`
    }
  >
    {({isActive})=>(
      <>
        {/* Ikonka — rangli kvadratda, iOS Sozlamalar uslubi */}
        <span
          className={`flex h-8 w-8 flex-none items-center justify-center rounded-[9px] ${
            isActive ? "bg-brand-400 text-brand-text" : "bg-white/10 text-[#E7C99B]"
          }`}
        >
          <i className={`ti ${item.icon} text-[17px]`}/>
        </span>

        <span className={`min-w-0 flex-1 truncate text-[15px] ${
          isActive ? "font-semibold text-brand-100" : "text-white/90"
        }`}>
          {item.label}
        </span>

        {badge>0 && (
          <span className="flex h-[19px] min-w-[19px] flex-none items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">
            {badge}
          </span>
        )}

        <i className="ti ti-chevron-right flex-none text-[15px] text-white/25"/>
      </>
    )}
  </NavLink>
);


const Brand=()=>(
<div className="flex items-center gap-3">

<div className="
w-11
h-11
rounded-2xl
bg-brand-400
flex
items-center
justify-center
">

<i className="
ti
ti-tools-kitchen-2
text-brand-text
text-xl
"/>

</div>


<div>

<div className="text-white font-bold">
LokmaGo
</div>

<div className="text-xs text-white/50">
Restaurant OS
</div>


</div>


</div>
);





const Account=()=>(
<div className="space-y-3">


<div className="flex gap-3 items-center">


<div className="
w-11
h-11
rounded-full
bg-white/10
text-white
flex
items-center
justify-center
font-bold
">

{initials}

</div>


<div className="min-w-0">

<div className="text-white text-sm truncate">

{title}

</div>

<div className="text-xs text-white/50">

{subtitle}

</div>


</div>


</div>



<button

onClick={isAdminLike ? askLogout : logout}

className="
w-full
py-3
rounded-xl
bg-white/5
text-white/70
hover:bg-red-500/20
hover:text-red-400
transition
"

>

Chiqish

</button>


</div>
);





return (

<>


{/* DESKTOP */}

<aside
 className="
 hidden lg:flex
 fixed
 left-0
 top-0
 bottom-0
 z-40

 w-[280px]

 flex-col

 bg-sidebar
 border-r
 border-white/10

 overflow-hidden
 "
>


<div className="
p-5
border-b
border-white/10
">

<Brand/>

</div>

{isAdmin && (
  <div className="px-4 pt-4">
    <DomainSwitch domain={domain} onPick={pickDomain} />
  </div>
)}


<div className="
flex-1
overflow-y-auto
sidebar-scroll
p-4
">

<nav aria-label="Asosiy menyu">
  {scrollGroups.map((g, gi) => (
    <div key={g.title || `block-${gi}`} className={gi > 0 ? "mt-5" : ""}>
      {g.title && (
        <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/35">
          {g.title}
        </div>
      )}
      <div className="space-y-1">
        {g.items.map((item) => <NavItem key={item.to} item={item} />)}
      </div>
    </div>
  ))}
</nav>


</div>




{pinnedGroup && (
  <nav aria-label="Qo'shimcha" className="flex-none space-y-1 border-t border-white/10 px-4 py-3">
    {pinnedGroup.items.map((item) => <NavItem key={item.to} item={item} />)}
  </nav>
)}

<div className="
p-4
border-t
border-white/10
">

<Account/>

</div>



</aside>





{/* ══════════ MOBIL: yuqori panel ══════════ */}

<header className={isAdminLike
  ? "lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 pb-2.5 pt-[calc(0.75rem+env(safe-area-inset-top))] bg-gradient-to-b from-[#3a1c0b] to-[#4a2410]"
  : "lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 bg-sidebar/85 backdrop-blur-xl border-b border-white/10"}>
  <Brand/>

  <div className="flex items-center gap-2">
    {isOwner && <OwnerBell dark />}
    {/* Admin: qo'ng'iroq — mijoz xabarlari (ruxsati bor bo'lsa), avatar — to'liq menyu */}
    {isAdminLike && nav.some((i)=>i.to==="/support") && (
      <NavLink to="/support" aria-label={`Xabarlar${unread ? `, ${unread} ta o‘qilmagan` : ""}`} className="press relative flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
        <i className="ti ti-bell text-[22px]"/>
        {unread>0 && <span data-testid="bell-count" className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#4a2410] bg-[#e5282a] px-1 text-[11px] font-bold leading-none text-white">{unread>99 ? "99+" : unread}</span>}
      </NavLink>
    )}
    <button
      onClick={()=>setOpen(true)}
      aria-label="Menyu"
      className={isAdminLike
        ? "press flex h-11 w-11 items-center justify-center rounded-full bg-white/25 text-white"
        : "w-9 h-9 rounded-full bg-white/8 text-white flex items-center justify-center active:scale-90 transition-transform"}
    >
      <i className={`ti ${isAdminLike ? "ti-user text-[22px]" : "ti-dots text-lg"}`}/>
    </button>
  </div>
</header>


{/* ══════════ MOBIL: pastki navigatsiya ══════════ */}

<nav className={isAdminLike
  ? "lg:hidden fixed bottom-0 left-0 right-0 z-30 rounded-t-[24px] bg-[#4a2410] px-1.5 pb-[env(safe-area-inset-bottom)]"
  : "lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-sidebar/90 backdrop-blur-xl border-t border-white/10 pb-[env(safe-area-inset-bottom)]"}>
  <div className="flex items-stretch">
    {primaryNav.map((item)=>(
      <MobileTab
        key={item.to}
        item={item}
        badge={
          item.badge==="stopped" ? stoppedCount
          : item.badge==="transfers" ? transferCount
          : item.badge==="inbox" ? inboxCount
          : 0
        }
      />
    ))}

    {moreNav.length>0 && (
      <button
        onClick={()=>setOpen(true)}
        className={tabCls(false)}
      >
        <div className="relative">
          <i className="ti ti-dots text-[21px]"/>
          {moreBadge>0 && (
            <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {moreBadge}
            </span>
          )}
        </div>
        <span className="text-[10px] font-medium">Ko'proq</span>
      </button>
    )}
  </div>
</nav>


{/* ══════════ MOBIL: to'liq menyu ══════════ */}

{open && isAdminLike && (
  <AdminMenu
    userId={user?._id || user?.login}
    domains={isAdmin ? DOMAINS : []}
    currentDomain={domain}
    itemsOf={(d)=>allowed(d === "wedding" ? weddingNav : adminNav)}
    initials={initials} title={title} subtitle={subtitle} brand={<Brand/>}
    unread={unread} onLogout={askLogout} onClose={()=>setOpen(false)}
  />
)}

{open && !isAdminLike && (
  <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">

    {/* Orqa fon */}
    <div
      onClick={()=>setOpen(false)}
      className="absolute inset-0 bg-black/50 backdrop-blur-md animate-[fadeIn_.2s_ease]"
    />

    {/* Pastdan chiqadigan varaq */}
    <div className="relative flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[26px] bg-sidebar animate-[slideUp_.34s_cubic-bezier(.32,.72,0,1)]">

      {/* Tutqich */}
      <div className="flex-none pt-2.5 pb-1">
        <div className="mx-auto h-1 w-9 rounded-full bg-white/25"/>
      </div>

      {/* Sarlavha */}
      <div className="flex flex-none items-center justify-between gap-3 px-5 pb-3 pt-1.5">
        <Brand/>
        <button
          onClick={()=>setOpen(false)}
          aria-label="Yopish"
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/10 text-white/70 active:bg-white/20"
        >
          <i className="ti ti-x text-base"/>
        </button>
      </div>

      {/* Bandlar — bitta guruhlangan ro'yxat, orasida ingichka
          ajratgich. Ikonka ustunidan keyin boshlanadi. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
        <div className="space-y-4">
          {navGroups.map((g, gi) => (
            <section key={g.title || `block-${gi}`} aria-label={g.title || undefined}>
              {g.title && (
                <h3 className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/40">{g.title}</h3>
              )}
              <div className="overflow-hidden rounded-[16px] bg-white/[0.06] divide-y divide-white/[0.07]">
                {g.items.map((item)=>(
                  <MobileRow
                    key={item.to}
                    item={item}
                    onClick={()=>setOpen(false)}
                    badge={
                      item.badge==="stopped" ? stoppedCount
                      : item.badge==="transfers" ? transferCount
                      : item.badge==="inbox" ? inboxCount
                      : 0
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Akkaunt */}
      <div className="flex-none border-t border-white/10 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Account/>
      </div>
    </div>
  </div>
)}

</>

)

}