const mocks = vi.hoisted(() => {
  const syncInstances: MockSyncManager[] = [];

  class MockSyncManager {
    options: Record<string, unknown>;
    sync = vi.fn(async (name: string) => name);
    pushChanges = vi.fn(async (_name: string) => undefined);
    addCollection = vi.fn();

    constructor(options: Record<string, unknown>) {
      this.options = options;
      syncInstances.push(this);
    }
  }

  return {
    syncInstances,
    MockSyncManager,
    existsSync: vi.fn((_path: unknown): boolean => false),
    mkdirSync: vi.fn((_path: unknown, _options?: unknown) => undefined),
    readFileSync: vi.fn((_path: unknown, _encoding?: unknown): unknown => ""),
    writeFileSync: vi.fn((_path: unknown, _data: unknown) => undefined),
    createFilesystemAdapter: vi.fn((path: string) => ({ path })),
    globalAccountDirectory: vi.fn(() => "/accounts"),
    logError: vi.fn(
      (_message: unknown, _error: unknown, _details: unknown) => undefined,
    ),
    trpc: {
      vault: {
        pull: { query: vi.fn() },
        push: { mutate: vi.fn() },
      },
      config: {
        pull: { query: vi.fn() },
        push: { mutate: vi.fn() },
      },
    },
  };
});

vi.mock("node:fs", () => ({
  existsSync: (path: unknown) => mocks.existsSync(path),
  mkdirSync: (path: unknown, options?: unknown) =>
    mocks.mkdirSync(path, options),
  readFileSync: (path: unknown, encoding?: unknown) =>
    mocks.readFileSync(path, encoding),
  writeFileSync: (path: unknown, data: unknown) =>
    mocks.writeFileSync(path, data),
}));

vi.mock("@electron/path", () => ({
  globalAccountDirectory: () => mocks.globalAccountDirectory(),
}));

vi.mock("@electron/log", () => ({
  log: {
    error: (message: unknown, error: unknown, details: unknown) =>
      mocks.logError(message, error, details),
  },
}));

vi.mock("@electron/trpc", () => ({
  trpc: mocks.trpc,
}));

vi.mock("@signaldb/fs", () => ({
  default: (path: string) => mocks.createFilesystemAdapter(path),
}));

vi.mock("@signaldb/sync", () => ({
  SyncManager: mocks.MockSyncManager,
}));

import { getLastSync, syncAccount, syncManager } from "@electron/db/sync";

function getSyncOptions() {
  const instance = mocks.syncInstances[0];
  if (!instance) throw new Error("SyncManager was not created");
  return instance.options as {
    persistenceAdapter: (name: string) => unknown;
    pull: (options: {
      name: string;
      accountId: string;
      type: "VAULT" | "CONFIG";
    }) => Promise<{ items: { id: string }[] }>;
    push: (
      options: { name: string; accountId: string; type: "VAULT" | "CONFIG" },
      payload: { changes: { added: unknown[]; modified: unknown[] } },
    ) => Promise<void>;
  };
}

