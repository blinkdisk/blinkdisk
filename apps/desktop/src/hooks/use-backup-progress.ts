import { useSourceList } from "@desktop/hooks/queries/core/use-source-list";
import { useOnboardingFolders } from "@desktop/hooks/queries/use-onboarding-folders";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { useLocalProfile } from "@desktop/hooks/use-local-profile";
import {
  folderPathKey,
  getBackupView,
  getPendingPaths,
  summarizeBackup,
} from "@desktop/lib/onboarding";
import { profileFromParts } from "@desktop/lib/profile";
import { useMemo } from "react";

export function useBackupProgress() {
  const vault = useVaultStatus();
  const { data: activeVault } = useVault();
  const { firstBackup, view: setupView } = useOnboarding();
  const restored = setupView === "welcome";
  const folderSelection = useOnboardingFolders();
  const { sizes, selected } = folderSelection;
  const [record] = useAppStorage("onboarding");
  const { localHostName, localUserName } = useLocalProfile();

  const profile = useMemo(
    () =>
      profileFromParts({ hostName: localHostName, userName: localUserName }),
    [localHostName, localUserName],
  );
  const sourceList = useSourceList({ profile });
  const chosen = useMemo(
    () => new Set(selected.map((folder) => folderPathKey(folder.path))),
    [selected],
  );
  const sources = useMemo(() => {
    if (restored || !sourceList.data) return sourceList.data;
    return sourceList.data.filter((item) =>
      chosen.has(folderPathKey(item.source.path)),
    );
  }, [restored, chosen, sourceList.data]);
  const failedPaths =
    firstBackup.status === "PENDING"
      ? []
      : getPendingPaths(
          record,
          activeVault?.status === "ACTIVE" ? activeVault.id : undefined,
          (sources ?? []).map((item) => item.source.path),
        );

  const backup = useMemo(
    () => summarizeBackup(sources, sizes),
    [sources, sizes],
  );
  const vaultFailed = vault.status === "FAILED";
  const statusUnavailable = vaultFailed || vault.isError || sourceList.isError;
  const waitingForFolders =
    !restored &&
    firstBackup.status === "STARTED" &&
    !!sources &&
    sources.length + failedPaths.length < chosen.size;
  const view = getBackupView({
    vaultStatus: vault.status,
    firstBackupStatus: firstBackup.status,
    sources: waitingForFolders && backup.phase === "DONE" ? undefined : sources,
    backup,
    hasFailedFolders: !!failedPaths.length,
    statusUnavailable,
  });

  return {
    view,
    backup,
    folderSelection,
    activeVault,
    restored,
    sources,
    profile,
    failedPaths,
    vaultFailed,
    statusUnavailable,
    refresh: async () => {
      if (vaultFailed && activeVault?.id)
        await window.electron.vault.retry(activeVault.id);
      if (vault.running && profile) await sourceList.refetch();
      else await vault.refetch();
    },
  };
}
