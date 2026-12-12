import type { UpdateStatus } from "@blinkdisk/electron/updater";
import {
  setUpdateStatus,
  type UpdateDialogTestState,
} from "@desktop/hooks/state/use-update-dialog";
import { useEffect } from "react";

declare global {
  interface Window {
    testUpdateDialog?: (state?: UpdateDialogTestState) => void;
  }
}

function getTestUpdateStatus(state: UpdateDialogTestState): UpdateStatus {
  if (state === "hidden") return { available: false };
  const version = "v1.0.0";
  if (state === "downloading") {
    return {
      available: true,
      version,
      phase: state,
      progress: {
        bytesPerSecond: 1_200_000,
        delta: 600_000,
        percent: 42,
        total: 100_000_000,
        transferred: 42_000_000,
      },
    };
  }
  return {
    available: true,
    version,
    phase: state === "downloaded" ? "ready" : state,
  };
}

export function useUpdateListener() {
  useEffect(() => {
    let disposed = false;
    let receivedChange = false;
    const unsubscribe = window.electron.update.change((status) => {
      if (disposed) return;
      receivedChange = true;
      setUpdateStatus(status);
    });

    // An event during startup is newer than the pending IPC snapshot.
    window.electron.update.status().then(
      (status) => {
        if (!disposed && !receivedChange) setUpdateStatus(status);
      },
      (error) => {
        if (!disposed) console.error("Could not read the update status", error);
      },
    );

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    window.testUpdateDialog = (state = "downloading") => {
      setUpdateStatus(getTestUpdateStatus(state));
    };

    return () => {
      delete window.testUpdateDialog;
    };
  }, []);
}
