import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

/**
 * Toast Notification banner
 */
export default function Toast({ message, type = 'success', onClose, duration = 4000 }) {
  useEffect(() => {
    if (duration && onClose) {
      const timer = setTimeout(onClose, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onClose]);

  if (!message) return null;

  const isSuccess = type === 'success';

  return (
    <div className="fixed top-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border backdrop-blur-md animate-in slide-in-from-top-4 fade-in duration-200 bg-[#141B2E]/95 text-[#EEF2F7] border-[#1E2A42]">
      {isSuccess ? (
        <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0" />
      ) : (
        <AlertCircle className="w-5 h-5 text-[#F87171] shrink-0" />
      )}
      <p className="text-xs font-semibold">{message}</p>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="ml-2 text-[#8A99B3] hover:text-[#EEF2F7] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
