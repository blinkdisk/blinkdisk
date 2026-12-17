import type { ZVaultThrottleType } from "@blinkdisk/schemas/vault";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { getVaultThrottle } from "@desktop/hooks/queries/core/use-vault-throttle";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { convertThrottleToCore } from "@desktop/lib/throttle";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";

type ThrottleChange = {
  values: ZVaultThrottleType;
  baseline: ZVaultThrottleType;
};

export function useUpdateThrottle() {
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const queryKey = queryKeys.vault.throttle(vaultId);

  return useMutation({
    networkMode: "always",
    mutationKey: queryKey,
    scope: { id: JSON.stringify(queryKey) },
    mutationFn: async ({ values, baseline }: ThrottleChange) => {
      const current = await getVaultThrottle(vaultId);
      const next = convertThrottleToCore(values, current, baseline);
      await vaultApi(vaultId).put("/api/v1/repo/throttle", next);
      return next;
    },
    onError: showErrorToast,
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, saved);
    },
  });
}
