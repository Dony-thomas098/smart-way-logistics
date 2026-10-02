import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Hook for persisting form state to localStorage as a draft.
 * Prevents loss of user input when offline, accidentally closing tabs, or losing signal.
 *
 * @param {string} draftKey - Unique storage key (e.g. 'swl_draft_waybill_create')
 * @param {Object} currentFormData - The current state values of the form
 * @param {Object} options
 * @param {number} [options.debounceMs=800] - Debounce delay in ms
 * @param {boolean} [options.enabled=true] - Toggle auto-saving
 * @returns {{
 *   hasDraft: boolean,
 *   draftData: Object|null,
 *   lastSaved: Date|null,
 *   restoreDraft: () => Object|null,
 *   clearDraft: () => void,
 *   saveDraftNow: (data: Object) => void
 * }}
 */
export function useFormDraft(draftKey, currentFormData, { debounceMs = 800, enabled = true } = {}) {
  const fullKey = `swl_draft_${draftKey}`;
  const [hasDraft, setHasDraft] = useState(false);
  const [draftData, setDraftData] = useState(null);
  const [lastSaved, setLastSaved] = useState(null);
  const timerRef = useRef(null);

  // Initial check for existing draft
  useEffect(() => {
    try {
      const raw = localStorage.getItem(fullKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.data) {
          setHasDraft(true);
          setDraftData(parsed.data);
          setLastSaved(parsed.timestamp ? new Date(parsed.timestamp) : null);
        }
      }
    } catch (err) {
      console.error('[useFormDraft:initCheck]', err);
    }
  }, [fullKey]);

  // Debounced auto-save
  useEffect(() => {
    if (!enabled || !currentFormData) return;

    // Check if form has any non-empty values
    const hasValues = Object.values(currentFormData).some(
      (val) => val !== '' && val !== null && val !== undefined && (!Array.isArray(val) || val.length > 0)
    );

    if (!hasValues) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      try {
        const payload = {
          data: currentFormData,
          timestamp: new Date().toISOString(),
        };
        localStorage.setItem(fullKey, JSON.stringify(payload));
        setHasDraft(true);
        setDraftData(currentFormData);
        setLastSaved(new Date());
      } catch (err) {
        console.error('[useFormDraft:save]', err);
      }
    }, debounceMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [fullKey, currentFormData, debounceMs, enabled]);

  const restoreDraft = useCallback(() => {
    try {
      const raw = localStorage.getItem(fullKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        return parsed.data || null;
      }
    } catch (err) {
      console.error('[useFormDraft:restore]', err);
    }
    return null;
  }, [fullKey]);

  const clearDraft = useCallback(() => {
    try {
      localStorage.removeItem(fullKey);
      setHasDraft(false);
      setDraftData(null);
      setLastSaved(null);
    } catch (err) {
      console.error('[useFormDraft:clear]', err);
    }
  }, [fullKey]);

  const saveDraftNow = useCallback(
    (data) => {
      try {
        const payload = {
          data,
          timestamp: new Date().toISOString(),
        };
        localStorage.setItem(fullKey, JSON.stringify(payload));
        setHasDraft(true);
        setDraftData(data);
        setLastSaved(new Date());
      } catch (err) {
        console.error('[useFormDraft:saveNow]', err);
      }
    },
    [fullKey]
  );

  return {
    hasDraft,
    draftData,
    lastSaved,
    restoreDraft,
    clearDraft,
    saveDraftNow,
  };
}

export default useFormDraft;
