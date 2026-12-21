const mocks = vi.hoisted(() => ({
  collections: {} as Record<
    string,
    { vault: { find: ReturnType<typeof vi.fn> } }
  >,
  fetchVault: vi.fn(
    async (_vault: unknown, _options: unknown): Promise<unknown> => undefined,
  ),
  getAccountCache: vi.fn((): unknown[] => []),
  getHostName: vi.fn((id: string) => `host-${id}`),
  getUserName: vi.fn((id: string) => `user-${id}`),
  killValidationVault: vi.fn(() => undefined),
  cancelPendingVaultStarts: vi.fn(),
  clearPasswordCache: vi.fn(),
  logError: vi.fn((_message: unknown, _error?: unknown) => undefined),
  logWarn: vi.fn((_message: unknown) => undefined),
  mapConfigFields: vi.fn(
    (
      _provider: string,
      _config: unknown,
      version: number | undefined,
      token: string | null | undefined,
    ) => ({
      mapped: true,
      token,
      version,
    }),
  ),
  mapProviderType: vi.fn((provider: string) => `mapped-${provider}`),
  monitorVaultStatus: vi.fn((_vault: unknown) => vi.fn()),
  startVaultServer: vi.fn(async (id: string) => fakeServer(id)),
}));

vi.mock("@electron/cache", () => ({
  getAccountCache: () => mocks.getAccountCache(),
}));

vi.mock("@electron/db", () => ({
  collections: mocks.collections,
}));

vi.mock("@electron/password", () => ({
  clearPasswordCache: mocks.clearPasswordCache,
}));

vi.mock("@electron/log", () => ({
  log: {
    error: (message: unknown, error?: unknown) =>
      mocks.logError(message, error),
    warn: (message: unknown) => mocks.logWarn(message),
  },
}));

vi.mock("@electron/profile", () => ({
  getHostName: (id: string) => mocks.getHostName(id),
  getUserName: (id: string) => mocks.getUserName(id),
}));

vi.mock("@electron/vault/fetch", () => ({
  fetchVault: (vault: unknown, options: unknown) =>
    mocks.fetchVault(vault, options),
}));

vi.mock("@electron/vault/mapping", () => ({
  mapConfigFields: (
    provider: string,
    config: unknown,
    version: number | undefined,
    token: string | null | undefined,
  ) => mocks.mapConfigFields(provider, config, version, token),
  mapProviderType: (provider: string) => mocks.mapProviderType(provider),
}));

vi.mock("@electron/vault/server", () => ({
  cancelPendingVaultStarts: () => mocks.cancelPendingVaultStarts(),
  startVaultServer: vi.fn((id: string) => mocks.startVaultServer(id)),
  monitorVaultStatus: (vault: unknown) => mocks.monitorVaultStatus(vault),
}));

vi.mock("@electron/vault/validate", () => ({
  stopValidationVault: () => mocks.killValidationVault(),
}));

import { EventEmitter } from "node:events";
import { DEFAULT_VAULT_OPTIONS } from "@blinkdisk/constants/vault";
import { generateId } from "@blinkdisk/utils/id";
import { updateVaultPauses } from "@electron/vault/backup-pause";
import {
  connectVault,
  createVault,
  getVault,
  getVaultStatus,
  initVaults,
  retryVault,
  rollbackVaultImport,
  stopAllVaults,
  vaults,
} from "@electron/vault/manage";
import { startVaultServer } from "@electron/vault/server";

function fakeProcess(kill = vi.fn()) {
  const worker = Object.assign(new EventEmitter(), {
    kill,
    exitCode: null as number | null,
  });
  kill.mockImplementation(() => {
    worker.exitCode = 0;
    worker.emit("exit", 0);
    return true;
  });
  return worker;
}

function fakeServer(id: string) {
  return {
    address: `https://127.0.0.1/${id}`,
    password: `password-${id}`,
    controlPassword: `control-${id}`,
    process: fakeProcess(),
  };
}

const connection = {
  id: "vlt_1",
  name: "Backups",
  provider: "CLOUDBLINK",
  config: {},
  password: "secret",
} as const;

const creation = {
  vault: { ...connection, options: DEFAULT_VAULT_OPTIONS },
  userPolicy: {},
  globalPolicy: {},
};

