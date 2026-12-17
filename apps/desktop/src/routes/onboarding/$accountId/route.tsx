import { CreateVaultDialog } from "@desktop/components/dialogs/create-vault/index";
import { UpgradeDialog } from "@desktop/components/dialogs/upgrade";
import { OnboardingProgress } from "@desktop/components/onboarding/progress";
import { OnboardingShell } from "@desktop/components/onboarding/shell";
import { useCreatingVault } from "@desktop/hooks/mutations/use-create-vault";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useBackupProgress } from "@desktop/hooks/use-backup-progress";
import { useOnboardingExit } from "@desktop/hooks/use-onboarding-exit";
import { useSubscriptionWatch } from "@desktop/hooks/use-subscription-watch";
import { useSyncListener } from "@desktop/hooks/use-sync-listener";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { getPreviousView } from "@desktop/lib/onboarding";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/onboarding/$accountId")({
  component: RouteComponent,
});

function RouteComponent() {
  useSubscriptionWatch();
  useSyncListener();

  const { vaultId } = useVaultId();
  const { view, storage, setView } = useOnboarding();
  const progress = useBackupProgress();
  const { exitOnboarding } = useOnboardingExit();
  const creatingVault = useCreatingVault();

  const previousView = vaultId ? null : getPreviousView(view, storage);

  return (
    <OnboardingProgress.Provider value={progress}>
      <UpgradeDialog />
      <CreateVaultDialog
        onOpenVault={(vaultId) =>
          exitOnboarding({ outcome: "imported", vaultId })
        }
      />
      <OnboardingShell
        view={vaultId ? "backup" : view}
        complete={progress.view === "DONE"}
        navigationDisabled={creatingVault}
        onBack={previousView ? () => setView(previousView) : undefined}
        onSkip={
          vaultId
            ? undefined
            : () => exitOnboarding({ outcome: "skipped", step: view })
        }
      >
        <Outlet />
      </OnboardingShell>
    </OnboardingProgress.Provider>
  );
}
