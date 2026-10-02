import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/authApi';
import {
  getOfflineQueue,
  syncOfflineQueue,
  subscribeOfflineQueue,
  enqueueOfflineAction,
  removeOfflineAction,
  clearOfflineQueue,
} from '../utils/offlineQueue';

const NetworkContext = createContext({
  isOnline: true,
  isSyncing: false,
  queueCount: 0,
  queue: [],
  lastSyncResult: null,
  syncNow: async () => {},
  enqueueAction: () => {},
  removeAction: () => {},
  clearQueue: () => {},
});

export function NetworkProvider({ children }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [queue, setQueue] = useState(getOfflineQueue());
  const [lastSyncResult, setLastSyncResult] = useState(null);

  // Subscribe to offline queue changes
  useEffect(() => {
    const unsubscribe = subscribeOfflineQueue((updatedQueue) => {
      setQueue(updatedQueue);
    });
    return () => unsubscribe();
  }, []);

  // Sync execution helper
  const syncNow = useCallback(async () => {
    if (!navigator.onLine || isSyncing) return;
    const currentQueue = getOfflineQueue();
    if (currentQueue.length === 0) return;

    setIsSyncing(true);
    try {
      const result = await syncOfflineQueue(api);
      setLastSyncResult({
        ...result,
        timestamp: new Date(),
      });
    } catch (err) {
      console.error('[NetworkContext:syncNow]', err);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing]);

  // Online / Offline event listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Auto-trigger sync when returning online
      syncNow();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  const value = {
    isOnline,
    isSyncing,
    queueCount: queue.length,
    queue,
    lastSyncResult,
    syncNow,
    enqueueAction: enqueueOfflineAction,
    removeAction: removeOfflineAction,
    clearQueue: clearOfflineQueue,
  };

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork() {
  const context = useContext(NetworkContext);
  if (!context) {
    throw new Error('useNetwork must be used within a NetworkProvider');
  }
  return context;
}

export default NetworkContext;
