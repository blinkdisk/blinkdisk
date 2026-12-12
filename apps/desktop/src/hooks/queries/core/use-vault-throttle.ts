import { CustomError } from "@blinkdisk/utils/error";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import type { CoreThrottle } from "@desktop/lib/throttle";
import { vaultApi } from "@desktop/lib/vault";
import { useQuery } from "@tanstack/react-query";

export async function getVaultThrottle(vaultId?: string) {
  if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");
  const { data } = await vaultApi(vaultId).get<CoreThrottle>(
    "/api/v1/repo/throttle",
  );
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new CustomError("CONFIG_NOT_FOUND");
  }
  return data;
}

export function useVaultThrottle() {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const { running } = useVaultStatus();

  return useQuery({
    networkMode: "always",
    refetchOnReconnect: true,
    queryKey: queryKeys.vault.throttle(vaultId),
    queryFn: () => getVaultThrottle(vaultId),
    enabled: !!vaultId && running,
  });
}
