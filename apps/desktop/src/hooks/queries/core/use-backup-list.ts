import {
  type KopiaEntryType,
  kopiaEntryTypeFromSourceType,
} from "@blinkdisk/schemas/source";
import { CustomError } from "@blinkdisk/utils/error";
import type { CoreDirectorySummary } from "@desktop/hooks/queries/core/use-directory";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useSource } from "@desktop/hooks/use-source";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { vaultApi } from "@desktop/lib/vault";
import { useQuery } from "@tanstack/react-query";

export type CoreBackupIncompleteReason =
  | "checkpoint"
  | "canceled"
  | "limit reached";

export type CoreBackupItem = {
  id: string;
  description: string;
  startTime: string;
  endTime: string;
  incomplete?: CoreBackupIncompleteReason;
  summary: CoreDirectorySummary;
  summaryMissing?: boolean;
  rootID: string;
  rootEntryType: KopiaEntryType;
  retention: string[];
  pins: string[];
};

type Snapshot = Omit<
  CoreBackupItem,
  "rootEntryType" | "summary" | "summaryMissing"
> & {
  rootEntryType?: KopiaEntryType | null;
  summary?: CoreDirectorySummary | null;
};

export async function fetchBackupList(
  vaultId: string,
  source: CoreSourceItem,
): Promise<CoreBackupItem[]> {
  const { host, userName, path } = source.source;
  const { data } = await vaultApi(vaultId).get<{ snapshots: Snapshot[] }>(
    "/api/v1/snapshots",
    { params: { host, userName, path, all: "1" } },
  );

  return data.snapshots
    .map((snapshot) => {
      const rootEntryType =
        snapshot.rootEntryType || kopiaEntryTypeFromSourceType(source.type);
      return {
        ...snapshot,
        rootEntryType,
        summaryMissing: !snapshot.summary,
        summary: snapshot.summary ?? {
          size: 0,
          files: rootEntryType === "f" ? 1 : 0,
          symlinks: rootEntryType === "s" ? 1 : 0,
          dirs: 0,
          maxTime: snapshot.endTime,
          numFailed: 0,
        },
      };
    })
    .reverse();
}

export function useBackupList() {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const { running } = useVaultStatus();
  const { data: source } = useSource();

  return useQuery({
    networkMode: "always",
    refetchOnReconnect: true,
    queryKey: queryKeys.backup.list(vaultId, source?.id),
    queryFn: async () => {
      if (!vaultId || !source) throw new CustomError("MISSING_REQUIRED_VALUE");
      return fetchBackupList(vaultId, source);
    },
    refetchInterval: 1000,
    enabled: !!vaultId && !!source && running,
  });
}
