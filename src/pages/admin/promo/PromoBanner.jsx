import { renderMarked, promoImg } from './PromoCard';
import './PromoBanner.css';

/*
 * ═══ KOMPAKT REKLAMA BANNERI — "Suzuvchi" (floating) va "Sahifa ichidagi" (inline) formatlar ═══
 * Mijoz ilovasi va admin oldindan ko'rishida BIR XIL kod. Modal emas: asosiy interfeysni to'smaydi.
 * Chapda rasm, o'rtada sarlavha (+ pastki yozuv), o'ngda tugma-doira. Butun banner bosiladi (havola bo'lsa).
 * `*urg'u*` matni brend rangida (renderMarked).
 */
export function PromoBanner({ promo, variant = 'inline', onAction, onClose, preview = false }) {
  const img = promoImg(promo?.imageUrl || '');
  const title = promo?.title || (promo?.template === 'image' ? 'Maxsus taklif' : '');
  const sub = promo?.footer || '';
  const hasAction = Boolean(promo?.link || promo?.cta === 'install_app' || (promo?.buttons || []).length) && !preview;
  const btnLabel = promo?.buttons?.[0]?.label;
  const Main = hasAction ? 'button' : 'div';
  return (
    <div className={`pb pb--${variant}${preview ? ' pb--preview' : ''}`} role="group" aria-label="Taklif">
      <Main type={hasAction ? 'button' : undefined} className="pb-main" onClick={hasAction ? onAction : undefined}>
        <span className="pb-thumb" aria-hidden="true">
          {img ? <img src={img} alt="" draggable="false" loading="lazy" /> : <span className="pb-thumb-empty">🍽</span>}
        </span>
        <span className="pb-text">
          <span className="pb-title">{renderMarked(title)}</span>
          {sub && <span className="pb-sub">{renderMarked(sub)}</span>}
        </span>
        {hasAction && (
          <span className={`pb-go${btnLabel ? ' pb-go--label' : ''}`} aria-hidden="true">
            {btnLabel ? <span>{btnLabel}</span> : (
              <svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            )}
          </span>
        )}
      </Main>
      {onClose && (
        <button type="button" className="pb-close" onClick={onClose} aria-label="Yopish">
          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
        </button>
      )}
    </div>
  );
}
