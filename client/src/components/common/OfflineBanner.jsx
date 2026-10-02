import { useState, useEffect } from 'react';
import { useNetwork } from '../../context/NetworkContext';
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle, CloudOff } from 'lucide-react';

export default function OfflineBanner() {
  const { isOnline, isSyncing, queueCount, syncNow, lastSyncResult } = useNetwork();
  const [showSyncedNotification, setShowSyncedNotification] = useState(false);

  useEffect(() => {
    if (lastSyncResult && lastSyncResult.syncedCount > 0) {
      setShowSyncedNotification(true);
      const timer = setTimeout(() => setShowSyncedNotification(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [lastSyncResult]);

  // If online, nothing queued, and not syncing / just synced: don't render anything
  if (isOnline && queueCount === 0 && !isSyncing && !showSyncedNotification) {
    return null;
  }

  // 1. Success notification when back online
  if (showSyncedNotification && isOnline) {
    return (
      <aside
        aria-label="Offline sync status"
        className="bg-emerald-500/15 border-b border-emerald-500/30 px-4 py-2 flex items-center justify-between text-xs text-emerald-300 shrink-0 print:hidden z-30 transition-all"
      >
        <div className="flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Back Online:</strong> Successfully synced {lastSyncResult?.syncedCount} queued change
            {lastSyncResult?.syncedCount === 1 ? '' : 's'} with server.
          </span>
        </div>
        <button
          onClick={() => setShowSyncedNotification(false)}
          className="text-emerald-400 hover:text-emerald-200 text-xs underline cursor-pointer"
        >
          Dismiss
        </button>
      </aside>
    );
  }

  // 2. Currently syncing state
  if (isSyncing) {
    return (
      <aside
        aria-label="Offline sync in progress"
        className="bg-cyan-500/15 border-b border-cyan-500/30 px-4 py-2 flex items-center justify-between text-xs text-cyan-300 shrink-0 print:hidden z-30"
      >
        <div className="flex items-center gap-2 font-medium">
          <RefreshCw className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
          <span>
            <strong>Syncing with Server:</strong> Uploading {queueCount} pending action{queueCount === 1 ? '' : 's'}...
          </span>
        </div>
      </aside>
    );
  }

  // 3. Offline state
  if (!isOnline) {
    return (
      <aside
        aria-label="Offline indicator"
        className="bg-amber-500/20 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between text-xs text-amber-200 shrink-0 print:hidden z-30 shadow-md"
      >
        <div className="flex items-center gap-2.5 font-medium">
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
          <span>
            <strong>Offline Mode:</strong> No internet connection. In-progress forms and submissions are saved locally and will auto-sync when reconnected.
          </span>
        </div>
        {queueCount > 0 && (
          <span className="bg-amber-500/30 text-amber-100 px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1">
            <CloudOff className="w-3 h-3" />
            {queueCount} queued
          </span>
        )}
      </aside>
    );
  }

  // 4. Online but has unsynced items remaining (e.g. after manual retry or failed network)
  if (isOnline && queueCount > 0) {
    return (
      <aside
        aria-label="Pending sync queue"
        className="bg-amber-500/15 border-b border-amber-500/20 px-4 py-2 flex items-center justify-between text-xs text-amber-200 shrink-0 print:hidden z-30"
      >
        <div className="flex items-center gap-2 font-medium">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            You have <strong>{queueCount} unsynced action{queueCount === 1 ? '' : 's'}</strong> saved while offline.
          </span>
        </div>
        <button
          onClick={syncNow}
          className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-semibold px-2.5 py-1 rounded text-xs flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
        >
          <RefreshCw className="w-3 h-3" />
          Sync Now
        </button>
      </aside>
    );
  }

  return null;
}
