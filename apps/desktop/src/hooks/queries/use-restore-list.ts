import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CustomError } from "@blinkdisk/utils/error";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

export type RestoreActivity = Awaited<
  ReturnType<typeof window.electron.vault.restore.list>
>[number];

export function isRestoring({ status }: RestoreActivity) {
  return status === "RUNNING" || status === "CANCELING";
}

export function useRestoreList(vaultIds: readonly string[]) {
  const { t } = useAppTranslation("directory.restore");
  const { accountId, queryKeys } = useQueryKey();
  const [selected] = useAppStorage("currentAccountId");
  // The target account's layout mounts before Electron finishes switching.
  const ready = !!accountId && accountId === (selected ?? LOCAL_ACCOUNT_ID);
  const client = useQueryClient();
  const previous = useRef<{
    accountId: string;
    vaults: Set<string>;
    finished: Set<string>;
  } | null>(null);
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
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.restores }),
    onError: () => toast.error(t("dismissFailed")),
  });

  useEffect(() => {
    if (!ready || !vaultIds.length) {
      previous.current = null;
      return;
    }
    if (!query.data || query.isError) return;
    const vaults = new Set(vaultIds);
    const finished = new Set<string>();
    for (const restore of query.data) {
      const { id, status } = restore;
      if (
        !vaults.has(restore.vaultId) ||
        isRestoring(restore) ||
        status === "COMPLETE"
      )
        continue;
      finished.add(id);
      // The first result for a vault includes history from prior sessions.
      if (
        previous.current?.accountId !== accountId ||
        !previous.current.vaults.has(restore.vaultId) ||
        previous.current.finished.has(id)
      )
        continue;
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
    previous.current = { accountId, vaults, finished };
  }, [ready, accountId, vaultIds, query.data, query.isError, t]);

  return {
    data: ready ? query.data : undefined,
    isError: ready && query.isError,
    refetch: query.refetch,
    dismiss,
  };
}
