import { useCreateVault } from "@desktop/hooks/mutations/use-create-vault";

type CreateMutation = {
  networkMode: string;
  mutationFn: (values: {
    name: string;
    provider: string;
    config: object;
    password: string;
  }) => Promise<{ vaultId: string }>;
  onError: (error: unknown, values: { provider: string }) => void;
  onSuccess: (result: { vaultId: string }) => Promise<void>;
};

const client = vi.hoisted(() => ({
  capture: vi.fn(),
  getQueryData: vi.fn(),
  invalidateQueries: vi.fn(),
  useMutation: vi.fn((_options: CreateMutation) => undefined),
  initVault: vi.fn(),
  deleteVault: vi.fn(),
  encrypt: vi.fn(),
  create: vi.fn(),
  validate: vi.fn(),
  findOne: vi.fn(),
  insert: vi.fn(),
  saveConfig: vi.fn(),
  password: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => client,
  useMutation: client.useMutation,
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "account" }),
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useMemo: (run: () => unknown) => run(),
}));
vi.mock("@desktop/hooks/state/use-upgrade-dialog", () => ({
  useUpgradeDialog: () => ({}),
}));
vi.mock("@desktop/hooks/use-logsnag", () => ({
  useLogsnag: () => ({ logsnag: vi.fn() }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture: client.capture }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@desktop/lib/trpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@desktop/lib/trpc")>()),
  createTrpcClient: (accountId: string) => ({
    cloudblink: {
      initVault: { mutate: () => client.initVault(accountId) },
      deleteVault: {
        mutate: (input: unknown) => client.deleteVault(input, accountId),
      },
    },
  }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: () => ({
    insert: client.insert,
    findOne: client.findOne,
  }),
  getConfigCollection: () => ({ insert: client.saveConfig }),
}));

function getMutation(onSuccess = vi.fn()) {
  useCreateVault(onSuccess);
  const options = client.useMutation.mock.calls[0]?.[0];
  if (!options) throw new Error("Missing vault mutation");
  return options;
}

function createVault(provider: string) {
  return getMutation().mutationFn({
    provider,
    name: "Test vault",
    config: {},
    password: "example",
  });
}

beforeEach(() => {
  client.initVault.mockResolvedValue({
    vaultId: "vault",
    token: "token",
    spaceId: "space",
  });
  client.deleteVault.mockResolvedValue(undefined);
  client.encrypt.mockResolvedValue({
    cipher: "cipher",
    salt: "salt",
    iv: "iv",
  });
  client.create.mockRejectedValue(new Error("Local setup failed"));
  client.validate.mockResolvedValue({ code: "NOT_INITIALIZED" });
  vi.stubGlobal("window", {
    location: { hash: "#/account" },
    electron: {
      os: { userName: () => "sam", hostName: () => "laptop" },
      vault: {
        validate: client.validate,
        config: { encrypt: client.encrypt },
        create: client.create,
        password: { set: client.password },
      },
    },
  });
});

it.each([
  ["EXTERNAL_DRIVE", "always"],
  ["INTERNAL_DRIVE", "always"],
  ["NETWORK_DRIVE", "always"],
  ["CLOUDBLINK", "online"],
  ["AMAZON_S3", "online"],
] as const)("uses the correct network mode for %s", (provider, mode) => {
  useCreateVault(vi.fn(), provider);
  expect(client.useMutation.mock.calls[0]?.[0].networkMode).toBe(mode);
});

it("does not overwrite a storage location after an inconclusive validation", async () => {
  client.validate.mockResolvedValue({
    code: "ACCESS_DENIED",
    error: "Permission denied",
  });
  await expect(createVault("INTERNAL_DRIVE")).rejects.toMatchObject({
    code: "STORAGE_UNREACHABLE",
  });
  expect(client.create).not.toHaveBeenCalled();
});

it("validates the encrypted configuration before creating an on-disk vault", async () => {
  client.encrypt.mockResolvedValue({ cipher: "", salt: "", iv: "" });
  await expect(createVault("EXTERNAL_DRIVE")).rejects.toThrow();
  expect(client.create).not.toHaveBeenCalled();
  expect(client.insert).not.toHaveBeenCalled();
});

it("rejects a second connection if another attempt has already attached this vault", async () => {
  client.validate.mockResolvedValue({ uniqueID: btoa("already-connected") });
  client.findOne.mockReturnValue({ id: "original" });
  await expect(createVault("EXTERNAL_DRIVE")).rejects.toMatchObject({
    code: "VAULT_ALREADY_EXISTS",
  });
  expect(client.insert).not.toHaveBeenCalled();
  expect(client.create).not.toHaveBeenCalled();
});

it.each([
  "encrypt",
  "password",
] as const)("cleans up a new empty cloud vault if %s fails before registration", async (step) => {
  client.create.mockResolvedValue({});
  client[step].mockRejectedValue(new Error("Local keychain error"));
  await expect(createVault("CLOUDBLINK")).rejects.toThrow(
    "Local keychain error",
  );
  expect(client.invalidateQueries).toHaveBeenCalledBefore(client.encrypt);
  expect(client.deleteVault).toHaveBeenCalledExactlyOnceWith(
    {
      vaultId: "vault",
    },
    "account",
  );
  expect(client.insert).not.toHaveBeenCalled();
  expect(client.saveConfig).not.toHaveBeenCalled();
});

it("publishes the new vault after saving its key and before syncing its config", async () => {
  client.create.mockResolvedValue({});
  await expect(createVault("EXTERNAL_DRIVE")).resolves.toHaveProperty(
    "vaultId",
  );
  expect(client.password).toHaveBeenCalledBefore(client.insert);
  expect(client.insert).toHaveBeenCalledBefore(client.saveConfig);
  expect(client.initVault).not.toHaveBeenCalled();
  expect(client.deleteVault).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["/private/photos/🌻", "UNKNOWN"],
  ["STORAGE_UNREACHABLE", "STORAGE_UNREACHABLE"],
] as const)("limits vault creation failures to known codes for %s", (code, reason) => {
  getMutation().onError(
    { code, message: "/private/photos" },
    {
      provider: "EXTERNAL_DRIVE",
    },
  );
  expect(client.capture.mock.calls).toEqual([
    ["vault_create_failed", { provider: "EXTERNAL_DRIVE", reason }],
  ]);
});

it.each([
  { provider: "CLOUDBLINK", space: null, refreshSpace: true },
  { provider: "CLOUDBLINK", space: { used: 0 }, refreshSpace: false },
  { provider: "EXTERNAL_DRIVE", space: null, refreshSpace: false },
])("refreshes newly provisioned storage even when local setup fails for $provider with space $space", async ({
  provider,
  space,
  refreshSpace,
}) => {
  client.getQueryData.mockReturnValue(space);
  await expect(createVault(provider)).rejects.toThrow("Local setup failed");
  expect(client.invalidateQueries).toHaveBeenCalledTimes(refreshSpace ? 1 : 0);
  if (refreshSpace) {
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["account", "space"],
      refetchType: "active",
    });
    expect(client.invalidateQueries).toHaveBeenCalledBefore(client.encrypt);
    expect(client.deleteVault).toHaveBeenCalledWith(
      { vaultId: "vault" },
      "account",
    );
  }
});

