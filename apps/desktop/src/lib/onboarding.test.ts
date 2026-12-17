import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import {
  buildSuggestedFolders,
  folderPathKey,
  getBackupView,
  getPendingPaths,
  getPreviousView,
  getRetryFolders,
  isOnboardingActive,
  resolveFolders,
  shouldShowOnboarding,
  summarizeBackup,
  summarizeSelection,
} from "@desktop/lib/onboarding";
import { getPathName } from "@desktop/lib/source";

const freshInstall = {
  record: undefined,
  hasOnlineAccount: false,
  hasLocalVaults: false,
  hasSkippedAuth: false,
};

function source(
  path: string,
  overrides: Partial<CoreSourceItem> = {},
): CoreSourceItem {
  return {
    id: `user@host:${path}`,
    type: "directory",
    source: { host: "host", userName: "user", path },
    status: "IDLE",
    schedule: { runMissed: false },
    currentTask: "",
    currentTaskStatus: "SUCCESS",
    ...overrides,
  };
}

function snapshot(totalSize: number, fileCount: number, errorCount = 0) {
  return {
    lastSnapshot: {
      id: "snapshot",
      folder: { host: "host", userName: "user", path: "/" },
      description: "",
      startTime: "2026-01-01T00:00:00Z",
      endTime: "2026-01-01T00:01:00Z",
      stats: {
        totalSize,
        fileCount,
        errorCount,
        excludedTotalSize: 0,
        cachedFiles: 0,
        nonCachedFiles: fileCount,
        dirCount: 1,
        excludedFileCount: 0,
        excludedDirCount: 0,
        ignoredErrorCount: 0,
      },
    },
  } satisfies Partial<CoreSourceItem>;
}

function uploading(progress: number, bytes: number, files: number) {
  return {
    status: "UPLOADING",
    upload: {
      progress,
      hashedBytes: bytes,
      cachedBytes: 0,
      hashedFiles: files,
      cachedFiles: 0,
      directory: "",
    },
  } satisfies Partial<CoreSourceItem>;
}

describe("shouldShowOnboarding", () => {
  it("starts on a fresh install", () => {
    expect(shouldShowOnboarding(freshInstall)).toBe(true);
  });

  it("never starts for installs that predate onboarding", () => {
    for (const existing of [
      { hasOnlineAccount: true },
      { hasLocalVaults: true },
      { hasSkippedAuth: true },
    ]) {
      expect(shouldShowOnboarding({ ...freshInstall, ...existing })).toBe(
        false,
      );
    }
  });

  it("resumes an unfinished run even after an account or vault exists", () => {
    expect(
      shouldShowOnboarding({
        record: { startedAt: "2026-01-01" },
        hasOnlineAccount: true,
        hasLocalVaults: true,
        hasSkippedAuth: false,
      }),
    ).toBe(true);
  });

  it("stays finished once completed", () => {
    expect(
      shouldShowOnboarding({
        ...freshInstall,
        record: { startedAt: "2026-01-01", completedAt: "2026-01-02" },
      }),
    ).toBe(false);
  });
});

describe("isOnboardingActive", () => {
  it("is only active between start and completion", () => {
    expect(isOnboardingActive(undefined)).toBe(false);
    expect(isOnboardingActive({})).toBe(false);
    expect(isOnboardingActive({ startedAt: "2026-01-01" })).toBe(true);
    expect(
      isOnboardingActive({
        startedAt: "2026-01-01",
        completedAt: "2026-01-02",
      }),
    ).toBe(false);
  });
});

describe("getPreviousView", () => {
  it("returns to the provider form when the password follows own storage", () => {
    expect(getPreviousView("password", "CUSTOM")).toBe("config");
    expect(getPreviousView("password", "CLOUDBLINK")).toBe("storage");
  });

  it("has nothing before the welcome screen", () => {
    expect(getPreviousView("welcome", "CLOUDBLINK")).toBeNull();
  });
});

