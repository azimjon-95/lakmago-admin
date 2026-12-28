import { useMemo, useState } from 'react';
import { DistrictPicker } from './DistrictPicker';
import { districtName, useDistricts } from './districts';
import { SearchBox } from './ui';

const PAGE = 30;
const short = (name) => name.replace(' tumani', '');

/** Sof: tanlov bo'yicha kuryerga qaysi restoranlar zakazi keladi va ulardan nechtasi «o'z kuryeri»dan o'tadi. */
export function coverageSummary(restaurants, coverDistricts, restaurantIds) {
  const d = new Set(coverDistricts); const ids = new Set(restaurantIds);
  const covered = (restaurants || []).filter((r) => d.has(r.district) || ids.has(r.id));
  return { total: covered.length, switching: covered.filter((r) => r.courierMode === 'own').length };
}

/**
 * ═══ KURYERGA ZAKAZ QAYERDAN KELADI ═══ — biriktirishning YAGONA joyi (kuryer formasi).
 * Butun tuman (yangi restoranlar ham avtomatik) va/yoki alohida restoranlar. `restaurants === null` — hali yuklanmagan.
 */
export function CoveragePicker({ restaurants, coverDistricts, restaurantIds, onDistricts, onRestaurants, couriers = [], selfId = '', disabled = false, error = '' }) {
  const districts = useDistricts();
  const [q, setQ] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const inDistrict = new Set(coverDistricts);
  const picked = new Set(restaurantIds);
  const names = useMemo(() => new Map(couriers.map((c) => [c.id, c.name])), [couriers]);
  const { total, switching } = coverageSummary(restaurants, coverDistricts, restaurantIds);

  const needle = q.trim().toLowerCase();
  const shown = (restaurants || []).filter((r) => (!needle || r.name.toLowerCase().includes(needle)) && (!onlyMine || picked.has(r.id) || inDistrict.has(r.district)));
  const toggle = (id) => onRestaurants(picked.has(id) ? restaurantIds.filter((x) => x !== id) : [...restaurantIds, id]);

  return (
    <div data-testid="coverage-picker">
      <p className="mb-4 text-[12.5px] leading-snug text-muted">
        Biriktirilgan restoranlar zakazi shu kuryerga keladi. Bir restoranda bir nechta kuryer bo‘lsa — kim birinchi bossa, o‘sha oladi.
        Kuryer ishda bo‘lmasa, restoran o‘zi yetkazadi.
        {disabled && <b className="text-ink"> Biriktirishni faqat bosh admin o‘zgartiradi.</b>}
      </p>

      <div className="mb-1.5 text-[13px] font-semibold text-ink">Butun tuman</div>
      <p className="mb-2 text-[12px] text-muted">Tumandagi hamma restoran, keyin qo‘shiladiganlari ham.</p>
      <DistrictPicker multiple value={coverDistricts} onChange={onDistricts} disabled={disabled} />

      <div className="mb-2 mt-5 flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">Alohida restoranlar</span>
        <button type="button" onClick={() => { setOnlyMine((v) => !v); setLimit(PAGE); }} aria-pressed={onlyMine}
          className={`cs-tap h-9 rounded-full px-3.5 text-[12.5px] font-semibold ${onlyMine ? 'bg-ink text-white' : 'bg-canvas text-muted'}`}>Faqat tanlangan</button>
      </div>
      {error ? <p className="text-[12px] font-medium text-red-600">{error}</p> : restaurants === null ? <p className="text-[12px] text-muted">Restoranlar yuklanmoqda…</p> : (
        <>
          <SearchBox value={q} onChange={(v) => { setQ(v); setLimit(PAGE); }} placeholder="Restoran nomi" />
          <ul className="mt-2 divide-y divide-line">
            {shown.slice(0, limit).map((r) => {
              const viaDistrict = inDistrict.has(r.district);
              const on = viaDistrict || picked.has(r.id);
              const others = r.couriers.filter((id) => id !== selfId).map((id) => names.get(id)).filter(Boolean);
              return (
                <li key={r.id}>
                  <label className={`flex min-h-12 items-center gap-3 py-2 ${disabled || viaDistrict ? 'cursor-default' : 'cursor-pointer'}`}>
                    <input type="checkbox" className="h-5 w-5 flex-none" checked={on} disabled={disabled || viaDistrict} onChange={() => toggle(r.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">{r.name}</span>
                      <span className="block text-[12px] text-muted">
                        {short(districtName(districts, r.district))}{r.store ? ' · do‘kon' : ''}{viaDistrict ? ' · tuman orqali' : ''}{others.length ? ` · yana: ${others.join(', ')}` : ''}
                      </span>
                      {on && r.courierMode === 'own' && <span className="block text-[12px] font-medium text-amber-700">«O‘z kuryeri»dan LokmaGo kuryeriga o‘tadi</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p className="py-3 text-[12px] text-muted">Restoran topilmadi</p>}
          {shown.length > limit && <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="cs-tap mt-2 h-10 w-full rounded-full bg-canvas text-[13px] font-semibold text-ink">Yana {Math.min(PAGE, shown.length - limit)} ta ko‘rsatish</button>}
        </>
      )}

      {restaurants !== null && !error && (
        <div className={`mt-4 rounded-2xl px-4 py-3 text-[13px] ${total ? 'bg-canvas text-ink' : 'bg-amber-50 text-amber-800'}`} data-testid="coverage-summary">
          {total ? <><b>{total} ta restoran</b> zakazi keladi{switching ? `. ${switching} tasi hozir «O‘z kuryeri» — saqlaganda LokmaGo’ga o‘tadi (yetkazish narxi LokmaGo tarifidan).` : '.'}</> : 'Hech narsa biriktirilmagan — bu kuryerga zakaz kelmaydi.'}
        </div>
      )}
    </div>
  );
}
