// @vitest-environment jsdom

import { SidebarProvider } from "@blinkdisk/ui/sidebar";
import { AccountHome } from "@desktop/components/accounts/home";
import { Sidebar } from "@desktop/components/sidebar";
import {
  getVaultHealth,
  summarizeBackupHealth,
} from "@desktop/lib/backup-health";
import { mount } from "@desktop/test/mount";
import type { PropsWithChildren } from "react";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "work" }),
  useRouterState: () => "overview",
  Link: ({ children, className }: PropsWithChildren<{ className: string }>) => (
    <a href="/vault" className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@desktop/hooks/queries/use-account", () => ({
  useAccount: () => ({
    data: { name: "Alex Green", email: "alex@example.com" },
  }),
}));
vi.mock("@desktop/hooks/queries/use-vault-list", () => ({
  useVaultList: () => ({
    data: [{ id: "drive", name: "Home", provider: "INTERNAL_DRIVE" }],
  }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ status: "RUNNING" }),
}));
vi.mock("@desktop/hooks/queries/use-backup-health", () => ({
  useBackupHealth: () => {
    const data = getVaultHealth([]);
    data.recent.push({
      id: "docs",
      type: "directory",
      name: "Settings",
      emoji: "📚",
      path: "/private/path",
      time: Date.now(),
      size: 2_000_000,
      policyPaused: true,
    });
    const queries = [{ data, isPending: false, isError: false }];
    return { queries, summary: summarizeBackupHealth(queries) };
  },
}));
vi.mock("@desktop/hooks/mutations/use-sync", () => ({ useSync: () => ({}) }));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: () => [false],
}));
vi.mock("@desktop/hooks/use-theme", () => ({
  useTheme: () => ({ dark: false }),
}));
vi.mock("@desktop/components/accounts/home-actions", () => ({
  HomeActions: () => null,
}));
vi.mock("@desktop/components/accounts/select-dropdown", () => ({
  AccountSelectDropdown: ({ children }: PropsWithChildren) => children,
}));
vi.mock("@desktop/components/sidebar/alerts", () => ({
  SidebarAlerts: () => null,
}));
vi.mock("@desktop/components/sidebar/restores", () => ({
  SidebarRestores: () => null,
}));

it("masks private labels in navigation, vault cards and recent backups without hiding their controls or statistics", async () => {
  const { container } = await mount(
    <SidebarProvider>
      <Sidebar />
      <AccountHome />
    </SidebarProvider>,
  );
  expect(container.querySelector(".ph-no-capture")).toBeNull();
  const masked = Array.from(
    container.querySelectorAll(".ph-mask"),
    (node) => node.textContent,
  );
  expect(masked).toEqual([
    "Home",
    "AG",
    "Alex Green",
    "alex@example.com",
    "Home",
    "📚",
    "Settings",
    "Home",
  ]);
  expect(container.textContent).toContain("links.home");
  expect(container.textContent).toContain("home.createVault");
  const row = container.querySelector("time")?.closest("a");
  expect(row?.textContent).toContain("status.PAUSED");
  expect(row?.textContent).toContain("2 MB");
});
