import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useSelectAccountDialog } from "@desktop/hooks/state/use-select-account-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useAuth } from "@desktop/hooks/use-auth";

export function useStartCloudBlink() {
  const { isOnlineAccount } = useAccountId();
  const { accounts } = useAccountList();
  const { openCreateVault } = useCreateVaultDialog();
  const { openAuthDialog } = useAuthDialog();
  const { openSelectAccountDialog } = useSelectAccountDialog();
  const { selectAccount } = useAuth();
  const hasAccounts = accounts.length > 0;

  function startCloudBlink() {
    if (isOnlineAccount) {
      openCreateVault({
        step: "DETAILS",
        provider: "CLOUDBLINK",
        autoSelectedProvider: true,
      });
    } else if (hasAccounts) {
      openSelectAccountDialog({
        onSelect: (accountId) =>
          selectAccount(accountId, { promptVault: true }),
      });
    } else {
      void openAuthDialog("register", "cloudblink");
    }
  }

  return { startCloudBlink, hasAccounts };
}
