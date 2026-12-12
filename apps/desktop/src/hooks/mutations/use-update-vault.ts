import type { ZUpdateVaultFormType } from "@blinkdisk/schemas/vault";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { getVaultCollection } from "@desktop/lib/db";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation } from "@tanstack/react-query";

export function useUpdateVault() {
  const { vaultId } = useVaultId();
  const { accountId } = useAccountId();
  const mutationKey = [accountId, "vault", vaultId, "name"];

  return useMutation({
    networkMode: "always",
    mutationKey,
    scope: { id: JSON.stringify(mutationKey) },
    mutationFn: async (values: ZUpdateVaultFormType) => {
      if (!vaultId || !accountId)
        throw new CustomError("MISSING_REQUIRED_VALUE");

      await vaultApi(vaultId).post("/api/v1/repo/description", {
        description: values.name,
      });

      getVaultCollection(accountId).updateOne(
        {
          id: vaultId,
        },
        {
          $set: {
            name: values.name,
          },
        },
      );
    },
    onError: showErrorToast,
  });
}
