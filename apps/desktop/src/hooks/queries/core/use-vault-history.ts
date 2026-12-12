import {
  type CoreBackupItem,
  fetchBackupList,
} from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import {
  buildVaultStatHistory,
  type buildVaultStats,
} from "@desktop/lib/vault-stats";
import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

function combineSnapshots(
  results: { data?: CoreBackupItem[]; isError: boolean }[],
) {
  const histories: CoreBackupItem[][] = [];
  let hasComplete = false;
  for (const result of results) {
    if (!result.data || result.isError) return null;
    hasComplete ||= result.data.some((backup) => !backup.incomplete);
    histories.push(result.data);
  }
  return hasComplete ? histories : null;
}

function localMidnight() {
  return new Date().setHours(0, 0, 0, 0);
}

export function useVaultHistory(
  sources: CoreSourceItem[] | null | undefined,
  totals: ReturnType<typeof buildVaultStats> | null,
) {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const [midnight, setMidnight] = useState(localMidnight);
  useEffect(() => {
    const tomorrow = new Date(midnight);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const timer = setTimeout(
      () => setMidnight(localMidnight()),
      Math.max(0, tomorrow.getTime() - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [midnight]);

  const histories = useQueries({
    queries:
      vaultId && sources
        ? sources
            .filter(
              (source) => source.lastSnapshot && source.status !== "FAILED",
            )
            .map((source) => ({
              networkMode: "always" as const,
              refetchOnReconnect: true,
              queryKey: [
                ...queryKeys.backup.list(vaultId, source.id),
                source.lastSnapshot?.id,
              ],
              queryFn: () => fetchBackupList(vaultId, source),
              staleTime: 60_000,
              gcTime: 60_000,
            }))
        : [],
    combine: combineSnapshots,
  });
  // Upload progress changes the source list every second, even when the
  // protected totals and retained snapshots have not changed.
  const { totalSize, fileCount, directoryCount } = totals ?? {};
  return useMemo(() => {
    if (
      !histories ||
      totalSize === undefined ||
      fileCount === undefined ||
      directoryCount === undefined
    )
      return null;
    return buildVaultStatHistory(
      histories,
      { totalSize, fileCount, directoryCount },
      midnight,
    );
  }, [histories, totalSize, fileCount, directoryCount, midnight]);
}
