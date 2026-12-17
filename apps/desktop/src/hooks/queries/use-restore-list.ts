import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CustomError } from "@blinkdisk/utils/error";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

export type RestoreActivity = Awaited<
  ReturnType<typeof window.electron.vault.restore.list>
>[number];

export function isRestoring({ status }: RestoreActivity) {
  return status === "RUNNING" || status === "CANCELING";
}

// Keep only opaque IDs across sidebar remounts, never private restore details.
const observations = new WeakMap<
  QueryClient,
  Map<string, "running" | "notified">
>();

function restoreKey(accountId: string, vaultId: string, id: string) {
  return JSON.stringify([accountId, vaultId, id]);
}

export function useRestoreList(vaultIds: readonly string[]) {
  const { t } = useAppTranslation("directory.restore");
  const { accountId, queryKeys } = useQueryKey();
  const [selected] = useAppStorage("currentAccountId");
  // The target account's layout mounts before Electron finishes switching.
  const ready = !!accountId && accountId === (selected ?? LOCAL_ACCOUNT_ID);
  const client = useQueryClient();
  // Electron only returns the current account's active vaults. A newly
  // available vault needs a fresh lookup even if polling has stopped.
  const queryKey = [...queryKeys.restores, vaultIds];

  const query = useQuery({
    queryKey,
    networkMode: "always",
    refetchOnReconnect: true,
    queryFn: async () => {
      if (!accountId) throw new CustomError("MISSING_REQUIRED_VALUE");
      return window.electron.vault.restore.list({ accountId });
    },
    retry: false,
    refetchInterval: ({ state }) => {
      if (state.status === "error") return 3000;
      return state.data?.some(isRestoring) ? 1000 : false;
    },
    refetchIntervalInBackground: true,
    gcTime: 0,
    enabled: ready && vaultIds.length > 0,
  });

  const dismiss = useMutation({
    networkMode: "always",
    mutationFn: async (ids: string[]) => {
      if (!accountId) throw new CustomError("MISSING_REQUIRED_VALUE");
      await window.electron.vault.restore.dismiss({ accountId, ids });
    },
    onSuccess: async (_, ids) => {
      await client.invalidateQueries({ queryKey: queryKeys.restores });
      const observed = observations.get(client);
      if (!accountId || !observed) return;
      for (const vaultId of vaultIds) {
        for (const id of ids)
          observed.delete(restoreKey(accountId, vaultId, id));
      }
    },
    onError: () => toast.error(t("dismissFailed")),
  });

  useEffect(() => {
    if (!ready || !vaultIds.length || !query.data || query.isError) return;
    let observed = observations.get(client);
    if (!observed) {
      observed = new Map();
      observations.set(client, observed);
    }
    const vaults = new Set(vaultIds);
    for (const restore of query.data) {
      const { id, status, vaultId } = restore;
      if (!vaults.has(vaultId)) continue;
      const key = restoreKey(accountId, vaultId, id);
      if (status === "COMPLETE") {
        observed.delete(key);
        continue;
      }
      if (observed.get(key) === "notified") continue;
      if (isRestoring(restore)) {
        observed.set(key, "running");
        continue;
      }
      // A quick restore can finish before the first successful list response.
      // Older records are history unless we saw them running in this renderer.
      if (!observed.has(key) && restore.startedAt < performance.timeOrigin)
        continue;
      observed.set(key, "notified");
      const notify =
        status === "FAILED"
          ? toast.error
          : status === "CANCELED"
            ? toast.info
            : toast.warning;
      notify(t(`status.${status}`), {
        id: `restore-${id}`,
        className: "ph-no-capture ph-mask",
        description: t(`details.${status}`),
        duration: 8000,
      });
    }
  }, [client, ready, accountId, vaultIds, query.data, query.isError, t]);

  return {
    data: ready ? query.data : undefined,
    isError: ready && query.isError,
    refetch: query.refetch,
    dismiss,
  };
}
