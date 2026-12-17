import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import {
  buildVaultStatHistory,
  buildVaultStats,
} from "@desktop/lib/vault-stats";

const emptySnapshotStats = {
  totalSize: 0,
  excludedTotalSize: 0,
  fileCount: 0,
  cachedFiles: 0,
  nonCachedFiles: 0,
  dirCount: 0,
  excludedFileCount: 0,
  excludedDirCount: 0,
  ignoredErrorCount: 0,
  errorCount: 0,
};

function source(overrides: Partial<CoreSourceItem>): CoreSourceItem {
  return {
    id: "source",
    type: "directory",
    source: {
      host: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    },
    status: "IDLE",
    schedule: { runMissed: false },
    currentTask: "",
    currentTaskStatus: "SUCCESS",
    ...overrides,
  } as CoreSourceItem;
}

function lastSnapshot(
  overrides: Partial<CoreSourceItem["lastSnapshot"]> = {},
): CoreSourceItem["lastSnapshot"] {
  return {
    id: "snapshot",
    description: "",
    startTime: new Date().toISOString(),
    endTime: new Date().toISOString(),
    folder: {
      host: "device",
      userName: "paul",
      path: "/Users/paul/Documents",
    },
    stats: emptySnapshotStats,
    rootEntry: {
      name: "Documents",
      type: "d",
      mode: "",
      mtime: new Date().toISOString(),
      uid: 0,
      gid: 0,
      obj: "root",
    },
    ...overrides,
  };
}

describe("buildVaultStats", () => {
  it("respects zero saved entries even after the engine attempted uploads", () => {
    const item = source({
      lastSnapshot: lastSnapshot({
        stats: {
          ...emptySnapshotStats,
          nonCachedFiles: 2,
          cachedFiles: 1,
          totalSize: 128,
          dirCount: 4,
        },
        rootEntry: {
          name: "work",
          mode: "",
          mtime: "",
          uid: 0,
          gid: 0,
          obj: "root",
          summ: {
            files: 0,
            symlinks: 0,
            dirs: 0,
            size: 0,
            numFailed: 2,
            maxTime: "",
          },
        },
      }),
    });
    expect(buildVaultStats([item])).toEqual({
      totalSize: 0,
      fileCount: 0,
      directoryCount: 0,
    });
  });

  it("counts file and symlink roots as protected files", () => {
    const stats = buildVaultStats([
      source({
        type: "file",
        lastSnapshot: lastSnapshot({
          stats: {
            ...emptySnapshotStats,
            totalSize: 10,
          },
        }),
      }),
      source({
        type: "symlink",
        lastSnapshot: lastSnapshot({
          stats: {
            ...emptySnapshotStats,
            totalSize: 20,
          },
        }),
      }),
      source({
        type: "directory",
        lastSnapshot: lastSnapshot({
          stats: {
            ...emptySnapshotStats,
            totalSize: 30,
            cachedFiles: 2,
            nonCachedFiles: 3,
            dirCount: 4,
          },
          rootEntry: {
            name: "Documents",
            type: "d",
            mode: "",
            mtime: new Date().toISOString(),
            uid: 0,
            gid: 0,
            obj: "root",
            summ: {
              size: 30,
              files: 5,
              symlinks: 1,
              dirs: 4,
              maxTime: new Date().toISOString(),
              numFailed: 0,
            },
          },
        }),
      }),
    ]);

    expect(stats).toEqual({
      totalSize: 60,
      fileCount: 8,
      directoryCount: 4,
    });
  });
});

