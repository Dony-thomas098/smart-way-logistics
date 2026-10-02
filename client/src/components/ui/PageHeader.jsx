import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

/**
 * Standardized PageHeader component matching target design.
 * @param {string} title
 * @param {string} [subtitle]
 * @param {string} [backTo] - if provided, renders a back link to route
 * @param {function} [onBack] - if provided, renders back button calling handler
 * @param {React.ReactNode} [rightAction] - optional action button / element
 * @param {string} [className]
 */
export default function PageHeader({
  title,
  subtitle,
  backTo,
  onBack,
  showBack,
  rightAction,
  className = '',
}) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (typeof backTo === 'function') {
      const target = backTo();
      if (target) navigate(target);
      else navigate('/dashboard');
    } else if (backTo) {
      navigate(backTo);
    } else {
      const canGoBackInApp = Boolean(window.history.state && window.history.state.idx > 0);
      if (canGoBackInApp) {
        navigate(-1);
      } else {
        navigate('/dashboard');
      }
    }
  };

  const showBackButton = Boolean(onBack || backTo || showBack);

  return (
    <div className={`flex items-center justify-between gap-4 mb-6 ${className}`}>
      <div className="flex items-center gap-3 min-w-0">
        {showBackButton && (
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            className="w-10 h-10 md:w-9 md:h-9 rounded-xl bg-[#141B2E] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors shrink-0 cursor-pointer touch-manipulation select-none active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 md:w-4 md:h-4" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold text-[#EEF2F7] tracking-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs md:text-sm text-[#8A99B3] mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {rightAction && (
        <div className="flex items-center gap-2 shrink-0">
          {rightAction}
        </div>
      )}
    </div>
  );
}
