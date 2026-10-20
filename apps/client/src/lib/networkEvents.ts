type NetworkListener = (online: boolean) => void;

const listeners = new Set<NetworkListener>();

/**
 * Subscribe to API client network success and failure signals.
 */
export function subscribeNetworkActivity(listener: NetworkListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Report a network failure or timeout from fetch.
 */
export function notifyNetworkFailure(): void {
  for (const listener of listeners) {
    try {
      listener(false);
    } catch {}
  }
}

/**
 * Report a successful network request from fetch.
 */
export function notifyNetworkSuccess(): void {
  for (const listener of listeners) {
    try {
      listener(true);
    } catch {}
  }
}
