import { useEffect, lazy, Suspense } from 'react';
import { MarketCategoriesPage } from './pages/admin/MarketCategoriesPage';
import { NearMinRulesPage } from './pages/admin/NearMinRulesPage';
import { TaxiDeliveryPage } from './pages/admin/TaxiDeliveryPage';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '@/store/auth';
import { Sidebar } from '@/components/Sidebar';
import { PullToRefresh, RefreshBoundary } from '@/components/PullToRefresh';
import { NotificationCenter } from '@/components/NotificationCenter';
import { ReservationAlert } from '@/components/ReservationAlert';
import { LoginPage } from '@/pages/LoginPage';
import { MorningCheckBanner } from '@/components/restaurant/MorningCheckBanner';

/*
 * KOD BO'LINISHI (code splitting) — 2026-08 optimizatsiya.
 *
 * Avval 37 ta sahifa bitta faylga (554 KB) qo'shilib, foydalanuvchi
 * qaysi sahifaga kirishidan qat'i nazar HAMMASI birdan yuklanardi —
 * "panel og'ir ochiladi" shikoyatining asosiy sababi shu edi.
 *
 * Endi har bir sahifa alohida bo'lak: faqat ochilgan sahifa
 * yuklanadi. Login sahifasi ataylab lazy EMAS — u birinchi
 * ko'rinadigan ekran, uni kechiktirish mantiqsiz.
 */
