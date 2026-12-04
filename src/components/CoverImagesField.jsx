import { useState } from 'react';
import { ImageUpload } from '@/components/ImageUpload';
import { optimizeUrl } from '@/lib/cloudinary';

/*
 * Restoran ICHKI sahifasi muqovasi (slayder) rasmlari — ko'pi bilan MAX ta.
 * Tashqi karta banneridan ALOHIDA. Ramka nisbati qat'iy 3:2 (allowFull=false): qirqish oynasi
 * aynan shu nisbatda, shuning uchun mijoz ilovasida rasm to'liq va to'g'ri ko'rinadi.
 * value = URL massivi, onChange(yangi massiv).
 */
export const COVER_MAX = 6;
export const COVER_ASPECT = '3/2';

export function CoverImagesField({ value = [], onChange, disabled = false }) {
  const list = Array.isArray(value) ? value : [];
  const [adding, setAdding] = useState(0); // ImageUpload'ni qayta o'rnatish uchun kalit

  const add = (url) => {
    if (!url || list.includes(url) || list.length >= COVER_MAX) return;
    onChange([...list, url]);
    setAdding((k) => k + 1);
  };
  const remove = (i) => onChange(list.filter((_, idx) => idx !== i));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div>
      <div className="rounded-xl bg-canvas border border-line px-3 py-2.5 text-xs text-muted mb-3 leading-relaxed">
        <b className="text-ink">Talab:</b> nisbat <b>3:2</b> (gorizontal), tavsiya <b>1200×800 px</b>, JPG / PNG / WebP, 5MB gacha.
        Rasm yuklashda qirqish oynasi aynan shu nisbatda ochiladi — kerakli joyni o'zingiz tanlaysiz.
        Muhim narsa (taom, nom) rasm o'rtasidagi ~60% ichida bo'lsin. Slaydlar tartib bo'yicha avtomatik almashadi.
      </div>

      {list.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
          {list.map((u, i) => (
            <div key={u} className="rounded-xl border border-line bg-surface overflow-hidden">
              <div className="relative" style={{ aspectRatio: COVER_ASPECT }}>
                <img src={optimizeUrl(u, 400)} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                <span className="absolute top-1.5 left-1.5 bg-black/60 text-white text-[11px] font-medium rounded-md px-1.5 py-0.5">{i + 1}</span>
              </div>
              <div className="flex items-center justify-between px-1.5 py-1">
                <div className="flex gap-0.5">
                  <button type="button" disabled={disabled || i === 0} onClick={() => move(i, -1)} className="w-7 h-7 rounded-md text-muted hover:bg-canvas disabled:opacity-30" aria-label="Oldinga"><i className="ti ti-arrow-left" /></button>
                  <button type="button" disabled={disabled || i === list.length - 1} onClick={() => move(i, 1)} className="w-7 h-7 rounded-md text-muted hover:bg-canvas disabled:opacity-30" aria-label="Orqaga"><i className="ti ti-arrow-right" /></button>
                </div>
                <button type="button" disabled={disabled} onClick={() => remove(i)} className="w-7 h-7 rounded-md text-red-500 hover:bg-red-50 disabled:opacity-30" aria-label="O'chirish"><i className="ti ti-trash" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {list.length < COVER_MAX ? (
        <div className="max-w-xs">
          <ImageUpload
            key={adding}
            value=""
            onChange={add}
            folder="banners"
            label={`Slayd qo'shish (${list.length}/${COVER_MAX})`}
            aspect={COVER_ASPECT}
            allowFull={false}
          />
        </div>
      ) : (
        <p className="text-xs text-muted">Eng ko'pi bilan {COVER_MAX} ta rasm — yangisini qo'shish uchun birortasini o'chiring.</p>
      )}
    </div>
  );
}
