import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, Trash2, Users } from 'lucide-react';
import { panelApi } from '@/api';

/*
 * ═══════════════════════════════════════════════════════════
 * SOZLAMALAR → TELEGRAM XODIMLARI
 * ═══════════════════════════════════════════════════════════
 *
 * Oqim (xodim uchun 3 qadam, sahifa ham shunga qarab tuzilgan):
 *   1. Username qo'shing           → xodim ro'yxatga tushadi
 *   2. «Ulash havolasi» → nusxa    → havolani xodimga yuboring
 *   3. Xodim havolani bosadi       → ulanish avtomatik tasdiqlanadi
 *
 * Ikki xil «olib tashlash»:
 *   • Uzish — ulanishni uzadi, xodim ro'yxatda qoladi (qayta ulash mumkin)
 *   • O'chirish — xodimni ro'yxatdan butunlay chiqaradi
 *
 * Telegram ID so'ralmaydi: username ko'rinadi, ID esa bot ulanish
 * paytida o'zi oladi.
 */

const onlyUsername = (s) => s.trim().replace(/^@/, '');

export function TelegramStaffPage() {
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [linkFor, setLinkFor] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['telegram-staff'],
    queryFn: () => panelApi.telegramStaffList(),
  });

  const staff = data?.staff || [];
  const botEnabled = data?.botEnabled;
  const linkedCount = staff.filter((s) => s.telegramUserId && s.isActive).length;
  const refresh = () => qc.invalidateQueries({ queryKey: ['telegram-staff'] });

  const addMut = useMutation({
    mutationFn: (u) => panelApi.telegramStaffAdd(u),
    onSuccess: () => { setUsername(''); setErr(''); refresh(); },
    onError: (e) => setErr(e.message || 'Qo‘shib bo‘lmadi'),
  });

  const linkMut = useMutation({
    mutationFn: (id) => panelApi.telegramStaffLink(id),
    onSuccess: (r, id) => { setLinkFor({ id, url: r.url }); setErr(''); },
    onError: (e) => setErr(e.message || 'Havola olinmadi'),
  });

  const removeMut = useMutation({
    mutationFn: (id) => panelApi.telegramStaffRemove(id),
    onSuccess: refresh,
  });

  const purgeMut = useMutation({
    mutationFn: (id) => panelApi.telegramStaffPurge(id),
    onSuccess: (_r, id) => { if (linkFor?.id === id) setLinkFor(null); refresh(); },
  });

  const submit = () => {
    const u = onlyUsername(username);
    if (u && !addMut.isPending) addMut.mutate(u);
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(linkFor.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex-1 p-4 sm:p-6 min-w-0 max-w-3xl">
      <h1 className="text-xl font-bold text-ink">Telegram xodimlari</h1>
      <p className="text-sm text-muted mt-1 mb-5">
        Xodimlar yangi buyurtmalarni Telegram bot orqali qabul qiladi. Panelga kirish shart emas.
      </p>

      {botEnabled === false && (
        <div className="mb-5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          Telegram bot hali sozlanmagan. LokmaGo administratoriga murojaat qiling.
        </div>
      )}

      {/* ═══ 1-QADAM: QO'SHISH ═══ */}
      <section className="p-4 sm:p-5 rounded-2xl border border-line bg-surface">
        <h2 className="text-sm font-semibold text-ink">1. Xodim qo‘shish</h2>
        <label htmlFor="tg-username" className="block text-xs text-muted mt-1 mb-2">
          Xodimning Telegram username’i (@ belgisiz ham bo‘ladi)
        </label>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 min-w-0 flex items-center h-11 rounded-xl border border-line bg-canvas px-3 focus-within:border-brand-400 transition-colors">
            <span className="text-muted text-sm mr-1">@</span>
            <input
              id="tg-username"
              value={username}
              onChange={(e) => { setUsername(e.target.value); setErr(''); }}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder="username"
              autoComplete="off"
              autoCapitalize="none"
              className="flex-1 min-w-0 bg-transparent text-sm outline-none"
            />
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={!onlyUsername(username) || addMut.isPending}
            className="h-11 sm:px-6 rounded-xl bg-brand-400 text-brand-text text-sm font-semibold hover:bg-brand-600 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {addMut.isPending ? 'Qo‘shilmoqda…' : 'Qo‘shish'}
          </button>
        </div>

        {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
      </section>

      {/* ═══ RO'YXAT ═══ */}
      <div className="mt-6 mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">2. Xodimlar</h2>
        {staff.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <Users size={14} aria-hidden="true" />
            {staff.length} ta · {linkedCount} tasi ulangan
          </span>
        )}
      </div>

      {isLoading && <p className="text-sm text-muted">Yuklanmoqda…</p>}

      {!isLoading && staff.length === 0 && (
        <div className="p-6 rounded-2xl border border-dashed border-line text-center">
          <p className="text-sm text-ink font-medium">Hali xodim qo‘shilmagan</p>
          <p className="text-xs text-muted mt-1">Yuqorida xodimning username’ini kiriting.</p>
        </div>
      )}

      <ul className="space-y-3">
        {staff.map((s) => {
          const linked = Boolean(s.telegramUserId && s.isActive);
          const showLink = linkFor?.id === s._id;
          return (
            <li
              key={s._id}
              className={`p-4 rounded-2xl border bg-surface ${linked ? 'border-green-300' : 'border-line'}`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-bold ${linked ? 'bg-green-100 text-green-700' : 'bg-canvas text-muted'}`}>
                  {(s.firstName || s.username || '?').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-ink text-sm truncate">@{s.username}</div>
                  {linked ? (
                    <div className="text-xs text-green-700 mt-0.5">
                      ● Ulangan{s.firstName ? ` · ${s.firstName}` : ''}
                    </div>
                  ) : (
                    <div className="text-xs text-amber-700 mt-0.5">
                      Ulanmagan — havolani yuboring
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
                {linked ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`@${s.username} ulanishi uzilsinmi?\n\nU yangi buyurtmalarni olmaydi. Ro‘yxatda qoladi, keyin qayta ulash mumkin.`)) {
                        removeMut.mutate(s._id);
                      }
                    }}
                    disabled={removeMut.isPending}
                    className="h-10 px-4 rounded-xl border border-line text-sm text-ink hover:bg-canvas transition-colors disabled:opacity-40"
                  >
                    Ulanishni uzish
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => linkMut.mutate(s._id)}
                    disabled={linkMut.isPending || botEnabled === false}
                    className="h-10 px-4 rounded-xl bg-brand-400 text-brand-text text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-brand-600 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Link2 size={16} aria-hidden="true" />
                    {linkMut.isPending && linkMut.variables === s._id ? 'Tayyorlanmoqda…' : 'Ulash havolasi'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`@${s.username} ro‘yxatdan butunlay o‘chirilsinmi?\n\nBu qaytarib bo‘lmaydi. Kerak bo‘lsa username’ni yana qo‘shish mumkin.`)) {
                      purgeMut.mutate(s._id);
                    }
                  }}
                  disabled={purgeMut.isPending}
                  className="h-10 px-4 rounded-xl text-sm text-red-600 inline-flex items-center justify-center gap-2 hover:bg-red-50 transition-colors disabled:opacity-40 sm:ml-auto"
                >
                  <Trash2 size={16} aria-hidden="true" />
                  O‘chirish
                </button>
              </div>

              {showLink && (
                <div className="mt-4 p-4 rounded-xl bg-canvas border border-line">
                  <p className="text-sm font-semibold text-ink">Havolani @{s.username} ga yuboring</p>
                  <ol className="mt-2 space-y-1 text-xs text-muted list-decimal list-inside">
                    <li>Havolani nusxalang.</li>
                    <li>Xodimga Telegram orqali yuboring.</li>
                    <li>U bosgach bot ochiladi — ulanish o‘zi tasdiqlanadi.</li>
                  </ol>
                  <p className="mt-2 text-xs text-muted">Havola 24 soat amal qiladi.</p>

                  <div className="mt-3 flex flex-col sm:flex-row gap-2">
                    <input
                      readOnly
                      value={linkFor.url}
                      onFocus={(e) => e.target.select()}
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-line bg-surface text-xs"
                    />
                    <button
                      type="button"
                      onClick={copyLink}
                      className="h-10 px-4 rounded-lg bg-ink text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                    >
                      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                      {copied ? 'Nusxalandi' : 'Nusxa olish'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {staff.length > 0 && (
        <p className="mt-6 text-xs text-muted leading-relaxed">
          Yangi buyurtma <b className="text-ink">barcha ulangan xodimlarga</b> yuboriladi.
          Biri qabul qilsa, qolganlarida ham holat yangilanadi.
        </p>
      )}
    </div>
  );
}
