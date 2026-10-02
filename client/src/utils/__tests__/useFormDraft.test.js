import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFormDraft } from '../useFormDraft';

describe('useFormDraft hook', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('initializes with no draft if localStorage is empty', () => {
    const { result } = renderHook(() => useFormDraft('test_form', {}));
    expect(result.current.hasDraft).toBe(false);
    expect(result.current.draftData).toBeNull();
  });

  it('loads existing draft from localStorage on mount', () => {
    const savedData = { waybill_number: '560', consignor: 'ABC Corp' };
    localStorage.setItem(
      'swl_draft_test_form',
      JSON.stringify({ data: savedData, timestamp: new Date().toISOString() })
    );

    const { result } = renderHook(() => useFormDraft('test_form', {}));
    expect(result.current.hasDraft).toBe(true);
    expect(result.current.draftData).toEqual(savedData);
    expect(result.current.restoreDraft()).toEqual(savedData);
  });

  it('debounces and saves form data to localStorage', () => {
    const formData = { waybill_number: '561', consignor: 'XYZ Logistics' };
    const { result, rerender } = renderHook(
      ({ data }) => useFormDraft('test_form', data, { debounceMs: 500 }),
      { initialProps: { data: {} } }
    );

    rerender({ data: formData });

    // Before timer fires
    expect(result.current.hasDraft).toBe(false);

    // Fast-forward timers
    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(result.current.hasDraft).toBe(true);
    const raw = JSON.parse(localStorage.getItem('swl_draft_test_form'));
    expect(raw.data).toEqual(formData);
  });

  it('clears draft from localStorage when clearDraft is called', () => {
    localStorage.setItem(
      'swl_draft_test_form',
      JSON.stringify({ data: { test: 123 }, timestamp: new Date().toISOString() })
    );

    const { result } = renderHook(() => useFormDraft('test_form', {}));
    expect(result.current.hasDraft).toBe(true);

    act(() => {
      result.current.clearDraft();
    });

    expect(result.current.hasDraft).toBe(false);
    expect(result.current.draftData).toBeNull();
    expect(localStorage.getItem('swl_draft_test_form')).toBeNull();
  });
});
