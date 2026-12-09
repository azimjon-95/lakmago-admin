import { useSupportedDistricts } from '@/components/BannerDistrictPicker';
import { useDistricts } from '@/components/delivery/districts';
import { DISTRICT_BOUNDARIES_UI } from '@/lib/districtFlags';

/*
 * ═══ HUDUD (TUMAN) TANLASH — bonus va reklama oynasi uchun ═══
 * Bo'sh = hamma hududda. Tanlangan = faqat shu tumanlarda (server: GiftBonus.districtIds, PromoModal.districtIds).
 *
 * Ro'yxat manbai:
 *   • tuman chegaralari yoqilgan bo'lsa (VITE_DISTRICT_BOUNDARIES_ENABLED + server) — katalogdagi tumanlar (mijoz ilovasi
 *     tanlagichi bilan AYNAN bir xil; server ham faqat shularni qabul qiladi);
 *   • aks holda — umumiy tumanlar ro'yxati (GET /districts, zaxira ro'yxat bilan).
 * Shuning uchun bu blok HAR DOIM chiziladi (BannerDistrictPicker kabi flagga bog'lanib yashirinmaydi): bonus pulini LokmaGo
 * to'laydi — hududni cheklash imkoniyati yo'qolmasligi kerak.
 */
export function DistrictScopePicker({ value, onChange, label = 'Qaysi hududlarda', hintAll, hintSome, testId, note = null }) {
  const supported = useSupportedDistricts();
  const all = useDistricts();
  const list = DISTRICT_BOUNDARIES_UI && supported.length
    ? supported.map((d) => ({ id: d.id, name: d.name }))
    : all.map((d) => ({ id: d.id, name: d.uz || d.name || d.id }));
  const selected = new Set(value || []);
  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange(list.map((d) => d.id).filter((x) => next.has(x)));
  };
  const allOn = selected.size === 0;
  return (
    <fieldset className="min-w-0" data-testid={testId}>
      <legend className="mb-2 text-sm font-semibold text-ink">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onChange([])} aria-pressed={allOn}
          className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${allOn ? 'border-brand-400 bg-brand-100 text-brand-text' : 'border-line text-muted hover:bg-canvas'}`}>
          Hamma hudud
        </button>
        {list.map((d) => (
          <button key={d.id} type="button" onClick={() => toggle(d.id)} aria-pressed={selected.has(d.id)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              selected.has(d.id) ? 'border-brand-400 bg-brand-100 text-brand-text' : 'border-line text-muted hover:bg-canvas'}`}>
            {d.name}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-muted">{allOn ? hintAll : hintSome}</p>
      {!allOn && note}
    </fieldset>
  );
}
