import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { AuthListener } from "@desktop/components/auth-listener";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useMoveVaultsDialog } from "@desktop/hooks/state/use-move-vaults-dialog";
import {
  resetOnboarding,
  useOnboarding,
} from "@desktop/hooks/state/use-onboarding";
import { useSelectAccountDialog } from "@desktop/hooks/state/use-select-account-dialog";
import { useStartCloudBlink } from "@desktop/hooks/use-start-cloudblink";

type AccountAdded = (event: {
  accountId: string;
  attemptId: string;
}) => Promise<void>;
const session = vi.hoisted(() => ({
  accountId: "",
  savedAccount: false,
  hasLocalVaults: true,
  hasOnlineVaults: true,
  onAccountAdd: vi.fn<(_callback: AccountAdded) => void>(),
  open: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  navigate: vi.fn(),
  invalidateQueries: vi.fn(),
  sync: vi.fn(),
  ready: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("sonner", () => ({ toast: { error: session.error } }));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useCallback: (callback: unknown) => callback,
  useEffect: (run: () => void) => run(),
  useMemo: (run: () => unknown) => run(),
}));
vi.mock("@tanstack/react-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-store")>()),
  useStore: (store: { state: unknown }) => store.state,
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: session.accountId }),
  useNavigate: () => session.navigate,
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: session.invalidateQueries }),
  useMutation: () => ({ mutate: session.sync }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ reset: vi.fn(), identify: vi.fn(), capture: vi.fn() }),
}));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: () => [
    session.savedAccount ? { acc: { active: true } } : {},
    vi.fn(),
  ],
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: (accountId: string) => {
    const local = accountId === LOCAL_ACCOUNT_ID;
    return {
      isReady: session.ready,
      find: () => ({
        fetch: () =>
          (local ? session.hasLocalVaults : session.hasOnlineVaults)
            ? [{}]
            : [],
      }),
    };
  },
}));

async function signIn(attemptId = session.open.mock.lastCall?.[1]) {
  const listener = session.onAccountAdd.mock.calls.at(-1)?.[0];
  if (!listener) throw new Error("Missing account listener");
  await listener({ accountId: "acc", attemptId });
}

function startOnboarding() {
  session.hasLocalVaults = false;
  session.hasOnlineVaults = false;
  session.get.mockReturnValue({ startedAt: "2026-01-01" });
}

async function requestOnboardingCloudBlink() {
  startOnboarding();
  useOnboarding().addFolder("/Photos");
  useOnboarding().setView("storage");
  await useAuthDialog().openAuthDialog("register", "onboarding-cloudblink");
}

function expectCloudBlink() {
  expect(useCreateVaultDialog()).toMatchObject({
    isOpen: true,
    options: {
      step: "DETAILS",
      provider: "CLOUDBLINK",
      autoSelectedProvider: true,
    },
  });
  expect(useMoveVaultsDialog().isOpen).toBe(false);
}

