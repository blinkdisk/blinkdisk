import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useCancelBackup() {
  const queryClient = useQueryClient();

  const { vaultId } = useVaultId();
  const { queryKeys } = useQueryKey();

  return useMutation({
    networkMode: "always",
    mutationKey: ["vault", vaultId, "backup", "cancel"],
    mutationFn: async (options: { taskId?: string }) => {
      if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");

      await vaultApi(vaultId).post(
        `/api/v1/tasks/${options.taskId}/cancel`,
        {},
      );
    },
    onError: showErrorToast,
    onSuccess: async () => {
      await invalidateVaultSources(queryClient, queryKeys, vaultId);
    },
  });
}