function vaultCollection(
  ids: string[],
  provider = "INTERNAL_DRIVE",
  coreId?: string,
) {
  return {
    vault: {
      find: vi.fn(() => ({
        fetch: vi.fn(() =>
          ids.map((id) => ({
            id,
            coreId,
            provider,
            status: "ACTIVE",
          })),
        ),
      })),
    },
  };
}

describe("vault management", () => {
  beforeEach(() => {
    stopAllVaults();
    vi.clearAllMocks();
    for (const key of Object.keys(mocks.collections))
      delete mocks.collections[key];
    mocks.fetchVault.mockResolvedValue({ success: true });
    mocks.getAccountCache.mockReturnValue([]);
  });

  it("passes the correct pause at spawn for existing, newly created and reconnected vaults", async () => {
    const error = vi.fn();
    mocks.getAccountCache.mockReturnValue([{ id: "acct_1" }]);
    mocks.collections.local = vaultCollection(["local"], "EXTERNAL_DRIVE");
    mocks.collections.acct_1 = vaultCollection(["remote"], "NETWORK_DRIVE");
    mocks.fetchVault.mockImplementation(async (_, request) => {
      const { variant, data } = request as { variant?: string; data?: unknown };
      return variant === "main" ? data : { success: true };
    });
    await updateVaultPauses({ local: "off", network: "scheduled" }, error);
    try {
      await initVaults();
      await createVault(creation);
      await updateVaultPauses({ local: "all", network: "all" }, error);
      await connectVault({
        ...connection,
        id: "reconnected",
        provider: "INTERNAL_DRIVE",
      });
      expect(vi.mocked(startVaultServer).mock.calls).toEqual([
        ["local", "off", "EXTERNAL_DRIVE", "local"],
        ["remote", "scheduled", "NETWORK_DRIVE", "remote"],
        [creation.vault.id, "scheduled", "CLOUDBLINK", creation.vault.id],
        ["reconnected", "all", "INTERNAL_DRIVE", "reconnected"],
      ]);
    } finally {
      stopAllVaults();
      await updateVaultPauses({ local: "off", network: "off" }, error);
    }
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    [generateId("Vault"), true],
    ["vlt_AbC0123456789xyzDEFGH", true],
    ["strg_AbC0123456789xyzDEFGH", true],
    ["vlt_short", false],
    ["strg_AbC0123456789xyzDEFG!", false],
    ["kopia_AbC0123456789xyzDEFGH", false],
    ["\0".repeat(32), false],
  ] as const)("keeps the original BlinkDisk ID on re-import and restart (%s)", async (coreId, native) => {
    const expectedUniqueID = btoa(coreId);
    const original = native ? coreId : connection.id;
    mocks.fetchVault.mockResolvedValue({
      connected: true,
      uniqueID: expectedUniqueID,
    });
    await connectVault({ ...connection, expectedUniqueID });
    expect(vi.mocked(startVaultServer).mock.calls.at(-1)?.[3]).toBe(original);
    stopAllVaults();
    mocks.collections.local = vaultCollection(
      [connection.id],
      "CLOUDBLINK",
      coreId,
    );
    await initVaults();
    expect(vi.mocked(startVaultServer).mock.calls).toHaveLength(2);
    expect(vi.mocked(startVaultServer).mock.calls.at(-1)?.[3]).toBe(original);
  });

  it("creates a vault server and sends the repo create payload", async () => {
    const result = await createVault({
      vault: {
        id: "vlt_1",
        name: "Backups",
        provider: "CLOUDBLINK",
        config: {},
        options: {
          version: 2,
          encryption: "AES256-GCM-HMAC-SHA256",
          hash: "BLAKE3-256",
          splitter: "DYNAMIC-4M-BUZHASH",
          errorCorrectionAlgorithm: "REED-SOLOMON-CRC32",
          errorCorrectionOverhead: 10,
        },
        password: "secret",
        token: "service-token",
      },
      userPolicy: { schedule: "user" },
      globalPolicy: { retention: "global" },
    });

    expect(result).toEqual({ success: true });
    expect(mocks.startVaultServer).toHaveBeenCalledWith("vlt_1");
    expect(mocks.fetchVault).toHaveBeenCalledWith(
      expect.objectContaining({ id: "vlt_1" }),
      expect.objectContaining({
        method: "POST",
        path: "/api/v1/repo/create",
        data: expect.objectContaining({
          globalPolicy: { retention: "global" },
          userPolicy: { schedule: "user" },
          clientOptions: {
            description: "Backups",
            username: "user-vlt_1",
            hostname: "host-vlt_1",
          },
          storage: {
            type: "mapped-CLOUDBLINK",
            config: {
              mapped: true,
              token: "service-token",
              version: 2,
            },
          },
          password: "secret",
        }),
      }),
    );
    expect(vaults.vlt_1).toMatchObject({ id: "vlt_1", status: "STARTING" });
  });

  it("stops a newly started vault when repo creation fails", async () => {
    mocks.fetchVault.mockRejectedValueOnce({ code: "CREATE_FAILED" });

    const promise = createVault({
      vault: {
        id: "vlt_1",
        name: "Backups",
        provider: "CLOUDBLINK",
        config: {},
        options: {
          version: 2,
          encryption: "AES256-GCM-HMAC-SHA256",
          hash: "BLAKE3-256",
          splitter: "DYNAMIC-4M-BUZHASH",
          errorCorrectionAlgorithm: "REED-SOLOMON-CRC32",
          errorCorrectionOverhead: 10,
        },
        password: "secret",
      },
      userPolicy: {},
      globalPolicy: {},
    });

    await expect(promise).rejects.toMatchObject({
      code: "CREATE_FAILED",
      message: "CREATE_FAILED",
    });

    const startedServer = await mocks.startVaultServer.mock.results[0]?.value;
    expect(startedServer.process.kill).toHaveBeenCalled();
    expect(vaults.vlt_1).toBeUndefined();
  });

  it("registers an import only after the actual opened repository ID matches", async () => {
    const expectedUniqueID = "AAEC/w==";
    const result = {
      connected: true,
      uniqueID: expectedUniqueID,
      formatVersion: 3,
    };
    mocks.fetchVault.mockResolvedValueOnce(result);
    await expect(
      connectVault({ ...connection, expectedUniqueID }),
    ).resolves.toEqual(result);
    expect(mocks.fetchVault).toHaveBeenCalledWith(
      getVault(connection.id),
      expect.objectContaining({
        path: "/api/v1/repo/connect",
        data: expect.objectContaining({ expectedUniqueID }),
      }),
    );
    expect(mocks.monitorVaultStatus).toHaveBeenCalledOnce();
  });

  it.each([
    true,
    false,
  ])("cleans up an unpublished import even when disconnect fails (%s)", async (failDisconnect) => {
    const expectedUniqueID = "AAEC/w==";
    mocks.fetchVault.mockResolvedValueOnce({
      connected: true,
      uniqueID: expectedUniqueID,
    });
    await connectVault({ ...connection, expectedUniqueID });
    const vault = getVault(connection.id);
    if (failDisconnect)
      mocks.fetchVault.mockRejectedValueOnce(new Error("offline"));

    await rollbackVaultImport(connection.id);
    await rollbackVaultImport(connection.id);
    expect(mocks.fetchVault).toHaveBeenLastCalledWith(vault, {
      method: "POST",
      path: "/api/v1/repo/disconnect",
    });
    expect(getVaultStatus(connection.id)).toBeNull();
    expect(vault.stopMonitoring).toHaveBeenCalledOnce();
    expect(vault.server.process.kill).toHaveBeenCalledOnce();
    expect(mocks.clearPasswordCache).toHaveBeenCalledExactlyOnceWith(
      connection.id,
    );
  });

  it("clears an unpublished import's cached password if the worker has already exited", async () => {
    const expectedUniqueID = "AAEC/w==";
    mocks.fetchVault.mockResolvedValueOnce({
      connected: true,
      uniqueID: expectedUniqueID,
    });
    await connectVault({ ...connection, expectedUniqueID });
    getVault(connection.id).server.process.kill();
    expect(vaults[connection.id]).toBeUndefined();
    await rollbackVaultImport(connection.id);
    await rollbackVaultImport(connection.id);
    expect(mocks.fetchVault).toHaveBeenCalledOnce();
    expect(mocks.clearPasswordCache).toHaveBeenCalledExactlyOnceWith(
      connection.id,
    );
  });

  it("does not roll back a replacement that started after an import worker exited", async () => {
    const expectedUniqueID = "AAEC/w==";
    mocks.fetchVault.mockResolvedValueOnce({
      connected: true,
      uniqueID: expectedUniqueID,
    });
    await connectVault({ ...connection, expectedUniqueID });
    getVault(connection.id).server.process.kill();
    await connectVault(connection);
    await rollbackVaultImport(connection.id);
    expect(getVault(connection.id).server.process.kill).not.toHaveBeenCalled();
    expect(mocks.clearPasswordCache).not.toHaveBeenCalled();
  });

  it("keeps a replacement client and its password when the old disconnect finishes late", async () => {
    const expectedUniqueID = "AAEC/w==";
    mocks.fetchVault.mockResolvedValueOnce({
      connected: true,
      uniqueID: expectedUniqueID,
    });
    await connectVault({ ...connection, expectedUniqueID });
    let finish!: () => void;
    mocks.fetchVault.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const rollback = rollbackVaultImport(connection.id);
    stopAllVaults();
    await connectVault(connection);
    finish();
    await rollback;

    expect(getVault(connection.id).server.process.kill).not.toHaveBeenCalled();
    expect(mocks.clearPasswordCache).not.toHaveBeenCalled();
  });

  it("never rolls back a published import or a regular vault connection", async () => {
    const expectedUniqueID = "AAEC/w==";
    mocks.fetchVault.mockResolvedValueOnce({
      connected: true,
      uniqueID: expectedUniqueID,
    });
    await connectVault({ ...connection, expectedUniqueID });
    mocks.collections.local = vaultCollection([connection.id]);
    await connectVault({ ...connection, id: "another" });
    await rollbackVaultImport(connection.id);
    await rollbackVaultImport("another");
    expect(mocks.fetchVault).toHaveBeenCalledTimes(2);
    expect(mocks.clearPasswordCache).not.toHaveBeenCalled();
    expect(getVault(connection.id).server.process.kill).not.toHaveBeenCalled();
    expect(getVault("another").server.process.kill).not.toHaveBeenCalled();
  });

  it.each([
    [{ connected: true, uniqueID: "different" }, "REPOSITORY_ID_MISMATCH"],
    [{ connected: true }, "REPOSITORY_ID_MISMATCH"],
    [
      { connected: false, initTaskID: "still-running" },
      "VAULT_SERVER_UNAVAILABLE",
    ],
    [{ error: "bad password", code: "INVALID_PASSWORD" }, "INVALID_PASSWORD"],
  ] as const)("discards unconfirmed import response %o", async (response, code) => {
    mocks.fetchVault.mockResolvedValueOnce(response);
    await expect(
      connectVault({ ...connection, expectedUniqueID: "AAEC/w==" }),
    ).resolves.toMatchObject({ code });
    expect(mocks.monitorVaultStatus).not.toHaveBeenCalled();
    expect(vaults[connection.id]).toBeUndefined();
    const server = await mocks.startVaultServer.mock.results[0]?.value;
    expect(server.process.kill).toHaveBeenCalledOnce();
  });

  it("connects through an existing vault server without starting another one", async () => {
    const kill = vi.fn();
    vaults.vlt_1 = {
      id: "vlt_1",
      status: "RUNNING",
      server: {
        process: fakeProcess(kill),
      },
    } as never;

    await expect(
      connectVault({
        id: "vlt_1",
        name: "Backups",
        provider: "CLOUDBLINK",
        config: {},
        password: "secret",
        version: 2,
        token: "service-token",
      }),
    ).resolves.toEqual({ success: true });

    expect(mocks.startVaultServer).not.toHaveBeenCalled();
    expect(mocks.fetchVault).toHaveBeenCalledWith(
      vaults.vlt_1,
      expect.objectContaining({
        method: "POST",
        path: "/api/v1/repo/connect",
        data: expect.objectContaining({
          storage: {
            type: "mapped-CLOUDBLINK",
            config: {
              mapped: true,
              token: "service-token",
              version: 2,
            },
          },
          password: "secret",
        }),
      }),
    );
  });

  it("registers a connected vault once even when sync asks for the same vault", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    const connect = connectVault(connection);
    const sync = initVaults();
    await Promise.all([connect, sync]);
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
    expect(mocks.fetchVault).toHaveBeenCalledOnce();
    expect(getVault(connection.id)).toBe(mocks.fetchVault.mock.calls[0]?.[0]);
    expect(mocks.monitorVaultStatus).toHaveBeenCalledExactlyOnceWith(
      getVault(connection.id),
    );
  });

  it("does not prune a new connection using a snapshot from before a slow launch", async () => {
    const active = ["slow"];
    mocks.collections.local = vaultCollection(active);
    let finish!: (server: ReturnType<typeof fakeServer>) => void;
    mocks.startVaultServer.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const initial = initVaults();
    await Promise.resolve();
    await connectVault(connection);
    const connected = getVault(connection.id);
    active.push(connection.id);
    const sync = initVaults();
    finish(fakeServer("slow"));
    await Promise.all([initial, sync]);
    expect(connected.server.process.kill).not.toHaveBeenCalled();
    expect(getVault(connection.id)).toBe(connected);
    expect(mocks.startVaultServer).toHaveBeenCalledTimes(2);
  });

  it.each([
    "create",
    "connect",
  ])("disposes only the new server for a %s error response", async (action) => {
    const response = { error: "bad password", code: "INVALID_PASSWORD" };
    mocks.fetchVault.mockResolvedValueOnce(response);
    const request =
      action === "create" ? createVault(creation) : connectVault(connection);
    await expect(request).resolves.toEqual(response);
    const first = await mocks.startVaultServer.mock.results[0]?.value;
    expect(first.process.kill).toHaveBeenCalledOnce();
    expect(mocks.monitorVaultStatus).not.toHaveBeenCalled();
    expect(vaults[connection.id]).toBeUndefined();
    await connectVault(connection);
    expect(mocks.startVaultServer).toHaveBeenCalledTimes(2);
    expect(mocks.monitorVaultStatus).toHaveBeenCalledOnce();
  });

  it("waits for the failed worker to exit before a queued connect retries", async () => {
    const failed = fakeServer(connection.id);
    failed.process.kill.mockReturnValueOnce(true);
    mocks.startVaultServer.mockResolvedValueOnce(failed);
    mocks.fetchVault.mockRejectedValueOnce({ code: "STORAGE_UNREACHABLE" });
    const first = connectVault(connection);
    const retry = connectVault(connection);
    await expect(first).resolves.toMatchObject({ code: "STORAGE_UNREACHABLE" });
    expect(failed.process.kill).toHaveBeenCalledOnce();
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
    failed.process.emit("exit", 0);
    await expect(retry).resolves.toEqual({ success: true });
    expect(mocks.startVaultServer).toHaveBeenCalledTimes(2);
    expect(getVault(connection.id).server.process.kill).not.toHaveBeenCalled();
  });

  it("keeps an existing worker after an unsuccessful setup request", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    await initVaults();
    const vault = getVault(connection.id);
    vault.status = "SETUP";
    mocks.fetchVault.mockRejectedValueOnce(new Error("network error"));
    await expect(createVault(creation)).rejects.toThrow("network error");
    expect(getVault(connection.id)).toBe(vault);
    expect(vault.server.process.kill).not.toHaveBeenCalled();
    await connectVault(connection);
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
  });

  it("stops polling an exited worker and exposes a retryable failure", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    await initVaults();
    const vault = getVault(connection.id);
    vault.status = "RUNNING";
    vault.server.process.emit("exit", 1);
    expect(vault.stopMonitoring).toHaveBeenCalledOnce();
    expect(getVaultStatus(connection.id)?.status).toBe("FAILED");
    expect(() => getVault(connection.id)).toThrow("VAULT_SERVER_UNAVAILABLE");
    await retryVault(connection.id);
    expect(getVault(connection.id)).not.toBe(vault);
    expect(mocks.startVaultServer).toHaveBeenCalledTimes(2);
  });

  it("restarts an unresponsive worker only after an explicit retry and its exit", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    await initVaults();
    const vault = getVault(connection.id);
    vault.status = "FAILED";
    await initVaults();
    expect(vault.server.process.kill).not.toHaveBeenCalled();
    vi.mocked(vault.server.process.kill).mockReturnValueOnce(true);
    const retry = retryVault(connection.id);
    await Promise.resolve();
    expect(vault.server.process.kill).toHaveBeenCalledOnce();
    expect(vault.stopMonitoring).toHaveBeenCalledOnce();
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
    expect(getVaultStatus(connection.id)?.status).toBe("STARTING");
    vault.server.process.emit("exit", 0);
    await retry;
    expect(vault.server.process.listenerCount("close")).toBe(0);
    expect(vault.server.process.listenerCount("exit")).toBe(0);
    expect(getVaultStatus(connection.id)?.status).toBe("STARTING");
    expect(getVault(connection.id)).not.toBe(vault);
  });

  it("times out without replacing a live worker, then recovers after its late exit", async () => {
    vi.useFakeTimers();
    try {
      mocks.collections.local = vaultCollection([connection.id]);
      await initVaults();
      const vault = getVault(connection.id);
      vault.status = "FAILED";
      vi.mocked(vault.server.process.kill).mockReturnValueOnce(true);
      const retry = retryVault(connection.id);
      await vi.advanceTimersByTimeAsync(5000);
      await retry;
      expect(getVaultStatus(connection.id)?.status).toBe("FAILED");
      await expect(connectVault(connection)).resolves.toMatchObject({
        code: "VAULT_SERVER_UNAVAILABLE",
      });
      mocks.collections.local = vaultCollection([connection.id, "healthy"]);
      await initVaults();
      expect(getVaultStatus("healthy")?.status).toBe("STARTING");
      expect(getVaultStatus(connection.id)?.status).toBe("FAILED");
      expect(mocks.startVaultServer.mock.calls).toEqual([
        [connection.id],
        ["healthy"],
      ]);
      expect(vault.server.process.kill).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
      vault.server.process.emit("exit", 0);
      await initVaults();
      expect(getVault(connection.id)).not.toBe(vault);
      expect(mocks.startVaultServer).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never relaunches a waiting replacement during app shutdown", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    await initVaults();
    const vault = getVault(connection.id);
    vault.status = "FAILED";
    vi.mocked(vault.server.process.kill).mockReturnValueOnce(true);
    const retry = retryVault(connection.id);
    await Promise.resolve();
    stopAllVaults();
    vault.server.process.emit("exit", 0);
    await retry;
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
    expect(getVaultStatus(connection.id)).toBeNull();
    expect(vault.server.process.kill).toHaveBeenCalledOnce();
  });

  it("does not register an engine that already exited during setup", async () => {
    const server = fakeServer(connection.id);
    mocks.startVaultServer.mockResolvedValueOnce(server);
    mocks.fetchVault.mockImplementationOnce(async () => {
      server.process.exitCode = 1;
      return { success: true };
    });
    await expect(connectVault(connection)).resolves.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });
    expect(vaults[connection.id]).toBeUndefined();
    expect(mocks.monitorVaultStatus).not.toHaveBeenCalled();
  });

  it("discards in-flight and queued launches during shutdown", async () => {
    mocks.collections.local = vaultCollection(["first", "second"]);
    const first = initVaults();
    const queued = initVaults();
    await Promise.resolve();
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
    stopAllVaults();
    await Promise.all([first, queued]);
    const server = await mocks.startVaultServer.mock.results[0]?.value;
    expect(server.process.kill).toHaveBeenCalledOnce();
    expect(mocks.startVaultServer).toHaveBeenCalledOnce();
    expect(mocks.monitorVaultStatus).not.toHaveBeenCalled();
    expect(getVaultStatus("first")).toBeNull();
    expect(getVaultStatus("second")).toBeNull();
    expect(mocks.logError).not.toHaveBeenCalled();
  });

  it("stops a provisional engine while its configuration request is still in flight", async () => {
    let finish!: (value: unknown) => void;
    mocks.fetchVault.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const request = connectVault(connection);
    await Promise.resolve();
    expect(mocks.fetchVault).toHaveBeenCalledOnce();
    const server = await mocks.startVaultServer.mock.results[0]?.value;
    stopAllVaults();
    expect(server.process.kill).toHaveBeenCalledOnce();
    finish({ success: true });
    await expect(request).resolves.toMatchObject({
      code: "VAULT_SERVER_UNAVAILABLE",
    });
    expect(server.process.kill).toHaveBeenCalledOnce();
    expect(getVaultStatus(connection.id)).toBeNull();
  });

  it("allows unrelated sync to recover a vault when storage returns", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    mocks.startVaultServer.mockRejectedValueOnce(new Error("disk unavailable"));
    await initVaults();
    expect(getVaultStatus(connection.id)?.status).toBe("FAILED");
    await initVaults();
    expect(mocks.startVaultServer).toHaveBeenCalledTimes(2);
    expect(getVaultStatus(connection.id)?.status).toBe("STARTING");
  });

  it("does not revive a removed vault as failed when it exits", async () => {
    mocks.collections.local = vaultCollection([connection.id]);
    await initVaults();
    const vault = getVault(connection.id);
    mocks.collections.local = vaultCollection([]);
    await initVaults();
    vault.server.process.emit("exit", 0);
    expect(vault.stopMonitoring).toHaveBeenCalledOnce();
    expect(getVaultStatus(connection.id)).toBeNull();
  });

  it("continues shutdown when a child refuses to stop", async () => {
    mocks.collections.local = vaultCollection(["a", "b"]);
    await initVaults();
    const first = getVault("a");
    const second = getVault("b");
    const error = new Error("Cannot signal worker");
    vi.mocked(first.server.process.kill).mockImplementationOnce(() => {
      throw error;
    });
    stopAllVaults();
    expect(mocks.logError).toHaveBeenCalledWith(
      "Failed to stop vault a",
      error,
    );
    expect(first.stopMonitoring).toHaveBeenCalledOnce();
    expect(second.server.process.kill).toHaveBeenCalledOnce();
    expect(mocks.killValidationVault).toHaveBeenCalledOnce();
    first.server.process.emit("exit", 0);
  });

  it("starts active local/account vaults and shuts down stale vaults", async () => {
    const staleKill = vi.fn();
    vaults.stale = {
      id: "stale",
      status: "RUNNING",
      server: { process: fakeProcess(staleKill) },
    } as never;
    mocks.getAccountCache.mockReturnValue([{ id: "acct_1" }]);
    mocks.collections.local = vaultCollection(["local_active"]);
    mocks.collections.acct_1 = vaultCollection(["remote_active"]);
    mocks.collections.acct_missing = vaultCollection(["missing_active"]);

    await initVaults();

    expect(mocks.startVaultServer).toHaveBeenCalledWith("local_active");
    expect(mocks.startVaultServer).toHaveBeenCalledWith("remote_active");
    expect(mocks.startVaultServer).not.toHaveBeenCalledWith("missing_active");
    expect(staleKill).toHaveBeenCalled();
    expect(vaults.stale).toBeUndefined();
    expect(vaults.local_active).toMatchObject({ status: "STARTING" });
    expect(vaults.remote_active).toMatchObject({ status: "STARTING" });
  });

  it("reports status for running vaults and null for missing vaults", () => {
    vaults.vlt_1 = {
      id: "vlt_1",
      status: "RUNNING",
      initTask: { id: "task_1" },
      server: { process: fakeProcess() },
    } as never;

    expect(getVaultStatus("vlt_1")).toEqual({
      status: "RUNNING",
      initTask: { id: "task_1" },
    });
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    expect(getVaultStatus("missing")).toBeNull();
    consoleError.mockRestore();
  });

  it("exposes a failed vault startup, continues other vaults, and retries on request", async () => {
    const error = new Error("Backup engine failed to start");
    const staleKill = vi.fn();
    vaults.stale = {
      id: "stale",
      status: "RUNNING",
      server: { process: fakeProcess(staleKill) },
    } as never;
    mocks.collections.local = vaultCollection(["failed", "healthy"]);
    mocks.startVaultServer.mockRejectedValueOnce(error);

    await expect(initVaults()).resolves.toBeUndefined();

    expect(mocks.logError).toHaveBeenCalledWith(
      "Failed to start vault failed",
      error,
    );
    expect(vaults.failed).toBeUndefined();
    expect(getVaultStatus("failed")).toEqual({
      status: "FAILED",
      initTask: undefined,
    });
    expect(vaults.healthy).toMatchObject({ id: "healthy", status: "STARTING" });
    expect(staleKill).toHaveBeenCalledOnce();
    expect(vaults.stale).toBeUndefined();

    await expect(retryVault("failed")).resolves.toBeUndefined();

    expect(vaults.failed).toMatchObject({ id: "failed", status: "STARTING" });
    expect(getVaultStatus("failed")?.status).toBe("STARTING");
    expect(mocks.startVaultServer.mock.calls).toEqual([
      ["failed"],
      ["healthy"],
      ["failed"],
    ]);
    expect(mocks.logError).toHaveBeenCalledOnce();
  });

  it("shows retry progress and keeps another failed attempt recoverable", async () => {
    mocks.collections.local = vaultCollection(["failed"]);
    mocks.startVaultServer.mockRejectedValueOnce(
      new Error("Engine unavailable"),
    );
    await initVaults();

    let rejectStartup!: (error: Error) => void;
    const startup = new Promise<
      Awaited<ReturnType<typeof mocks.startVaultServer>>
    >((_, reject) => {
      rejectStartup = reject;
    });
    mocks.startVaultServer.mockReturnValueOnce(startup);

    const retry = retryVault("failed");
    await Promise.resolve();
    expect(getVaultStatus("failed")?.status).toBe("STARTING");

    rejectStartup(new Error("Engine still unavailable"));
    await retry;
    expect(getVaultStatus("failed")?.status).toBe("FAILED");

    await retryVault("failed");
    expect(vaults.failed).toMatchObject({ id: "failed", status: "STARTING" });
    expect(mocks.startVaultServer).toHaveBeenCalledTimes(3);
  });

  it("retries only the requested failed vault", async () => {
    mocks.collections.local = vaultCollection(["first", "second"]);
    mocks.startVaultServer
      .mockRejectedValueOnce(new Error("Engine unavailable"))
      .mockRejectedValueOnce(new Error("Engine unavailable"));
    await initVaults();

    await retryVault("first");

    expect(getVaultStatus("first")?.status).toBe("STARTING");
    expect(getVaultStatus("second")?.status).toBe("FAILED");
    expect(mocks.startVaultServer.mock.calls).toEqual([
      ["first"],
      ["second"],
      ["first"],
    ]);
  });

  it("clears failure states for removed vaults and during shutdown", async () => {
    const ids = ["removed", "remaining"];
    mocks.collections.local = vaultCollection(ids);
    mocks.startVaultServer
      .mockRejectedValueOnce(new Error("Engine unavailable"))
      .mockRejectedValueOnce(new Error("Engine unavailable"));
    await initVaults();
    expect(getVaultStatus("removed")?.status).toBe("FAILED");
    expect(getVaultStatus("remaining")?.status).toBe("FAILED");

    ids.shift();
    mocks.startVaultServer.mockRejectedValueOnce(
      new Error("Engine unavailable"),
    );
    await initVaults();

    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    expect(getVaultStatus("removed")).toBeNull();
    expect(getVaultStatus("remaining")?.status).toBe("FAILED");
    stopAllVaults();
    expect(getVaultStatus("remaining")).toBeNull();
    consoleError.mockRestore();
  });

  it("logs unexpected reconciliation errors and keeps the startup queue usable", async () => {
    const error = new Error("Collection lookup failed");
    mocks.collections.local = vaultCollection(["healthy"]);
    mocks.collections.local.vault.find.mockImplementationOnce(() => {
      throw error;
    });

    await expect(initVaults()).resolves.toBeUndefined();
    expect(mocks.logError).toHaveBeenCalledWith(
      "Failed to initialize vaults",
      error,
    );

    await expect(initVaults()).resolves.toBeUndefined();
    expect(vaults.healthy).toMatchObject({ id: "healthy", status: "STARTING" });
  });

  it("starts each vault once when sync requests initialization during startup", async () => {
    const ids = ["first"];
    mocks.collections.local = vaultCollection(ids);
    const server = fakeServer("first");
    let resolveStartup!: (value: typeof server) => void;
    const startup = new Promise<typeof server>((resolve) => {
      resolveStartup = resolve;
    });
    mocks.startVaultServer.mockReturnValueOnce(startup);

    const firstInit = initVaults();
    await Promise.resolve();
    ids.push("second");
    const secondInit = initVaults();

    resolveStartup(server);
    await Promise.all([firstInit, secondInit]);

    expect(mocks.startVaultServer.mock.calls).toEqual([["first"], ["second"]]);
    expect(Object.keys(vaults).sort()).toEqual(["first", "second"]);
    expect(server.process.kill).not.toHaveBeenCalled();
  });

  it("stops all running vaults and the validation vault", () => {
    const killA = vi.fn();
    const killB = vi.fn();
    vaults.a = {
      id: "a",
      status: "RUNNING",
      server: { process: fakeProcess(killA) },
    } as never;
    vaults.b = {
      id: "b",
      status: "RUNNING",
      server: { process: fakeProcess(killB) },
    } as never;

    stopAllVaults();

    expect(killA).toHaveBeenCalled();
    expect(killB).toHaveBeenCalled();
    expect(mocks.cancelPendingVaultStarts).toHaveBeenCalledOnce();
    expect(mocks.killValidationVault).toHaveBeenCalled();
    expect(vaults).toEqual({});
  });
});
