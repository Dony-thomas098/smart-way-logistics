import { useEffect, useRef } from 'react';

/**
 * Custom hook to allow closing modals/drawers when mobile/browser back button is pressed.
 * - When modal opens: pushes a dummy history state ({ modalOpen: true }).
 * - When phone back button / gesture is pressed: catches popstate, calls onClose, keeps user on the same page.
 * - When closed programmatically (Cancel button, X, backdrop): safely reverts the pushed state.
 *
 * @param {boolean} isOpen - Whether the modal is currently open
 * @param {function} onClose - Function to call to close the modal
 * @param {boolean} [enabled=true] - Toggle to enable/disable
 */
export function useModalBackHandler(isOpen, onClose, enabled = true) {
  const isPushedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  // Keep onClose ref updated on every render without re-running the history effect
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !enabled) return;

    // Push dummy history entry while preserving existing React Router state (idx, usr, key)
    const existingState = (window.history.state && typeof window.history.state === 'object') ? window.history.state : {};
    window.history.pushState({ ...existingState, modalOpen: true, modalTimestamp: Date.now() }, '');
    isPushedRef.current = true;

    const handlePopState = () => {
      // Back button was pressed by user on phone / browser
      isPushedRef.current = false;
      if (typeof onCloseRef.current === 'function') {
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      // If modal is closing without popstate (e.g., clicked Cancel/OK/X), revert the pushed entry
      if (isPushedRef.current) {
        isPushedRef.current = false;
        if (window.history.state?.modalOpen) {
          window.history.back();
        }
      }
    };
  }, [isOpen, enabled]);
}

export default useModalBackHandler;
