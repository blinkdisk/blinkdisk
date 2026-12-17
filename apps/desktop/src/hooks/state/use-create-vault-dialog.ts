import type { StorageProviderType } from "@blinkdisk/constants/providers";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { Store, useStore } from "@tanstack/react-store";
import { useCallback } from "react";

type CreateVaultStep =
  | "VARIANT"
  | "PROVIDER"
  | "CLOUD_ACCOUNTS"
  | "CLOUD_CONNECT"
  | "CLOUD_VAULTS"
  | "CONFIG"
  | "DETAILS"
  | "UNLOCK";

type CreateVaultDialogOptions = {
  step: CreateVaultStep;
  provider?: StorageProviderType;
  config?: ProviderConfig;
  autoSelectedProvider?: boolean;
  importOrigin?: "direct" | "variant" | "cloud" | "onboardingConfig";
  importRepoId?: string;
};

const defaultOptions: CreateVaultDialogOptions = {
  step: "VARIANT",
};

const store = new Store<{
  isOpen: boolean;
  options: CreateVaultDialogOptions;
}>({
  isOpen: false,
  options: defaultOptions,
});

export function hasVaultSetupDraft() {
  return store.state.isOpen && store.state.options.step !== "VARIANT";
}

export function isChoosingCloudBlinkAccount() {
  const { isOpen, options } = store.state;
  return (
    isOpen &&
    !!options.importOrigin &&
    (options.step === "PROVIDER" || options.step === "CLOUD_ACCOUNTS")
  );
}

export function useCreateVaultDialog() {
  const { isOpen, options } = useStore(store);

  const setIsOpen = useCallback((to: boolean) => {
    store.setState((state) => ({
      ...state,
      isOpen: to,
    }));
  }, []);

  const openCreateVault = useCallback(
    (options: Partial<CreateVaultDialogOptions> = {}) => {
      store.setState(() => ({
        isOpen: true,
        options: {
          ...defaultOptions,
          ...options,
        },
      }));
    },
    [],
  );

  const setOptions = useCallback(
    (options: Partial<CreateVaultDialogOptions>) => {
      store.setState((state) => ({
        ...state,
        options: {
          ...state.options,
          ...options,
        },
      }));
    },
    [],
  );

  const openCloudBlinkVault = useCallback(() => {
    openCreateVault({
      step: "DETAILS",
      provider: "CLOUDBLINK",
      autoSelectedProvider: true,
    });
  }, [openCreateVault]);

  const openImportVault = useCallback(() => {
    openCreateVault({ step: "PROVIDER", importOrigin: "direct" });
  }, [openCreateVault]);

  const resetOptions = useCallback(() => {
    store.setState((state) => ({
      ...state,
      options: defaultOptions,
    }));
  }, []);

  return {
    isOpen,
    options,
    setIsOpen,
    openCreateVault,
    openCloudBlinkVault,
    openImportVault,
    setOptions,
    resetOptions,
  };
}
