import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { vaultApi } from "@desktop/lib/vault";
import { useQuery } from "@tanstack/react-query";

export type CoreTaskLogEntry = {
  level: number;
  ts: number;
  mod: string;
  msg: string;
  [key: string]: unknown;
};

export function useTaskLogs(
  taskId: string | undefined,
  enabled: boolean,
  active: boolean,
) {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();

  return useQuery({
    networkMode: "always",
    refetchOnReconnect: true,
    queryKey: queryKeys.task.logs(vaultId, taskId),
    queryFn: async () => {
      const res = await vaultApi(vaultId).get<{ logs: CoreTaskLogEntry[] }>(
        `/api/v1/tasks/${taskId}/logs`,
      );
      return res.data.logs;
    },
    refetchInterval: active ? 2000 : false,
    enabled: enabled && !!vaultId && !!taskId,
  });
}
