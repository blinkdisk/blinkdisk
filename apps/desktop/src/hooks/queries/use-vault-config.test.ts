import { useVaultConfig } from "@desktop/hooks/queries/use-vault-config";

type ConfigOptions = {
  queryKey: unknown[];
  networkMode: string;
  gcTime: number;
  enabled: boolean;
  queryFn: () => Promise<unknown>;
};

const calls = vi.hoisted(() => ({
  read: vi.fn(),
  decrypt: vi.fn(),
  options: vi.fn((_options: ConfigOptions) => undefined),
  account: "account-1",
  provider: "EXTERNAL_DRIVE",
  level: "PROFILE",
  configs: [] as {
    level: string;
    id: string;
    vaultId: string;
    userName: string;
    hostName: string;
    data: { iv: string; salt: string; cipher: string };
  }[],
}));
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({
    data: { id: "vault-1", provider: calls.provider, configLevel: calls.level },
  }),
}));
vi.mock("@desktop/hooks/queries/use-config-list", () => ({
  useConfigList: () => ({ data: calls.configs }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: calls.account }),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: calls.options }));
vi.mock("react", () => ({ useMemo: (run: () => unknown) => run() }));

function options() {
  useVaultConfig();
  const result = calls.options.mock.calls.at(-1)?.[0];
  if (!result) throw new Error("Missing query");
  return result;
}

describe("read-only storage settings", () => {
  const config = {
    id: "settings-1",
    level: "PROFILE",
    vaultId: "vault-1",
    userName: "local-user",
    hostName: "local-device",
    data: { iv: "revision-1", salt: "salt", cipher: "cipher" },
  };
  beforeEach(() => {
    vi.clearAllMocks();
    calls.account = "account-1";
    calls.level = "PROFILE";
    calls.provider = "EXTERNAL_DRIVE";
    calls.configs = [config];
    calls.read.mockResolvedValue("vault password");
    calls.decrypt.mockResolvedValue({ path: "/private/location" });
    vi.stubGlobal("window", {
      electron: {
        os: { hostName: () => "local-device", userName: () => "local-user" },
        vault: {
          password: { get: calls.read },
          config: { decrypt: calls.decrypt },
        },
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses only identifiers and a revision in the cache key and releases decrypted data on unmount", async () => {
    const query = options();
    expect(query).toMatchObject({
      networkMode: "always",
      gcTime: 0,
      enabled: true,
    });
    expect(query.queryKey).toEqual([
      "account-1",
      "vault",
      "vault-1",
      "config",
      "settings-1",
      "revision-1",
    ]);
    expect(calls.read).not.toHaveBeenCalled();
    await expect(query.queryFn()).resolves.toEqual({
      path: "/private/location",
    });
    expect(calls.decrypt).toHaveBeenCalledWith({
      password: "vault password",
      encrypted: config.data,
    });
    calls.account = "account-2";
    expect(options().queryKey).not.toEqual(query.queryKey);
    calls.account = "account-1";
    calls.configs = [{ ...config, data: { ...config.data, iv: "revision-2" } }];
    expect(options().queryKey).not.toEqual(query.queryKey);
  });

  it("never tries unrelated profiles or vaults", async () => {
    calls.configs = [
      { ...config, userName: "other-user" },
      { ...config, hostName: "other-device" },
      { ...config, vaultId: "other-vault" },
      { ...config, level: "VAULT" },
    ];
    await expect(options().queryFn()).resolves.toBeNull();
    expect(calls.read).not.toHaveBeenCalled();
    calls.level = "VAULT";
    await options().queryFn();
    expect(calls.decrypt).toHaveBeenCalledTimes(1);
  });

  it("avoids secret lookups for managed storage and rejects a missing password", async () => {
    calls.provider = "CLOUDBLINK";
    expect(options().enabled).toBe(false);
    expect(calls.read).not.toHaveBeenCalled();
    calls.provider = "EXTERNAL_DRIVE";
    calls.read.mockResolvedValueOnce(null);
    await expect(options().queryFn()).rejects.toBeDefined();
    expect(calls.decrypt).not.toHaveBeenCalled();
  });
});
