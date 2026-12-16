import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { adminApi } from '@/api';
import { NumberInput, MoneyInput } from '@/components/form/NumberInput';
import { MapPicker } from '@/components/MapPicker';
import { ImageUpload } from '@/components/ImageUpload';
import { CoverImagesField } from '@/components/CoverImagesField';
import { useTempValue } from '@/hooks/useTempFlag';
import { RestaurantPayoutSection } from './RestaurantPayoutSection';
import { RestaurantDeliverySection } from './RestaurantDeliverySection';
import { RestaurantFiscalSection } from './RestaurantFiscalSection';
import { RestaurantServiceAreaSection } from './RestaurantServiceAreaSection';

// Restoran sozlamalari — ish tartibi, xizmat haqi, bron.
// Bu ma'lumotlar mijoz ilovasida restoran sahifasida ko'rinadi.
// Yorliq bilan raqam maydoni
function NumField({ label, value, onChange, hint, money, suffix, placeholder }) {
  const Input = money ? MoneyInput : NumberInput;
  return (
    <div>
      <label className="block text-sm font-medium text-ink mb-1.5">{label}</label>
      <Input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        {...(money ? {} : { suffix })}
      />
      {hint && <p className="text-[11px] text-muted mt-1">{hint}</p>}
    </div>
  );
}