describe("folders", () => {
  it("recognizes alternate Windows drive spellings and respects case on Unix", () => {
    expect(folderPathKey("C:\\Users\\Sam\\Photos\\")).toBe(
      folderPathKey("c:/users/sam/photos"),
    );
    expect(folderPathKey("/home/Sam")).not.toBe(folderPathKey("/home/sam"));
  });

  it("reconciles an interrupted selection only with its own active vault", () => {
    const record = {
      startedAt: "2026-01-01",
      vaultId: "mine",
      failedPaths: ["/registered", "/pending", "/pending/"],
    };
    expect(getPendingPaths(record, "mine", ["/registered"])).toEqual([
      "/pending",
    ]);
    expect(getPendingPaths(record, "other", [])).toEqual([]);
    expect(getPendingPaths(record, undefined, [])).toEqual([]);
    expect(
      getPendingPaths({ ...record, completedAt: "2026-01-02" }, "mine", []),
    ).toEqual([]);
  });

  it("retries only unfinished or explicitly saved paths after reopening", () => {
    const backup = summarizeBackup([
      source("/done", snapshot(10, 1)),
      source("/not-started"),
      source("/running", uploading(0.5, 1, 1)),
      source("/queued", { status: "PENDING" }),
    ]);
    const folders = getRetryFolders({
      items: backup.items,
      selected: [{ name: "Photos", path: "/default", selected: true }],
      failedPaths: ["/chosen"],
      startFailed: false,
      restored: true,
    });
    expect(folders.map(({ path }) => path)).toEqual([
      "/chosen",
      "/not-started",
    ]);
  });
  it("names folders after their last path segment on any platform", () => {
    expect(getPathName("/home/sam/Documents")).toBe("Documents");
    expect(getPathName("C:\\Users\\Sam\\Pictures\\")).toBe("Pictures");
    expect(getPathName("/")).toBe("/");
  });

  it("preselects the folders people can't replace", () => {
    const folders = buildSuggestedFolders([
      { kind: "documents", path: "/home/sam/Documents" },
      { kind: "downloads", path: "/home/sam/Downloads" },
    ]);

    expect(folders.map((folder) => folder.selected)).toEqual([true, false]);
    expect(folders[0]?.name).toBe("Documents");
  });

  it("applies the user's choices on top of the presets", () => {
    const suggested = buildSuggestedFolders([
      { kind: "documents", path: "/home/sam/Documents" },
      { kind: "downloads", path: "/home/sam/Downloads" },
    ]);

    const folders = resolveFolders(
      suggested,
      ["/mnt/work", "/home/sam/Downloads"],
      { "/home/sam/Documents": false, "/home/sam/Downloads": true },
    );

    expect(folders.map((folder) => [folder.name, folder.selected])).toEqual([
      ["Documents", false],
      ["Downloads", true],
      ["work", true],
    ]);
  });

  it("only totals selected folders and flags sizes still being measured", () => {
    const folders = [
      { path: "/a", name: "a", selected: true },
      { path: "/b", name: "b", selected: true },
      { path: "/c", name: "c", selected: false },
    ];

    expect(summarizeSelection(folders, { "/a": 100, "/c": 900 })).toEqual({
      count: 2,
      bytes: 100,
      isCalculating: true,
      hasUnavailable: false,
    });
    expect(
      summarizeSelection(folders, { "/a": 100, "/b": 50 }).isCalculating,
    ).toBe(false);
    expect(summarizeSelection(null, {}).count).toBe(0);
  });

  it("distinguishes an inaccessible folder from an empty or pending folder", () => {
    const folders = [
      { path: "/empty", name: "empty", selected: true },
      { path: "/unknown", name: "unknown", selected: true },
      { path: "/unselected", name: "unselected", selected: false },
    ];
    expect(
      summarizeSelection(folders, { "/empty": 0, "/unknown": null }),
    ).toEqual({
      count: 2,
      bytes: 0,
      isCalculating: false,
      hasUnavailable: true,
    });
    expect(
      summarizeSelection(folders, {
        "/empty": 0,
        "/unknown": 120,
        "/unselected": null,
      }),
    ).toEqual({
      count: 2,
      bytes: 120,
      isCalculating: false,
      hasUnavailable: false,
    });
  });
});

