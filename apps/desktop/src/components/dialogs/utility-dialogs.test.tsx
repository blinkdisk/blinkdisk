import { AuthDialog } from "@desktop/components/dialogs/auth";
import { MoveVaultsDialog } from "@desktop/components/dialogs/move-vaults";
import { SelectAccountDialog } from "@desktop/components/dialogs/select-account";
import { UpdateDialog } from "@desktop/components/dialogs/update";
import { SidebarUpdateAlert } from "@desktop/components/sidebar/update-alert";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const fixture = vi.hoisted(() => ({
  authPage: "login",
  browserFailed: false,
  accounts: [] as { id: string; name: string; email: string }[],
  vaults: [] as { id: string; name: string; provider: string }[],
  update: {
    available: true,
    phase: "downloading",
    version: "v1.2.3",
    progress: null as {
      percent: number;
      total: number;
      transferred: number;
    } | null,
  },
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  }),
}));
vi.mock("@blinkdisk/ui/dialog", () => {
  const Content = ({ children }: PropsWithChildren) => children;
  return {
    Dialog: ({ children, open }: PropsWithChildren<{ open: boolean }>) =>
      open ? children : null,
    DialogContent: ({
      children,
      className,
    }: PropsWithChildren<{ className: string }>) => (
      <div className={className}>{children}</div>
    ),
    DialogHeader: Content,
    DialogFooter: Content,
    DialogTitle: "h2",
    DialogDescription: "p",
  };
});
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("posthog-js/react", () => ({ usePostHog: () => ({}) }));
vi.mock("@desktop/hooks/state/use-auth-dialog", () => ({
  useAuthDialog: () => ({
    isOpen: true,
    page: fixture.authPage,
    browserFailed: fixture.browserFailed,
  }),
}));
vi.mock("@desktop/hooks/state/use-update-dialog", () => ({
  useUpdateDialog: () => ({ isOpen: true, status: fixture.update }),
}));
vi.mock("@desktop/hooks/state/use-select-account-dialog", () => ({
  useSelectAccountDialog: () => ({
    isOpen: true,
    options: { onSelect: vi.fn() },
  }),
}));
vi.mock("@desktop/hooks/state/use-move-vaults-dialog", () => ({
  useMoveVaultsDialog: () => ({
    isOpen: true,
    options: { allVaults: true, toAccountId: "online" },
  }),
}));
vi.mock("@desktop/hooks/queries/use-account-list", () => ({
  useAccountList: () => ({ accounts: fixture.accounts }),
}));
vi.mock("@desktop/hooks/mutations/use-move-vaults", () => ({
  useMoveVaults: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@desktop/hooks/use-reactivity", () => ({
  useReactivity: () => fixture.vaults,
}));
vi.mock("@desktop/lib/db", () => ({}));
vi.mock("@desktop/hooks/use-email-visibility", () => ({
  useEmailVisibility: () => ({ isEmailVisible: true }),
}));

