import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useSource } from "@desktop/hooks/use-source";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useEditBackup({ onSuccess }: { onSuccess?: () => void }) {
  const queryClient = useQueryClient();

  const { data: source } = useSource();
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();

  return useMutation({
    networkMode: "always",
    mutationKey: ["core", "backup", "edit"],
    mutationFn: async ({
      backupId,
      description,
      addPins,
      removePins,
    }: {
      backupId: string;
      description?: string;
      addPins?: string[];
      removePins?: string[];
    }) => {
      if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");

      await vaultApi(vaultId).post("/api/v1/snapshots/edit", {
        snapshots: [backupId],
        description,
        addPins,
        removePins,
      });
    },
    onError: showErrorToast,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.backup.list(vaultId, source?.id),
        }),
        invalidateVaultSources(queryClient, queryKeys, vaultId),
      ]);

      onSuccess?.();
    },
  });
}
