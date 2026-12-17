import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";

export function useNewVault() {
  const { openCreateVault, openCloudBlinkVault } = useCreateVaultDialog();
  const { isOnlineAccount } = useAccountId();

  return () => (isOnlineAccount ? openCloudBlinkVault() : openCreateVault());
}
