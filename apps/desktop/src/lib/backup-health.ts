import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import type { SelectedProfile } from "@desktop/hooks/use-profile";
import { getBackupIssue } from "@desktop/lib/backup-issue";
import type { BackupStartSource } from "@desktop/lib/backup-start-latch";
import {
  getPathName,
  normalizeSource,
  type RawSource,
} from "@desktop/lib/source";
import {
  buildVaultStats,
  hasCompleteSnapshot,
  snapshotSize,
  snapshotTime,
} from "@desktop/lib/vault-stats";

type RecentBackup = Pick<
  CoreSourceItem,
  "id" | "emoji" | "type" | "policyPaused"
> & {
  name: string;
  path: string;
  time: number;
  size: number;
};

const availableStatuses = new Set([
  "IDLE",
  "REMOTE",
  "PENDING",
  "UPLOADING",
  "PAUSED",
]);

function getLocalPause(sources: BackupStartSource[]) {
  if (!sources.length) return null;
  if (sources.every((source) => source.policyPaused)) return "policy";
  return sources.every(
    (source) => source.policyPaused || source.status === "PAUSED",
  )
    ? "manual"
    : null;
}

export function getVaultHealth(
  sources: RawSource[],
  localProfile?: SelectedProfile,
) {
  const complete: CoreSourceItem[] = [];
  const recent: RecentBackup[] = [];
  const localSources: BackupStartSource[] = [];
  let isUnavailable = false;
  let hasIncomplete = false;
  let hasPending = false;
  let sourcesRunning = 0;
  let sourcesWithIssues = 0;
  let sourceCount = 0;
  let hasUnknownPausedSize = false;
  let latestActive = 0;

  for (const raw of sources) {
    const source = normalizeSource(raw);
    sourceCount++;
    if (
      localProfile &&
      source.source.host === localProfile.deviceName &&
      source.source.userName === localProfile.userName &&
      source.status !== "REMOTE"
    ) {
      localSources.push({
        id: source.id,
        status: source.status,
        policyPaused: source.policyPaused,
        lastSnapshot: source.lastSnapshot && { id: source.lastSnapshot.id },
        lastSnapshotTask: source.lastSnapshotTask && {
          id: source.lastSnapshotTask.id,
        },
        lastBackupOutcome: source.lastBackupOutcome && {
          id: source.lastBackupOutcome.id,
        },
      });
    }
    const saved = hasCompleteSnapshot(source);
    if (source.policyPaused) {
      hasUnknownPausedSize ||= !saved || !!getBackupIssue(source);
    } else {
      if (getBackupIssue(source)) sourcesWithIssues++;
      isUnavailable ||= !availableStatuses.has(source.status);
      if (source.status === "PENDING" || source.status === "UPLOADING")
        sourcesRunning++;
      hasPending ||= !saved;
      hasIncomplete ||= !saved && !!source.lastSnapshot?.incomplete;
    }

    if (!saved) continue;

    complete.push(source);
    const time = snapshotTime(source.lastSnapshot);
    if (!time) {
      if (source.policyPaused) hasUnknownPausedSize = true;
      else isUnavailable = true;
      continue;
    }
    if (!source.policyPaused) latestActive = Math.max(latestActive, time);
    if (recent[3] && recent[3].time >= time) continue;
    recent.push({
      id: source.id,
      name: source.name || getPathName(source.source.path),
      path: source.source.path,
      emoji: source.emoji,
      type: source.type,
      policyPaused: source.policyPaused,
      time,
      size: snapshotSize(source.lastSnapshot),
    });
    recent.sort((a, b) => b.time - a.time);
    if (recent.length > 4) recent.pop();
  }

  return {
    ...buildVaultStats(complete),
    localSources,
    localProfile,
    isUnavailable,
    hasIncomplete,
    sourcesWithIssues,
    sourceCount,
    localPause: getLocalPause(localSources),
    hasUnknownPausedSize,
    hasPending,
    isRunning: sourcesRunning > 0,
    sourcesRunning,
    latestActive,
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

export function getLocalBackupActivity(query: HealthQuery) {
  const { data } = query;
  if (
    query.isPending ||
    query.isError ||
    !data ||
    data.isUnavailable ||
    (data.sourceCount && !data.localProfile)
  )
    return "unknown";
  return data.localSources.some((source) => !source.policyPaused)
    ? "active"
    : "inactive";
}

function getHomePause(queries: HealthQuery[]) {
  let state: "policyPaused" | "paused" | null = null;
  for (const { data, isPending, isError } of queries) {
    if (isPending || isError || !data) return null;
    if (!data.sourceCount) continue;
    if (!data.localProfile) return null;
    if (!data.localSources.length) continue;
    if (!data.localPause) return null;
    if (data.localPause === "manual") state = "paused";
    else state ??= "policyPaused";
  }
  return state;
}

export function summarizeBackupHealth(queries: HealthQuery[]) {
  const sourcesRunning = queries.reduce(
    (count, query) => count + (query.data?.sourcesRunning ?? 0),
    0,
  );
  const sourcesWithIssues = queries.reduce(
    (count, query) => count + (query.data?.sourcesWithIssues ?? 0),
    0,
  );
  const isLoading = queries.some((query) => query.isPending);
  const isUnavailable = queries.some(
    (query) =>
      query.isError || query.data === null || query.data?.isUnavailable,
  );
  const latest =
    queries.reduce(
      (time, query) => Math.max(time, query.data?.latestActive ?? 0),
      0,
    ) ||
    queries.reduce((time, query) => Math.max(time, query.data?.latest ?? 0), 0);

  function getState() {
    if (sourcesWithIssues) return "backupErrors";
    if (isUnavailable) return "unavailable";
    if (sourcesRunning) return "running";
    if (queries.some(({ data }) => data?.hasIncomplete)) return "incomplete";
    const pause = getHomePause(queries);
    if (pause) return pause;
    if (queries.some(({ data }) => data?.hasPending)) return "pending";
    return latest ? "excellent" : "empty";
  }

  return {
    sourcesWithIssues,
    sourcesRunning,
    isLoading,
    isUnavailable,
    latest,
    state: getState(),
  } as const;
}
