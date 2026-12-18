import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { HomeActions } from "@desktop/components/accounts/home-actions";
import type { PropsWithChildren, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Action = PropsWithChildren<{ onClick?: () => void; variant?: string }>;

const mocks = vi.hoisted(() => ({
  buttons: vi.fn(),
  choices: vi.fn(),
  navigate: vi.fn(),
  backUpAll: vi.fn(),
  hasSources: true,
  isBusy: false,
}));

vi.mock("@desktop/hooks/mutations/core/use-home-backup", () => ({
  useHomeBackup: () => mocks,
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/ui/button", () => ({
  Button: (props: Action) => {
    mocks.buttons(props);
    return props.children;
  },
}));
vi.mock("@blinkdisk/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: PropsWithChildren) => children,
  DropdownMenuTrigger: ({ render }: { render: ReactNode }) => render,
  DropdownMenuContent: ({
    children,
    className,
  }: PropsWithChildren<{ className: string }>) => (
    <div className={className}>{children}</div>
  ),
  DropdownMenuItem: (props: Action) => {
    mocks.choices(props);
    return props.children;
  },
}));

const vaults = [
  { id: "local", name: "USB", provider: "EXTERNAL_DRIVE" },
  { id: "cloud", name: "Off-site", provider: "CLOUDBLINK" },
] as ZVaultType[];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasSources = true;
  mocks.isBusy = false;
});

it("offers the existing add dialog directly when there is just one vault and no backups", () => {
  mocks.hasSources = false;
  const html = renderToStaticMarkup(
    <HomeActions
      vaults={vaults.slice(0, 1)}
      queries={[]}
      localOnly
      network={false}
    />,
  );
  expect(html).toContain("overview.sources.addSource");
  expect(html).not.toContain("overview.sources.backupAll");
  expect(mocks.choices).not.toHaveBeenCalled();
  expect(mocks.buttons.mock.calls[0]?.[0].variant).toBe("default");
  mocks.buttons.mock.calls[0]?.[0].onClick();
  expect(mocks.navigate).toHaveBeenCalledWith({
    to: "/$accountId/$vaultId",
    params: { vaultId: "local" },
    search: { addSource: true },
  });
});

it("lets people choose the destination before opening the dialog and keeps backup primary", () => {
  const html = renderToStaticMarkup(
    <HomeActions vaults={vaults} queries={[]} localOnly={false} network />,
  );
  expect(html).toContain("lucide-plus");
  expect(html).not.toContain("lucide-chevron-down");
  expect(html).toMatch(/home.chooseVault.*USB.*Off-site/);
  expect(html).not.toMatch(/ph-no-capture|<div[^>]*ph-mask/);
  expect(html).toMatch(/<span[^>]*ph-mask[^>]*>USB<\/span>/);
  expect(html).toMatch(/<span[^>]*ph-mask[^>]*>Off-site<\/span>/);
  expect(mocks.buttons.mock.calls[0]?.[0].variant).toBe("secondary");
  expect(mocks.navigate).not.toHaveBeenCalled();
  mocks.choices.mock.calls[1]?.[0].onClick();
  expect(mocks.navigate).toHaveBeenCalledWith({
    to: "/$accountId/$vaultId",
    params: { vaultId: "cloud" },
    search: { addSource: true },
  });
  mocks.buttons.mock.calls[1]?.[0].onClick();
  expect(mocks.backUpAll).toHaveBeenCalledOnce();
});

it("disables the backup button while waiting for the engine", () => {
  mocks.isBusy = true;
  const html = renderToStaticMarkup(
    <HomeActions vaults={vaults} queries={[]} localOnly={false} network />,
  );
  expect(html).toContain("overview.sources.running");
  expect(mocks.buttons.mock.calls[1]?.[0].disabled).toBe(true);
});
