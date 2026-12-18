import { create } from 'zustand';

/*
 * MOLIYA QULFI — ruxsat tokeni FAQAT xotirada (localStorage/sessionStorage'ga YOZILMAYDI): sahifa yangilansa yoki yopilsa qulf yopiladi.
 * Token muddati (15 daqiqa) o'tganda o'zi qulflanadi. Server har tuzatishda tokenni qayta tekshiradi — bu faqat ko'rinish holati.
 */
let timer = null;
export const useFinanceLock = create((set, get) => ({
  token: null, expiresAt: 0, via: null,
  open: false,                                   // PIN oynasi ochiqmi (har qanday joydan ochish mumkin)
  unlock: ({ token, expiresAt, via }) => {
    clearTimeout(timer);
    const at = new Date(expiresAt).getTime();
    timer = setTimeout(() => get().lock(), Math.max(0, at - Date.now()) + 50);
    set({ token, expiresAt: at, via: via || null });
  },
  lock: () => { clearTimeout(timer); set({ token: null, expiresAt: 0, via: null }); },
  setOpen: (open) => set({ open }),
}));

export const isUnlocked = () => { const s = useFinanceLock.getState(); return Boolean(s.token) && s.expiresAt > Date.now(); };
