import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '@/api';
import { confirm } from '@/components/ui/confirm';

/*
 * ═══ YAQIN MANZIL MINIMALKASI (faqat bosh admin) ═══
 * Restoranning o'z minimalkasi (masalan 50 000 / 100 000) o'zgarmaydi. Bu yerda qoida yaratiladi:
 * tanlangan restoranlardan `radius` km gacha (to'g'ri chiziq) bo'lgan manzillarga minimal buyurtma — `summa`.
 * Qoida faqat restoran minimalkasidan PAST bo'lsa ishlaydi; olib ketishda minimalka umuman yo'q.
 * Server: lakmago-server services/nearMinOrder.js (buyurtma yaratishda tekshiradi), mijoz savati shu natijani ko'radi.
 */
const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} so‘m`;
const km = (n) => `${Number(n).toLocaleString('ru-RU')} km`;
const empty = { name: '', radiusKm: '1', minOrderAmount: '20000', restaurantIds: [], isActive: true };

export function NearMinRulesPage() {
  const [rules, setRules] = useState([]);
  const [rests, setRests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(null);   // { mode, id?, data }
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { const r = await adminApi.getNearMinRules(); setRules(r.rules || []); setRests(r.restaurants || []); }
    catch (e) { setErr(e.message || 'Yuklab bo‘lmadi'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const restById = useMemo(() => new Map(rests.map((r) => [r.id, r])), [rests]);

  const openNew = () => { setQ(''); setErr(''); setEditing({ mode: 'new', data: { ...empty } }); };
  const openEdit = (r) => {
    setQ(''); setErr('');
    setEditing({ mode: 'edit', id: r.id, data: { name: r.name, radiusKm: String(r.radiusKm), minOrderAmount: String(r.minOrderAmount), restaurantIds: [...r.restaurantIds], isActive: r.isActive } });
  };
  const setData = (patch) => { setErr(''); setEditing((ed) => ({ ...ed, data: { ...ed.data, ...patch } })); };

  const save = async () => {
    const d = editing.data;
    const radiusKm = Number(String(d.radiusKm).replace(',', '.'));
    const minOrderAmount = Math.round(Number(String(d.minOrderAmount).replace(/\s/g, '')));
    if (!d.name.trim()) { setErr('Qoida nomini kiriting'); return; }
    if (!Number.isFinite(radiusKm) || radiusKm < 0.1 || radiusKm > 20) { setErr('Radius 0.1 – 20 km oralig‘ida bo‘lsin'); return; }
    if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) { setErr('Minimal summa noto‘g‘ri'); return; }
    if (!d.restaurantIds.length) { setErr('Kamida bitta restoranni tanlang'); return; }
    const body = { name: d.name.trim(), radiusKm, minOrderAmount, restaurantIds: d.restaurantIds, isActive: !!d.isActive };
    setBusy(true); setErr('');
    try {
      if (editing.mode === 'new') await adminApi.createNearMinRule(body);
      else await adminApi.updateNearMinRule(editing.id, body);
      setEditing(null); await load();
    } catch (e) { setErr(e.message || 'Saqlab bo‘lmadi'); }
    finally { setBusy(false); }
  };

  const toggle = async (r) => {
    try { await adminApi.updateNearMinRule(r.id, { isActive: !r.isActive }); await load(); }
    catch (e) { setErr(e.message); }
  };

  const remove = async (r) => {
    const ok = await confirm({ title: 'Qoida o‘chirilsinmi?', content: `«${r.name}» o‘chadi — restoranlar odatiy minimalkasiga qaytadi.`, okText: 'O‘chirish', tone: 'danger' });
    if (!ok) return;
    try { await adminApi.deleteNearMinRule(r.id); await load(); }
    catch (e) { setErr(e.message); }
  };

  // Tahrirlash oynasi: qidiruv bo'yicha restoranlar
  const formMin = editing ? Math.round(Number(String(editing.data.minOrderAmount).replace(/\s/g, ''))) || 0 : 0;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rests.filter((r) => r.name.toLowerCase().includes(s)) : rests;
  }, [rests, q]);
  const selected = new Set(editing?.data.restaurantIds || []);
  const toggleRest = (id) => setData({ restaurantIds: selected.has(id) ? [...selected].filter((x) => x !== id) : [...selected, id] });
  const selectShown = () => setData({ restaurantIds: [...new Set([...selected, ...shown.map((r) => r.id)])] });
  const clearShown = () => { const ids = new Set(shown.map((r) => r.id)); setData({ restaurantIds: [...selected].filter((x) => !ids.has(x)) }); };

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0">
      <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-ink">Yaqin manzil minimalkasi</h1>
          <p className="text-sm text-muted mt-0.5 max-w-2xl">
            Restorandan belgilangan masofagacha bo‘lgan mijozlar uchun past minimal buyurtma.
            Masalan: 1 km gacha — 20 000 so‘m. Restoranning o‘z minimalkasi o‘zgarmaydi; uzoqroq mijozlar uchun u avvalgidek ishlaydi.
          </p>
        </div>
        <button onClick={openNew} className="bg-brand-400 text-brand-text font-medium px-4 py-2 rounded-xl hover:bg-brand-600 hover:text-white transition-colors">
          <i className="ti ti-plus" /> Yangi qoida
        </button>
      </div>

      {err && !editing && <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">{err}</div>}

      {loading ? (
        <div className="text-muted text-sm py-10 text-center">Yuklanmoqda...</div>
      ) : rules.length === 0 ? (
        <div className="bg-surface border border-dashed border-line rounded-xl px-6 py-10 text-center">
          <i className="ti ti-map-pin text-3xl text-muted" />
          <p className="text-sm text-ink font-medium mt-2">Hali qoida yo‘q</p>
          <p className="text-sm text-muted mt-1">Birinchi qoidani yarating: radius, minimal summa va restoranlar.</p>
          <button onClick={openNew} className="mt-4 px-4 py-2 rounded-xl border border-line text-sm hover:bg-canvas">Qoida yaratish</button>
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-xl divide-y divide-line">
          {rules.map((r) => {
            const names = r.restaurantIds.map((id) => restById.get(id)?.name).filter(Boolean);
            return (
              <div key={r.id} className={`flex items-center gap-3 px-4 py-3 ${r.isActive ? '' : 'opacity-60'}`} data-testid="nearmin-row">
                <span className="w-10 h-10 rounded-xl bg-green-50 text-green-700 flex items-center justify-center flex-none"><i className="ti ti-map-pin text-xl" /></span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-ink truncate">{r.name}</div>
                  <div className="text-sm text-ink mt-0.5"><b>{km(r.radiusKm)}</b> gacha — minimal <b>{fmt(r.minOrderAmount)}</b></div>
                  <div className="text-xs text-muted truncate mt-0.5">
                    {names.length} ta restoran{names.length ? `: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` va yana ${names.length - 4} ta` : ''}` : ''}
                  </div>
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
            <h3 className="text-lg font-semibold text-ink mb-4">{editing.mode === 'new' ? 'Yangi qoida' : 'Qoidani tahrirlash'}</h3>
            <div className="grid gap-3 overflow-y-auto min-h-0 pr-1">
              <label className="text-sm">Nomi
                <input value={editing.data.name} onChange={(e) => setData({ name: e.target.value })} maxLength={80}
                  placeholder="masalan: Chust markazi — 1 km" className="w-full mt-1 px-3 py-2 rounded-xl border border-line text-sm" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">Radius (km)
                  <input type="number" inputMode="decimal" min="0.1" max="20" step="0.1" value={editing.data.radiusKm}
                    onChange={(e) => setData({ radiusKm: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-line text-sm" />
                </label>
                <label className="text-sm">Minimal buyurtma (so‘m)
                  <input type="number" inputMode="numeric" min="0" step="1000" value={editing.data.minOrderAmount}
                    onChange={(e) => setData({ minOrderAmount: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-line text-sm" />
                </label>
              </div>
              <p className="text-xs text-muted -mt-1">Masofa restoran nuqtasidan mijoz manzili nuqtasigacha, to‘g‘ri chiziq bo‘yicha. Faqat yetkazishga tegishli.</p>

              <div className="text-sm">
                <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                  <span className="whitespace-nowrap">Restoranlar <span className="text-muted">({selected.size} ta tanlandi)</span></span>
                  <span className="flex gap-1.5">
                    <button type="button" onClick={selectShown} title="Qidiruvda ko‘rinib turgan barcha restoranlarni tanlash"
                      className="px-2 py-1 rounded-lg border border-line text-xs hover:bg-canvas whitespace-nowrap">{q.trim() ? 'Topilganlarni tanlash' : 'Hammasini tanlash'}</button>
                    <button type="button" onClick={clearShown} className="px-2 py-1 rounded-lg border border-line text-xs hover:bg-canvas whitespace-nowrap">Tozalash</button>
                  </span>
                </div>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Restoran qidirish..."
                  className="w-full mb-2 px-3 py-2 rounded-xl border border-line text-sm" />
                <div className="border border-line rounded-xl divide-y divide-line max-h-72 overflow-y-auto">
                  {shown.length === 0 && <div className="px-3 py-4 text-center text-muted text-sm">Topilmadi</div>}
                  {shown.map((r) => {
                    const on = selected.has(r.id);
                    const noEffect = r.minOrderAmount <= formMin;
                    return (
                      <label key={r.id} className={`flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-canvas ${on ? 'bg-green-50/60' : ''}`}>
                        <input type="checkbox" checked={on} onChange={() => toggleRest(r.id)} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm text-ink truncate">{r.name}{!r.isActive && <span className="text-muted"> · nofaol</span>}</span>
                          <span className="block text-xs text-muted">O‘z minimalkasi: {r.minOrderAmount > 0 ? fmt(r.minOrderAmount) : 'yo‘q'}</span>
                        </span>
                        {!r.hasCoords
                          ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-50 text-red-700 flex-none" title="Restoran manzili xaritada belgilanmagan — masofani hisoblab bo‘lmaydi">nuqta yo‘q</span>
                          : noEffect && <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 flex-none" title="Restoran minimalkasi bu summadan past yoki teng — qoida o‘zgartirmaydi">ta’sir qilmaydi</span>}
                      </label>
                    );
                  })}
                </div>
              </div>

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
