import type { StorageProviderType } from "@blinkdisk/constants/providers";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { vaultCoreId } from "@blinkdisk/utils/vault-core-id";
import {
  useConfigValidation,
  type VaultAction,
} from "@desktop/hooks/use-config-validation";

const { capture, validate, setIssue, fetchVaults, submit, cleanup } =
  vi.hoisted(() => ({
    capture: vi.fn(),
    validate: vi.fn(),
    setIssue: vi.fn(),
    fetchVaults: vi.fn(),
    submit: vi.fn(),
    cleanup: { current: () => {} },
  }));

vi.mock("react", () => ({
  useEffect: (mount: () => () => void) => {
    cleanup.current = mount();
  },
  useRef: (value: unknown) => ({ current: value }),
  useState: () => [undefined, setIssue],
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "account" }),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: () => ({
    find: (filter: unknown) => ({ fetch: () => fetchVaults(filter) }),
  }),
}));

const path = { path: "/private/photos" };
const binaryId = btoa("id\0\xff");
const empty = { code: "NOT_INITIALIZED", error: "repository not initialized" };

function probe(
  action: VaultAction,
  provider: StorageProviderType = "EXTERNAL_DRIVE",
  value: ProviderConfig = path,
) {
  const { onSubmit, listeners } = useConfigValidation<ProviderConfig>(
    provider,
    action,
    submit,
  );
  const formApi = { state: { values: value } };
  return {
    run: () => onSubmit({ value: formApi.state.values, formApi }),
    edit: (next: ProviderConfig) => {
      formApi.state.values = next;
      listeners.onChange();
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  fetchVaults.mockReturnValue([]);
  vi.stubGlobal("window", { electron: { vault: { validate } } });
});
afterEach(() => {
  cleanup.current();
  vi.unstubAllGlobals();
});

it("only advances past empty storage in create mode", async () => {
  validate.mockResolvedValue(empty);
  await probe("IMPORT").run();
  expect(submit).not.toHaveBeenCalled();
  expect(setIssue).toHaveBeenLastCalledWith({ code: "VAULT_NOT_FOUND" });
  await probe("CREATE").run();
  expect(submit).toHaveBeenCalledExactlyOnceWith(path);
  expect(fetchVaults).not.toHaveBeenCalled();
  expect(capture).not.toHaveBeenCalled();
});

it.each([
  "IMPORT",
  "CREATE",
] as const)("forwards raw repository identity after a single read-only probe in %s", async (action) => {
  validate.mockResolvedValue({ uniqueID: binaryId });
  const { run } = probe(action);
  await Promise.all([run(), run()]);
  expect(validate).toHaveBeenCalledExactlyOnceWith({
    type: "EXTERNAL_DRIVE",
    config: path,
    probeOnly: true,
  });
  expect(submit).toHaveBeenCalledExactlyOnceWith(path, binaryId);
  expect(capture).not.toHaveBeenCalled();
});

it.each([
  "IMPORT",
  "CREATE",
] as const)("identifies an active vault even with a legacy binary ID in %s", async (action) => {
  validate.mockResolvedValue({ uniqueID: binaryId });
  for (const coreId of [atob(binaryId), vaultCoreId(binaryId)]) {
    fetchVaults.mockReturnValue([{ id: "my-vault", coreId, name: "Archive" }]);
    await probe(action).run();
    expect(fetchVaults).toHaveBeenCalledWith({ status: "ACTIVE" });
    expect(setIssue).toHaveBeenLastCalledWith({
      code: "VAULT_ALREADY_EXISTS",
      id: "my-vault",
      name: "Archive",
    });
  }
  expect(submit).not.toHaveBeenCalled();
  expect(capture).not.toHaveBeenCalled();
});

it.each([
  {},
  { uniqueID: "" },
  { uniqueID: "###" },
  { ...empty, uniqueID: "" },
  { ...empty, uniqueID: null },
  { ...empty, uniqueID: "###" },
  { code: "OFFLINE" },
])("never creates on an ambiguous probe result %j", async (result) => {
  validate.mockResolvedValue(result);
  await probe("CREATE").run();
  expect(setIssue).toHaveBeenLastCalledWith({
    code: "VAULT_VALIDATION_FAILED",
    message: "fallback",
  });
  expect(submit).not.toHaveBeenCalled();
});

it("keeps a failed probe retryable and private", async () => {
  validate
    .mockRejectedValueOnce(new Error("token=secret"))
    .mockResolvedValueOnce({ uniqueID: binaryId });
  const { run } = probe("IMPORT", "WEBDAV", {
    url: "https://example.test",
    password: "secret",
  });
  await run();
  expect(setIssue).toHaveBeenLastCalledWith({
    code: "VAULT_VALIDATION_FAILED",
    message: "fallback",
  });
  expect(JSON.stringify(capture.mock.calls)).not.toContain("secret");
  await run();
  expect(submit).toHaveBeenCalledOnce();
});

it("discards a late failure after a different location is selected", async () => {
  validate
    .mockResolvedValueOnce({ error: "private" })
    .mockResolvedValueOnce({ uniqueID: binaryId });
  const { run, edit } = probe("IMPORT");
  const pending = run();
  const next = { path: "/other" };
  edit(next);
  await Promise.all([pending, run()]);
  expect(submit).toHaveBeenCalledExactlyOnceWith(next, binaryId);
  expect(capture).not.toHaveBeenCalled();
  expect(setIssue).not.toHaveBeenCalledWith(
    expect.objectContaining({ code: expect.anything() }),
  );
});

it("invalidates both successful and failed probes on close", async () => {
  for (const result of [{ uniqueID: binaryId }, { error: "private" }]) {
    validate.mockResolvedValueOnce(result);
    const pending = probe("IMPORT").run();
    cleanup.current();
    await pending;
  }
  expect(submit).not.toHaveBeenCalled();
  expect(capture).not.toHaveBeenCalled();
  expect(fetchVaults).not.toHaveBeenCalled();
});

it("leaves setup validation to the existing password flow and settings read-only", async () => {
  await probe("UPDATE").run();
  await probe("SETUP").run();
  expect(validate).not.toHaveBeenCalled();
  expect(submit).toHaveBeenCalledExactlyOnceWith(path);
});

it.each([
  ["/private/photos/🌻", "UNKNOWN"],
  ["STORAGE_CONNECTION", "STORAGE_CONNECTION"],
] as const)("reports only a known provider code for %s", async (code, reason) => {
  validate.mockResolvedValue({
    code,
    error: "Cannot write to /private/photos",
  });
  await probe("CREATE").run();
  expect(capture.mock.calls).toEqual([
    ["vault_config_validation_failed", { provider: "EXTERNAL_DRIVE", reason }],
  ]);
  expect(setIssue).toHaveBeenLastCalledWith({
    code: "VAULT_VALIDATION_FAILED",
    message: "fallback",
  });
});

it("keeps a missing rclone remote's name and path out of telemetry", async () => {
  validate.mockResolvedValue({
    error: "Failed to open 'family:photos': didn't find section in config file",
  });
  await probe("CREATE", "RCLONE", { remotePath: "family:photos" }).run();
  expect(capture.mock.calls).toEqual([
    [
      "vault_config_validation_failed",
      {
        provider: "RCLONE",
        reason: "RCLONE_REMOTE_NOT_CONFIGURED",
      },
    ],
  ]);
  expect(setIssue).toHaveBeenLastCalledWith({
    code: "VAULT_VALIDATION_FAILED",
    message: "rcloneRemoteNotConfigured",
  });
});
