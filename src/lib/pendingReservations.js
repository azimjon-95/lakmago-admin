import { create } from 'zustand';

/*
 * JAVOB KUTAYOTGAN STOL BRONLARI — oyna qachon ko'rinishi va ovoz qachon qaytishi (sof qoidalar + holat).
 * Ma'lumot: GET /panel/reservations/app (faqat o'z restorani, ixcham).
 */
export const REMIND_MS = 3 * 60_000;

/** Kutayotganlar, eng yaqin vaqtlisi birinchi. */
export const pendingOf = (list) => (Array.isArray(list) ? list : [])
  .filter((r) => r?.status === 'pending')
  .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

/** «Keyinroq» bosilgan bron shu vaqtgacha oynada chiqmaydi; keyin yana chiqadi. */
export const visibleOf = (list, snoozed, now) => pendingOf(list).filter((r) => !(snoozed[r.id] > now));

export const usePendingReservations = create((set, get) => ({
  list: [],
  snoozed: {},
  now: Date.now(),
  setList: (list) => set({ list: Array.isArray(list) ? list : [], now: Date.now() }),
  tick: () => set({ now: Date.now() }),
  snooze: (ids) => set({ now: Date.now(), snoozed: { ...get().snoozed, ...Object.fromEntries(ids.map((id) => [id, Date.now() + REMIND_MS])) } }),
  drop: (id) => set({ list: get().list.filter((r) => r.id !== id) }),
  reset: () => set({ list: [], snoozed: {} }),
}));
