import { useConfigValidation } from "@desktop/hooks/use-config-validation";

const { capture, validate } = vi.hoisted(() => ({
  capture: vi.fn(),
  validate: vi.fn(),
}));

vi.mock("react", () => ({ useCallback: (fn: unknown) => fn }));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "account" }),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@desktop/lib/db", () => ({ getVaultCollection: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("window", { electron: { vault: { validate } } });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ["/private/photos/🌻", "UNKNOWN"],
  ["STORAGE_CONNECTION", "STORAGE_CONNECTION"],
] as const)("reports only a known provider code for %s", async (code, reason) => {
  validate.mockResolvedValue({
    code,
    error: "Cannot write to /private/photos",
  });
  const { onSubmitAsync } = useConfigValidation("EXTERNAL_DRIVE", "CREATE");
  await onSubmitAsync({ value: { path: "/private/photos" } });
  expect(capture.mock.calls).toEqual([
    ["vault_config_validation_failed", { provider: "EXTERNAL_DRIVE", reason }],
  ]);
});

it("keeps a missing rclone remote's name and path out of telemetry", async () => {
  validate.mockResolvedValue({
    error: "Failed to open 'family:photos': didn't find section in config file",
  });
  const { onSubmitAsync } = useConfigValidation("RCLONE", "CREATE");
  await onSubmitAsync({ value: { remotePath: "family:photos" } });
  expect(capture.mock.calls).toEqual([
    [
      "vault_config_validation_failed",
      {
        provider: "RCLONE",
        reason: "RCLONE_REMOTE_NOT_CONFIGURED",
      },
    ],
  ]);
});
