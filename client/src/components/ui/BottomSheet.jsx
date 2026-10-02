import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import useModalBackHandler from '../../utils/useModalBackHandler';

/**
 * Responsive Modal / Bottom Sheet shell
 * @param {boolean} isOpen
 * @param {function} onClose
 * @param {string} [title]
 * @param {React.ReactNode} children
 * @param {string} [maxWidth='max-w-xl']
 */
export default function BottomSheet({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'max-w-xl',
  className = '',
}) {
  const sheetRef = useRef(null);

  // Close on mobile/browser back button
  useModalBackHandler(isOpen, onClose);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    }
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        className={`w-full ${maxWidth} bg-[#141B2E] border border-[#1E2A42] rounded-t-3xl md:rounded-3xl shadow-2xl flex flex-col max-h-[90vh] md:max-h-[85vh] overflow-hidden animate-in slide-in-from-bottom-6 duration-200 ${className}`}
      >
        {/* Mobile Drag Handle */}
        <div className="flex md:hidden justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-[#5C6B87]/50 rounded-full" />
        </div>

        {/* Header */}
        {title && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#1E2A42]">
            <h3 className="text-base font-bold text-[#EEF2F7] tracking-tight">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="w-8 h-8 rounded-xl bg-[#0F1626] border border-[#1E2A42] flex items-center justify-center text-[#8A99B3] hover:text-[#EEF2F7] hover:border-[#22D3EE]/40 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Body content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 hide-scrollbar">{children}</div>
      </div>
    </div>
  );
}