describe("summarizeBackup", () => {
  it("is starting until the first folder begins uploading", () => {
    expect(summarizeBackup(undefined).phase).toBe("STARTING");
    expect(summarizeBackup([source("/a"), source("/b")])).toMatchObject({
      phase: "STARTING",
      progress: 0,
    });
  });

  it("counts finished and in-flight folders towards progress", () => {
    const summary = summarizeBackup([
      source("/a", snapshot(100, 4)),
      source("/b", uploading(0.5, 40, 2)),
    ]);

    expect(summary.phase).toBe("RUNNING");
    expect(summary.progress).toBe(0.75);
    expect(summary.protectedBytes).toBe(140);
    expect(summary.protectedFiles).toBe(6);
  });

  it("weights progress by folder size when every size is known", () => {
    const summary = summarizeBackup(
      [source("/small", snapshot(10, 1)), source("/big", uploading(0, 0, 0))],
      { "/small": 10, "/big": 990 },
    );

    expect(summary.progress).toBe(0.01);
  });

  it("keeps weighting by size when a folder is empty", () => {
    const summary = summarizeBackup(
      [source("/empty", snapshot(0, 0)), source("/big", uploading(0.5, 5, 1))],
      { "/empty": 0, "/big": 100 },
    );

    expect(summary.progress).toBe(0.5);
  });

  it("weights folders equally when none of them has any content", () => {
    const summary = summarizeBackup(
      [source("/a", snapshot(0, 0)), source("/b", { status: "PENDING" })],
      { "/a": 0, "/b": 0 },
    );

    expect(summary.progress).toBe(0.5);
  });

  it("is done once every folder has a complete backup", () => {
    const summary = summarizeBackup([
      source("/a", snapshot(100, 4)),
      source("/b", snapshot(50, 1)),
    ]);

    expect(summary).toMatchObject({
      phase: "DONE",
      progress: 1,
      protectedBytes: 150,
      protectedFiles: 5,
    });
  });

  it("reports an issue instead of success when a folder had errors", () => {
    expect(
      summarizeBackup([
        source("/a", snapshot(100, 4)),
        source("/b", snapshot(50, 1, 2)),
      ]).phase,
    ).toBe("ISSUE");

    expect(
      summarizeBackup([
        source("/a", {
          lastBackupOutcome: {
            id: "outcome",
            status: "FAILED",
            startTime: "2026-01-01T00:00:00Z",
            endTime: "2026-01-01T00:00:01Z",
          },
        }),
      ]).phase,
    ).toBe("ISSUE");
  });

  it("keeps waiting on queued folders after others finish", () => {
    expect(
      summarizeBackup([
        source("/a", snapshot(100, 4)),
        source("/b", { status: "PENDING" }),
      ]).phase,
    ).toBe("RUNNING");
  });

  it("shows a known failure when the remaining folders are idle", () => {
    const summary = summarizeBackup([
      source("/failed", { status: "FAILED" }),
      source("/waiting"),
    ]);
    expect(summary.phase).toBe("ISSUE");
  });

  it("does not mistake an older snapshot for a new backup after the latest task was skipped", () => {
    const summary = summarizeBackup([
      source("/a", {
        ...snapshot(100, 1),
        lastSnapshotTask: {
          id: "task",
          status: "SUCCESS",
          kind: "snapshot",
          progressInfo: "",
          counters: null,
          description: "",
          startTime: "2026-01-02T00:00:00Z",
          endTime: "2026-01-02T00:01:00Z",
        },
      }),
    ]);
    expect(summary).toMatchObject({
      phase: "ISSUE",
      protectedFiles: 0,
      items: [{ state: "SKIPPED" }],
    });
  });

  it("does not round an active upload up to completion", () => {
    const summary = summarizeBackup(
      [
        source("/done", snapshot(990, 1)),
        source("/busy", uploading(1.05, 12, 1)),
      ],
      { "/done": 990, "/busy": 10 },
    );
    expect(summary.phase).toBe("RUNNING");
    expect(summary.progress).toBe(0.99);
    expect(summary.items[1]?.progress).toBe(0.99);
  });

  it("falls back to equal weights if an estimate failed", () => {
    const summary = summarizeBackup(
      [
        source("/done", snapshot(10, 1)),
        source("/busy", uploading(0.5, 120, 1)),
      ],
      { "/done": 10, "/busy": null },
    );
    expect(summary.progress).toBe(0.75);
  });

  it.each([
    ["FAILED", "FAILED"],
    ["CANCELED", "INTERRUPTED"],
    ["SUCCESS", "SKIPPED"],
  ] as const)("handles a settled %s task without a snapshot or outcome", (status, state) => {
    const item = source("/a", {
      lastSnapshotTask: {
        id: "task",
        status,
        kind: "snapshot",
        progressInfo: "",
        counters: null,
        description: "",
        startTime: "2026-01-02T00:00:00Z",
        endTime: "2026-01-02T00:01:00Z",
      },
    });
    const summary = summarizeBackup([item]);
    expect(summary.phase).toBe("ISSUE");
    expect(summary.items[0]).toMatchObject({ state, needsAttention: true });
    expect(summary.progress).toBe(0);
  });

  it.each([
    "checkpoint",
    "canceled",
    "limit reached",
  ] as const)("doesn't count an interrupted snapshot marked %s", (incomplete) => {
    const item = snapshot(200, 1);
    const summary = summarizeBackup([
      source("/a", { lastSnapshot: { ...item.lastSnapshot, incomplete } }),
    ]);
    expect(summary).toMatchObject({
      phase: "ISSUE",
      protectedFiles: 0,
      protectedBytes: 0,
      items: [{ state: "INTERRUPTED" }],
    });
  });

  it("reports ignored read errors separately from intentional exclusions", () => {
    const ignored = snapshot(500, 7);
    ignored.lastSnapshot.stats.ignoredErrorCount = 1;
    expect(summarizeBackup([source("/a", ignored)])).toMatchObject({
      phase: "ISSUE",
      items: [{ state: "SKIPPED" }],
    });
    const excluded = snapshot(500, 7);
    excluded.lastSnapshot.stats.excludedDirCount = 4;
    expect(summarizeBackup([source("/a", excluded)])).toMatchObject({
      phase: "DONE",
      hasExclusions: true,
      protectedFiles: 7,
    });
  });

  it("does not count the previous backup when a folder fails, is queued or has lost access", () => {
    const summary = summarizeBackup([
      source("/unreadable", {
        ...snapshot(100, 4),
        lastBackupOutcome: {
          id: "latest",
          status: "FAILED",
          startTime: "2026-01-02T00:00:00Z",
          endTime: "2026-01-02T00:01:00Z",
          errorMessage: "unable to create local filesystem: permission denied",
        },
      }),
      source("/old", { ...snapshot(90, 2), status: "PENDING" }),
      source("/failed", { ...snapshot(40, 1), status: "FAILED" }),
      source("/partial", snapshot(80, 1, 1)),
    ]);
    expect(summary.items.map(({ state }) => state)).toEqual([
      "PERMISSION",
      "WAITING",
      "FAILED",
      "PARTIAL",
    ]);
    expect(summary).toMatchObject({
      phase: "RUNNING",
      protectedBytes: 0,
      protectedFiles: 0,
    });
  });
});

