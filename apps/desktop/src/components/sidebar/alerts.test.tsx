import { StorageCard } from "@desktop/components/accounts/storage-card";
import { SidebarTrialAlert } from "@desktop/components/sidebar/trial-alert";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@desktop/hooks/queries/use-space", () => ({
  useSpace: () => ({ data: { used: 25_000_000, capacity: 100_000_000 } }),
}));
vi.mock("@desktop/hooks/state/use-upgrade-dialog", () => ({
  useUpgradeDialog: () => ({ openUpgradeDialog: vi.fn() }),
}));
vi.mock("@desktop/hooks/use-relative-time", () => ({
  useRelativeTime: () => "soon",
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className }: PropsWithChildren<{ className: string }>) => (
    <a href="/cloudblink" className={className}>
      {children}
    </a>
  ),
}));

it("blocks the sidebar storage amount and usage bar from replay", () => {
  const markup = renderToStaticMarkup(<StorageCard />);
  expect(markup).toMatch(
    /<a[^>]*ph-no-capture ph-mask[^>]*>.*width:25%.*>amount<.*<\/a>/,
  );
});

it.each([
  [0, "default"],
  [50, "warn"],
  [75, "destructive"],
] as const)("shows the trial action at %i%% elapsed with the %s variant", (elapsed, variant) => {
  const now = vi.spyOn(Date, "now").mockReturnValue(elapsed);
  onTestFinished(() => now.mockRestore());
  const markup = renderToStaticMarkup(
    <SidebarTrialAlert
      capacity={100_000_000}
      trialStartedAt={new Date(0)}
      trialEndsAt={new Date(100)}
    />,
  );
  expect(markup).toMatch(/<div[^>]*ph-no-capture ph-mask/);
  expect(markup).toContain(`data-button-variant="${variant}"`);
});