describe("starting CloudBlink", () => {
  beforeEach(() => {
    session.accountId = LOCAL_ACCOUNT_ID;
    session.savedAccount = false;
    session.hasLocalVaults = true;
    session.hasOnlineVaults = true;
    session.navigate.mockResolvedValue(undefined);
    vi.stubGlobal("window", {
      electron: {
        auth: {
          open: session.open,
          dismiss: vi.fn(),
          onAccountAdd: session.onAccountAdd,
        },
        store: {
          set: session.set,
          get: (key: string) =>
            key === "accounts.acc.active" ? true : session.get(key),
        },
      },
    });
    AuthListener();
  });

  afterEach(() => {
    useCreateVaultDialog().setIsOpen(false);
    useCreateVaultDialog().resetOptions();
    useMoveVaultsDialog().setIsOpen(false);
    useSelectAccountDialog().setIsOpen(false);
    useAuthDialog().setIsOpen(false);
    resetOnboarding();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it("refreshes the saved account in place after reconnecting", async () => {
    session.accountId = "acc";
    AuthListener();
    await useAuthDialog().openAuthDialog("login", "reconnect");
    await signIn();
    expect(session.sync).toHaveBeenCalledOnce();
    expect(
      session.invalidateQueries.mock.calls.map(([filter]) => filter.queryKey),
    ).toEqual([
      ["account", "acc"],
      ["acc", "space"],
      ["acc", "subscription"],
      ["acc", "billing"],
    ]);
    expect(session.navigate).not.toHaveBeenCalled();
    expect(useMoveVaultsDialog().isOpen).toBe(false);
  });

  it("does not switch accounts if the browser signs in to a different one", async () => {
    session.accountId = "original";
    AuthListener();
    await useAuthDialog().openAuthDialog("login", "reconnect");
    await signIn();
    expect(session.sync).not.toHaveBeenCalled();
    expect(session.navigate).not.toHaveBeenCalled();
    expect(session.error).toHaveBeenCalledWith(
      "error:ACCOUNT_SESSION_UNAVAILABLE.differentAccount",
    );
  });

  it("uses the current online account directly", () => {
    session.accountId = "acc";
    useStartCloudBlink().startCloudBlink();
    expect(session.open).not.toHaveBeenCalled();
    expectCloudBlink();
  });

  it("waits for a saved account to be chosen", async () => {
    session.savedAccount = true;
    useStartCloudBlink().startCloudBlink();
    expect(useCreateVaultDialog().isOpen).toBe(false);
    expect(useSelectAccountDialog().isOpen).toBe(true);
    await useSelectAccountDialog().options?.onSelect("acc");
    expectCloudBlink();
  });

  it("resumes vault creation after sign-in even when both accounts have vaults", async () => {
    useStartCloudBlink().startCloudBlink();
    expect(session.open).toHaveBeenCalledWith("register", expect.any(String));
    expect(useCreateVaultDialog().isOpen).toBe(false);
    await signIn();
    expectCloudBlink();
  });

  it.each([
    true,
    false,
  ])("goes to the CloudBlink list after import sign-in, even with local vaults (online vaults %s)", async (hasVaults) => {
    session.hasOnlineVaults = hasVaults;
    useCreateVaultDialog().openImportVault();
    await useAuthDialog().openAuthDialog("login", "cloudblink-import");
    await useAuthDialog().openAuthDialog("login");
    await signIn();
    expect(session.navigate).toHaveBeenLastCalledWith({
      to: "/$accountId",
      params: { accountId: "acc" },
      replace: true,
    });
    expect(useCreateVaultDialog()).toMatchObject({
      isOpen: true,
      options: { step: "CLOUD_VAULTS", importOrigin: "direct" },
    });
    expect(useMoveVaultsDialog().isOpen).toBe(false);
  });

  it("keeps onboarding open until a linked vault is selected", async () => {
    startOnboarding();
    useCreateVaultDialog().openImportVault();
    useCreateVaultDialog().setOptions({ step: "CLOUD_ACCOUNTS" });
    await useAuthDialog().openAuthDialog("login", "cloudblink-import");
    await signIn();
    expect(session.navigate).toHaveBeenCalledExactlyOnceWith({
      to: "/onboarding/$accountId",
      params: { accountId: "acc" },
      replace: true,
    });
    expect(session.set).toHaveBeenCalledExactlyOnceWith(
      "currentAccountId",
      "acc",
    );
    expect(useOnboarding().view).toBe("welcome");
    expect(useCreateVaultDialog().options.step).toBe("CLOUD_VAULTS");
  });

  it("ignores an import sign-in after the user goes on to configure a different provider", async () => {
    useCreateVaultDialog().openImportVault();
    await useAuthDialog().openAuthDialog("login", "cloudblink-import");
    useCreateVaultDialog().setOptions({ step: "CONFIG", provider: "WEBDAV" });
    await signIn();
    expect(session.navigate).not.toHaveBeenCalled();
    expect(useCreateVaultDialog().options.step).toBe("CONFIG");
  });

  it("keeps storage selection open if an import sign-in is dismissed", async () => {
    useCreateVaultDialog().openImportVault();
    await useAuthDialog().openAuthDialog("login", "cloudblink-import");
    useAuthDialog().setIsOpen(false);
    await signIn();
    expect(session.navigate).not.toHaveBeenCalled();
    expect(useCreateVaultDialog().options.step).toBe("PROVIDER");
  });

  it("returns to the import picker if the chosen account fails to open", async () => {
    session.ready.mockRejectedValueOnce(new Error("Unavailable"));
    useCreateVaultDialog().openImportVault();
    await useAuthDialog().openAuthDialog("login", "cloudblink-import");
    await signIn();
    expect(session.error).toHaveBeenCalledWith("switchError");
    expect(useCreateVaultDialog()).toMatchObject({
      isOpen: true,
      options: { step: "PROVIDER", importOrigin: "direct" },
    });
    expect(useMoveVaultsDialog().isOpen).toBe(false);
  });

  it("preserves the regular move prompt after canceling and signing in separately", async () => {
    useStartCloudBlink().startCloudBlink();
    useAuthDialog().setIsOpen(false);
    await useAuthDialog().openAuthDialog("login");
    await signIn();
    expect(useCreateVaultDialog().isOpen).toBe(false);
    expect(useMoveVaultsDialog().isOpen).toBe(true);
  });

  it("keeps the new CloudBlink intent when a dismissed login event arrives late", async () => {
    await useAuthDialog().openAuthDialog("login");
    const dismissed = session.open.mock.lastCall?.[1];
    useAuthDialog().setIsOpen(false);
    useStartCloudBlink().startCloudBlink();

    await signIn(dismissed);
    expect(session.set).not.toHaveBeenCalledWith("authenticated", true);
    expect(useAuthDialog()).toMatchObject({
      isOpen: true,
      intent: "cloudblink",
    });
    expect(session.navigate).not.toHaveBeenCalled();
    expect(session.set).not.toHaveBeenCalledWith("currentAccountId", "acc");

    await signIn();
    expectCloudBlink();
  });

  it("keeps a Guest external-drive draft when a dismissed CloudBlink login completes late", async () => {
    useCreateVaultDialog().openCreateVault();
    useStartCloudBlink().startCloudBlink();
    useAuthDialog().setIsOpen(false);
    const draft = {
      step: "DETAILS",
      provider: "EXTERNAL_DRIVE",
      config: { path: "/Volumes/Archive" },
    } as const;
    useCreateVaultDialog().setOptions(draft);

    await signIn();
    expect(session.set).not.toHaveBeenCalledWith("currentAccountId", "acc");
    expect(session.navigate).not.toHaveBeenCalled();
    expect(useMoveVaultsDialog().isOpen).toBe(false);
    expect(useCreateVaultDialog()).toMatchObject({
      isOpen: true,
      options: draft,
    });
  });

  it("does not interrupt a vault draft opened while a browser callback is loading", async () => {
    await useAuthDialog().openAuthDialog("login");
    session.ready.mockImplementationOnce(() => {
      useCreateVaultDialog().openCreateVault({
        step: "CONFIG",
        provider: "EXTERNAL_DRIVE",
      });
    });
    await signIn();
    expect(session.navigate).not.toHaveBeenCalled();
    expect(useMoveVaultsDialog().isOpen).toBe(false);
    expect(useCreateVaultDialog().options).toMatchObject({
      step: "CONFIG",
      provider: "EXTERNAL_DRIVE",
    });
  });

  it("reports failed account setup and returns to Guest instead of leaving a spinner", async () => {
    session.hasLocalVaults = false;
    session.ready
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("unavailable"));
    await useAuthDialog().openAuthDialog("login");
    await signIn();
    expect(session.error).toHaveBeenCalledWith("switchError");
    expect(session.set).not.toHaveBeenCalledWith("currentAccountId", "acc");
    expect(session.navigate).toHaveBeenLastCalledWith({
      to: "/$accountId",
      params: { accountId: LOCAL_ACCOUNT_ID },
      replace: true,
    });
    expect(useMoveVaultsDialog().isOpen).toBe(false);
    expect(useCreateVaultDialog().isOpen).toBe(false);
  });

  it("only offers to move local vaults when signing in to an empty account", async () => {
    session.hasOnlineVaults = false;
    await useAuthDialog().openAuthDialog("login");
    await signIn();
    expect(useMoveVaultsDialog()).toMatchObject({
      isOpen: true,
      options: { allVaults: true, toAccountId: "acc" },
    });
    expect(useCreateVaultDialog().isOpen).toBe(false);
  });

  it("prompts for the first vault when both accounts are empty", async () => {
    session.hasOnlineVaults = false;
    session.hasLocalVaults = false;
    await useAuthDialog().openAuthDialog("login");
    await signIn();
    expectCloudBlink();
  });

  it("honors an explicit CloudBlink request even with local vaults to move", async () => {
    session.hasOnlineVaults = false;
    useStartCloudBlink().startCloudBlink();
    await signIn();
    expectCloudBlink();
  });

  it("continues from welcome sign-in to folder selection for an empty account", async () => {
    startOnboarding();
    await useAuthDialog().openAuthDialog("login");
    await signIn();
    expect(useOnboarding().view).toBe("folders");
    expect(useCreateVaultDialog().isOpen).toBe(false);
  });

  it("resumes password setup and keeps selected folders after CloudBlink sign-in", async () => {
    await requestOnboardingCloudBlink();
    await signIn();
    expect(useOnboarding()).toMatchObject({
      view: "password",
      storage: "CLOUDBLINK",
      selection: { "/Photos": true },
    });
    expect(session.navigate).toHaveBeenCalledWith({
      to: "/onboarding/$accountId",
      params: { accountId: "acc" },
      replace: true,
    });
    expect(useCreateVaultDialog().isOpen).toBe(false);
  });

  it("does not advance Storage after the browser dialog was canceled", async () => {
    await requestOnboardingCloudBlink();
    useAuthDialog().setIsOpen(false);
    await signIn();
    expect(useOnboarding().view).toBe("storage");
    expect(session.navigate).not.toHaveBeenCalled();
  });

  it("keeps custom setup local and intact when a canceled login arrives late", async () => {
    await requestOnboardingCloudBlink();
    useAuthDialog().setIsOpen(false);
    const onboarding = useOnboarding();
    onboarding.setStorage("CUSTOM");
    onboarding.selectProvider("EXTERNAL_DRIVE");
    onboarding.submitConfig({ path: "/Volumes/Drive/Backups" });
    onboarding.setView("config");
    await signIn();
    expect(useOnboarding()).toMatchObject({
      view: "config",
      storage: "CUSTOM",
      provider: "EXTERNAL_DRIVE",
      config: { path: "/Volumes/Drive/Backups" },
      selection: { "/Photos": true },
    });
    expect(session.set).not.toHaveBeenCalledWith("currentAccountId", "acc");
    expect(session.navigate).not.toHaveBeenCalled();
    expect(useMoveVaultsDialog().isOpen).toBe(false);
    expect(useCreateVaultDialog().isOpen).toBe(false);
  });

  it("rechecks the storage choice while the online account loads", async () => {
    await requestOnboardingCloudBlink();
    session.ready.mockImplementationOnce(() => {
      useOnboarding().setStorage("CUSTOM");
    });
    await signIn();
    expect(useOnboarding()).toMatchObject({
      view: "storage",
      storage: "CUSTOM",
    });
    expect(session.set).not.toHaveBeenCalledWith("currentAccountId", "acc");
    expect(session.navigate).not.toHaveBeenCalled();
  });

  it("leaves onboarding for an existing account with active vaults", async () => {
    await requestOnboardingCloudBlink();
    session.hasOnlineVaults = true;
    await signIn();
    expect(session.set).toHaveBeenCalledWith("onboarding", {
      startedAt: "2026-01-01",
      completedAt: expect.any(String),
      failedPaths: [],
    });
    expect(session.navigate).toHaveBeenCalledWith({
      to: "/$accountId",
      params: { accountId: "acc" },
    });
    expect(useCreateVaultDialog().isOpen).toBe(false);
    expect(useMoveVaultsDialog().isOpen).toBe(false);
  });
});