describe("electron sync manager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    mocks.existsSync.mockReturnValue(true);
  });

  it("pulls vault and config records with the account context", async () => {
    const options = getSyncOptions();
    mocks.trpc.vault.pull.query.mockResolvedValueOnce({
      items: [{ id: "vlt_1" }],
    });
    mocks.trpc.config.pull.query.mockResolvedValueOnce({
      items: [{ id: "cfg_1" }],
    });

    await expect(
      options.pull({
        name: "acct_1/vault",
        accountId: "acct_1",
        type: "VAULT",
      }),
    ).resolves.toEqual({ items: [{ id: "vlt_1" }] });
    await expect(
      options.pull({
        name: "acct_1/config",
        accountId: "acct_1",
        type: "CONFIG",
      }),
    ).resolves.toEqual({ items: [{ id: "cfg_1" }] });

    expect(mocks.trpc.vault.pull.query).toHaveBeenCalledWith(undefined, {
      context: { accountId: "acct_1" },
    });
    expect(mocks.trpc.config.pull.query).toHaveBeenCalledWith(undefined, {
      context: { accountId: "acct_1" },
    });
  });

  it("rejects pulls that do not return an item array", async () => {
    const options = getSyncOptions();
    mocks.trpc.vault.pull.query.mockResolvedValueOnce({ items: null });

    await expect(
      options.pull({
        name: "acct_1/vault",
        accountId: "acct_1",
        type: "VAULT",
      }),
    ).rejects.toThrow("Failed to pull items");
  });

  it("encodes pending binary IDs with NULs without rewriting other vault IDs or the sync queue", async () => {
    const raw = "old\0\xff";
    const encoded = `kopia:v1:${btoa(raw)}`;
    const pending = { id: "imported", coreId: raw };
    const existing = [
      { id: "existing", coreId: "\xfflegacy" },
      { id: "encoded", coreId: encoded },
      { id: "vlt_1", coreId: "vlt_1" },
    ];
    await getSyncOptions().push(
      { name: "acct_1/vault", accountId: "acct_1", type: "VAULT" },
      {
        changes: {
          added: [pending, ...existing],
          modified: [{ ...pending, id: "renamed" }],
        },
      },
    );
    expect(mocks.trpc.vault.push.mutate).toHaveBeenCalledWith(
      {
        added: [{ id: "imported", coreId: encoded }, ...existing],
        modified: [{ id: "renamed", coreId: encoded }],
      },
      { context: { accountId: "acct_1" } },
    );
    expect(pending.coreId).toBe(raw);
  });

  it("waits for pending vault changes before pushing configs", async () => {
    const options = getSyncOptions();
    let finishVaultPush: () => void = () => {};
    vi.mocked(syncManager.pushChanges).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishVaultPush = resolve;
      }),
    );
    mocks.trpc.config.push.mutate.mockResolvedValueOnce(undefined);

    const push = options.push(
      { name: "acct_1/config", accountId: "acct_1", type: "CONFIG" },
      { changes: { added: [{ id: "cfg_1" }], modified: [] } },
    );

    await vi.waitFor(() =>
      expect(syncManager.pushChanges).toHaveBeenCalledWith("acct_1/vault"),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.trpc.config.push.mutate).not.toHaveBeenCalled();

    finishVaultPush();
    await push;

    expect(mocks.trpc.config.push.mutate).toHaveBeenCalledWith(
      { added: [{ id: "cfg_1" }], modified: [] },
      { context: { accountId: "acct_1" } },
    );
  });

  it("still pushes configs when the vault push fails", async () => {
    const options = getSyncOptions();
    vi.mocked(syncManager.pushChanges).mockRejectedValueOnce(
      new Error("vault push failed"),
    );
    mocks.trpc.config.push.mutate.mockResolvedValueOnce(undefined);

    await expect(
      options.push(
        { name: "acct_1/config", accountId: "acct_1", type: "CONFIG" },
        { changes: { added: [{ id: "cfg_1" }], modified: [] } },
      ),
    ).resolves.toBeUndefined();

    expect(syncManager.pushChanges).toHaveBeenCalledWith("acct_1/vault");
    expect(mocks.trpc.config.push.mutate).toHaveBeenCalledOnce();
  });

  it("fails the config push when the server rejects it", async () => {
    const options = getSyncOptions();
    const failure = { data: { code: "INTERNAL_SERVER_ERROR" } };
    mocks.trpc.config.push.mutate.mockRejectedValueOnce(failure);

    await expect(
      options.push(
        { name: "acct_1/config", accountId: "acct_1", type: "CONFIG" },
        { changes: { added: [{ id: "cfg_1" }], modified: [] } },
      ),
    ).rejects.toBe(failure);
  });

  it("syncs vault and config collections for an account", async () => {
    await expect(syncAccount("acct_1")).resolves.toEqual([
      "acct_1/vault",
      "acct_1/config",
    ]);

    expect(syncManager.sync).toHaveBeenCalledWith("acct_1/vault");
    expect(syncManager.sync).toHaveBeenCalledWith("acct_1/config");
  });

  it("preserves the keychain recovery action across account sync IPC", async () => {
    vi.mocked(syncManager.sync).mockRejectedValueOnce(
      new Error("ACCOUNT_SESSION_UNAVAILABLE"),
    );
    await expect(syncAccount("acct_1")).rejects.toThrow(
      "ACCOUNT_SESSION_UNAVAILABLE",
    );
    expect(mocks.logError).not.toHaveBeenCalled();
  });

  it("logs the real cause but returns only a safe code across IPC", async () => {
    const networkCause = new Error("fetch failed");
    const cause = Object.assign(
      new Error("TRPCClientError", { cause: networkCause }),
      {
        data: { code: "INTERNAL_SERVER_ERROR" },
      },
    );
    syncManager.sync = vi
      .fn()
      .mockRejectedValueOnce(cause)
      .mockResolvedValueOnce([]);

    await expect(syncAccount("acct_1")).rejects.toThrow("ACCOUNT_SYNC_FAILED");
    expect(mocks.logError).toHaveBeenCalledWith("Account sync failed", cause, {
      code: "INTERNAL_SERVER_ERROR",
      cause: networkCause,
    });
  });

  it("returns the latest matching sync operation time", () => {
    mocks.existsSync.mockReturnValueOnce(true);
    mocks.readFileSync.mockReturnValueOnce(
      JSON.stringify([
        { collectionName: "acct_1/vault", start: "2026-01-01T00:00:00.000Z" },
        { collectionName: "acct_1/config", start: "2026-01-03T00:00:00.000Z" },
        { collectionName: "acct_1/vault", start: "2026-01-02T00:00:00.000Z" },
      ]),
    );

    expect(getLastSync("acct_1/vault")).toBe("2026-01-02T00:00:00.000Z");
  });

  it("creates a persistence file when the sync operation log is missing", () => {
    mocks.existsSync.mockReturnValueOnce(false).mockReturnValueOnce(false);
    const options = getSyncOptions();

    expect(options.persistenceAdapter("sync-sync-acct_1/vault")).toEqual({
      path: "/accounts/sync-acct_1/vault.json",
    });
    expect(mocks.mkdirSync).toHaveBeenCalledWith("/accounts", {
      recursive: true,
    });
    expect(mocks.writeFileSync).toHaveBeenCalledWith(
      "/accounts/sync-acct_1/vault.json",
      "[]",
    );
  });
});
