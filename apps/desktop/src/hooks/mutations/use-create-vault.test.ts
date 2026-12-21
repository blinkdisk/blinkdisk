import { useCreateVault } from "@desktop/hooks/mutations/use-create-vault";

type CreateMutation = {
  networkMode: string;
  mutationFn: (values: {
    name: string;
    provider: string;
    config: object;
    password: string;
    importRepoId?: string;
    manageMaintenance?: boolean;
  }) => Promise<{ vaultId: string }>;
  onError: (
    error: unknown,
    values: { provider: string; importRepoId?: string },
  ) => void;
  onSuccess: (result: { vaultId: string }) => Promise<void>;
};

const client = vi.hoisted(() => ({
  capture: vi.fn(),
  logsnag: vi.fn(),
  toast: vi.fn(),
  getQueryData: vi.fn(),
  invalidateQueries: vi.fn(),
  useMutation: vi.fn((_options: CreateMutation) => undefined),
  initVault: vi.fn(),
  deleteVault: vi.fn(),
  encrypt: vi.fn(),
  create: vi.fn(),
  connect: vi.fn(),
  rollbackImport: vi.fn(),
  maintenance: vi.fn(),
  validate: vi.fn(),
  ready: vi.fn(),
  fetchVaults: vi.fn(),
  insert: vi.fn(),
  saveConfig: vi.fn(),
  password: vi.fn(),
}));