describe("desktop utility dialogs", () => {
  beforeEach(() => {
    fixture.authPage = "login";
    fixture.browserFailed = false;
    fixture.accounts = [];
    fixture.vaults = [];
    fixture.update.progress = null;
    fixture.update.available = true;
    fixture.update.phase = "downloading";
  });

  it.each(["login", "register"])("identifies the browser %s flow", (page) => {
    fixture.authPage = page;
    const markup = renderToStaticMarkup(<AuthDialog />);
    expect(markup).not.toMatch(/ph-no-capture|ph-mask/);
    expect(markup).toContain(`${page}.title`);
    expect(markup).toContain(`${page}.description`);
    expect(markup).toContain("waiting.title");
    expect(markup).toContain("paste");
  });

  it("offers a browser retry without a misleading waiting indicator on failure", () => {
    fixture.browserFailed = true;
    const markup = renderToStaticMarkup(<AuthDialog />);
    expect(markup).toContain("error.browserFailed.title");
    expect(markup).not.toContain("waiting.title");
    expect(markup).toContain("reopen");
  });

  it("offers a way back when no accounts are available", () => {
    const markup = renderToStaticMarkup(<SelectAccountDialog />);
    expect(markup).toContain("empty.title");
    expect(markup).toContain("close");
    expect(markup).not.toContain("radiogroup");
  });

  it("keeps all account options available and requires a choice", () => {
    fixture.accounts = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      name: `Account ${i}`,
      email: `account${i}@example.test`,
    }));
    const markup = renderToStaticMarkup(<SelectAccountDialog />);
    expect(markup).not.toContain("ph-no-capture");
    expect(markup).not.toMatch(/<(?:div|button|label)[^>]*ph-mask/);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>Account 19<\/span>/);
    expect(markup).toMatch(
      /<span[^>]*ph-mask[^>]*>account19@example\.test<\/span>/,
    );
    expect(markup).toMatch(
      /<button[^>]* disabled=""[^>]*>[^<]*<span[^>]*>select/,
    );
  });

  it("prevents moving an empty selection and ignores unavailable accounts", () => {
    const markup = renderToStaticMarkup(<MoveVaultsDialog />);
    expect(markup).toContain("empty");
    expect(markup).toContain("selectAccount");
    expect(markup).toMatch(
      /<button[^>]* disabled=""[^>]*>[^<]*<span[^>]*>submit/,
    );
  });

  it("shows a local vault count and requires a valid destination before moving", () => {
    fixture.vaults = Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      name: `Vault ${i}`,
      provider: "INTERNAL_DRIVE",
    }));
    const missingDestination = renderToStaticMarkup(<MoveVaultsDialog />);
    expect(missingDestination).toContain("Vault 11");
    expect(missingDestination).toContain("selected 12 12");
    expect(missingDestination).toMatch(
      /<button[^>]* disabled=""[^>]*>[^<]*<span[^>]*>submit/,
    );

    fixture.accounts = [
      { id: "online", name: "Alex", email: "alex@example.test" },
    ];
    const ready = renderToStaticMarkup(<MoveVaultsDialog />);
    expect(ready).not.toContain("ph-no-capture");
    expect(ready).not.toMatch(/<(?:div|button|label)[^>]*ph-mask/);
    expect(ready).toMatch(/<span[^>]*ph-mask[^>]*>Alex<\/span>/);
    expect(ready).toMatch(/<span[^>]*ph-mask[^>]*>Vault 11<\/span>/);
    expect(ready).toContain("local.name");
    expect(ready).toContain("providers.INTERNAL_DRIVE.name");
    expect(ready).not.toContain(' disabled=""');
  });

  it("shows a real transfer size and clamps update progress", () => {
    fixture.update.progress = {
      percent: 101,
      transferred: 10_000_000,
      total: 10_000_000,
    };
    const markup = renderToStaticMarkup(<UpdateDialog />);
    expect(markup).toContain("version 1.2.3");
    expect(markup).toContain("transferred 10 MB 10 MB");
    expect(markup).toContain('aria-valuenow="100"');
    expect(markup).not.toContain("install");
  });

  it("waits for measurements instead of showing a false percentage", () => {
    const markup = renderToStaticMarkup(<UpdateDialog />);
    expect(markup).toContain("preparing");
    expect(markup).not.toContain('role="progressbar"');
  });

  it("uses byte counts as a fallback and ignores invalid sizes", () => {
    fixture.update.progress = {
      percent: Number.NaN,
      transferred: 50,
      total: 200,
    };
    expect(renderToStaticMarkup(<UpdateDialog />)).toContain(
      'aria-valuenow="25"',
    );
    fixture.update.progress.transferred = Number.NaN;
    expect(renderToStaticMarkup(<UpdateDialog />)).toContain("preparing");
    fixture.update.progress.percent = 30;
    const markup = renderToStaticMarkup(<UpdateDialog />);
    expect(markup).toContain('aria-valuenow="30"');
    expect(markup).not.toContain("transferred");
    expect(markup).not.toContain("NaN");
  });

  it.each([
    "checking",
    "downloading",
    "ready",
    "error",
    "installing",
  ])("only offers valid actions while an update is %s", (phase) => {
    fixture.update.phase = phase;
    const markup = renderToStaticMarkup(<UpdateDialog />);
    expect(markup).toContain(`${phase}.title`);
    expect(markup.includes(">install<")).toBe(phase === "ready");
    expect(markup.includes(">retry<")).toBe(phase === "error");
    expect(markup.includes(">manual<")).toBe(phase !== "installing");

    const alert = renderToStaticMarkup(<SidebarUpdateAlert />);
    expect(alert).toContain('role="status"');
    expect(alert).toContain(`title.${phase}`);
    expect(alert).toContain("description 1.2.3");
  });

  it("hides both update surfaces when the release is withdrawn", () => {
    fixture.update.available = false;
    expect(renderToStaticMarkup(<UpdateDialog />)).toBe("");
    expect(renderToStaticMarkup(<SidebarUpdateAlert />)).toBe("");
  });
});
