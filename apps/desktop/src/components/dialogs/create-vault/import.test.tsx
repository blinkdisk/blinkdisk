import { i18n } from "@blinkdisk/utils/i18n";
import { generateId } from "@blinkdisk/utils/id";
import type { CreateVaultConfigProps } from "@desktop/components/dialogs/create-vault/config";
import { CreateVaultDialog } from "@desktop/components/dialogs/create-vault/index";
import { OnboardingConfig } from "@desktop/components/onboarding/steps/custom-storage";
import {
  hasVaultSetupDraft,
  useCreateVaultDialog,
} from "@desktop/hooks/state/use-create-vault-dialog";
import {
  resetOnboarding,
  useOnboarding,
} from "@desktop/hooks/state/use-onboarding";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import vaultTranslations from "../../../../../../locales/en/vault.json";

const { exitOnboarding, create, session } = vi.hoisted(() => ({
  exitOnboarding: vi.fn(),
  create: vi.fn(),
  session: {
    accountId: "local",
    accounts: [] as { id: string; name: string; email: string }[],
    vaults: [] as { id: string; name: string; provider: string }[],
    sync: { isPending: false, isFetching: false, isError: false },
    isEmailVisible: true,
  },
}));

let configStep: CreateVaultConfigProps;
let dialog: ReturnType<typeof useCreateVaultDialog>;
let onboarding: ReturnType<typeof useOnboarding>;

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values?: { account?: string }) =>
      values?.account ? `${key} ${values.account}` : key,
  }),
}));
vi.mock("@blinkdisk/ui/dialog", () => ({
  Dialog: ({ children }: { children: ReactNode }) => children,
  DialogContent: ({
    children,
    className,
  }: {
    children: ReactNode;
    className: string;
  }) => <div className={className}>{children}</div>,
  DialogHeader: "header",
  DialogTitle: "h2",
  DialogDescription: "p",
}));
vi.mock("@desktop/hooks/mutations/use-create-vault", () => ({
  useCreatingVault: () => false,
  useCreateVault: () => ({ mutateAsync: create, isPending: false }),
}));
vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({ data: session.vaults }),
}));
vi.mock("@desktop/hooks/queries/use-account-list", () => ({
  useAccountList: () => ({ accounts: session.accounts }),
}));
vi.mock("@desktop/hooks/use-email-visibility", () => ({
  useEmailVisibility: () => ({ isEmailVisible: session.isEmailVisible }),
}));
vi.mock("@desktop/hooks/use-auth", () => ({ useAuth: () => ({}) }));
vi.mock("@desktop/hooks/state/use-auth-dialog", () => ({
  useAuthDialog: () => ({ openAuthDialog: vi.fn() }),
}));
vi.mock("@desktop/lib/db", () => ({ getVaultCollection: vi.fn() }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: () => session.sync,
}));
vi.mock("@desktop/components/dialogs/create-vault/config", () => ({
  CreateVaultConfig: (props: CreateVaultConfigProps) => {
    configStep = props;
    return null;
  },
}));
vi.mock("@desktop/components/dialogs/create-vault/variant", () => ({
  CreateVaultVariant: () => null,
}));
vi.mock("@desktop/components/dialogs/create-vault/details", () => ({
  CreateVaultDetails: () => "new vault form",
}));
vi.mock("@desktop/components/artwork", () => ({ Artwork: () => null }));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({
    accountId: session.accountId,
    isOnlineAccount: session.accountId !== "local",
  }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@desktop/components/onboarding/step", () => ({
  OnboardingHeading: () => null,
  OnboardingSection: "section",
}));
vi.mock("@desktop/hooks/use-onboarding-exit", () => ({
  useOnboardingExit: () => ({ exitOnboarding }),
}));

function renderDialog() {
  function Probe() {
    dialog = useCreateVaultDialog();
    onboarding = useOnboarding();
    return dialog.isOpen ? <CreateVaultDialog /> : null;
  }
  return renderToStaticMarkup(<Probe />);
}

const config = { path: "/existing" };
const repoId = btoa("existing");

