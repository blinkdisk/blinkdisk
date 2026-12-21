import { CoreError, CustomError } from "@blinkdisk/utils/error";
import type { CoreTask } from "@desktop/hooks/queries/core/use-task";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import {
  type MaintenanceChange,
  type MaintenanceStatus,
  maintenancePath,
  maintenanceStatus,
} from "@desktop/lib/maintenance";
import { vaultApi } from "@desktop/lib/vault";
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef } from "react";

export function useVaultMaintenance(detailed = false) {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const { running } = useVaultStatus();
  const client = useQueryClient();
  const queryKey = queryKeys.vault.maintenance(vaultId);
  const refreshed = useRef<string | null>(null);
  return useQuery({
    queryKey,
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
      const state = client.getQueryState<MaintenanceStatus>(queryKey);
      const read = async (refresh: boolean) => {
        const { data } = await vaultApi(vaultId).get(maintenancePath, {
          params: { refresh: refresh || undefined },
        });
        return maintenanceStatus.parse(data);
      };
      // Force a fresh index view on opening, retrying and after a change,
      // not on every poll while another computer is working.
      if (
        detailed &&
        (refreshed.current !== vaultId ||
          state?.isInvalidated ||
          state?.status === "error")
      ) {
        const status = await read(true);
        refreshed.current = vaultId;
        return status;
      }
      const status = await read(false);
      if (detailed && state?.data?.busy && !status.busy) return read(true);
      return status;
    },
  });
}

async function waitForMaintenanceTask(
  api: ReturnType<typeof vaultApi>,
  taskId?: string,
) {
  const unconfirmed = new CoreError({
    code: "MAINTENANCE_UNCONFIRMED",
    message: "Unable to confirm the maintenance result",
  });
  if (!taskId) throw unconfirmed;
  const taskPath = `/api/v1/tasks/${encodeURIComponent(taskId)}`;
  for (;;) {
    const { data } = await api.get<CoreTask>(taskPath).catch(() => {
      throw unconfirmed;
    });
    if (data?.id !== taskId || data.kind !== "Maintenance") throw unconfirmed;
    switch (data.status) {
      case "SUCCESS":
        return;
      case "FAILED":
        throw new CoreError({
          code: data.errorMessage,
          message: "Maintenance task failed",
        });
      case "RUNNING":
      case "CANCELING":
        await new Promise((resolve) => setTimeout(resolve, 1000));
        break;
      default:
        throw unconfirmed;
    }
  }
}

export function useChangeMaintenance(onError: (error: Error) => void) {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const client = useQueryClient();
  const queryKey = queryKeys.vault.maintenance(vaultId);
  const verifying =
    useIsMutating({
      mutationKey: queryKey,
      predicate: ({ state }) => state.variables === "verify",
    }) > 0;
  const checking =
    useIsMutating({
      mutationKey: queryKey,
      predicate: ({ state }) => {
        const change = state.variables;
        return !!change && typeof change === "object" && "deviceId" in change;
      },
    }) > 0;
  const mutation = useMutation({
    networkMode: "always",
    mutationKey: queryKey,
    mutationFn: async (
      change: (MaintenanceChange & { revision: string }) | "run" | "verify",
    ) => {
      if (!vaultId) throw new CustomError("MISSING_REQUIRED_VALUE");
      const api = vaultApi(vaultId);
      if (change === "run") {
        await api.post(`${maintenancePath}/run`, {});
        return;
      }
      if (change === "verify") {
        const { data } = await api.post<{ taskId: string }>(
          `${maintenancePath}/verify`,
          {},
        );
        return waitForMaintenanceTask(api, data?.taskId);
      }
      if (!change.deviceId) {
        await api.put(maintenancePath, change);
        return;
      }
      // Checking references on a large vault can exceed the IPC timeout.
      const { data } = await api.put<{ taskId?: string }>(
        maintenancePath,
        change,
        { params: { async: true } },
      );
      if (data?.taskId) await waitForMaintenanceTask(api, data.taskId);
    },
    onError,
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  return { ...mutation, checking, verifying };
}
