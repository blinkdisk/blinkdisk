import type { StorageProviderType } from "@blinkdisk/constants/providers";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import type {
  FirstBackupStatus,
  FolderSelection,
  OnboardingStorage,
  OnboardingView,
} from "@desktop/lib/onboarding";
import { Store, useStore } from "@tanstack/react-store";

export type FirstBackupStage = "VAULT" | "FOLDERS" | "UPLOAD";

type OnboardingState = {
  view: OnboardingView;
  selection: FolderSelection;
  customPaths: string[];
  storage: OnboardingStorage;
  provider?: StorageProviderType;
  config?: ProviderConfig;
  firstBackup: {
    status: FirstBackupStatus;
    stage: FirstBackupStage;
  };
};

const initialState: OnboardingState = {
  view: "welcome",
  selection: {},
  customPaths: [],
  storage: "CLOUDBLINK",
  firstBackup: { status: "IDLE", stage: "VAULT" },
};

const store = new Store<OnboardingState>(initialState);

function update(changes: Partial<OnboardingState>) {
  store.setState((state) => ({ ...state, ...changes }));
}

export function resetOnboarding() {
  store.setState(() => initialState);
}

export function getOnboardingAuthDestination(requestedCloudBlink: boolean) {
  const { view, storage } = store.state;
  if (requestedCloudBlink)
    return view === "storage" && storage === "CLOUDBLINK" ? "password" : null;

  return view === "welcome" ? "folders" : null;
}

export function setOnboardingView(view: OnboardingView) {
  update({ view });
}

export function setFirstBackup(firstBackup: OnboardingState["firstBackup"]) {
  update({ firstBackup });
}

const actions = {
  setView: setOnboardingView,
  selectFolder: (path: string, selected: boolean) =>
    update({ selection: { ...store.state.selection, [path]: selected } }),
  addFolder: (path: string) =>
    update({
      customPaths: [...new Set([...store.state.customPaths, path])],
      selection: { ...store.state.selection, [path]: true },
    }),
  setStorage: (storage: OnboardingStorage) => update({ storage }),
  selectProvider: (provider: StorageProviderType) =>
    update({
      provider,
      config:
        store.state.provider === provider ? store.state.config : undefined,
      view: "config",
    }),
  submitConfig: (config: ProviderConfig) =>
    update({ config, view: "password" }),
};

export function useOnboarding() {
  const state = useStore(store);

  return { ...state, ...actions };
}