beforeAll(() => {
  i18n.addResourceBundle("en", "vault", vaultTranslations);
});

beforeEach(() => {
  vi.clearAllMocks();
  session.accountId = "local";
  session.accounts = [];
  session.vaults = [];
  session.isEmailVisible = true;
  session.sync = { isPending: false, isFetching: false, isError: false };
  renderDialog();
});
afterEach(() => {
  resetOnboarding();
  dialog.setIsOpen(false);
  dialog.resetOptions();
});

it("shows both supported backup formats with their logos in the import title", () => {
  dialog.openImportVault();
  const title = renderDialog().match(/<h2\b[^>]*>(.*?)<\/h2>/s)?.[1];
  expect(title).toContain("kopia.svg");
  expect(title).toContain("<svg");
  expect(title?.replace(/<[^>]+>/g, "")).toBe("Import from Kopia or BlinkDisk");
});

it("offers CloudBlink sign-in alongside custom storage without falling back to creation", () => {
  dialog.openImportVault();
  const providers = renderDialog();
  expect(hasVaultSetupDraft()).toBe(true);
  expect(providers).toContain("providers.INTERNAL_DRIVE.name");
  expect(providers).toContain("signInHint");
  expect(providers).toContain("vault:providers.CLOUDBLINK.name");
  expect(providers).not.toContain('aria-label="back"');
  dialog.setOptions({ step: "CONFIG", provider: "INTERNAL_DRIVE" });
  renderDialog();
  expect(configStep.importOnly).toBe(true);
  configStep.onSubmit(config);
  renderDialog();
  expect(dialog.options.step).toBe("CONFIG");
  expect(create).not.toHaveBeenCalled();
});

it("keeps the CloudBlink shortcut out of ordinary custom storage setup", () => {
  dialog.openCreateVault({ step: "PROVIDER" });
  const providers = renderDialog();
  expect(providers).not.toContain("CLOUDBLINK");
  expect(providers).not.toContain("Kopia");
  expect(providers).not.toContain("signInHint");
});

it("offers saved accounts and browser login, excluding the current account", () => {
  session.accounts = [
    { id: "first", name: "Alex", email: "alex@example.com" },
    { id: "other", name: "Sam", email: "sam@example.com" },
  ];
  dialog.openImportVault();
  expect(renderDialog()).toContain("choose");
  session.accountId = "first";
  expect(renderDialog()).toContain(
    '<span class="ph-mask">empty alex@example.com</span>',
  );
  dialog.setOptions({ step: "CLOUD_ACCOUNTS" });
  const picker = renderDialog();
  expect(picker).toContain("Sam");
  expect(picker).not.toContain("Alex");
  expect(picker).toContain("another");
});

it("lists only CloudBlink vaults, including earlier provider names, and respects hidden email", () => {
  session.accountId = "first";
  session.accounts = [{ id: "first", name: "Alex", email: "alex@example.com" }];
  session.isEmailVisible = false;
  session.vaults = [
    { id: "1", name: "Personal", provider: "CLOUDBLINK" },
    { id: "2", name: "Archive", provider: "BLINKDISK_CLOUD" },
    { id: "3", name: "Other", provider: "WEBDAV" },
  ];
  dialog.openImportVault();
  const options = renderDialog();
  expect(options).toContain('<span class="ph-mask">linked Alex</span>');
  expect(options).not.toContain("alex@example.com");
  dialog.setOptions({ step: "CLOUD_VAULTS" });
  const picker = renderDialog();
  expect(picker).not.toContain("ph-no-capture");
  expect(picker).not.toMatch(/<button[^>]*ph-mask/);
  expect(picker).toMatch(/<span[^>]*ph-mask[^>]*>Personal<\/span>/);
  expect(picker).toMatch(/<span[^>]*ph-mask[^>]*>Archive<\/span>/);
  expect(picker).not.toContain("Other");
  expect(picker).not.toContain("alex@example.com");
  expect(picker).toContain("switch");
});

