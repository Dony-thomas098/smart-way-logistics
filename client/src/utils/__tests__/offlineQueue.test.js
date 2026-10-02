import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getOfflineQueue,
  enqueueOfflineAction,
  removeOfflineAction,
  clearOfflineQueue,
  subscribeOfflineQueue,
  syncOfflineQueue,
} from '../offlineQueue';

describe('offlineQueue manager', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('starts with an empty queue', () => {
    expect(getOfflineQueue()).toEqual([]);
  });

  it('enqueues a new offline action and persists to localStorage', () => {
    const action = enqueueOfflineAction({
      url: '/waybills',
      method: 'POST',
      data: { waybill_number: '558', grand_total: 1200 },
      entityType: 'Waybill',
      description: 'Create Waybill 558',
    });

    expect(action.id).toBeDefined();
    expect(action.url).toBe('/waybills');
    expect(action.method).toBe('POST');
    expect(action.entityType).toBe('Waybill');
    expect(action.status).toBe('pending');

    const queue = getOfflineQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe(action.id);
  });

  it('removes an action by id', () => {
    const item1 = enqueueOfflineAction({ url: '/waybills/1', method: 'DELETE' });
    const item2 = enqueueOfflineAction({ url: '/waybills/2', method: 'DELETE' });

    expect(getOfflineQueue()).toHaveLength(2);

    removeOfflineAction(item1.id);

    const queue = getOfflineQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe(item2.id);
  });

  it('clears all actions from the queue', () => {
    enqueueOfflineAction({ url: '/trips/1', method: 'PUT' });
    enqueueOfflineAction({ url: '/trips/2', method: 'PUT' });

    expect(getOfflineQueue()).toHaveLength(2);

    clearOfflineQueue();
    expect(getOfflineQueue()).toHaveLength(0);
  });

  it('notifies subscribers when queue changes', () => {
    const callback = vi.fn();
    const unsubscribe = subscribeOfflineQueue(callback);

    enqueueOfflineAction({ url: '/test', method: 'POST' });
    expect(callback).toHaveBeenCalledTimes(1);

    unsubscribe();
    enqueueOfflineAction({ url: '/test2', method: 'POST' });
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('syncs offline queue successfully and removes synced items', async () => {
    enqueueOfflineAction({
      url: '/waybills',
      method: 'POST',
      data: { waybill_number: '558' },
    });
    enqueueOfflineAction({
      url: '/trips/1/status',
      method: 'POST',
      data: { status: 'in_transit' },
    });

    const mockApi = vi.fn().mockResolvedValue({ status: 200, data: { ok: true } });

    const result = await syncOfflineQueue(mockApi);

    expect(result.syncedCount).toBe(2);
    expect(result.failedCount).toBe(0);
    expect(getOfflineQueue()).toHaveLength(0);
    expect(mockApi).toHaveBeenCalledTimes(2);
  });

  it('retains retriable 500 errors in the queue for next attempt', async () => {
    const item = enqueueOfflineAction({
      url: '/waybills',
      method: 'POST',
      data: { waybill_number: '559' },
    });

    const mockApi = vi.fn().mockRejectedValue({
      message: 'Network Timeout',
      response: { status: 504 },
    });

    const result = await syncOfflineQueue(mockApi);

    expect(result.syncedCount).toBe(0);
    expect(result.failedCount).toBe(1);

    const queue = getOfflineQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe(item.id);
    expect(queue[0].retryCount).toBe(1);
  });
});
