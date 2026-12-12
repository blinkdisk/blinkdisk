import { log } from "@electron/log";
import { vaultUnavailable } from "@electron/vault/error";
import type { VaultServer } from "@electron/vault/types";

type Worker = VaultServer["process"];
type PendingStop = { worker: Worker; exited: Promise<boolean> };
const stopping = new Map<string, PendingStop>();

export function stopVaultProcess(id: string, worker: Worker) {
  if (
    worker.exitCode != null ||
    worker.signalCode != null ||
    stopping.get(id)?.worker === worker
  )
    return;

  // SIGTERM starts a graceful shutdown. A timeout ends the caller's wait,
  // but the config file still belongs to this process until it actually exits.
  const exited = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 5_000);
    timer.unref();
    const release = () => {
      clearTimeout(timer);
      worker.off("exit", release);
      worker.off("close", release);
      if (stopping.get(id)?.worker === worker) stopping.delete(id);
      resolve(true);
    };
    worker.once("exit", release);
    // A failed spawn may emit only error and close.
    worker.once("close", release);
  });
  stopping.set(id, { worker, exited });
  try {
    if (!worker.killed) worker.kill();
  } catch (error) {
    log.error(`Failed to stop vault ${id}`, error);
  }
}

export function waitForVaultStop(id: string) {
  return stopping.get(id)?.exited.then((exited) => {
    if (!exited)
      throw vaultUnavailable("The previous backup engine is still stopping");
  });
}
