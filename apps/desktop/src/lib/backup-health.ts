import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { getBackupIssue } from "@desktop/lib/backup-issue";
import { isDraftPolicyUserName } from "@desktop/lib/policy-target";
import { normalizeSource, type RawSource } from "@desktop/lib/source";
import {
  buildVaultStats,
  hasCompleteSnapshot,
  snapshotSize,
  snapshotTime,
} from "@desktop/lib/vault-stats";

type RecentBackup = Pick<CoreSourceItem, "id" | "emoji" | "type"> & {
  name: string;
  time: number;
  size: number;
};

const availableStatuses = new Set(["IDLE", "REMOTE", "PENDING", "UPLOADING"]);

export function getVaultHealth(sources: RawSource[]) {
  const complete: CoreSourceItem[] = [];
  const recent: RecentBackup[] = [];
  let isUnavailable = false;
  let hasIncomplete = false;
  let hasPending = false;
  let isRunning = false;
  let sourcesWithIssues = 0;

  for (const raw of sources) {
    if (isDraftPolicyUserName(raw.source.userName)) continue;
    const source = normalizeSource(raw);
    if (getBackupIssue(source)) sourcesWithIssues++;
    isUnavailable ||= !availableStatuses.has(source.status);
    isRunning ||= source.status === "PENDING" || source.status === "UPLOADING";
    if (!hasCompleteSnapshot(source)) {
      hasPending = true;
      hasIncomplete ||= !!source.lastSnapshot?.incomplete;
      continue;
    }

    complete.push(source);
    const time = snapshotTime(source.lastSnapshot);
    if (!time) {
      isUnavailable = true;
      continue;
    }
    if (recent[3] && recent[3].time >= time) continue;
    recent.push({
      id: source.id,
      name: source.name || source.source.path,
      emoji: source.emoji,
      type: source.type,
      time,
      size: snapshotSize(source.lastSnapshot),
    });
    recent.sort((a, b) => b.time - a.time);
    if (recent.length > 4) recent.pop();
  }

  return {
    ...buildVaultStats(complete),
    isUnavailable,
    hasIncomplete,
    sourcesWithIssues,
    hasPending,
    isRunning,
    latest: recent[0]?.time ?? 0,
    recent,
  };
}

export type VaultHealth = ReturnType<typeof getVaultHealth>;

type HealthQuery = {
  data?: VaultHealth | null;
  isPending: boolean;
  isError: boolean;
};

export function summarizeBackupHealth(queries: HealthQuery[]) {
  const sourcesWithIssues = queries.reduce(
    (count, query) => count + (query.data?.sourcesWithIssues ?? 0),
    0,
  );
  const isLoading = queries.some((query) => query.isPending);
  const isUnavailable = queries.some(
    (query) =>
      query.isError || query.data === null || query.data?.isUnavailable,
  );
  const latest = queries.reduce(
    (time, query) => Math.max(time, query.data?.latest ?? 0),
    0,
  );

  const state = sourcesWithIssues
    ? "backupErrors"
    : isUnavailable
      ? "unavailable"
      : queries.some(({ data }) => data?.isRunning)
        ? "running"
        : queries.some(({ data }) => data?.hasPending)
          ? queries.some(({ data }) => data?.hasIncomplete)
            ? "incomplete"
            : "pending"
          : !latest
            ? "empty"
            : "excellent";

  return {
    sourcesWithIssues,
    isLoading,
    isUnavailable,
    latest,
    state,
  } as const;
}
