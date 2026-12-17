import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { estimateBackupFit } from "@desktop/lib/backup-fit";
import {
  getLocalBackupActivity,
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
  const localProfile = { deviceName: "Laptop", userName: "alex" };

  it("distinguishes known inactive vaults from ones that may be affected by automatic holds", () => {
    const active = { ...checked, data: getVaultHealth([source], localProfile) };
    expect(getLocalBackupActivity(active)).toBe("active");
    expect(getLocalBackupActivity(checked)).toBe("inactive");
    expect(
      getLocalBackupActivity({
        ...checked,
        data: getVaultHealth([{ ...source, policyPaused: true }], localProfile),
      }),
    ).toBe("inactive");
    for (const query of [
      { ...checked, isError: true },
      { ...checked, data: null },
      { isPending: true, isError: false },
      { ...checked, data: getVaultHealth([source], null) },
      { ...active, data: { ...active.data, isUnavailable: true } },
    ]) {
      expect(getLocalBackupActivity(query)).toBe("unknown");
    }
  });

  function summarize(sources: CoreSourceItem[]) {
    return summarizeBackupHealth([
      { ...checked, data: getVaultHealth(sources, localProfile) },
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

  it("counts active sources across vaults without counting paused items", () => {
    const active = { ...source, status: "UPLOADING" } as const;
    const other = getVaultHealth([
      { ...source, status: "PENDING" },
      { ...active, policyPaused: true },
      source,
    ]);
    expect(
      summarizeBackupHealth([
        { ...checked, data: getVaultHealth([active]) },
        { ...checked, data: other },
      ]),
    ).toMatchObject({ state: "running", sourcesRunning: 2 });
  });

  it("excludes incomplete snapshots from the totals", () => {
    const health = getVaultHealth([
      source,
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

  it("keeps a paused vault available for browsing and size comparison", () => {
    const health = getVaultHealth([{ ...source, status: "PAUSED" }]);
    expect(health).toMatchObject({
      isUnavailable: false,
      isRunning: false,
      totalSize: 400,
    });
    expect(health.recent).toHaveLength(1);
    expect(estimateBackupFit(health, null)).toMatchObject({
      state: "ready",
      size: 400,
    });
  });

  it("counts completed backups from paused policies, including other computers", () => {
    const health = getVaultHealth(
      [
        { ...source, policyPaused: true, status: "PAUSED" },
        {
          ...source,
          source: { ...source.source, host: "Other" },
          status: "REMOTE",
          policyPaused: true,
        },
      ],
      localProfile,
    );
    expect(health).toMatchObject({
      sourceCount: 2,
      localPause: "policy",
      localSources: [{ id: "alex@Laptop:/documents", policyPaused: true }],
      totalSize: 800,
      recent: [{ policyPaused: true }, { policyPaused: true }],
    });
    expect(estimateBackupFit(health, null)).toMatchObject({
      state: "ready",
      size: 800,
    });
    expect(
      summarizeBackupHealth([checked, { ...checked, data: health }]).state,
    ).toBe("policyPaused");
    expect(
      summarizeBackupHealth([
        { ...checked, data: getVaultHealth([source], localProfile) },
        { ...checked, data: health },
      ]).state,
    ).toBe("excellent");
  });

  it("reports the most recent active backup even if all four recent items are paused", () => {
    const paused = [2, 3, 4, 5].map((day) => ({
      ...source,
      source: { ...source.source, path: `/paused-${day}` },
      status: "PAUSED" as const,
      policyPaused: true,
      lastSnapshot: { ...snapshot, endTime: `2026-03-0${day}T08:30:00Z` },
    }));
    const health = getVaultHealth([...paused, source], localProfile);
    expect(health.recent).toHaveLength(4);
    expect(health.recent.every((item) => item.policyPaused)).toBe(true);
    expect(health.latest).toBe(Date.parse("2026-03-05T08:30:00Z"));
    expect(summarizeBackupHealth([{ ...checked, data: health }])).toMatchObject(
      {
        latest: Date.parse(snapshot.endTime),
        state: "excellent",
      },
    );
  });

  it("requires a confirmed pause on every local source before labeling this computer paused", () => {
    const paused = { ...source, policyPaused: true, status: "PAUSED" as const };
    const remote = {
      ...source,
      source: { ...source.source, host: "Other" },
      status: "REMOTE" as const,
    };
    const pausedVault = {
      ...checked,
      data: getVaultHealth([paused], localProfile),
    };
    expect(summarize([paused, remote]).state).toBe("policyPaused");
    expect(
      summarize([{ ...remote, status: "PAUSED", policyPaused: true }]).state,
    ).toBe("excellent");
    const manual = { ...source, status: "PAUSED" as const };
    const manualVault = {
      ...checked,
      data: getVaultHealth([manual], localProfile),
    };
    expect(summarize([manual]).state).toBe("paused");
    expect(summarize([paused, manual]).state).toBe("paused");
    expect(summarize([manual, source]).state).toBe("excellent");
    expect(summarize([{ ...manual, lastSnapshot: undefined }]).state).toBe(
      "paused",
    );
    expect(summarizeBackupHealth([pausedVault, manualVault]).state).toBe(
      "paused",
    );
    expect(summarizeBackupHealth([manualVault, pausedVault]).state).toBe(
      "paused",
    );
    expect(
      summarizeBackupHealth([
        manualVault,
        { ...checked, data: getVaultHealth([source], localProfile) },
      ]).state,
    ).toBe("excellent");
    expect(
      summarizeBackupHealth([
        pausedVault,
        { ...checked, data: getVaultHealth([paused], null) },
      ]).state,
    ).toBe("excellent");
    expect(
      summarizeBackupHealth([pausedVault, { ...checked, isPending: true }])
        .state,
    ).not.toBe("policyPaused");
    expect(
      summarizeBackupHealth([pausedVault, { ...checked, isError: true }]).state,
    ).toBe("unavailable");
  });

  it("avoids stale alerts for paused policies while still flagging active sources", () => {
    const paused: CoreSourceItem = {
      ...source,
      status: "PAUSED",
      policyPaused: true,
      lastSnapshot: { ...snapshot, incomplete: "checkpoint" },
      lastBackupOutcome: {
        id: "old",
        status: "FAILED",
        startTime: "2026-03-02T10:00:00Z",
        endTime: "2026-03-02T10:05:00Z",
      },
    };
    const health = getVaultHealth([source, paused], localProfile);
    expect(health).toMatchObject({
      sourcesWithIssues: 0,
      hasPending: false,
      hasIncomplete: false,
      localPause: null,
      totalSize: 400,
    });
    expect(estimateBackupFit(health, null)).toEqual({ state: "partial" });
    expect(summarize([{ ...paused, lastSnapshot: undefined }]).state).toBe(
      "policyPaused",
    );
    expect(
      summarize([paused, { ...source, lastSnapshot: undefined }]).state,
    ).toBe("pending");
    expect(summarize([paused, { ...source, status: "UPLOADING" }]).state).toBe(
      "running",
    );
    expect(
      summarize([
        paused,
        { ...source, lastBackupOutcome: paused.lastBackupOutcome },
      ]),
    ).toMatchObject({
      state: "backupErrors",
      sourcesWithIssues: 1,
    });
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
    expect(estimateBackupFit(health, null)).toMatchObject({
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
    expect(health.recent[0]?.path).toBe("/day-6");
    expect(health.recent.map((item) => item.name)).toEqual([
      "day-6",
      "day-5",
      "day-4",
      "day-3",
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
    expect(estimateBackupFit(health, null)).toEqual({ state: "unavailable" });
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
    expect(estimateBackupFit(getVaultHealth([partial]), null)).toEqual({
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
