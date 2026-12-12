import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";

export function useNewVault() {
  const { openCreateVault } = useCreateVaultDialog();
  const { isOnlineAccount } = useAccountId();

  return () =>
    openCreateVault(
      isOnlineAccount
        ? {
            step: "DETAILS",
            provider: "CLOUDBLINK",
            autoSelectedProvider: true,
          }
        : undefined,
    );
}
