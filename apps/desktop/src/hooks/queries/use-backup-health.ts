import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import {
  getVaultHealth,
  summarizeBackupHealth,
} from "@desktop/lib/backup-health";
import type { RawSource } from "@desktop/lib/source";
import { vaultApi } from "@desktop/lib/vault";
import { useQueries } from "@tanstack/react-query";

export function useBackupHealth(vaults?: ZVaultType[], { watch = true } = {}) {
  const { queryKeys } = useQueryKey();
  const queries = useQueries({
    queries: (vaults || []).map((vault) => ({
      networkMode: "always" as const,
      refetchOnReconnect: true,
      queryKey: queryKeys.source.health(vault.id),
      queryFn: async () => {
        const status = await window.electron.vault.status(vault.id);
        if (status?.status !== "RUNNING") return null;

        const res = await vaultApi(vault.id).get<{ sources: RawSource[] }>(
          "/api/v1/sources",
        );
        return getVaultHealth(res.data.sources);
      },
      refetchInterval: watch ? 2000 : (false as const),
    })),
  });

  return { summary: summarizeBackupHealth(queries), queries };
}
