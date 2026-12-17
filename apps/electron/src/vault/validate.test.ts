import { EventEmitter } from "node:events";
import { fetchVault } from "@electron/vault/fetch";
import { startVaultServer } from "@electron/vault/server";
import type { VaultServer } from "@electron/vault/types";
import {
  stopValidationVault,
  validateVaultConfig,
} from "@electron/vault/validate";

vi.mock("@electron/vault/server", () => ({ startVaultServer: vi.fn() }));
vi.mock("@electron/log", () => ({ log: { error: vi.fn() } }));
vi.mock("@electron/vault/fetch", () => ({ fetchVault: vi.fn() }));
vi.mock("@electron/vault/mapping", () => ({
  mapProviderType: () => "fake",
  mapConfigFields: () => ({}),
}));

const config = { type: "CLOUDBLINK", config: {} } as const;

function fakeServer() {
  const worker = new EventEmitter();
  return {
    process: Object.assign(worker, {
      kill: vi.fn(() => worker.emit("exit", 0)),
    }),
  } as unknown as VaultServer;
}

describe("validation server lifetime", () => {
  beforeEach(() => {
    vi.mocked(startVaultServer)
      .mockReset()
      .mockImplementation(async () => fakeServer());
    vi.mocked(fetchVault).mockReset().mockResolvedValue({ uniqueID: "test" });
  });

  afterEach(stopValidationVault);

  it("requests a read-only probe for both discovery and password checks", async () => {
    await validateVaultConfig({ ...config, probeOnly: true });
    await validateVaultConfig({
      ...config,
      probeOnly: true,
      password: "test",
      expectedUniqueID: "AAEC/w==",
    });
    await validateVaultConfig(config);
    const storage = { type: "fake", config: {} };
    expect(
      vi.mocked(fetchVault).mock.calls.map(([, request]) => request.data),
    ).toEqual([
      { storage, probeOnly: true },
      {
        storage,
        probeOnly: true,
        password: "test",
        expectedUniqueID: "AAEC/w==",
      },
      { storage },
    ]);
  });

  it("shares the startup and preserves repository validation responses", async () => {
    const invalid = { code: "INVALID_PASSWORD", error: "bad password" };
    vi.mocked(fetchVault).mockResolvedValueOnce(invalid);
    const results = await Promise.all([
      validateVaultConfig(config),
      validateVaultConfig(config),
    ]);
    expect(results).toEqual([invalid, { uniqueID: "test" }]);
    expect(startVaultServer).toHaveBeenCalledExactlyOnceWith("temporary");
    expect(fetchVault).toHaveBeenCalledTimes(2);
    expect(vi.mocked(fetchVault).mock.calls[0]?.[0]).toBe(
      vi.mocked(fetchVault).mock.calls[1]?.[0],
    );
  });

  it("releases a failed launch and drops an exited process on the next attempt", async () => {
    vi.mocked(startVaultServer).mockRejectedValueOnce(
      new Error("spawn failed"),
    );
    await expect(validateVaultConfig(config)).rejects.toThrow("spawn failed");
    await validateVaultConfig(config);
    const vault = vi.mocked(fetchVault).mock.calls[0]?.[0];
    vault?.server.process.emit("exit", 1);
    await validateVaultConfig(config);
    expect(startVaultServer).toHaveBeenCalledTimes(3);
    expect(vi.mocked(fetchVault).mock.calls[1]?.[0]).not.toBe(vault);
  });

  it("waits for the disconnected worker before reusing its temporary config", async () => {
    const server = fakeServer();
    vi.mocked(server.process.kill).mockReturnValueOnce(true);
    vi.mocked(startVaultServer).mockResolvedValueOnce(server);
    vi.mocked(fetchVault).mockRejectedValueOnce(
      Object.assign(new Error("connection lost"), { code: "ECONNRESET" }),
    );
    await expect(validateVaultConfig(config)).rejects.toThrow(
      "VAULT_SERVER_UNAVAILABLE",
    );
    expect(server.process.kill).toHaveBeenCalledOnce();
    const retry = validateVaultConfig(config);
    await Promise.resolve();
    expect(startVaultServer).toHaveBeenCalledOnce();
    server.process.emit("exit", 0);
    await retry;
    await validateVaultConfig(config);
    expect(startVaultServer).toHaveBeenCalledTimes(2);
  });

  it("cancels a replacement that is waiting for validation to stop", async () => {
    const server = fakeServer();
    vi.mocked(server.process.kill).mockReturnValueOnce(true);
    vi.mocked(startVaultServer).mockResolvedValueOnce(server);
    await validateVaultConfig(config);
    stopValidationVault();
    const request = validateVaultConfig(config);
    stopValidationVault();
    server.process.emit("exit", 0);
    await expect(request).rejects.toThrow("VAULT_SERVER_UNAVAILABLE");
    expect(startVaultServer).toHaveBeenCalledOnce();
    expect(server.process.kill).toHaveBeenCalledOnce();
    await validateVaultConfig(config);
    expect(startVaultServer).toHaveBeenCalledTimes(2);
  });

  it("rejects pending validation on shutdown without sending any request", async () => {
    const server = fakeServer();
    vi.mocked(startVaultServer).mockResolvedValueOnce(server);
    const request = validateVaultConfig(config);
    stopValidationVault();
    await expect(request).rejects.toThrow("VAULT_SERVER_UNAVAILABLE");
    expect(server.process.kill).toHaveBeenCalledOnce();
    expect(fetchVault).not.toHaveBeenCalled();
    await validateVaultConfig(config);
    expect(startVaultServer).toHaveBeenCalledTimes(2);
  });

  it("discards a late validation result from a stopped instance", async () => {
    vi.mocked(fetchVault).mockImplementationOnce(async () => {
      stopValidationVault();
      return { uniqueID: "stale" };
    });
    await expect(validateVaultConfig(config)).rejects.toThrow(
      "VAULT_SERVER_UNAVAILABLE",
    );
    await expect(validateVaultConfig(config)).resolves.toEqual({
      uniqueID: "test",
    });
    expect(startVaultServer).toHaveBeenCalledTimes(2);
  });
});
