/*
 * «Mijozlar» sahifasining hisobi (faqat frontend, mavjud API'lar):
 *   wallets — balansi bor BARCHA mijozlar (/admin/bonus/wallets, hamma sahifalari);
 *   latest  — oxirgi 100 mijoz (/admin/users);
 *   total   — mijozlar soni (/admin/stats).
 * Keshbegi ko'p tepada; balanssizlar yangiligi bo'yicha pastda.
 */
export const NEW_DAYS = 7;
export const LATEST_LIMIT = 100;

export const fromUser = (u) => ({
  id: String(u._id), name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || 'Mijoz',
  username: u.username || '', phone: u.phone || '', balance: Math.trunc(u.bonusBalance || 0), createdAt: u.createdAt || null,
});

const byBalance = (a, b) => b.balance - a.balance;       // barqaror: teng bo'lsa kelgan tartib (yangisi tepada)
const isNew = (u, now) => !!u.createdAt && now - new Date(u.createdAt).getTime() <= NEW_DAYS * 86_400_000;

/** Ikki manbani takrorsiz birlashtiradi va saralaydi. */
export function mergeCustomers(wallets, latest) {
  const map = new Map(latest.map((u) => [u.id, u]));
  for (const w of wallets) map.set(w.id, { ...map.get(w.id), ...w, name: w.name || map.get(w.id)?.name || 'Mijoz' });
  return [...map.values()].sort(byBalance);
}

export function filterCustomers(rows, filter, now = Date.now()) {
  if (filter === 'bonus') return rows.filter((u) => u.balance > 0);
  if (filter === 'new') return rows.filter((u) => isNew(u, now));
  if (filter === 'phone') return rows.filter((u) => u.phone);
  return rows;
}

/** Raqamlar matn: aniq bilib bo'lmaganda «N+» (kamida N). */
export function customerStats({ wallets, latest, total, walletTotal }, now = Date.now()) {
  const n = (v) => v.toLocaleString('ru-RU');
  const all = mergeCustomers(wallets, latest);
  const fresh = filterCustomers(latest, 'new', now).length;
  const partialWallets = wallets.length < walletTotal;
  return {
    all: total == null ? '—' : n(total),
    bonus: n(walletTotal),
    new: `${n(fresh)}${fresh >= LATEST_LIMIT ? '+' : ''}`,
    phone: `${n(filterCustomers(all, 'phone').length)}${total == null || all.length < total ? '+' : ''}`,
    bonusTotal: wallets.reduce((s, w) => s + w.balance, 0),
    bonusPartial: partialWallets,
  };
}
