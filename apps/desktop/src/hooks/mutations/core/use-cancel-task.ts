import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useCancelTask() {
  const { vaultId } = useVaultId();
  const { queryKeys } = useQueryKey();
  const queryClient = useQueryClient();

  return useMutation({
    networkMode: "always",
    mutationKey: ["core", "task", "cancel"],
    mutationFn: async ({ taskId }: { taskId: string }) => {
      if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");

      await vaultApi(vaultId).post(`/api/v1/tasks/${taskId}/cancel`, {});
    },
    onError: showErrorToast,
    onSuccess: async (_, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.task.single(vaultId, vars.taskId),
        }),
        invalidateVaultSources(queryClient, queryKeys, vaultId),
      ]);
    },
  });
}
