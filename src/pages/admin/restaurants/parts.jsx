import { useEffect } from 'react';

export function Toggle({ on, pending, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} aria-busy={pending} disabled={pending}
      onClick={onClick} data-testid="open-toggle" className="press flex h-11 w-14 flex-none items-center justify-center">
      <span className={`relative h-[30px] w-[52px] rounded-full transition-colors duration-200 ${on ? 'bg-[#2fc255]' : 'bg-[#b4b9c1]'}`}>
        <span className={`absolute top-[3px] left-[3px] flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-transform duration-200 ${on ? 'translate-x-[22px]' : ''}`}>
          {pending && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-muted/30 border-t-muted" />}
        </span>
      </span>
    </button>
  );
}

/** Pastdan chiqadigan oyna (telefon) / markazdagi oyna (kompyuter). */
export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/45 animate-[fadeIn_.2s_ease]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title}
        className="relative flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[26px] bg-surface shadow-xl animate-[slideUp_.23s_cubic-bezier(.32,.72,0,1)] sm:rounded-[22px] sm:animate-none">
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="min-w-0 break-words text-base font-semibold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Yopish" className="press -mr-2 h-11 w-11 flex-none rounded-xl text-muted"><i className="ti ti-x text-lg" /></button>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

export function Toast({ toast }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-[90] flex justify-center px-4 lg:bottom-6">
      {toast && (
        <div key={toast.id} data-testid="toast" className={`animate-fade flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.ok ? 'bg-[#1f7a3a]' : 'bg-red-600'}`}>
          <i className={`ti ${toast.ok ? 'ti-circle-check' : 'ti-alert-circle'} text-lg`} />{toast.text}
        </div>
      )}
    </div>
  );
}
