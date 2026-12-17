import { useOnboardingExit } from "@desktop/hooks/use-onboarding-exit";
import { renderToStaticMarkup } from "react-dom/server";

const { navigate, set, showError, reset, capture } = vi.hoisted(() => ({
  navigate: vi.fn(),
  set: vi.fn(),
  showError: vi.fn(),
  reset: vi.fn(),
  capture: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "local", isLocalAccount: true }),
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: "drive" }),
}));
vi.mock("@desktop/hooks/state/use-onboarding", () => ({
  resetOnboarding: reset,
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: showError }));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture }),
}));

function renderExit() {
  let exit!: ReturnType<typeof useOnboardingExit>["exitOnboarding"];
  function Probe() {
    exit = useOnboardingExit().exitOnboarding;
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return exit;
}

const record = {
  startedAt: "2026-01-01",
  vaultId: "drive",
  failedPaths: ["/pending"],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("window", { electron: { store: { get: () => record, set } } });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const completed = { outcome: "completed", backup: "DONE" } as const;
const skipped = { outcome: "skipped", step: "folders" } as const;

it.each([
  completed,
  skipped,
])("clears recovery paths when onboarding is $outcome and accepts one exit", async (outcome) => {
  const exit = renderExit();
  const details = {
    ...outcome,
    name: "Private",
    path: "/private",
    emoji: "🌻",
  };
  const first = exit(details);
  await expect(exit(outcome)).resolves.toBe(false);
  await expect(first).resolves.toBe(true);
  expect(set).toHaveBeenCalledWith("onboarding", {
    ...record,
    completedAt: expect.any(String),
    failedPaths: [],
  });
  expect(navigate).toHaveBeenCalledOnce();
  expect(reset).toHaveBeenCalledOnce();
  expect(capture.mock.calls).toEqual(
    outcome.outcome === "completed"
      ? [["onboarding_completed", { backup: "DONE" }]]
      : [["onboarding_skipped", { step: "folders" }]],
  );
});

it("opens the imported vault instead of starting a first backup or reporting the vault ID", async () => {
  const exit = renderExit();
  await expect(
    exit({ outcome: "imported", vaultId: "imported-id" }),
  ).resolves.toBe(true);
  expect(set).toHaveBeenCalledWith("onboarding", {
    ...record,
    completedAt: expect.any(String),
    failedPaths: [],
  });
  expect(set).toHaveBeenCalledWith("hasSkippedAuth", true);
  expect(set).toHaveBeenCalledWith("currentAccountId", "local");
  expect(navigate).toHaveBeenCalledExactlyOnceWith({
    to: "/$accountId/$vaultId",
    params: { accountId: "local", vaultId: "imported-id" },
    replace: true,
  });
  expect(reset).toHaveBeenCalledOnce();
  expect(capture.mock.calls).toEqual([
    ["onboarding_completed", { reason: "import" }],
  ]);
});

it("keeps the existing setup retryable after a failed exit", async () => {
  const exit = renderExit();
  set.mockRejectedValueOnce(new Error("Cannot write preferences"));
  await expect(exit(completed)).resolves.toBe(false);
  expect(set).toHaveBeenCalledExactlyOnceWith("onboarding", {
    ...record,
    completedAt: expect.any(String),
    failedPaths: [],
  });
  expect(record.failedPaths).toEqual(["/pending"]);
  expect(showError).toHaveBeenCalledOnce();
  expect(navigate).not.toHaveBeenCalled();
  expect(reset).not.toHaveBeenCalled();
  expect(capture).not.toHaveBeenCalled();
  await expect(exit(completed)).resolves.toBe(true);
  expect(reset).toHaveBeenCalledOnce();
});