it("does not refresh storage if the server failed to provision it", async () => {
  client.initVault.mockRejectedValue(new Error("Unable to provision"));
  await expect(createVault("CLOUDBLINK")).rejects.toThrow(
    "Unable to provision",
  );
  expect(client.invalidateQueries).not.toHaveBeenCalled();
  expect(client.encrypt).not.toHaveBeenCalled();
});

it("doesn't provision a trial if a paid subscription appears before submit", async () => {
  client.getQueryData.mockImplementation((key: string[]) =>
    key[1] === "subscription" ? { status: "ACTIVE" } : null,
  );
  await expect(createVault("CLOUDBLINK")).rejects.toMatchObject({
    code: "NO_STORAGE",
  });
  expect(client.initVault).not.toHaveBeenCalled();
  expect(client.deleteVault).not.toHaveBeenCalled();
  expect(client.create).not.toHaveBeenCalled();
});

it("allows custom storage even if the paid plan has no space", async () => {
  client.getQueryData.mockImplementation((key: string[]) =>
    key[1] === "subscription" ? { status: "ACTIVE" } : null,
  );
  client.create.mockResolvedValue({});
  await expect(createVault("EXTERNAL_DRIVE")).resolves.toHaveProperty(
    "vaultId",
  );
  expect(client.initVault).not.toHaveBeenCalled();
  expect(client.create).toHaveBeenCalledOnce();
});

it("refreshes only the vault status when local setup succeeds", async () => {
  const onSuccess = vi.fn();
  const result = { vaultId: "vault" };
  await getMutation(onSuccess).onSuccess(result);

  expect(onSuccess).toHaveBeenCalledWith(result);
  expect(client.invalidateQueries).toHaveBeenCalledTimes(1);
  expect(client.invalidateQueries).toHaveBeenCalledWith({
    queryKey: ["account", "vault", "vault", "status"],
  });
});

it("rolls a failed setup back only in the account that provisioned it", async () => {
  client.initVault.mockImplementationOnce(async () => {
    window.location.hash = "#/other";
    return { vaultId: "vault", token: "token", spaceId: "space" };
  });
  await expect(createVault("CLOUDBLINK")).rejects.toThrow("Local setup failed");
  expect(client.initVault).toHaveBeenCalledExactlyOnceWith("account");
  expect(client.deleteVault).toHaveBeenCalledExactlyOnceWith(
    { vaultId: "vault" },
    "account",
  );
  expect(client.invalidateQueries).toHaveBeenCalledExactlyOnceWith({
    queryKey: ["account", "space"],
    refetchType: "none",
  });
});

it("doesn't begin provisioning once a form belongs to another account", async () => {
  window.location.hash = "#/other";
  await expect(createVault("CLOUDBLINK")).rejects.toMatchObject({
    code: "NOT_ALLOWED",
  });
  expect(client.initVault).not.toHaveBeenCalled();
});

it("doesn't start a backup after leaving the account during the status refresh", async () => {
  const onSuccess = vi.fn();
  window.location.hash = "#/onboarding/account";
  client.invalidateQueries.mockImplementationOnce(async () => {
    window.location.hash = "#/onboarding/other";
  });
  await getMutation(onSuccess).onSuccess({ vaultId: "vault" });
  expect(onSuccess).not.toHaveBeenCalled();
});