it("only reports an empty account after a successful sync", () => {
  session.accountId = "first";
  dialog.openImportVault();
  session.sync.isFetching = true;
  expect(renderDialog()).toContain("checking current");
  session.sync.isFetching = false;
  session.sync.isError = true;
  expect(renderDialog()).toContain("failed current");
  dialog.setOptions({ step: "CLOUD_VAULTS" });
  expect(renderDialog()).toContain("retry");
  expect(renderDialog()).not.toContain("empty current");
  session.sync.isError = false;
  expect(renderDialog()).toContain("empty current");
});

it.each([
  true,
  false,
])("asks only for the existing password when a vault is found (explicit import %s)", (explicit) => {
  dialog.openCreateVault({
    step: "CONFIG",
    provider: "INTERNAL_DRIVE",
    importOrigin: explicit ? "direct" : undefined,
  });
  renderDialog();
  configStep.onSubmit(config, repoId);
  const html = renderDialog();
  expect(dialog.options.importRepoId).toBe(repoId);
  expect(html).not.toContain("ph-no-capture");
  expect(html.match(/ph-mask/g)).toHaveLength(1);
  expect(html).toContain('<bdi class="ph-mask">/existing</bdi>');
  expect(html).toContain("unlock");
  expect(html).toContain("maintenanceKeep");
  expect(html).not.toContain("maintenanceEnabled");
  expect(html).toContain('title="/existing"');
  expect(html).toContain('aria-label="vault:createDialog.back"');
  expect(html.match(/type="password"/g)).toHaveLength(1);
  expect(html).toContain('autoComplete="current-password"');
  expect(html).not.toContain("new vault form");
  expect(create).not.toHaveBeenCalled();
});

it.each([
  generateId("Vault"),
  "strg_AbC0123456789xyzDEFGH",
  "vlt_AbC0123456789xyzDEFGH",
])("keeps settings when re-importing BlinkDisk vault %s", (original) => {
  dialog.openCreateVault({
    step: "UNLOCK",
    provider: "INTERNAL_DRIVE",
    config,
    importRepoId: btoa(original),
    importOrigin: "direct",
  });
  const html = renderDialog();
  expect(html).toContain("maintenanceExisting");
  expect(html).not.toContain("maintenanceKeep");
  expect(html).not.toContain('role="checkbox"');
});

it("keeps credentials out of the location shown when unlocking web storage", () => {
  dialog.openCreateVault({
    step: "UNLOCK",
    provider: "WEBDAV",
    config: {
      url: "https://example.test/backups?token=private",
      password: "private-webdav-key",
    },
    importRepoId: repoId,
    importOrigin: "direct",
  });
  const html = renderDialog();
  expect(html).toContain("vault:providers.WEBDAV.name");
  expect(html).not.toMatch(/ph-no-capture|ph-mask/);
  expect(html).not.toContain("private");
  expect(html).not.toContain("example.test");
});

it("still opens the new vault form for empty storage during creation", () => {
  dialog.openCreateVault({ step: "CONFIG", provider: "INTERNAL_DRIVE" });
  renderDialog();
  configStep.onSubmit(config);
  expect(renderDialog()).toContain("new vault form");
});

it("does not apply previously selected onboarding folders to a discovered repository", () => {
  const folder = "/selected-before-import";
  onboarding.addFolder(folder);
  onboarding.selectProvider("INTERNAL_DRIVE");
  renderToStaticMarkup(<OnboardingConfig />);
  configStep.onSubmit(config, repoId);
  expect(renderDialog()).toContain("selection");
  expect(onboarding.selection[folder]).toBe(true);
  expect(onboarding.customPaths).toEqual([folder]);
  expect(onboarding.view).toBe("config");
  expect(onboarding.config).toBeUndefined();
  expect(dialog.options).toEqual({
    step: "UNLOCK",
    provider: "INTERNAL_DRIVE",
    config,
    importRepoId: repoId,
    importOrigin: "onboardingConfig",
  });
  expect(create).not.toHaveBeenCalled();
  expect(exitOnboarding).not.toHaveBeenCalled();
});
