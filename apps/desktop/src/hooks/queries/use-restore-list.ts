import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CustomError } from "@blinkdisk/utils/error";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useSourceId } from "@desktop/hooks/use-source-id";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

export function useRestoreList() {
  const { t } = useAppTranslation("directory.restore");
  const { queryKeys } = useQueryKey();
  const { sourceId } = useSourceId();
  const { vaultId } = useVaultId();
  const { running } = useVaultStatus();
  const notified = useRef(new Set<string>());

  const query = useQuery({
    queryKey: queryKeys.source.restores(vaultId, sourceId),
    networkMode: "always",
    refetchOnReconnect: true,
    queryFn: async () => {
      if (!vaultId || !sourceId)
        throw new CustomError("MISSING_REQUIRED_VALUE");

      return await window.electron.vault.restore.list({
        vaultId,
        sourceId,
      });
    },
    retry: false,
    refetchInterval: ({ state }) => {
      if (state.status === "error") return 3000;
      return state.data?.length ? 1000 : false;
    },
    refetchIntervalInBackground: true,
    gcTime: 0,
    enabled: !!vaultId && !!sourceId && running,
  });

  useEffect(() => {
    if (!query.data || query.isError) return;
    const activeNotices = new Set<string>();
    for (const { id, status } of query.data) {
      if (
        status === "RUNNING" ||
        status === "CANCELING" ||
        status === "COMPLETE"
      )
        continue;
      activeNotices.add(id);
      if (notified.current.has(id)) continue;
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
    notified.current = activeNotices;
  }, [query.data, query.isError, t]);

  return query;
}
