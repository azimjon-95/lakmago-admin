import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';

/*
 * ═══ TAKSI ORQALI YETKAZISH (faqat bosh admin) ═══
 * Tanlangan restoranlarning taomlarini jadvalga ko'ra ONLAYN TAKSI yetkazadi: har kuni «yonadi» soatida boshlanadi,
 * «o'chadi» soatida tugaydi (masalan 22:00 → ertasi 07:00), N oy davomida. O'chganda ilova avvalgidek ishlaydi.
 * Yonib turganda mijoz savatda va restoran sahifasida «taksida yetkaziladi» ni ko'radi, yetkazish puli SHU yerdagi
 * tarifdan hisoblanadi (boshlang'ich narx + bepul masofadan keyin har km; ixtiyoriy min/max).
 * Server: lakmago-server services/taxiDelivery.js (yagona hisob). Soat — Toshkent vaqti.
 */
const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} so‘m`;
const TZ = 'Asia/Tashkent';
const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const ymdLabel = (s) => { const [y, m, d] = String(s || '').split('-'); return y ? `${d}.${m}.${y}` : '—'; };
const toMin = (s) => { const m = /^(\d{2}):(\d{2})$/.exec(s || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// Server bilan bir xil: startsOn dan `months` oy keyingi sananing oldingi kuni (faqat ko'rsatish uchun; saqlashda server hisoblaydi)
function endOfPeriod(startsOn, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startsOn || '');
  const n = Math.round(Number(months));
  if (!m || !(n >= 1)) return '';
  const y = Number(m[1]); const mo = Number(m[2]) - 1 + n; const day = Number(m[3]);
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const next = new Date(Date.UTC(y, mo, Math.min(day, last)));
  next.setUTCDate(next.getUTCDate() - 1);
  return next.toISOString().slice(0, 10);
}
const empty = () => ({
  name: '', restaurantIds: [], startTime: '22:00', endTime: '07:00', startsOn: todayYmd(), months: '3',
  basePrice: '15000', freeKm: '1', perKm: '2000', minFee: '0', maxFee: '0', maxDistanceKm: '0', showNotice: true, isActive: true,
});
const num = (v) => Number(String(v).replace(/\s/g, '').replace(',', '.'));

function stateOf(r, today) {
  if (!r.isActive) return { key: 'off', label: 'O‘chirilgan', cls: 'bg-gray-100 text-gray-600' };
  if (r.activeNow) return { key: 'on', label: 'Hozir yonib turibdi', cls: 'bg-green-100 text-green-700' };
  if (today < r.startsOn) return { key: 'wait', label: `Boshlanadi: ${ymdLabel(r.startsOn)}`, cls: 'bg-blue-50 text-blue-700' };
  if (today > r.endsOn) return { key: 'end', label: 'Davr tugagan', cls: 'bg-gray-100 text-gray-600' };
  return { key: 'idle', label: `Kutmoqda · ${r.startTime} da yonadi`, cls: 'bg-amber-50 text-amber-700' };
}

export function TaxiDeliveryPage() {
  const [rules, setRules] = useState([]);
  const [rests, setRests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(null);   // { mode, id?, data }
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { const r = await adminApi.getTaxiRules(); setRules(r.rules || []); setRests(r.restaurants || []); }
    catch (e) { setErr(e.message || 'Yuklab bo‘lmadi'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Holat belgisi (yonib turibdi / kutmoqda) soat o'tishi bilan o'zgaradi — har daqiqada yangilaymiz
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) load(); }, 60000); return () => clearInterval(t); }, [load]);

  const restById = useMemo(() => new Map(rests.map((r) => [r.id, r])), [rests]);
  const today = todayYmd();

  const openNew = () => { setQ(''); setErr(''); setEditing({ mode: 'new', data: empty() }); };
  const openEdit = (r) => {
    setQ(''); setErr('');
    setEditing({ mode: 'edit', id: r.id, data: {
      name: r.name, restaurantIds: [...r.restaurantIds], startTime: r.startTime, endTime: r.endTime, startsOn: r.startsOn, months: String(r.months),
      basePrice: String(r.basePrice), freeKm: String(r.freeKm), perKm: String(r.perKm), minFee: String(r.minFee), maxFee: String(r.maxFee),
      maxDistanceKm: String(r.maxDistanceKm), showNotice: r.showNotice !== false, isActive: r.isActive,
    } });
  };
  const setData = (patch) => { setErr(''); setEditing((ed) => ({ ...ed, data: { ...ed.data, ...patch } })); };

  const save = async () => {
    const d = editing.data;
    const body = {
      name: d.name.trim(), restaurantIds: d.restaurantIds, startTime: d.startTime, endTime: d.endTime, startsOn: d.startsOn, months: Math.round(num(d.months)),
      basePrice: Math.round(num(d.basePrice)), freeKm: num(d.freeKm), perKm: Math.round(num(d.perKm)),
      minFee: Math.round(num(d.minFee)), maxFee: Math.round(num(d.maxFee)), maxDistanceKm: num(d.maxDistanceKm), showNotice: !!d.showNotice, isActive: !!d.isActive,
    };
    if (!body.name) { setErr('Jadval nomini kiriting'); return; }
    if (!body.restaurantIds.length) { setErr('Kamida bitta restoranni tanlang'); return; }
    if (toMin(body.startTime) === null || toMin(body.endTime) === null) { setErr('Yonish va o‘chish soatini kiriting'); return; }
    if (body.startTime === body.endTime) { setErr('Yonish va o‘chish vaqti bir xil bo‘lmasin'); return; }
    if (!body.startsOn) { setErr('Boshlanish sanasini tanlang'); return; }
    if (!Number.isInteger(body.months) || body.months < 1 || body.months > 24) { setErr('Davomiylik 1 – 24 oy oralig‘ida bo‘lsin'); return; }
    for (const [k, label] of [['basePrice', 'Boshlang‘ich narx'], ['freeKm', 'Bepul masofa'], ['perKm', 'Har km narxi'], ['minFee', 'Eng kam narx'], ['maxFee', 'Eng ko‘p narx'], ['maxDistanceKm', 'Eng uzoq masofa']]) {
      if (!Number.isFinite(body[k]) || body[k] < 0) { setErr(`${label} noto‘g‘ri`); return; }
    }
    if (body.maxFee > 0 && body.minFee > body.maxFee) { setErr('Eng kam narx eng ko‘p narxdan katta bo‘lmasin'); return; }
    if (body.maxFee > 0 && body.basePrice > body.maxFee) { setErr('Boshlang‘ich narx eng ko‘p narxdan katta bo‘lmasin'); return; }
    setBusy(true); setErr('');
    try {
      if (editing.mode === 'new') await adminApi.createTaxiRule(body);
      else await adminApi.updateTaxiRule(editing.id, body);
      setEditing(null); await load();
    } catch (e) { setErr(e.message || 'Saqlab bo‘lmadi'); }
    finally { setBusy(false); }
  };

  const toggle = async (r) => {
    try { await adminApi.updateTaxiRule(r.id, { isActive: !r.isActive }); await load(); }
    catch (e) { setErr(e.message); }
  };
  const remove = async (r) => {
    const ok = await confirm({ title: 'Jadval o‘chirilsinmi?', content: `«${r.name}» o‘chadi — restoranlar darhol avvalgi yetkazish holatiga qaytadi.`, okText: 'O‘chirish', tone: 'danger' });
    if (!ok) return;
    try { await adminApi.deleteTaxiRule(r.id); await load(); }
    catch (e) { setErr(e.message); }
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rests.filter((r) => r.name.toLowerCase().includes(s)) : rests;
  }, [rests, q]);
  const selected = new Set(editing?.data.restaurantIds || []);
  const toggleRest = (id) => setData({ restaurantIds: selected.has(id) ? [...selected].filter((x) => x !== id) : [...selected, id] });
  const selectShown = () => setData({ restaurantIds: [...new Set([...selected, ...shown.map((r) => r.id)])] });
  const clearShown = () => { const ids = new Set(shown.map((r) => r.id)); setData({ restaurantIds: [...selected].filter((x) => !ids.has(x)) }); };

  // Namuna: mijoz qancha to'laydi (server yo'l masofasini oladi; bu yerda taxminiy)
  const sample = useMemo(() => {
    if (!editing) return [];
    const d = editing.data;
    const base = Math.round(num(d.basePrice)) || 0; const free = num(d.freeKm) || 0; const per = Math.round(num(d.perKm)) || 0;
    const min = Math.round(num(d.minFee)) || 0; const max = Math.round(num(d.maxFee)) || 0;
    return [1, 3, 5, 8].map((km) => {
      let p = base + Math.round((Math.max(0, km - free) * per) / 100) * 100;
      if (min > 0 && p < min) p = min;
      if (max > 0 && p > max) p = max;
      return { km, p };
    });
  }, [editing]);
  const endsPreview = editing ? endOfPeriod(editing.data.startsOn, editing.data.months) : '';
  const overnight = editing ? (toMin(editing.data.endTime) !== null && toMin(editing.data.startTime) !== null && toMin(editing.data.endTime) < toMin(editing.data.startTime)) : false;

  const input = 'w-full mt-1 px-3 py-2 rounded-xl border border-line text-sm';

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0">
      <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-ink">Taksi orqali yetkazish</h1>
          <p className="text-sm text-muted mt-0.5 max-w-2xl">
            Tanlangan restoranlarning taomlarini belgilangan soatlarda onlayn taksi yetkazadi. Soat va davr tugagach ilova avvalgidek ishlaydi.
            Yonib turganda mijoz «taksida yetkaziladi» ni ko‘radi va yetkazish puli shu yerdagi tarifdan hisoblanadi. Vaqt — Toshkent vaqti.
          </p>
        </div>
        <button onClick={openNew} className="bg-brand-400 text-brand-text font-medium px-4 py-2 rounded-xl hover:bg-brand-600 hover:text-white transition-colors">
          <i className="ti ti-plus" /> Yangi jadval
        </button>
      </div>

      {err && !editing && <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">{err}</div>}

      {loading && !rules.length ? (
        <div className="text-muted text-sm py-10 text-center">Yuklanmoqda...</div>
      ) : rules.length === 0 ? (
        <div className="bg-surface border border-dashed border-line rounded-xl px-6 py-10 text-center">
          <i className="ti ti-car text-3xl text-muted" />
          <p className="text-sm text-ink font-medium mt-2">Hali jadval yo‘q</p>
          <p className="text-sm text-muted mt-1">Restoranlar, soatlar, davomiylik va yetkazish narxini belgilang.</p>
          <button onClick={openNew} className="mt-4 px-4 py-2 rounded-xl border border-line text-sm hover:bg-canvas">Jadval yaratish</button>
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-xl divide-y divide-line">
          {rules.map((r) => {
            const names = r.restaurantIds.map((id) => restById.get(id)?.name).filter(Boolean);
            const st = stateOf(r, today);
            const noDelivery = r.restaurantIds.filter((id) => restById.get(id) && restById.get(id).deliveryEnabled === false).length;
            return (
              <div key={r.id} className={`flex items-center gap-3 px-4 py-3 ${r.isActive ? '' : 'opacity-60'}`} data-testid="taxi-row">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center flex-none ${st.key === 'on' ? 'bg-green-100 text-green-700' : 'bg-amber-50 text-amber-700'}`}><i className="ti ti-car text-xl" /></span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-ink truncate">{r.name}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                  </div>
                  <div className="text-sm text-ink mt-0.5">Har kuni <b>{r.startTime}</b> → <b>{r.endTime}</b>{toMin(r.endTime) < toMin(r.startTime) ? ' (ertasi kuni)' : ''} · {ymdLabel(r.startsOn)} – {ymdLabel(r.endsOn)} ({r.months} oy)</div>
                  <div className="text-xs text-muted mt-0.5">
                    Yetkazish: {fmt(r.basePrice)}{r.perKm > 0 ? ` + har km ${fmt(r.perKm)} (${r.freeKm} km dan keyin)` : ''}{r.maxFee > 0 ? ` · eng ko‘pi ${fmt(r.maxFee)}` : ''}
                  </div>
                  <div className="text-xs text-muted truncate mt-0.5">
                    {names.length} ta restoran{names.length ? `: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` va yana ${names.length - 4} ta` : ''}` : ''}
                  </div>
                  {noDelivery > 0 && <div className="text-xs text-amber-700 mt-0.5">{noDelivery} ta restoranda yetkazish o‘chiq — unga taksi qo‘llanmaydi</div>}
                </div>
                <button type="button" role="switch" aria-checked={r.isActive} onClick={() => toggle(r)} title={r.isActive ? 'Faol' : 'Nofaol'}
                  className={`relative h-6 w-11 rounded-full flex-none transition-colors ${r.isActive ? 'bg-green-500' : 'bg-gray-300'}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${r.isActive ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
                <button onClick={() => openEdit(r)} aria-label="Tahrirlash" className="px-2.5 py-1.5 border border-line rounded-lg text-sm text-muted hover:bg-canvas"><i className="ti ti-pencil" /></button>
                <button onClick={() => remove(r)} aria-label="O‘chirish" className="px-2.5 py-1.5 border border-line rounded-lg text-sm text-red-600 hover:bg-red-50"><i className="ti ti-trash" /></button>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={() => !busy && setEditing(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[92vh] flex flex-col">
            <h3 className="text-lg font-semibold text-ink mb-4">{editing.mode === 'new' ? 'Yangi jadval' : 'Jadvalni tahrirlash'}</h3>
            <div className="grid gap-3 overflow-y-auto min-h-0 pr-1">
              <label className="text-sm">Nomi
                <input value={editing.data.name} onChange={(e) => setData({ name: e.target.value })} maxLength={80}
                  placeholder="masalan: Tungi taksi — Chust" className={input} />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">Yonadi (soat)
                  <input type="time" value={editing.data.startTime} onChange={(e) => setData({ startTime: e.target.value })} className={input} />
                </label>
                <label className="text-sm">O‘chadi (soat)
                  <input type="time" value={editing.data.endTime} onChange={(e) => setData({ endTime: e.target.value })} className={input} />
                </label>
              </div>
              <p className="text-xs text-muted -mt-1">
                Har kuni shu soatlarda ishlaydi.{overnight ? ' O‘chish vaqti yonishdan oldin — taksi tun bo‘yi ishlab, ertasi kuni shu soatda o‘chadi.' : ''}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">Boshlanish sanasi
                  <input type="date" value={editing.data.startsOn} onChange={(e) => setData({ startsOn: e.target.value })} className={input} />
                </label>
                <label className="text-sm">Davomiyligi (oy)
                  <input type="number" inputMode="numeric" min="1" max="24" step="1" value={editing.data.months} onChange={(e) => setData({ months: e.target.value })} className={input} />
                </label>
              </div>
              {endsPreview && <p className="text-xs text-muted -mt-1">Oxirgi kun: <b>{ymdLabel(endsPreview)}</b>. Shundan keyin ilova avvalgi holatda ishlaydi.</p>}

              <div className="rounded-xl border border-line p-3 grid gap-3">
                <div className="text-sm font-medium text-ink">Yetkazish puli (taksi)</div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">Boshlang‘ich narx (so‘m)
                    <input type="number" inputMode="numeric" min="0" step="500" value={editing.data.basePrice} onChange={(e) => setData({ basePrice: e.target.value })} className={input} />
                  </label>
                  <label className="text-sm">Bepul masofa (km)
                    <input type="number" inputMode="decimal" min="0" step="0.1" value={editing.data.freeKm} onChange={(e) => setData({ freeKm: e.target.value })} className={input} />
                  </label>
                  <label className="text-sm">Har km uchun (so‘m)
                    <input type="number" inputMode="numeric" min="0" step="100" value={editing.data.perKm} onChange={(e) => setData({ perKm: e.target.value })} className={input} />
                  </label>
                  <label className="text-sm">Eng uzoq masofa (km)
                    <input type="number" inputMode="decimal" min="0" step="0.5" value={editing.data.maxDistanceKm} onChange={(e) => setData({ maxDistanceKm: e.target.value })} className={input} />
                  </label>
                  <label className="text-sm">Eng kam narx (so‘m)
                    <input type="number" inputMode="numeric" min="0" step="500" value={editing.data.minFee} onChange={(e) => setData({ minFee: e.target.value })} className={input} />
                  </label>
                  <label className="text-sm">Eng ko‘p narx (so‘m)
                    <input type="number" inputMode="numeric" min="0" step="500" value={editing.data.maxFee} onChange={(e) => setData({ maxFee: e.target.value })} className={input} />
                  </label>
                </div>
                <p className="text-xs text-muted">
                  Narx = boshlang‘ich + (masofa − bepul masofa) × km narxi. «Har km» 0 bo‘lsa — hamma uchun bir xil narx. «Eng ko‘p narx» va «Eng uzoq masofa» 0 bo‘lsa — cheklov yo‘q
                  (masofa 0 bo‘lsa restoranning o‘z radiusi). Bu davrda restoranning tekin yetkazish chegarasi va LokmaGo tarifi qo‘llanmaydi.
                </p>
                <div className="text-xs text-ink flex flex-wrap gap-x-4 gap-y-1">
                  <span className="text-muted">Taxminiy (yo‘l masofasi):</span>
                  {sample.map((s) => <span key={s.km}>{s.km} km — <b>{fmt(s.p)}</b></span>)}
                </div>
              </div>

              <div className="text-sm">
                <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                  <span className="whitespace-nowrap">Restoranlar <span className="text-muted">({selected.size} ta tanlandi)</span></span>
                  <span className="flex gap-1.5">
                    <button type="button" onClick={selectShown} className="px-2 py-1 rounded-lg border border-line text-xs hover:bg-canvas whitespace-nowrap">{q.trim() ? 'Topilganlarni tanlash' : 'Hammasini tanlash'}</button>
                    <button type="button" onClick={clearShown} className="px-2 py-1 rounded-lg border border-line text-xs hover:bg-canvas whitespace-nowrap">Tozalash</button>
                  </span>
                </div>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restoran qidirish..." className="w-full mb-2 px-3 py-2 rounded-xl border border-line text-sm" />
                <div className="border border-line rounded-xl divide-y divide-line max-h-64 overflow-y-auto">
                  {shown.length === 0 && <div className="px-3 py-4 text-center text-muted text-sm">Topilmadi</div>}
                  {shown.map((r) => {
                    const on = selected.has(r.id);
                    return (
                      <label key={r.id} className={`flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-canvas ${on ? 'bg-amber-50/60' : ''}`}>
                        <input type="checkbox" checked={on} onChange={() => toggleRest(r.id)} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm text-ink truncate">{r.name}{!r.isActive && <span className="text-muted"> · nofaol</span>}</span>
                          <span className="block text-xs text-muted">{r.courierMode === 'own' ? 'O‘z kuryeri' : r.courierMode === 'lokma' ? 'LokmaGo kuryeri' : 'Ikkalasi'}</span>
                        </span>
                        {!r.deliveryEnabled && <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-50 text-red-700 flex-none" title="Restoran yetkazishni o‘chirib qo‘ygan — taksi qo‘llanmaydi">yetkazish o‘chiq</span>}
                        {r.deliveryEnabled && !r.hasCoords && <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 flex-none" title="Restoran manzili xaritada yo‘q — masofa bo‘yicha narx hisoblanmaydi, boshlang‘ich narx olinadi">nuqta yo‘q</span>}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="text-sm flex items-start gap-2" data-testid="taxi-notice-toggle">
                <input type="checkbox" className="mt-0.5" checked={!!editing.data.showNotice} onChange={(e) => setData({ showNotice: e.target.checked })} />
                <span>Mijozga «taksida yetkaziladi» yozuvini ko‘rsatish
                  <span className="block text-xs text-muted">Savat, restoran sahifasi va ma’lumotida. O‘chirilsa ham narx taksi tarifi bo‘yicha hisoblanadi va restoran panelida «Taksi chaqiring» belgisi qoladi.</span>
                </span>
              </label>

              <label className="text-sm flex items-center gap-2">
                <input type="checkbox" checked={!!editing.data.isActive} onChange={(e) => setData({ isActive: e.target.checked })} /> Faol
              </label>
            </div>
            {err && <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{err}</div>}
            <div className="flex gap-2 mt-4">
              <button onClick={() => { setEditing(null); setErr(''); }} disabled={busy} className="flex-1 rounded-xl border border-line py-2.5 text-sm">Bekor</button>
              <button onClick={save} disabled={busy} className="flex-[2] rounded-xl bg-brand-400 text-brand-text py-2.5 text-sm font-semibold disabled:opacity-50">
                {busy ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
