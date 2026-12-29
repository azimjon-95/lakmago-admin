import { useQuery } from '@tanstack/react-query';
import { panelApi } from '@/api';

const som = (n) => (n ?? 0).toLocaleString('ru-RU').replace(/,/g, ' ');

/** Hozir amal qilayotgan LokmaGo aksiyalari: restoran sovg'ani (masalan 1 l Coca-Cola) oldindan tayyorlab qo'yadi. Eski server (404) — ko'rinmaydi. */
export function LokmaPromos() {
  const { data } = useQuery({ queryKey: ['panel-lokma-promos'], queryFn: () => panelApi.getLokmaPromos(), staleTime: 5 * 60_000, retry: false });
  if (!Array.isArray(data) || data.length === 0) return null;
  return (
    <section className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3" data-testid="lokma-promos">
      <h2 className="text-sm font-semibold text-amber-900">LokmaGo aksiyalari</h2>
      <ul className="mt-1.5 space-y-1.5">
        {data.map((p) => (
          <li key={p.id} className="flex flex-wrap items-baseline gap-x-2 text-sm text-amber-950">
            <i className={`ti ${p.type === 'free_delivery' ? 'ti-truck-delivery' : 'ti-gift'} self-center`} />
            <span className="font-semibold">{p.type === 'free_delivery' ? 'Tekin yetkazib berish' : `${p.quantity}× ${p.itemName}`}</span>
            <span>{p.minAmount > 0 ? `${som(p.minAmount)} so‘mdan oshgan buyurtmaga` : 'har bir buyurtmaga'}</span>
            {p.reimburse > 0 && <span className="text-green-700">LokmaGo {som(p.reimburse * p.quantity)} so‘m qoplaydi</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
