const inFlight = new Map<string, Promise<void>>();

// Switching accounts can mount the background listener and the vault picker together.
export function syncAccount(accountId: string) {
  const pending = inFlight.get(accountId);
  if (pending) return pending;

  const sync = window.electron.sync
    .account(accountId)
    .then(() => undefined)
    .finally(() => inFlight.delete(accountId));
  inFlight.set(accountId, sync);
  return sync;
}