vi.mock("@desktop/lib/vault", () => ({
  vaultApi: (id: string) => ({
    put: (path: string, data: unknown) => client.maintenance(id, path, data),
  }),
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
  useLogsnag: () => ({ logsnag: client.logsnag }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture: client.capture }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({
  showErrorToast: client.toast,
}));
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
    isReady: client.ready,
    find: (filter: object) => ({ fetch: () => client.fetchVaults(filter) }),
  }),
  getConfigCollection: () => ({
    insert: client.saveConfig,
    isReady: client.ready,
  }),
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
  client.connect.mockImplementation(async ({ expectedUniqueID }) => ({
    connected: true,
    uniqueID: expectedUniqueID,
  }));
  client.rollbackImport.mockResolvedValue(undefined);
  client.fetchVaults.mockReturnValue([]);
  client.validate.mockResolvedValue({ code: "NOT_INITIALIZED" });
  vi.stubGlobal("window", {
    location: { hash: "#/account" },
    electron: {
      os: { userName: () => "sam", hostName: () => "laptop" },
      vault: {
        validate: client.validate,
        config: { encrypt: client.encrypt },
        create: client.create,
        connect: client.connect,
        rollbackImport: client.rollbackImport,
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

it.each([
  [{ uniqueID: btoa("existing") }, "VAULT_ALREADY_EXISTS"],
  [{ code: "ALREADY_INITIALIZED" }, "VAULT_ALREADY_EXISTS"],
  [
    { code: "NOT_INITIALIZED", uniqueID: btoa("existing") },
    "VAULT_ALREADY_EXISTS",
  ],
  [{ code: "NOT_INITIALIZED", uniqueID: "" }, "STORAGE_UNREACHABLE"],
  [{}, "STORAGE_UNREACHABLE"],
  [null, "STORAGE_UNREACHABLE"],
] as const)("never creates or connects implicitly when validation returns %j", async (result, code) => {
  client.validate.mockResolvedValue(result);
  await expect(createVault("EXTERNAL_DRIVE")).rejects.toMatchObject({ code });
  expect(client.validate).toHaveBeenCalledExactlyOnceWith({
    type: "EXTERNAL_DRIVE",
    config: {},
    probeOnly: true,
  });
  expect(client.insert).not.toHaveBeenCalled();
  expect(client.create).not.toHaveBeenCalled();
  expect(client.connect).not.toHaveBeenCalled();
});

it("aborts if a repository appears between probing and creating", async () => {
  client.create.mockResolvedValue({ code: "ALREADY_INITIALIZED" });
  await expect(createVault("EXTERNAL_DRIVE")).rejects.toMatchObject({
    code: "VAULT_ALREADY_EXISTS",
  });
  expect(client.connect).not.toHaveBeenCalled();
  expect(client.password).not.toHaveBeenCalled();
  expect(client.insert).not.toHaveBeenCalled();
});

describe("importing an existing vault", () => {
  const values = {
    provider: "EXTERNAL_DRIVE",
    config: { path: "/private/backup" },
    name: "Personal vault",
    password: "example",
    importRepoId: btoa("original-core-id"),
  };

  beforeEach(() => {
    client.validate.mockResolvedValue({ uniqueID: values.importRepoId });
  });

  afterEach(() => {
    expect(client.create).not.toHaveBeenCalled();
    expect(client.initVault).not.toHaveBeenCalled();
    expect(client.deleteVault).not.toHaveBeenCalled();
    expect(client.logsnag).not.toHaveBeenCalled();
    expect(client.capture).not.toHaveBeenCalled();
    expect(client.toast).not.toHaveBeenCalled();
  });

  it("only opens the probed ID, without writing policies or format options", async () => {
    window.location.hash = "#/onboarding/account";
    const { vaultId } = await getMutation().mutationFn(values);
    expect(vaultId).not.toBe("original-core-id");
    expect(client.validate).toHaveBeenCalledExactlyOnceWith({
      type: values.provider,
      config: values.config,
      password: values.password,
      probeOnly: true,
      expectedUniqueID: values.importRepoId,
    });
    expect(client.connect).toHaveBeenCalledExactlyOnceWith({
      id: vaultId,
      name: values.name,
      provider: values.provider,
      config: values.config,
      password: values.password,
      expectedUniqueID: values.importRepoId,
    });
    expect(client.encrypt).toHaveBeenCalledBefore(client.connect);
    expect(client.connect).toHaveBeenCalledBefore(client.password);
    expect(client.password).toHaveBeenCalledExactlyOnceWith({
      vaultId,
      password: values.password,
    });
    expect(client.password).toHaveBeenCalledBefore(client.insert);
    expect(client.insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        id: vaultId,
        coreId: "original-core-id",
        status: "ACTIVE",
      }),
    );
    expect(client.insert).toHaveBeenCalledBefore(client.saveConfig);
    expect(client.saveConfig).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        vaultId,
        data: { cipher: "cipher", salt: "salt", iv: "iv" },
      }),
    );
    expect(client.rollbackImport).not.toHaveBeenCalled();
    expect(client.maintenance).not.toHaveBeenCalled();
  });

  it("opts in to automatic maintenance only after saving a verified import", async () => {
    const result = await getMutation().mutationFn({
      ...values,
      manageMaintenance: true,
    });
    expect(client.saveConfig).toHaveBeenCalledBefore(client.maintenance);
    expect(client.maintenance).toHaveBeenCalledExactlyOnceWith(
      result.vaultId,
      "/api/v1/repo/maintenance",
      { import: true, mode: "automatic", confirm: true },
    );
  });

  it("keeps a successful import if the maintenance setup fails", async () => {
    client.maintenance.mockRejectedValueOnce(new Error("STORAGE_FULL"));
    await expect(
      getMutation().mutationFn({ ...values, manageMaintenance: true }),
    ).resolves.toMatchObject({ maintenanceSetupFailed: true });
    expect(client.rollbackImport).not.toHaveBeenCalled();
  });

  it("does not touch maintenance if the imported repository fails validation", async () => {
    client.validate.mockResolvedValueOnce({ uniqueID: btoa("changed-id") });
    await expect(
      getMutation().mutationFn({ ...values, manageMaintenance: true }),
    ).rejects.toMatchObject({ code: "INCORRECT_VAULT" });
    expect(client.maintenance).not.toHaveBeenCalled();
  });

  it("accepts unpadded repository IDs and sends canonical bytes to the Core", async () => {
    const importRepoId = values.importRepoId.replace(/=+$/, "");
    expect(importRepoId).not.toBe(values.importRepoId);
    client.validate.mockResolvedValue({ uniqueID: importRepoId });
    const mutation = getMutation();
    const first = mutation.mutationFn({ ...values, importRepoId });
    await expect(mutation.mutationFn(values)).rejects.toMatchObject({
      code: "VAULT_ALREADY_EXISTS",
    });
    await first;
    for (const request of [client.validate, client.connect]) {
      expect(request).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ expectedUniqueID: values.importRepoId }),
      );
    }
    expect(client.insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ coreId: "original-core-id" }),
    );
  });

  it.each([
    [{ importRepoId: "" }, "INCORRECT_VAULT"],
    [{ importRepoId: " " }, "INCORRECT_VAULT"],
    [{ importRepoId: "bad!" }, "INCORRECT_VAULT"],
    [{ password: "" }, "INVALID_PASSWORD"],
    [{ provider: "CLOUDBLINK" }, "NOT_ALLOWED"],
    [{ provider: "BLINKCLOUD" }, "NOT_ALLOWED"],
    [{ provider: "BLINKDISK_CLOUD" }, "NOT_ALLOWED"],
  ] as const)("fails closed before probing with %j", async (input, code) => {
    const mutation = getMutation();
    const submitted = { ...values, ...input };
    await expect(mutation.mutationFn(submitted)).rejects.toMatchObject({
      code,
    });
    mutation.onError({ code }, submitted);
    expect(client.validate).not.toHaveBeenCalled();
    expect(client.connect).not.toHaveBeenCalled();
    expect(client.insert).not.toHaveBeenCalled();
  });

  it.each([
    [
      { code: "NOT_INITIALIZED", error: "repository not initialized" },
      "VAULT_NOT_FOUND",
    ],
    [{ code: "PATH_NOT_FOUND" }, "VAULT_NOT_FOUND"],
    [{ code: "REPOSITORY_ID_MISMATCH" }, "INCORRECT_VAULT"],
    [{ code: "INVALID_PASSWORD" }, "INVALID_PASSWORD"],
    [{ uniqueID: btoa("replaced") }, "INCORRECT_VAULT"],
    [{ uniqueID: values.importRepoId, error: "error" }, "STORAGE_UNREACHABLE"],
    [{ code: "ACCESS_DENIED" }, "STORAGE_UNREACHABLE"],
    [{}, "STORAGE_UNREACHABLE"],
    [undefined, "STORAGE_UNREACHABLE"],
  ] as const)("refuses to open after validation returned %j", async (result, code) => {
    client.validate.mockResolvedValue(result);
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code,
    });
    expect(client.encrypt).not.toHaveBeenCalled();
    expect(client.connect).not.toHaveBeenCalled();
    expect(client.password).not.toHaveBeenCalled();
    expect(client.insert).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: "REPOSITORY_ID_MISMATCH" }, "INCORRECT_VAULT"],
    [{ code: "ALREADY_CONNECTED" }, "VAULT_ALREADY_EXISTS"],
    [{ error: "ALREADY_CONNECTED" }, "VAULT_ALREADY_EXISTS"],
    [{ code: "NOT_INITIALIZED" }, "VAULT_NOT_FOUND"],
    [{ code: "INVALID_PASSWORD" }, "INVALID_PASSWORD"],
    [{ error: "/private/backup" }, "STORAGE_UNREACHABLE"],
    [undefined, "STORAGE_UNREACHABLE"],
  ] as const)("doesn't publish a vault if connecting returns %j", async (result, code) => {
    client.connect.mockResolvedValue(result);
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code,
      message: "",
    });
    expect(client.password).not.toHaveBeenCalled();
    expect(client.insert).not.toHaveBeenCalled();
    expect(client.saveConfig).not.toHaveBeenCalled();
    expect(client.rollbackImport).not.toHaveBeenCalled();
  });

  it("omits provider error details and permits retry after a failed attempt", async () => {
    const mutation = getMutation();
    client.connect.mockRejectedValueOnce(new Error("/private/backup"));
    await expect(mutation.mutationFn(values)).rejects.toMatchObject({
      code: "STORAGE_UNREACHABLE",
      message: "",
    });
    mutation.onError(new Error("/private/backup"), values);
    await expect(mutation.mutationFn(values)).resolves.toHaveProperty(
      "vaultId",
    );
    expect(client.insert).toHaveBeenCalledOnce();
  });

  it("recognizes legacy binary IDs and stores new imports without raw binary", async () => {
    const coreId = "\0\xff";
    const importRepoId = btoa(coreId);
    const mutation = getMutation();
    client.fetchVaults.mockReturnValueOnce([{ coreId }]);
    client.validate.mockResolvedValue({ uniqueID: importRepoId });
    await expect(
      mutation.mutationFn({ ...values, importRepoId }),
    ).rejects.toMatchObject({ code: "VAULT_ALREADY_EXISTS" });
    expect(client.fetchVaults).toHaveBeenCalledExactlyOnceWith({
      status: "ACTIVE",
    });
    expect(client.validate).not.toHaveBeenCalled();
    await mutation.mutationFn({ ...values, importRepoId });
    expect(client.insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ coreId: `kopia:v1:${importRepoId}` }),
    );
  });

  it("blocks simultaneous imports of the same repository", async () => {
    const mutation = getMutation();
    const first = mutation.mutationFn(values);
    await expect(mutation.mutationFn(values)).rejects.toMatchObject({
      code: "VAULT_ALREADY_EXISTS",
    });
    await first;
    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.insert).toHaveBeenCalledOnce();
  });

  it("rechecks the active account before connecting", async () => {
    client.validate.mockImplementationOnce(async () => {
      window.location.hash = "#/other";
      return { uniqueID: values.importRepoId };
    });
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code: "NOT_ALLOWED",
    });
    expect(client.connect).not.toHaveBeenCalled();
    expect(client.insert).not.toHaveBeenCalled();
  });

  it.each([
    [{}, "VAULT_SERVER_UNAVAILABLE"],
    [{ connected: false }, "VAULT_SERVER_UNAVAILABLE"],
    [{ connected: true }, "VAULT_SERVER_UNAVAILABLE"],
    [{ connected: true, uniqueID: btoa("different") }, "INCORRECT_VAULT"],
  ] as const)("never publishes a missing or unconfirmed connection identity %j", async (response, code) => {
    client.connect.mockResolvedValueOnce(response);
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code,
    });
    expect(client.rollbackImport).toHaveBeenCalledExactlyOnceWith(
      client.connect.mock.calls[0]?.[0].id,
    );
    expect(client.password).not.toHaveBeenCalled();
    expect(client.insert).not.toHaveBeenCalled();
  });

  it("disconnects the new client if the keychain fails and keeps errors private", async () => {
    client.password.mockRejectedValueOnce(new Error("/private/keychain"));
    client.rollbackImport.mockRejectedValueOnce(
      new Error("/private/disconnect"),
    );
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code: "STORAGE_UNREACHABLE",
      message: "",
    });
    expect(client.rollbackImport).toHaveBeenCalledExactlyOnceWith(
      client.connect.mock.calls[0]?.[0].id,
    );
    expect(client.insert).not.toHaveBeenCalled();
    expect(client.saveConfig).not.toHaveBeenCalled();
  });

  it("rolls back the new client and its cached password when insertion fails", async () => {
    client.insert.mockImplementationOnce(() => {
      throw new Error("Vault insert failed");
    });
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code: "STORAGE_UNREACHABLE",
    });
    expect(client.password).toHaveBeenCalledBefore(client.insert);
    expect(client.rollbackImport).toHaveBeenCalledExactlyOnceWith(
      client.connect.mock.calls[0]?.[0].id,
    );
    expect(client.saveConfig).not.toHaveBeenCalled();
  });

  it("disconnects only the new local client when sync adds the same repo during connect", async () => {
    client.connect.mockImplementationOnce(async () => {
      client.fetchVaults.mockReturnValue([
        { id: "other", coreId: "original-core-id" },
      ]);
      return { connected: true, uniqueID: values.importRepoId };
    });
    await expect(getMutation().mutationFn(values)).rejects.toMatchObject({
      code: "VAULT_ALREADY_EXISTS",
    });
    expect(client.rollbackImport).toHaveBeenCalledExactlyOnceWith(
      client.connect.mock.calls[0]?.[0].id,
    );
    expect(client.password).not.toHaveBeenCalled();
    expect(client.insert).not.toHaveBeenCalled();
  });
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
