import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { estimateBackupFit } from "@desktop/lib/backup-fit";
import {
  getVaultHealth,
  summarizeBackupHealth,
} from "@desktop/lib/backup-health";
import { buildVaultStats } from "@desktop/lib/vault-stats";

const checked = { data: getVaultHealth([]), isPending: false, isError: false };

describe("backup health", () => {
  it("waits for every vault's initial status", () => {
    expect(
      summarizeBackupHealth([checked, { isPending: true, isError: false }])
        .isLoading,
    ).toBe(true);
  });

  it("keeps failed requests and disconnected vaults from appearing healthy", () => {
    for (const unavailable of [
      { isPending: false, isError: true },
      { ...checked, isError: true },
      { ...checked, data: null },
    ]) {
      expect(summarizeBackupHealth([checked, unavailable])).toMatchObject({
        sourcesWithIssues: 0,
        isLoading: false,
        isUnavailable: true,
      });
    }
  });

  it("preserves known issues while other vaults are unavailable", () => {
    expect(
      summarizeBackupHealth([
        { ...checked, data: { ...checked.data, sourcesWithIssues: 2 } },
        { ...checked, data: null },
      ]),
    ).toMatchObject({
      sourcesWithIssues: 2,
      isLoading: false,
      isUnavailable: true,
    });
  });

  it("recovers when status checks succeed", () => {
    expect(summarizeBackupHealth([checked])).toMatchObject({
      sourcesWithIssues: 0,
      isLoading: false,
      isUnavailable: false,
    });
    expect(summarizeBackupHealth([]).isUnavailable).toBe(false);
  });
});

describe("home summary", () => {
  const snapshot = {
    endTime: "2026-03-01T10:00:00Z",
    stats: { cachedFiles: 12, totalSize: 400 },
  } as NonNullable<CoreSourceItem["lastSnapshot"]>;
  const source = {
    type: "directory",
    status: "IDLE",
    source: { host: "Laptop", userName: "alex", path: "/documents" },
    lastSnapshot: snapshot,
  } as CoreSourceItem;

  function summarize(sources: CoreSourceItem[]) {
    return summarizeBackupHealth([
      { ...checked, data: getVaultHealth(sources) },
    ]);
  }

  it("only reports success once there are complete backups", () => {
    expect(summarize([]).state).toBe("empty");
    expect(
      summarize([source, { ...source, lastSnapshot: undefined }]).state,
    ).toBe("pending");
    expect(summarize([{ ...source, status: "UPLOADING" }]).state).toBe(
      "running",
    );
    expect(summarize([source])).toMatchObject({
      state: "excellent",
      latest: Date.parse("2026-03-01T10:00:00Z"),
    });
  });

  it("excludes policy drafts and incomplete snapshots from the totals", () => {
    const health = getVaultHealth([
      source,
      {
        ...source,
        source: { ...source.source, userName: "BLINKDISK-DRAFT-alex" },
      },
      {
        ...source,
        lastSnapshot: { ...snapshot, incomplete: "checkpoint" },
      },
    ]);
    expect(health).toMatchObject({
      fileCount: 12,
      totalSize: 400,
      hasIncomplete: true,
      hasPending: true,
    });
  });

  it("normalizes the core response before linking file and symlink roots", () => {
    const raw = {
      ...source,
      type: undefined,
      source: { host: "Laptop", userName: "alex", path: "/notes" },
      lastSnapshot: {
        ...snapshot,
        stats: { ...snapshot.stats, cachedFiles: 0 },
      },
    };
    const health = getVaultHealth([
      {
        ...raw,
        lastSnapshot: {
          ...raw.lastSnapshot,
          rootEntry: { type: "f" } as typeof snapshot.rootEntry,
        },
      },
      {
        ...raw,
        source: { ...raw.source, path: "/link" },
        initialSourceType: "symlink",
      },
    ]);
    expect(health.fileCount).toBe(2);
    expect(health.recent).toMatchObject([
      { id: "alex@Laptop:/notes", type: "file" },
      { id: "alex@Laptop:/link", type: "symlink" },
    ]);
  });

  it("does not imply an older backup was lost when the latest attempt was interrupted", () => {
    expect(
      summarize([
        {
          ...source,
          lastSnapshot: { ...snapshot, incomplete: "canceled" },
        },
      ]).state,
    ).toBe("incomplete");
  });

  it("never marks stale data healthy if a source failed to refresh", () => {
    expect(summarize([{ ...source, status: "FAILED" }]).state).toBe(
      "unavailable",
    );
  });

  it("agrees on the saved size across Home, recent backups, Overview and CloudBlink", () => {
    const item = {
      ...source,
      lastSnapshot: {
        ...snapshot,
        stats: {
          ...snapshot.stats,
          cachedFiles: 6,
          nonCachedFiles: 2,
          dirCount: 9,
        },
        rootEntry: {
          type: "d",
          summ: { files: 6, symlinks: 1, dirs: 2, size: 125 },
        } as typeof snapshot.rootEntry,
      },
    };
    const totals = { totalSize: 125, fileCount: 7, directoryCount: 2 };
    const health = getVaultHealth([item]);
    expect(health).toMatchObject(totals);
    expect(health.recent[0]?.size).toBe(totals.totalSize);
    expect(buildVaultStats([item])).toEqual(totals);
    expect(estimateBackupFit(health)).toMatchObject({
      state: "ready",
      size: 125,
    });
  });

  it("keeps the newest four valid times, falling back from an unset end time", () => {
    const health = getVaultHealth(
      [3, 5, 1, 4, 2, 6].map((day) => ({
        ...source,
        source: { ...source.source, path: `/day-${day}` },
        lastSnapshot: {
          ...snapshot,
          startTime: `2026-03-0${day}T08:30:00Z`,
          endTime: "0001-01-01T00:00:00Z",
        },
      })),
    );
    expect(health.latest).toBe(Date.parse("2026-03-06T08:30:00Z"));
    expect(health.recent.map((item) => item.name)).toEqual([
      "/day-6",
      "/day-5",
      "/day-4",
      "/day-3",
    ]);
  });

  it("does not imply a source with unknown dates is healthy alongside a valid backup", () => {
    const unknown = {
      ...source,
      lastSnapshot: { ...snapshot, endTime: "invalid", startTime: "invalid" },
    };
    const health = getVaultHealth([source, unknown]);
    expect(health.recent).toHaveLength(1);
    expect(summarize([source, unknown]).state).toBe("unavailable");
    expect(estimateBackupFit(health)).toEqual({ state: "unavailable" });
  });

  it("does not mark a partial snapshot healthy based on a later removed success", () => {
    const partial: CoreSourceItem = {
      ...source,
      lastSnapshot: {
        ...snapshot,
        stats: { ...snapshot.stats, errorCount: 2 },
      },
      lastBackupOutcome: {
        id: "deleted",
        status: "SUCCESS",
        startTime: "2026-03-02T10:00:00Z",
        endTime: "2026-03-02T10:05:00Z",
      },
    };
    expect(summarize([partial]).state).toBe("backupErrors");
    expect(estimateBackupFit(getVaultHealth([partial]))).toEqual({
      state: "partial",
    });
  });

  it("keeps actionable errors visible when another vault is offline", () => {
    expect(
      summarizeBackupHealth([
        { ...checked, data: { ...checked.data, sourcesWithIssues: 1 } },
        { ...checked, data: null },
      ]).state,
    ).toBe("backupErrors");
  });
});
