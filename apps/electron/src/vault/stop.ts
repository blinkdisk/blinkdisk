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

  let terminationRequested = false;
  function terminate() {
    if (
      terminationRequested ||
      worker.killed ||
      worker.exitCode != null ||
      worker.signalCode != null
    )
      return;
    terminationRequested = true;
    try {
      worker.kill();
    } catch (error) {
      log.error(`Failed to stop vault ${id}`, error);
    }
  }

  // The config still belongs to this worker until it actually exits.
  const exited = new Promise<boolean>((resolve) => {
    const fallback = setTimeout(terminate, 4_000);
    fallback.unref();
    const timer = setTimeout(() => resolve(false), 5_000);
    timer.unref();
    const release = () => {
      clearTimeout(timer);
      clearTimeout(fallback);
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
    // --shutdown-on-stdin lets the core cancel active work and release
    // maintenance claims even on Windows, where kill() is abrupt.
    if (!worker.stdin?.writable) return terminate();
    worker.stdin.once("error", terminate);
    worker.stdin.end();
  } catch {
    terminate();
  }
}

export function waitForVaultStop(id: string) {
  return stopping.get(id)?.exited.then((exited) => {
    if (!exited)
      throw vaultUnavailable("The previous backup engine is still stopping");
  });
}
