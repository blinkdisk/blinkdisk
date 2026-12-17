import {
  type StorageProviderType,
  usesNetworkStorage,
} from "@blinkdisk/constants/providers";
import { fetchVault } from "@electron/vault/fetch";
import type { VaultInstance } from "@electron/vault/types";

export type BackupPauseMode = "off" | "scheduled" | "all";

type PauseModes = { local: BackupPauseMode; network: BackupPauseMode };
type Worker = { sync: () => Promise<void>; failed: boolean };
const workers = new Set<Worker>();
let modes: PauseModes = { local: "off", network: "off" };
let reportError: (failed: boolean) => void = () => {};

export function getVaultPauseMode(provider: StorageProviderType) {
  return usesNetworkStorage(provider) ? modes.network : modes.local;
}

export async function updateVaultPauses(
  next: PauseModes,
  onError: (failed: boolean) => void,
) {
  reportError = onError;
  modes = next;
  await Promise.all(Array.from(workers, (worker) => worker.sync()));
}

export function trackVaultPause(
  vault: VaultInstance,
  provider: StorageProviderType,
  startupMode: BackupPauseMode,
) {
  // Verify a startup hold too. Older engines ignore the environment variable.
  let applied: BackupPauseMode | null = startupMode === "off" ? "off" : null;
  let sequence = 0;
  let unsupported = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let pending = Promise.resolve();
  const worker: Worker = {
    failed: false,
    sync: () => {
      pending = pending.then(apply);
      return pending;
    },
  };

  function setFailed(failed: boolean) {
    if (worker.failed === failed) return;
    worker.failed = failed;
    reportError(Array.from(workers).some((item) => item.failed));
  }

  async function apply() {
    clearTimeout(retry);
    // Read the latest desired mode after the previous request has settled.
    if (!workers.has(worker)) return;
    const mode = getVaultPauseMode(provider);
    if (unsupported) return setFailed(mode !== "off");
    if (applied === mode) return setFailed(false);
    // A timed-out POST can still run in Core after the next request.
    const change = { mode, sequence: ++sequence };
    try {
      const reply = (await fetchVault(vault, {
        variant: "main",
        method: "POST",
        path: "/api/v1/control/backup-pause",
        data: change,
      })) as Partial<typeof change> | null;
      if (reply?.mode !== mode || reply.sequence !== change.sequence)
        throw new Error("Unconfirmed backup pause");
      applied = mode;
      if (workers.has(worker)) setFailed(false);
    } catch (error) {
      if (!workers.has(worker)) return;
      applied = null;
      if (
        error instanceof Error &&
        error.message === "UNSUPPORTED_VAULT_CONTROL"
      ) {
        unsupported = true;
        return setFailed(getVaultPauseMode(provider) !== "off");
      }
      if (mode !== getVaultPauseMode(provider)) return;
      setFailed(true);
      retry = setTimeout(worker.sync, 10_000);
    }
  }

  workers.add(worker);
  vault.server.process.once("exit", () => {
    workers.delete(worker);
    clearTimeout(retry);
    setFailed(false);
  });
  if (applied !== getVaultPauseMode(provider)) void worker.sync();
}
