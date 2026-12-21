import { CustomError } from "@blinkdisk/utils/error";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import {
  type MaintenanceChange,
  maintenancePath,
  maintenanceStatus,
} from "@desktop/lib/maintenance";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function useVaultMaintenance(detailed = false) {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const { running } = useVaultStatus();
  return useQuery({
    queryKey: queryKeys.vault.maintenance(vaultId),
    networkMode: "always",
    enabled: !!vaultId && running,
    retry: 1,
    refetchOnMount: "always",
    refetchInterval: ({ state }) => {
      if (state.data?.running) return 2000;
      if (detailed) return state.data?.busy ? 10000 : 60000;
      return 5 * 60000;
    },
    queryFn: async () => {
      if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");
      const { data } = await vaultApi(vaultId).get(maintenancePath, {
        params: { refresh: detailed || undefined },
      });
      return maintenanceStatus.parse(data);
    },
  });
}

export function useChangeMaintenance() {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const client = useQueryClient();
  const queryKey = queryKeys.vault.maintenance(vaultId);
  return useMutation({
    networkMode: "always",
    mutationKey: queryKey,
    mutationFn: async (
      change: (MaintenanceChange & { revision: string }) | "run",
    ) => {
      if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");
      const api = vaultApi(vaultId);
      if (change === "run") await api.post(`${maintenancePath}/run`, {});
      else await api.put(maintenancePath, change);
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
}
