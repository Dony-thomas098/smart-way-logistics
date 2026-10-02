/**
 * Offline Mutation Queue & Sync Engine for Smart Way Logistics
 * Stores pending POST/PUT/DELETE actions in localStorage when network is unavailable
 * and processes them sequentially with authentication once connectivity returns.
 */

const STORAGE_KEY = 'swl_offline_queue';
const listeners = new Set();

function notifyListeners() {
  const currentQueue = getOfflineQueue();
  listeners.forEach((cb) => {
    try {
      cb(currentQueue);
    } catch (err) {
      console.error('[offlineQueue:notify]', err);
    }
  });
}

/**
 * Retrieves the current offline queue from storage
 * @returns {Array<Object>}
 */
export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error('[offlineQueue:get]', err);
    return [];
  }
}

/**
 * Enqueues a mutation action to be performed once online
 * @param {Object} action
 * @param {string} action.url - API endpoint (e.g. '/waybills', '/trips/123/status')
 * @param {string} action.method - 'POST' | 'PUT' | 'DELETE' | 'PATCH'
 * @param {Object} [action.data] - Request body payload
 * @param {Object} [action.params] - Query parameters
 * @param {string} [action.entityType] - 'Waybill' | 'Trip' | 'Payment' | 'Staff' | 'DailyLog'
 * @param {string} [action.description] - Human readable description for UI badge
 * @returns {Object} The saved queue item
 */
export function enqueueOfflineAction({
  url,
  method = 'POST',
  data = null,
  params = null,
  entityType = 'General',
  description = 'Pending operation',
}) {
  const queue = getOfflineQueue();
  const queueItem = {
    id: `off_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    url,
    method: method.toUpperCase(),
    data,
    params,
    entityType,
    description,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  };

  queue.push(queueItem);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.error('[offlineQueue:save]', err);
  }

  notifyListeners();
  return queueItem;
}

/**
 * Removes a specific action by ID from the queue
 * @param {string} id
 */
export function removeOfflineAction(id) {
  const queue = getOfflineQueue().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.error('[offlineQueue:remove]', err);
  }
  notifyListeners();
}

/**
 * Clears the entire offline queue
 */
export function clearOfflineQueue() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.error('[offlineQueue:clear]', err);
  }
  notifyListeners();
}

/**
 * Subscribes to queue changes
 * @param {Function} callback
 * @returns {Function} Unsubscribe function
 */
export function subscribeOfflineQueue(callback) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

/**
 * Processes and replays all pending queued actions against the server
 * @param {Object} apiClient - Axios instance (authApi)
 * @returns {Promise<{ syncedCount: number, failedCount: number, errors: Array }>}
 */
export async function syncOfflineQueue(apiClient) {
  const queue = getOfflineQueue();
  if (!queue || queue.length === 0) {
    return { syncedCount: 0, failedCount: 0, errors: [] };
  }

  let syncedCount = 0;
  let failedCount = 0;
  const errors = [];
  const remainingQueue = [];

  for (const item of queue) {
    try {
      const response = await apiClient({
        url: item.url,
        method: item.method,
        data: item.data,
        params: item.params,
      });

      if (response && (response.status >= 200 && response.status < 300)) {
        syncedCount += 1;
      } else {
        // Unexpected status, keep for retry
        item.retryCount = (item.retryCount || 0) + 1;
        remainingQueue.push(item);
      }
    } catch (error) {
      const status = error?.response?.status;
      // If server returned 4xx (except 408/429), it might be an unrecoverable validation error
      if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
        failedCount += 1;
        errors.push({ id: item.id, description: item.description, error: error.response?.data?.error || error.message });
        // Drop malformed 4xx so queue is not permanently blocked
      } else {
        // Network/5xx error: Keep in queue for next sync attempt
        item.retryCount = (item.retryCount || 0) + 1;
        remainingQueue.push(item);
        failedCount += 1;
        errors.push({ id: item.id, description: item.description, error: error.message });
      }
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(remainingQueue));
  } catch (err) {
    console.error('[offlineQueue:saveAfterSync]', err);
  }

  notifyListeners();

  return { syncedCount, failedCount, errors };
}
