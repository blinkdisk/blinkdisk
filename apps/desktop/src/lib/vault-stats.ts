import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";

type Snapshot = NonNullable<CoreSourceItem["lastSnapshot"]>;

export function snapshotTime(
  snapshot: Pick<Snapshot, "startTime" | "endTime">,
) {
  const end = Date.parse(snapshot.endTime);
  if (end > 0) return end;
  const start = Date.parse(snapshot.startTime);
  return start > 0 ? start : undefined;
}

export function snapshotSize(snapshot: Snapshot) {
  return snapshot.rootEntry?.summ?.size ?? snapshot.stats.totalSize ?? 0;
}

export function hasCompleteSnapshot(
  source: CoreSourceItem,
): source is CoreSourceItem & { lastSnapshot: Snapshot } {
  return (
    source.status !== "FAILED" &&
    !!source.lastSnapshot &&
    !source.lastSnapshot.incomplete
  );
}

export function buildVaultStats(items: CoreSourceItem[]) {
  const totals = { totalSize: 0, fileCount: 0, directoryCount: 0 };
  for (const source of items) {
    if (!hasCompleteSnapshot(source)) continue;
    const snapshot = source.lastSnapshot;
    const { stats } = snapshot;
    const summary = snapshot.rootEntry?.summ;
    totals.totalSize += snapshotSize(snapshot);
    totals.directoryCount += summary?.dirs ?? stats.dirCount ?? 0;
    // Upload counters can include failed attempts and cached symlinks.
    // The saved summary counts only entries present in the snapshot.
    totals.fileCount += summary
      ? (summary.files ?? 0) + (summary.symlinks ?? 0)
      : (stats.cachedFiles ?? 0) + (stats.nonCachedFiles ?? 0) ||
        stats.fileCount ||
        (source.type === "directory" ? 0 : 1);
  }
  return totals;
}

export const VAULT_HISTORY_DAYS = 30;

export function buildVaultStatHistory(
  backupsBySource: CoreBackupItem[][],
  current: ReturnType<typeof buildVaultStats>,
  now = Date.now(),
) {
  const pastDays = VAULT_HISTORY_DAYS - 1;
  const totals = Array.from({ length: pastDays }, (_, index) => {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    return {
      cutoff: date.setDate(date.getDate() - (pastDays - 1 - index)),
      totalSize: 0,
      fileCount: 0,
      directoryCount: 0,
    };
  });
  let hasSizes = true;
  let firstDay = totals.length;

  // A root ID identifies content, not the source. Keep just the last
  // completed snapshot per source at each local midnight.
  for (const backups of backupsBySource) {
    const snapshots: { backup: CoreBackupItem; time: number }[] = [];
    for (const backup of backups) {
      if (backup.incomplete) continue;
      const time = snapshotTime(backup);
      if (!time) continue;
      const index = totals.findIndex((day) => time < day.cutoff);
      if (index < 0 || (snapshots[index]?.time ?? 0) >= time) continue;
      firstDay = Math.min(firstDay, index);
      snapshots[index] = { backup, time };
    }

    let latest: CoreBackupItem | undefined;
    for (const [index, day] of totals.entries()) {
      latest = snapshots[index]?.backup ?? latest;
      if (!latest) continue;
      const { size, files, symlinks, dirs } = latest.summary;
      // The core can omit sizes for a single-file or symlink snapshot.
      if (latest.summaryMissing) hasSizes = false;
      day.totalSize += size || 0;
      day.fileCount += (files || 0) + (symlinks || 0);
      day.directoryCount += dirs || 0;
    }
  }

  // Days before the first retained snapshot have no measured baseline.
  const history = [...totals.slice(firstDay), current];
  return {
    totalSize: hasSizes ? history.map((day) => day.totalSize) : undefined,
    fileCount: history.map((day) => day.fileCount),
    directoryCount: history.map((day) => day.directoryCount),
  };
}