export function RestaurantSettingsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [restaurant, setRestaurant] = useState(null);
  const [saving, setSaving] = useState(false);
  const payoutRef = useRef(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [msg, flashMsg, setMsg] = useTempValue();

  useEffect(() => {
    adminApi.getRestaurants()
      .then((list) => {
        const r = list.find((x) => x._id === id);
        if (r) setRestaurant(r);
        if (r) {
          setForm({
            openTime: r.openTime || '09:00',
            closeTime: r.closeTime || '23:00',
            legalName: r.legalName || '',
            legalAddress: r.legalAddress || '',
            inn: r.inn || '',
            minOrderAmount: r.minOrderAmount ?? null,
            deliveryFee: r.deliveryFee ?? null,
            freeDeliveryThreshold: r.freeDeliveryThreshold ?? null,
            reservationEnabled: r.reservationEnabled ?? false,
            reservationNote: r.reservationNote || '',
            // Xizmat turlari — yetkazish/olib ketish yoqilganmi
            deliveryEnabled: r.deliveryEnabled !== false,
            pickupEnabled: r.pickupEnabled !== false,
            name: r.name,
            imageUrl: r.imageUrl || '',
            coverImages: Array.isArray(r.coverImages) ? r.coverImages : [],
            // Joylashuv — kuryer va mijoz topishi uchun
            address: r.address || '',
            landmark: r.landmark || '',
            lat: r.lat ?? null,
            lng: r.lng ?? null,
          });
        }
      })
      .catch(() => setMsg({ type: 'err', text: 'Ma‘lumot yuklanmadi' }));
  }, [id]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const { name, ...rest } = form;
      const payload = { ...rest, images: rest.imageUrl ? [rest.imageUrl] : [] };
      await adminApi.updateRestaurant(id, payload);

      /*
       * Moliya (bank/karta) ham SHU tugma bilan saqlanadi —
       * ikkita alohida "Saqlash" o'rniga bitta. Agar bu qism
       * muvaffaqiyatsiz bo'lsa (masalan foydalanuvchida
       * 'billing' ruxsati yo'q), asosiy forma SAQLANGAN bo'lib
       * qoladi — faqat moliya haqida alohida xabar chiqadi,
       * butun saqlash bekor qilinmaydi.
       */
      let payoutError = '';
      try {
        await payoutRef.current?.save();
      } catch (e) {
        payoutError = e.message;
      }

      flashMsg(payoutError
        ? { type: 'err', text: `Saqlandi, lekin Moliya: ${payoutError}` }
        : { type: 'ok', text: 'Saqlandi' });
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="flex-1 p-6 text-muted">Yuklanmoqda...</div>;
  }

  return (
    <div className="flex-1 min-w-0 overflow-y-auto">
      <div className="sticky top-0 bg-canvas border-b border-line px-6 py-4 flex items-center gap-3 z-10">
        <button onClick={() => navigate('/restaurants')} className="w-9 h-9 rounded-lg border border-line hover:bg-surface flex items-center justify-center text-muted">
          <i className="ti ti-arrow-left" />
        </button>
        <div>
          <h1 className="text-xl font-semibold text-ink">{form.name} — sozlamalar</h1>
          <p className="text-sm text-muted mt-0.5">Ish tartibi, xizmat haqi, stol bron</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-6 grid gap-6">
        {/* Muassasa rasmi (banner) */}
        <section className="bg-surface border border-line rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
            <i className="ti ti-photo text-brand-600" /> Muassasa rasmi
          </h2>
          <p className="text-xs text-muted mb-4">Mijoz ilovasida restoran kartasi va sahifasida ko'rinadi</p>
          <ImageUpload
            value={form.imageUrl}
            onChange={(url) => set('imageUrl', url)}
            folder="banners"
            label=""
            aspect="16/9"
          />
        </section>

        {/* Ichki sahifa muqovasi (slayder) — tashqi banner'dan alohida */}
        <section className="bg-surface border border-line rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
            <i className="ti ti-slideshow text-brand-600" /> Ichki banner (slayd)
          </h2>
          <p className="text-xs text-muted mb-4">Restoran ichiga kirganda tepada ko'rinadi. Yuklanmasa — oddiy muassasa rasmi ko'rinadi</p>
          <CoverImagesField value={form.coverImages} onChange={(v) => set('coverImages', v)} />
        </section>

        {/* Ish tartibi */}
        <section className="bg-surface border border-line rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
            <i className="ti ti-clock text-brand-600" /> Ish tartibi
          </h2>
          <p className="text-xs text-muted mb-4">Mijoz ilovasida "Xabar · ish tartibi" oynasida ko'rinadi</p>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <Field label="Ochilish vaqti" type="time" value={form.openTime} onChange={(v) => set('openTime', v)} />
            <Field label="Yopilish vaqti" type="time" value={form.closeTime} onChange={(v) => set('closeTime', v)} />
          </div>

          <div className="grid gap-4">
            <Field label="Yuridik nom" value={form.legalName} onChange={(v) => set('legalName', v)} placeholder='MCHJ "MAK FOOD SERVIS"' />
            <Field label="Yuridik manzil" value={form.legalAddress} onChange={(v) => set('legalAddress', v)} placeholder="Toshkent, Shayxontohur t., ..." />
            <Field label="INN" value={form.inn} onChange={(v) => set('inn', v)} placeholder="301422146" />
          </div>
        </section>

        {/* Xizmat haqi */}
        <section className="bg-surface border border-line rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
            <i className="ti ti-truck-delivery text-brand-600" /> Yetkazib berish shartlari
          </h2>
          <p className="text-xs text-muted mb-4">
            Bo'sh qoldirilsa cheklov qo'llanilmaydi
          </p>

          <div className="grid gap-4">
            <NumField
              label="Minimal buyurtma"
              value={form.minOrderAmount}
              onChange={(v) => set('minOrderAmount', v)}
              money
              hint="Shu summadan kam bo'lsa buyurtma berilmaydi"
            />
            <NumField
              label="Yetkazish narxi"
              value={form.deliveryFee}
              onChange={(v) => set('deliveryFee', v)}
              money
              hint={['lokma', 'both'].includes(restaurant?.courierMode)
                ? 'Bu restoranda ishlatilmaydi — narx LokmaGo tarifidan (Kuryerlar → Sozlamalar)'
                : "Bo'sh yoki 0 = doim bepul"}
            />
            <NumField
              label="Bepul yetkazish chegarasi"
              value={form.freeDeliveryThreshold}
              onChange={(v) => set('freeDeliveryThreshold', v)}
              money
              hint={['lokma', 'both'].includes(restaurant?.courierMode)
                ? 'Shu summadan oshsa yetkazish tekin va buyurtmani restoranning o‘zi yetkazadi'
                : 'Shu summadan boshlab yetkazish bepul'}
            />
          </div>

          {/* Mijoz nimani ko'rishini tushuntiramiz */}
          {(form.minOrderAmount > 0 || form.deliveryFee > 0) && (
            <div className="mt-4 text-xs text-muted bg-canvas rounded-lg p-3 leading-relaxed">
              <div className="font-medium text-ink mb-1">Mijozga shunday ishlaydi:</div>
              {form.minOrderAmount > 0 && (
                <div>
                  • Savat {form.minOrderAmount.toLocaleString('ru-RU')} so'mdan kam bo'lsa
                  buyurtma tugmasi bloklanadi
                </div>
              )}
              {form.deliveryFee > 0 ? (
                <>
                  <div>
                    • Yetkazish {form.deliveryFee.toLocaleString('ru-RU')} so'm
                  </div>
                  {form.freeDeliveryThreshold > 0 && (
                    <div>
                      • {form.freeDeliveryThreshold.toLocaleString('ru-RU')} so'mdan
                      oshsa yetkazish bepul
                    </div>
                  )}
                </>
              ) : (
                <div>• Yetkazish bepul</div>
              )}
            </div>
          )}
        </section>

        {/* Stol bron qilish */}
        <section className="bg-surface border border-line rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
            <i className="ti ti-calendar-plus text-brand-600" /> Stol bron qilish
          </h2>
          <p className="text-xs text-muted mb-4">Yoqilsa — mijoz restoran sahifasidan stol bron qila oladi</p>

          <label className="flex items-center gap-3 cursor-pointer mb-4">
            <input
              type="checkbox"
              checked={form.reservationEnabled}
              onChange={(e) => set('reservationEnabled', e.target.checked)}
              className="w-4 h-4 accent-brand-400"
            />
            <span className="text-sm text-ink">Stol bron qilishni yoqish</span>
          </label>

          {form.reservationEnabled && (
            <Field
              label="Bron shartlari (ixtiyoriy)"
              value={form.reservationNote}
              onChange={(v) => set('reservationNote', v)}
              placeholder="Kamida 2 soat oldin bron qiling"
            />
          )}
        </section>

        {/* Yetkazib berish va olib ketish — LokmaGo admin boshqaradi */}
        <section className="bg-surface border border-line rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
            <i className="ti ti-truck-delivery text-brand-600" /> Xizmat turlari
          </h2>
          <p className="text-xs text-muted mb-4">
            Ba'zi muassasalarda yetkazib berish bo'lmasligi mumkin — o'chirilsa,
            mijoz savatida bu tanlov bloklanadi va ogohlantirish ko'rsatiladi
          </p>

          <label className="flex items-center gap-3 cursor-pointer mb-3">
            <input
              type="checkbox"
              checked={form.deliveryEnabled !== false}
              onChange={(e) => set('deliveryEnabled', e.target.checked)}
              className="w-4 h-4 accent-brand-400"
            />
            <span className="text-sm text-ink">Yetkazib berish xizmati</span>
          </label>

          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.pickupEnabled !== false}
              onChange={(e) => set('pickupEnabled', e.target.checked)}
              className="w-4 h-4 accent-brand-400"
            />
            <span className="text-sm text-ink">O'zi olib ketish</span>
          </label>

          {form.deliveryEnabled === false && form.pickupEnabled === false && (
            <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">
              Diqqat: ikkalasi ham o'chirilgan — mijoz umuman buyurtma bera olmaydi.
              Kamida bittasi yoqilgan bo'lishi kerak.
            </div>
          )}
        </section>

        {/* ═══ HUDUD va KIM YETKAZADI — o'z saqlash tugmasi bilan (RestaurantDeliverySection.jsx) ═══ */}
        {/* Katalog hududi (flag yoqilgan bo'lsa) — kuryer tumanidan alohida (RestaurantServiceAreaSection.jsx) */}
        {restaurant && <RestaurantServiceAreaSection restaurant={restaurant} />}
        {restaurant && <RestaurantDeliverySection restaurant={restaurant} />}

        {/*
          ═══ MOLIYA — TO'LOV REKVIZITI ═══
          Ataylab asosiy formadan TASHQARIDA, o'z saqlash tugmasi
          bilan — yuqoridagi izohga qarang (RestaurantPayoutSection.jsx).
        */}
        <section className="bg-surface rounded-2xl p-5 border border-line">
          <h2 className="text-base font-semibold text-ink mb-1">Moliya</h2>
          <p className="text-xs text-muted mb-4">
            Buxgalter pulni qayerga o'tkazishi — bank hisobi yoki karta.
          </p>
          <RestaurantPayoutSection ref={payoutRef} restaurantId={id} />
        </section>

        {/* ═══ PAYME FISKAL CHEK — o'z saqlash tugmalari bilan (RestaurantFiscalSection.jsx) ═══ */}
        <RestaurantFiscalSection restaurantId={id} />

        {msg && (
          <div className={`text-sm rounded-xl px-4 py-3 ${msg.type === 'ok' ? 'text-green-600 bg-green-50' : 'text-red-600 bg-red-50'}`}>
            {msg.text}
          </div>
        )}

        <div className="flex gap-3 pb-6">
          <button onClick={() => navigate('/restaurants')} className="px-6 py-3 border border-line text-muted rounded-xl hover:bg-surface">
            Orqaga
          </button>
          <button onClick={save} disabled={saving} className="flex-1 bg-brand-400 text-brand-text font-medium py-3 rounded-xl hover:bg-brand-600 hover:text-white transition-colors disabled:opacity-50">
            {saving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </div>

      {mapOpen && (
        <MapPicker
          lat={form.lat}
          lng={form.lng}
          address={form.address}
          onPick={({ lat, lng, address }) => {
            set('lat', lat);
            set('lng', lng);
            if (address && !form.address?.trim()) set('address', address);
          }}
          onClose={() => setMapOpen(false)}
        />
      )}
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <div>
      <label className="block text-sm font-medium text-ink mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-canvas text-ink outline-none focus:border-brand-400 transition-colors"
      />
    </div>
  );
}


