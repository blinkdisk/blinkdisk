import { log } from "@electron/log";
import { sendWindow } from "@electron/window";
import { app } from "electron";
import type { ProgressInfo } from "electron-updater";
import electronUpdater from "electron-updater";

// Workaround for ESM compatibility issues
// See https://github.com/electron-userland/electron-builder/issues/7976.
const { autoUpdater } = electronUpdater;

export type UpdateStatus =
  | { available: false }
  | {
      available: true;
      version: string;
      phase: "checking" | "ready" | "installing" | "error";
    }
  | {
      available: true;
      version: string;
      phase: "downloading";
      progress: ProgressInfo | null;
    };

type UpdateRequest = {
  checking: boolean;
  cancelled: boolean;
  rejection?: unknown;
};

let status: UpdateStatus = { available: false };
let request: UpdateRequest | null = null;
let queuedVersion: string | null = null;
let resumeInstallOnQuit = false;

export function getUpdateStatus() {
  return status;
}

function publish(next: UpdateStatus) {
  status = next;
  sendWindow("update.available", next);
}

function suspendInstallOnQuit() {
  // BaseUpdater keeps its quit handler across checks and reads this flag
  // again on exit. Only restore the flag if we disabled it ourselves.
  if (process.platform !== "darwin" && autoUpdater.autoInstallOnAppQuit) {
    autoUpdater.autoInstallOnAppQuit = false;
    resumeInstallOnQuit = true;
  }
  queuedVersion = null;
}

function withdrawUpdate() {
  if (!status.available || status.phase === "installing") return;
  if (queuedVersion) {
    // MacUpdater already handed the download to native Squirrel, which
    // exposes no way to revoke that handoff.
    if (process.platform === "darwin") {
      if (status.phase !== "ready" || status.version !== queuedVersion)
        publish({ available: true, version: queuedVersion, phase: "ready" });
      return;
    }
    suspendInstallOnQuit();
  }
  publish({ available: false });
}

function failed(error: unknown) {
  log.error("Failed to update", error);
  if (!status.available || status.phase === "error") return;
  if (
    queuedVersion &&
    (status.phase === "ready" || status.phase === "installing")
  )
    suspendInstallOnQuit();
  publish({ available: true, version: status.version, phase: "error" });
}

autoUpdater.on("update-available", ({ version }) => {
  if (status.available && status.phase === "installing") return;
  if (request) request.checking = false;
  if (queuedVersion && process.platform !== "darwin") suspendInstallOnQuit();
  log.info("Update available", version);
  publish({ available: true, version, phase: "downloading", progress: null });
});

autoUpdater.on("update-not-available", withdrawUpdate);

autoUpdater.on("download-progress", (progress) => {
  if (!status.available || status.phase !== "downloading") return;
  publish({ ...status, progress });
});

autoUpdater.on("update-cancelled", ({ version }) => {
  if (
    status.available &&
    status.phase === "downloading" &&
    version === status.version
  ) {
    // The corresponding download promise also rejects on cancellation.
    if (request) request.cancelled = true;
    withdrawUpdate();
  }
});

autoUpdater.on("update-downloaded", ({ version }) => {
  if (
    !status.available ||
    status.version !== version ||
    status.phase !== "downloading"
  )
    return;
  if (resumeInstallOnQuit) {
    autoUpdater.autoInstallOnAppQuit = true;
    resumeInstallOnQuit = false;
  }
  queuedVersion = autoUpdater.autoInstallOnAppQuit ? version : null;
  log.info("Update downloaded", version);
  publish({ available: true, version, phase: "ready" });
});

autoUpdater.on("error", (error) => {
  const active = request;
  if (!active) return failed(error);
  const atError = status;
  // electron-updater emits the same error it rejects with. Handle the
  // rejection first, then surface any independent native installer error.
  setImmediate(() => {
    if (active.rejection !== error && status === atError) failed(error);
  });
});

async function check() {
  if (request || (status.available && status.phase === "installing")) return;
  const active: UpdateRequest = { checking: true, cancelled: false };
  request = active;
  if (status.available && status.phase === "error")
    publish({ available: true, version: status.version, phase: "checking" });

  try {
    const result = await autoUpdater.checkForUpdates();
    if (result?.downloadPromise) {
      await result.downloadPromise;
    } else if (status.available && status.phase === "checking") {
      withdrawUpdate();
    }
  } catch (error) {
    active.rejection = error;
    if (active.cancelled) return;
    if (
      active.checking &&
      status.available &&
      (status.phase === "ready" || status.phase === "installing")
    ) {
      log.error("Failed to check for updates", error);
      return;
    }
    failed(error);
  } finally {
    request = null;
  }
}

if (app.isPackaged) {
  void check();
  setInterval(check, 1000 * 60 * 60);
}

export function retryUpdate(version: string) {
  if (
    !app.isPackaged ||
    !status.available ||
    status.phase !== "error" ||
    status.version !== version ||
    request
  )
    throw new Error("Cannot retry this update");

  void check();
}

export function installUpdate(version: string) {
  if (
    !app.isPackaged ||
    !status.available ||
    status.phase !== "ready" ||
    status.version !== version
  )
    throw new Error("This update is not ready to install");

  publish({ available: true, version, phase: "installing" });
  try {
    autoUpdater.quitAndInstall();
  } catch (error) {
    failed(error);
    throw new Error("Could not start the update");
  }
}
