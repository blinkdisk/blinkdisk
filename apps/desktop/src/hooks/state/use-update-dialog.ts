import type { UpdateStatus } from "@blinkdisk/electron/updater";
import { Store, useStore } from "@tanstack/react-store";
import { useCallback } from "react";

type UpdateState = {
  isOpen: boolean;
  status: UpdateStatus | null;
};

const store = new Store<UpdateState>({
  isOpen: false,
  status: null,
});

const DISMISSED_UPDATE_VERSION_KEY = "dismissedUpdateVersion";

export type UpdateDialogTestState =
  | "hidden"
  | "checking"
  | "downloading"
  | "downloaded"
  | "installing"
  | "error";

function shouldAutoOpen(version: string) {
  try {
    return window.electron.store.get(DISMISSED_UPDATE_VERSION_KEY) !== version;
  } catch (error) {
    console.error("Could not read the dismissed update version", error);
    return true;
  }
}

export function setUpdateStatus(status: UpdateStatus) {
  store.setState((state) => ({
    status,
    isOpen:
      status.available &&
      (state.status?.available && state.status.version === status.version
        ? state.isOpen
        : shouldAutoOpen(status.version)),
  }));
}

export function useUpdateDialog() {
  const { isOpen, status } = useStore(store);

  const setIsOpen = useCallback((to: boolean) => {
    store.setState((state) => ({
      ...state,
      isOpen: !!state.status?.available && to,
    }));
  }, []);

  const dismiss = useCallback(async (version: string) => {
    const current = store.state.status;
    if (!current?.available || current.version !== version) return;
    await window.electron.store.set(DISMISSED_UPDATE_VERSION_KEY, version);
    store.setState((state) =>
      state.status?.available && state.status.version === version
        ? { ...state, isOpen: false }
        : state,
    );
  }, []);

  return {
    dismiss,
    isOpen,
    setIsOpen,
    status,
  };
}