const IncidentsPage = lazy(() => import('@/pages/admin/IncidentsPage').then((m) => ({ default: m.IncidentsPage })));
const DashboardPage = lazy(() => import('@/pages/admin/DashboardPage').then((m) => ({ default: m.DashboardPage })));
// ── To'yxonalar sohasi (alohida server) — faqat admin, faqat tanlanganda yuklanadi
const WeddingDashboardPage = lazy(() => import('@/pages/wedding/WeddingDashboardPage').then((m) => ({ default: m.WeddingDashboardPage })));
const WeddingVenuesPage = lazy(() => import('@/pages/wedding/VenuesPage').then((m) => ({ default: m.VenuesPage })));
const WeddingVenueFormPage = lazy(() => import('@/pages/wedding/VenueFormPage').then((m) => ({ default: m.VenueFormPage })));
const WeddingBookingsPage = lazy(() => import('@/pages/wedding/BookingsPage').then((m) => ({ default: m.WeddingBookingsPage })));
const WeddingPaymentsPage = lazy(() => import('@/pages/wedding/PaymentsPage').then((m) => ({ default: m.PaymentsPage })));
const WeddingVendorsPage = lazy(() => import('@/pages/wedding/VendorsPage').then((m) => ({ default: m.VendorsPage })));
// ── To'yxona egasi (CRM) — role 'venue_owner'
const OwnerCalendarPage = lazy(() => import('@/pages/owner/OwnerCalendarPage').then((m) => ({ default: m.OwnerCalendarPage })));
const OwnerInboxHost = lazy(() => import('@/pages/owner/inbox/OwnerInboxHost').then((m) => ({ default: m.OwnerInboxHost })));
const OwnerReservationsPage = lazy(() => import('@/pages/owner/OwnerReservationsPage').then((m) => ({ default: m.OwnerReservationsPage })));
const OwnerFinancePage = lazy(() => import('@/pages/owner/OwnerFinancePage').then((m) => ({ default: m.OwnerFinancePage })));
const OwnerEmployeesPage = lazy(() => import('@/pages/owner/OwnerEmployeesPage').then((m) => ({ default: m.OwnerEmployeesPage })));
const RestaurantsPage = lazy(() => import('@/pages/admin/RestaurantsPage').then((m) => ({ default: m.RestaurantsPage })));
const CreateRestaurantLayout = lazy(() => import('@/pages/admin/create-restaurant/context').then((m) => ({ default: m.CreateRestaurantLayout })));
const Step1Basic = lazy(() => import('@/pages/admin/create-restaurant/Step1Basic').then((m) => ({ default: m.Step1Basic })));
const Step2Address = lazy(() => import('@/pages/admin/create-restaurant/Step2Address').then((m) => ({ default: m.Step2Address })));
const Step3Settings = lazy(() => import('@/pages/admin/create-restaurant/Step3Settings').then((m) => ({ default: m.Step3Settings })));
const Step4Review = lazy(() => import('@/pages/admin/create-restaurant/Step4Review').then((m) => ({ default: m.Step4Review })));
const RestaurantSettingsPage = lazy(() => import('@/pages/admin/RestaurantSettingsPage').then((m) => ({ default: m.RestaurantSettingsPage })));
const RestaurantDetailPage = lazy(() => import('@/pages/admin/RestaurantDetailPage').then((m) => ({ default: m.RestaurantDetailPage })));
const UsersPage = lazy(() => import('@/pages/admin/UsersPage').then((m) => ({ default: m.UsersPage })));
const SettingsPage = lazy(() => import('@/pages/admin/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const MonitoringPage = lazy(() => import('@/pages/admin/MonitoringPage').then((m) => ({ default: m.MonitoringPage })));
const SecurityPage = lazy(() => import('@/pages/admin/SecurityPage').then((m) => ({ default: m.SecurityPage })));
const MarkupRequestsPage = lazy(() => import('@/pages/admin/MarkupRequestsPage').then((m) => ({ default: m.MarkupRequestsPage })));
const BillingPage = lazy(() => import('@/pages/admin/BillingPage').then((m) => ({ default: m.BillingPage })));
const BotBroadcastPage = lazy(() => import('@/pages/admin/BotBroadcastPage').then((m) => ({ default: m.BotBroadcastPage })));
const StaffPage = lazy(() => import('@/pages/admin/StaffPage').then((m) => ({ default: m.StaffPage })));
const CourierAccountsPage = lazy(() => import('@/pages/admin/CourierAccountsPage').then((m) => ({ default: m.CourierAccountsPage })));
const CatalogPage = lazy(() => import('@/pages/admin/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const PromoAdminPage = lazy(() => import('@/pages/admin/PromoAdminPage').then((m) => ({ default: m.PromoAdminPage })));
const DineInAdminPage = lazy(() => import('@/pages/admin/DineInAdminPage').then((m) => ({ default: m.DineInAdminPage })));
const RevenuePage = lazy(() => import('@/pages/admin/RevenuePage').then((m) => ({ default: m.RevenuePage })));
const BannersPage = lazy(() => import('@/pages/admin/BannersPage').then((m) => ({ default: m.BannersPage })));
const FreeDeliveryReportPage = lazy(() => import('@/pages/admin/gift/FreeDeliveryReportPage').then((m) => ({ default: m.FreeDeliveryReportPage })));
const BonusesPage = lazy(() => import('@/pages/admin/bonus/BonusesPage').then((m) => ({ default: m.BonusesPage })));
const PromoBatchPage = lazy(() => import('@/pages/admin/bonus/PromoBatchPage').then((m) => ({ default: m.PromoBatchPage })));
const PromoModalsPage = lazy(() => import('@/pages/admin/promo/PromoModalsPage').then((m) => ({ default: m.PromoModalsPage })));
const AppIconsPage = lazy(() => import('@/pages/admin/app/AppIconsPage').then((m) => ({ default: m.AppIconsPage })));
const AppVersionsPage = lazy(() => import('@/pages/admin/app/AppVersionsPage').then((m) => ({ default: m.AppVersionsPage })));
const AppSettingsPage = lazy(() => import('@/pages/admin/app/AppSettingsPage').then((m) => ({ default: m.AppSettingsPage })));
const StaffAppVersionsPage = lazy(() => import('@/pages/admin/app/StaffAppVersionsPage').then((m) => ({ default: m.StaffAppVersionsPage })));
const RestaurantAppPage = lazy(() => import('@/pages/admin/app/RestaurantAppPage').then((m) => ({ default: m.RestaurantAppPage })));
const OrdersMonitorPage = lazy(() => import('@/pages/admin/OrdersMonitorPage').then((m) => ({ default: m.OrdersMonitorPage })));
const GroupsPage = lazy(() => import('@/pages/admin/GroupsPage').then((m) => ({ default: m.GroupsPage })));
const SupportPage = lazy(() => import('@/pages/admin/SupportPage').then((m) => ({ default: m.SupportPage })));
const RestaurantOrdersPage = lazy(() => import('@/pages/restaurant/OrdersPage').then((m) => ({ default: m.RestaurantOrdersPage })));
const RestaurantBillingPage = lazy(() => import('@/pages/restaurant/RestaurantBillingPage').then((m) => ({ default: m.RestaurantBillingPage })));
const RestaurantMenuPage = lazy(() => import('@/pages/restaurant/MenuPage').then((m) => ({ default: m.RestaurantMenuPage })));
const RestaurantBannerPage = lazy(() => import('@/pages/restaurant/BannerPage').then((m) => ({ default: m.RestaurantBannerPage })));
const RestaurantProfilePage = lazy(() => import('@/pages/restaurant/ProfilePage').then((m) => ({ default: m.RestaurantProfilePage })));
const TelegramStaffPage = lazy(() => import('@/pages/restaurant/TelegramStaffPage').then((m) => ({ default: m.TelegramStaffPage })));
const NotificationSettingsPage = lazy(() => import('@/pages/restaurant/NotificationSettingsPage').then((m) => ({ default: m.NotificationSettingsPage })));
const StopListPage = lazy(() => import('@/pages/restaurant/StopListPage').then((m) => ({ default: m.StopListPage })));
const MorningChecksPage = lazy(() => import('@/pages/admin/MorningChecksPage').then((m) => ({ default: m.MorningChecksPage })));
const DineInPage = lazy(() => import('@/pages/restaurant/DineInPage').then((m) => ({ default: m.DineInPage })));
const DineInLivePage = lazy(() => import('@/pages/restaurant/DineInLivePage').then((m) => ({ default: m.DineInLivePage })));
const DineInHistoryPage = lazy(() => import('@/pages/restaurant/DineInHistoryPage').then((m) => ({ default: m.DineInHistoryPage })));
const KioskLinksPage = lazy(() => import('@/pages/restaurant/KioskLinksPage').then((m) => ({ default: m.KioskLinksPage })));
const MenuTransferPage = lazy(() => import('@/pages/restaurant/MenuTransferPage').then((m) => ({ default: m.MenuTransferPage })));
const PromotionPage = lazy(() => import('@/pages/restaurant/PromotionPage').then((m) => ({ default: m.PromotionPage })));
const ReservationsPage = lazy(() => import('@/pages/restaurant/ReservationsPage').then((m) => ({ default: m.ReservationsPage })));

// Panel karkasi (sidebar + sahifa).
//
// Mobil va desktop farqi:
//   • Desktop — tugma bosilsa sidebar yashirinadi va sahifa butun
//     ekranni oladi. Sichqoncha bilan chiqish oson.
//   • Mobil — to'liq ekran avtomatik yoqiladi (brauzer paneli
//     aylantirganda paydo bo'lib-yo'qolib panelni sakratardi),
//     lekin ilovaning O'Z menyulari yashirilmaydi: ular yagona
//     navigatsiya vositasi.
//
// Mobilda sahifa emas, ichki maydon suriladi — yuqori panel va
// pastki menyu joyida qotib turadi.

/** Sahifa bo'lagi yuklanayotganda ko'rinadigan yengil ko'rsatkich. */
function PageLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-7 w-7 animate-spin rounded-full border-[2.5px] border-line border-t-brand-400" />
    </div>
  );
}

function Shell({ children }) {
  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-canvas lg:block lg:h-auto lg:min-h-screen lg:overflow-visible">

      <Sidebar />

      {/* Bildirishnoma markazi — sahifa almashsa ham yashamaydi,
          shuning uchun karkas darajasida turadi */}
      <NotificationCenter />
      <ReservationAlert />

      {/* Ekranni pastga tortib yangilash (faqat mobil/touch) — ko'rsatkich sarlavha ostida */}
      <PullToRefresh />

      {/* Kontent. Mobilda aynan shu maydon suriladi. */}
      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-none lg:ml-[280px] lg:min-h-screen lg:flex-none lg:overflow-visible lg:pb-0">
        {/* Pastki menyu fixed — oxirgi element uning ostida
            qolib ketmasligi uchun bo'shliq qoldiramiz */}
        <div className="w-full pb-[calc(64px+env(safe-area-inset-bottom,0px))] lg:min-h-screen lg:pb-0">
          {/* Sahifa bo'lagi yuklanguncha — yengil ko'rsatkich.
              Kod bo'linishi tufayli bu odatda bir lahza (bo'lak
              kichik va keshlanadi). */}
          <RefreshBoundary>
            <Suspense fallback={<PageLoading />}>
              {children}
            </Suspense>
          </RefreshBoundary>
        </div>
      </main>

    </div>
  );
}

// Admin va LokmaGo xodimi (staff) uchun himoyalangan sahifalar.
// Xodim uchun HAR BIR sahifa `allowedPages` orqali qayta
// tekshiriladi — sidebar'da yashirilgan bo'lsa ham, to'g'ridan-
// to'g'ri URL orqali kirishga urinilsa qayta yo'naltiriladi
// (server API'si baribir 403 qaytaradi, lekin bo'sh/singan
// sahifa ko'rsatish o'rniga tozaroq tajriba).
function Guarded({ page, children }) {
  const user = useAuth((s) => s.user);
  if (user?.role === 'admin') return children;
  if (user?.role === 'staff' && user?.allowedPages?.includes(page)) return children;
  return <Navigate to="/" replace />;
}

// To'yxonalar sohasi — faqat administrator (xodimlarga ochilmaydi)
function AdminOnly({ children }) {
  const user = useAuth((s) => s.user);
  return user?.role === 'admin' ? children : <Navigate to="/" replace />;
}

function AdminRoutes() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        {/* To'yxonalar sohasi — LokmaGo ma'lumotlari bilan aralashmaydi */}
        <Route path="/weddings" element={<AdminOnly><WeddingDashboardPage /></AdminOnly>} />
        <Route path="/weddings/venues" element={<AdminOnly><WeddingVenuesPage /></AdminOnly>} />
        <Route path="/weddings/venues/:id" element={<AdminOnly><WeddingVenueFormPage /></AdminOnly>} />
        <Route path="/weddings/bookings" element={<AdminOnly><WeddingBookingsPage /></AdminOnly>} />
        <Route path="/weddings/payments" element={<AdminOnly><WeddingPaymentsPage /></AdminOnly>} />
        <Route path="/weddings/videographers" element={<AdminOnly><WeddingVendorsPage key="video" type="video" /></AdminOnly>} />
        <Route path="/weddings/corteges" element={<AdminOnly><WeddingVendorsPage key="cortege" type="cortege" /></AdminOnly>} />
        <Route path="/restaurants" element={<Guarded page="restaurants"><RestaurantsPage /></Guarded>} />
        {/* Muammoli mijozlar — buyurtmadan voz kechish so'rovlari, naqd o'chirish, bloklash */}
        <Route path="/security" element={<AdminOnly><SecurityPage /></AdminOnly>} />
        <Route path="/monitoring" element={<AdminOnly><MonitoringPage /></AdminOnly>} />
        <Route path="/markup-requests" element={<Guarded page="billing"><MarkupRequestsPage /></Guarded>} />
        <Route path="/incidents" element={<Guarded page="orders"><IncidentsPage /></Guarded>} />
        <Route path="/restaurants/new" element={<Guarded page="restaurants"><CreateRestaurantLayout /></Guarded>}>
          <Route index element={<Navigate to="asosiy" replace />} />
          <Route path="asosiy" element={<Step1Basic />} />
          <Route path="manzil" element={<Step2Address />} />
          <Route path="sozlamalar" element={<Step3Settings />} />
          <Route path="tekshiruv" element={<Step4Review />} />
        </Route>
        <Route path="/restaurants/:id/settings" element={<Guarded page="restaurants"><RestaurantSettingsPage /></Guarded>} />
        <Route path="/restaurants/:id" element={<Guarded page="restaurants"><RestaurantDetailPage /></Guarded>} />
        <Route path="/orders" element={<Guarded page="orders"><OrdersMonitorPage /></Guarded>} />
        <Route path="/groups" element={<Guarded page="groups"><GroupsPage /></Guarded>} />
        <Route path="/support" element={<Guarded page="notifications"><SupportPage /></Guarded>} />
        <Route path="/revenue" element={<Guarded page="revenue"><RevenuePage /></Guarded>} />
        <Route path="/banners" element={<Guarded page="banners"><BannersPage /></Guarded>} />
        <Route path="/promo-modals" element={<Guarded page="banners"><PromoModalsPage /></Guarded>} />
        <Route path="/bonuses" element={<Navigate to="/gift-bonuses" replace />} />
        <Route path="/bonuses/batches/:id" element={<Navigate to="/gift-bonuses?tab=promo&sub=batches" replace />} />
        <Route path="/gift-bonuses" element={<Guarded page="banners"><BonusesPage /></Guarded>} />
        <Route path="/gift-bonuses/batches/:id" element={<Guarded page="banners"><PromoBatchPage /></Guarded>} />
        <Route path="/gift-bonuses/:id/report" element={<Guarded page="banners"><FreeDeliveryReportPage /></Guarded>} />
        <Route path="/app-settings" element={<AdminOnly><AppSettingsPage /></AdminOnly>} />
        <Route path="/app-versions" element={<AdminOnly><AppVersionsPage /></AdminOnly>} />
        <Route path="/app-icons" element={<AdminOnly><AppIconsPage /></AdminOnly>} />
        <Route path="/restaurant-app" element={<AdminOnly><RestaurantAppPage /></AdminOnly>} />
        <Route path="/staff-app-versions" element={<AdminOnly><StaffAppVersionsPage /></AdminOnly>} />
        <Route path="/settings" element={<Guarded page="settings"><SettingsPage /></Guarded>} />
        <Route path="/billing" element={<Guarded page="billing"><BillingPage /></Guarded>} />
        <Route path="/bot" element={<Guarded page="bot"><BotBroadcastPage /></Guarded>} />
        <Route path="/staff" element={<Guarded page="staff"><StaffPage /></Guarded>} />
        {/* Eski «Kuryerlar» (Telegram reyestri) o'chirildi; eski havola yangi sahifaga yo'naltiriladi */}
        <Route path="/couriers" element={<Navigate to="/courier-accounts" replace />} />
        <Route path="/courier-accounts" element={<Guarded page="couriers"><CourierAccountsPage /></Guarded>} />
        <Route path="/catalog" element={<Guarded page="catalog"><CatalogPage /></Guarded>} />
        <Route path="/market-categories" element={<AdminOnly><MarketCategoriesPage /></AdminOnly>} />
        <Route path="/near-min-rules" element={<AdminOnly><NearMinRulesPage /></AdminOnly>} />
        <Route path="/taxi-delivery" element={<AdminOnly><TaxiDeliveryPage /></AdminOnly>} />
        <Route path="/promo-admin" element={<Guarded page="marketing"><PromoAdminPage /></Guarded>} />
        <Route path="/dine-in-admin" element={<Guarded page="dinein"><DineInAdminPage /></Guarded>} />
        <Route path="/morning-checks" element={<Guarded page="restaurants"><MorningChecksPage /></Guarded>} />
        <Route path="/users" element={<Guarded page="settings"><UsersPage /></Guarded>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

// Restoran uchun himoyalangan sahifalar
function RestaurantRoutes() {
  // Do'kon (Market): Dine-in va stol bron sahifalari yo'q — URL orqali ham ochilmaydi
  const isStore = useAuth((s) => Boolean(s.restaurant?.isStore));
  const FoodOnly = ({ children }) => (isStore ? <Navigate to="/" replace /> : children);
  return (
    <Shell>
      {/* Ertalabki ochilish tekshiruvi: faqat 'pending' bo'lganda, sahifa tepasida */}
      <MorningCheckBanner />
      <Routes>
        <Route path="/" element={<RestaurantOrdersPage />} />
        <Route path="/billing" element={<RestaurantBillingPage />} />
        <Route path="/menu" element={<RestaurantMenuPage />} />
        <Route path="/banner" element={<RestaurantBannerPage />} />
        <Route path="/profile" element={<RestaurantProfilePage />} />
        <Route path="/telegram" element={<TelegramStaffPage />} />
        <Route path="/stop-list" element={<StopListPage />} />
        <Route path="/notifications" element={<NotificationSettingsPage />} />
        <Route path="/dine-in" element={<FoodOnly><DineInPage /></FoodOnly>} />
        <Route path="/dine-in-live" element={<FoodOnly><DineInLivePage /></FoodOnly>} />
        <Route path="/dine-in-history" element={<FoodOnly><DineInHistoryPage /></FoodOnly>} />
        <Route path="/kiosk-links" element={<FoodOnly><KioskLinksPage /></FoodOnly>} />
        <Route path="/menu-transfer" element={<MenuTransferPage />} />
        <Route path="/promotion" element={<PromotionPage />} />
        <Route path="/reservations" element={<FoodOnly><ReservationsPage /></FoodOnly>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

/*
 * To'yxona egasi — faqat o'z CRM sahifalari. Boshqa har qanday yo'l
 * kalendarga qaytadi (LokmaGo bo'limlariga o'tib bo'lmaydi; server ham
 * 'venue_owner' tokeniga faqat /api/owner/wedding/* ni ochadi).
 * Bildirishnoma markazi (LokmaGo buyurtmalari) bu yerda yo'q.
 */
function OwnerRoutes() {
  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-canvas lg:block lg:h-auto lg:min-h-screen lg:overflow-visible">
      <Sidebar />
      <PullToRefresh />
      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-none lg:ml-[280px] lg:min-h-screen lg:flex-none lg:overflow-visible lg:pb-0">
        <div className="w-full pb-[calc(64px+env(safe-area-inset-bottom,0px))] lg:min-h-screen lg:pb-0">
          <RefreshBoundary>
          <Suspense fallback={<PageLoading />}>
            {/* Mijoz bron so'rovlari: jonli xabar (ovoz, toast) va bron kartasi — har sahifada */}
            <OwnerInboxHost />
            <Routes>
              <Route path="/" element={<OwnerCalendarPage />} />
              <Route path="/reservations" element={<OwnerReservationsPage />} />
              <Route path="/finance" element={<OwnerFinancePage />} />
              <Route path="/employees" element={<OwnerEmployeesPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          </RefreshBoundary>
        </div>
      </main>
    </div>
  );
}

function AppInner() {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const init = useAuth((s) => s.init);

  useEffect(() => { init(); }, [init]);

  if (status === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-muted">
        <i className="ti ti-loader-2 animate-spin text-2xl" />
      </div>
    );
  }

  // Kirmagan bo'lsa — login. /eka bo'lsa admin ko'rinishi.
  if (status === 'guest') {
    return (
      <Routes>
        <Route path="/eka" element={<LoginPage isAdminRoute />} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  // Kirgan — rolga qarab
  if (user?.role === 'admin' || user?.role === 'staff') return <AdminRoutes />;
  if (user?.role === 'restaurant') return <RestaurantRoutes />;
  if (user?.role === 'venue_owner') return <OwnerRoutes />;

  return <div className="p-10 text-center text-muted">Noma'lum rol</div>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppInner />
    </BrowserRouter>
  );
}
