import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useModalBackHandler } from '../useModalBackHandler';

describe('useModalBackHandler', () => {
  let pushStateSpy;
  let backSpy;

  beforeEach(() => {
    pushStateSpy = vi.spyOn(window.history, 'pushState');
    backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not push history state when isOpen is false', () => {
    const onClose = vi.fn();
    renderHook(() => useModalBackHandler(false, onClose));
    expect(pushStateSpy).not.toHaveBeenCalled();
  });

  it('does not push history state when enabled is false', () => {
    const onClose = vi.fn();
    renderHook(() => useModalBackHandler(true, onClose, false));
    expect(pushStateSpy).not.toHaveBeenCalled();
  });

  it('pushes state when isOpen is true and enabled', () => {
    const onClose = vi.fn();
    renderHook(() => useModalBackHandler(true, onClose, true));
    expect(pushStateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ modalOpen: true }),
      ''
    );
  });

  it('calls onClose when popstate event is dispatched', () => {
    const onClose = vi.fn();
    renderHook(() => useModalBackHandler(true, onClose, true));

    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls history.back on unmount if state was pushed and modal was open', () => {
    const onClose = vi.fn();
    // Mock window.history.state
    Object.defineProperty(window.history, 'state', {
      value: { modalOpen: true },
      configurable: true,
      writable: true,
    });

    const { unmount } = renderHook(() => useModalBackHandler(true, onClose, true));
    unmount();

    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it('does not re-push or trigger history.back when parent re-renders with new onClose function', () => {
    let onClose = () => {};
    const { rerender } = renderHook(() => useModalBackHandler(true, onClose, true));

    expect(pushStateSpy).toHaveBeenCalledTimes(1);

    // Simulate parent re-render with a new inline arrow function (e.g. user typing in input)
    onClose = () => {};
    rerender();

    expect(pushStateSpy).toHaveBeenCalledTimes(1);
    expect(backSpy).not.toHaveBeenCalled();
  });
});