describe("getBackupView", () => {
  const started = {
    vaultStatus: "RUNNING",
    firstBackupStatus: "STARTED",
  } as const;
  const reopened = {
    vaultStatus: "RUNNING",
    firstBackupStatus: "IDLE",
  } as const;

  it("shows setup progress until the first folder reports in", () => {
    expect(
      getBackupView({
        vaultStatus: "STARTING",
        firstBackupStatus: "PENDING",
        sources: undefined,
      }),
    ).toBe("STARTING");
    expect(getBackupView({ ...started, sources: [source("/a")] })).toBe(
      "STARTING",
    );
  });

  it("follows the backup once it is underway", () => {
    expect(
      getBackupView({
        ...started,
        sources: [source("/a", uploading(0.2, 1, 1))],
      }),
    ).toBe("RUNNING");
    expect(
      getBackupView({ ...reopened, sources: [source("/a", snapshot(10, 1))] }),
    ).toBe("DONE");
  });

  it("offers to resume when reopened with nothing running", () => {
    expect(getBackupView({ ...reopened, sources: [source("/a")] })).toBe(
      "PAUSED",
    );
  });

  it("distinguishes a queued job from a partly completed run after reopening", () => {
    expect(
      getBackupView({
        ...reopened,
        sources: [source("/a", { status: "PENDING" })],
      }),
    ).toBe("STARTING");
    expect(
      getBackupView({
        ...reopened,
        sources: [source("/done", snapshot(10, 1)), source("/pending")],
      }),
    ).toBe("PAUSED");
  });

  it("does not display cached success if the latest source query failed", () => {
    expect(
      getBackupView({
        ...started,
        statusUnavailable: true,
        sources: [source("/a", snapshot(10, 1))],
      }),
    ).toBe("ERROR");
  });

  it("lets a pending start wait out a vault that still needs setup", () => {
    expect(
      getBackupView({
        vaultStatus: "SETUP",
        firstBackupStatus: "PENDING",
        sources: undefined,
      }),
    ).toBe("STARTING");
    expect(
      getBackupView({
        vaultStatus: "SETUP",
        firstBackupStatus: "IDLE",
        sources: undefined,
      }),
    ).toBe("ERROR");
  });

  it("never reports success while a chosen folder is missing from the backup", () => {
    const hasFailedFolders = true;

    expect(
      getBackupView({
        ...started,
        sources: [source("/a", snapshot(10, 1))],
        hasFailedFolders,
      }),
    ).toBe("ISSUE");
    expect(
      getBackupView({
        ...started,
        sources: [source("/a", uploading(0.2, 1, 1))],
        hasFailedFolders,
      }),
    ).toBe("RUNNING");
  });

  it("fails loudly instead of waiting forever", () => {
    expect(getBackupView({ ...reopened, sources: [] })).toBe("ERROR");
    expect(
      getBackupView({
        vaultStatus: "FAILED",
        firstBackupStatus: "PENDING",
        sources: undefined,
      }),
    ).toBe("ERROR");
    expect(
      getBackupView({
        vaultStatus: "RUNNING",
        firstBackupStatus: "ERROR",
        sources: [source("/a", snapshot(10, 1))],
      }),
    ).toBe("ERROR");
  });
});
