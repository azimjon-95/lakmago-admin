import { io } from 'socket.io-client';
import { SOCKET_URL, getToken, ensureFreshToken } from '@/api/client';

// Butun panel uchun BITTA socket ulanishi.
let socket = null;
const rooms = new Set();

export function getSocket() {
  if (!socket) {
    socket = io(SOCKET_URL, {
      /*
       * XAVFSIZLIK: server admin/restoran xonasiga FAQAT token bilan qo'shadi (sockets/panelSocketAuth.js).
       * Funksiya shaklida — har (qayta) ulanishda JORIY token olinadi (qayta login, token yangilanishi).
       */
      // Qayta ulanishdan oldin token yangilanadi (qisqa PANEL_ACCESS_TTL'da bo'sh turgan panel ham xonaga kirsin)
      auth: (cb) => { ensureFreshToken().catch(() => {}).finally(() => cb(getToken() ? { token: getToken() } : {})); },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: Infinity,
    });
    /*
     * Server tomonidan uzilganda socket.io ATAYLAB qayta
     * ulanmaydi ("io server disconnect" — bu qoida). Server
     * qayta ishga tushsa yoki proksi ulanishni uzsa panel jim
     * qolib qolardi: buyurtma keladi, lekin hech kim ko'rmaydi.
     * Shuning uchun o'zimiz qaytaramiz.
     */
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect' || reason === 'transport close') {
        setTimeout(() => { if (!socket.connected) socket.connect(); }, 1000);
      }
    });

    // Uzilib qayta ulansa — barcha xonalarga qayta qo'shilamiz
    socket.on('connect', () => {
      rooms.forEach((r) => {
        const [event, arg] = r.split('|');
        socket.emit(event, arg || undefined);
      });
    });
  }
  return socket;
}

// Admin barcha hodisalarni eshitadi
export function joinAdmin() {
  rooms.add('join:admin|');
  const s = getSocket();
  if (s.connected) s.emit('join:admin');
}

// Jonli monitoring va xavfsizlik hodisalari — faqat bosh admin (server ham tekshiradi). Sahifadan chiqqanda leaveSecurity().
export function joinSecurity() {
  rooms.add('join:security|');
  const s = getSocket();
  if (s.connected) s.emit('join:security');
}
export function leaveSecurity() { rooms.delete('join:security|'); }

// Restoran o'z buyurtma va bronlarini eshitadi
export function joinRestaurant(restaurantId) {
  if (!restaurantId) return;
  rooms.add(`join:restaurant|${restaurantId}`);
  const s = getSocket();
  if (s.connected) s.emit('join:restaurant', String(restaurantId));
}

/**
 * Socketni butunlay yopish va xonalar ro'yxatini tozalash.
 *
 * Chiqib ketishda (logout) chaqiriladi: aks holda socket eski
 * restoran xonasida qolib, shu qurilmada boshqa akkaunt bilan
 * kirilganda OLDINGI restoranning buyurtmalari ham kelardi
 * (va ularga ovoz chalinardi). Keyingi getSocket() yangi,
 * toza ulanish ochadi.
 */
export function resetSocket() {
  rooms.clear();
  if (!socket) return;
  try {
    socket.removeAllListeners();
    socket.disconnect();
  } catch { /* ignore */ }
  socket = null;
}