describe("buildVaultStatHistory", () => {
  function backup(daysAgo: number, rootID: string, files = 10) {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return {
      id: rootID,
      startTime: date.toISOString(),
      endTime: date.toISOString(),
      rootID,
      rootEntryType: "d",
      summary: { size: 50, files, symlinks: 1, dirs: 1 },
    } as CoreBackupItem;
  }
  const totals = { fileCount: 22, directoryCount: 2, totalSize: 100 };

  it("only shows today's totals when the first backups finished today", () => {
    const now = new Date(2026, 2, 30, 12);
    const today = {
      ...backup(0, "today"),
      endTime: new Date(2026, 2, 30, 0).toISOString(),
    };
    const checkpoint: CoreBackupItem = {
      ...backup(1, "attempt"),
      endTime: new Date(2026, 2, 29, 23).toISOString(),
      incomplete: "checkpoint",
    };
    expect(
      buildVaultStatHistory(
        [[today, checkpoint], [today]],
        totals,
        now.getTime(),
      ),
    ).toEqual({ totalSize: [100], fileCount: [22], directoryCount: [2] });
  });

  it("keeps measured empty days and carries them forward until the next backup", () => {
    const empty = backup(2, "empty");
    empty.summary = {
      ...empty.summary,
      files: 0,
      symlinks: 0,
      dirs: 0,
      size: 0,
    };
    const history = buildVaultStatHistory(
      [[backup(0, "today")], [empty]],
      totals,
    );
    expect(history.fileCount).toEqual([0, 0, 22]);
    expect(history.totalSize).toEqual([0, 0, 100]);
    expect(history.directoryCount).toEqual([0, 0, 2]);
  });

  it("uses local calendar days, carries older snapshots, and counts midnight in the new day", () => {
    const now = new Date(2026, 2, 30, 12);
    const at = (date: Date, files: number) => ({
      ...backup(1, "same", files),
      endTime: date.toISOString(),
    });
    const history = buildVaultStatHistory(
      [
        [
          at(new Date(2026, 2, 29, 0), 5),
          at(new Date(2026, 2, 28, 23, 59, 59), 4),
          at(new Date(2026, 2, 28, 9), 3),
          at(new Date(2026, 2, 30, 0), 6),
          at(new Date(2025, 11, 12), 1),
        ],
      ],
      totals,
      now.getTime(),
    );
    expect(history.fileCount).toHaveLength(30);
    expect(history.fileCount[0]).toBe(2);
    expect(history.fileCount.slice(-4)).toEqual([2, 5, 6, 22]);
  });

  it("counts symlinks and keeps distinct sources even with identical content", () => {
    const history = buildVaultStatHistory(
      [[backup(1, "same")], [backup(1, "same")]],
      totals,
    );
    expect(history.fileCount).toEqual([22, 22]);
  });

  it("replaces a changed folder once and ignores incomplete attempts", () => {
    const history = buildVaultStatHistory(
      [
        [
          backup(1, "after"),
          { ...backup(1, "cancelled", 100), incomplete: "canceled" },
          backup(2, "before", 5),
        ],
      ],
      { fileCount: 11, totalSize: 50, directoryCount: 1 },
    );
    expect(history.fileCount.slice(-3)).toEqual([6, 11, 11]);
    expect(history.totalSize?.slice(-3)).toEqual([50, 50, 50]);
  });

  it("shows the live total today while history refreshes", () => {
    const history = buildVaultStatHistory([[backup(1, "previous")]], totals);
    expect(history.fileCount.slice(-2)).toEqual([11, 22]);
    expect(history.totalSize?.at(-1)).toBe(totals.totalSize);
    expect(history.directoryCount.at(-1)).toBe(totals.directoryCount);
  });

  it("omits a size trend if historical bytes are unknown", () => {
    const file = backup(1, "file");
    file.rootEntryType = "f";
    file.summary.size = 0;
    file.summaryMissing = true;
    expect(buildVaultStatHistory([[file]], totals).totalSize).toBeUndefined();
  });

  it("omits checkpoints and failed sources from current totals", () => {
    expect(
      buildVaultStats([
        source({
          lastSnapshot: lastSnapshot({
            incomplete: "checkpoint",
            stats: { ...emptySnapshotStats, totalSize: 12 },
          }),
        }),
        source({
          status: "FAILED",
          lastSnapshot: lastSnapshot({
            stats: { ...emptySnapshotStats, totalSize: 48 },
          }),
        }),
      ]).totalSize,
    ).toBe(0);
  });
});
