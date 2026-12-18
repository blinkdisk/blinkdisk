import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { BackupFit } from "@desktop/components/subscriptions/backup-fit";
import { getVaultHealth } from "@desktop/lib/backup-health";
import { renderToStaticMarkup } from "react-dom/server";

const check = vi.hoisted(() => vi.fn());
vi.mock("@desktop/hooks/queries/use-backup-health", () => ({
  useBackupHealth: check,
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values: Record<string, string> = {}) =>
      [key, ...Object.values(values)].join(" "),
  }),
}));

describe("CloudBlink size comparison", () => {
  const vaults = [
    { id: "studio", provider: "EXTERNAL_DRIVE", name: "Studio" },
    { id: "archive", provider: "INTERNAL_DRIVE", name: "Archive" },
  ] as ZVaultType[];
  const data = { ...getVaultHealth([]), latest: 1, totalSize: 40_000_000_000 };
  const trial = {
    capacity: 100_000_000_000,
    used: 80_000_000_000,
    trialEndsAt: "2030-01-02",
  };
  const show = vi.fn();

  it("looks up one vault without polling, shows total trial usage and previews a plan without selecting it", () => {
    check.mockReturnValue({ queries: [{ data }] });
    const html = renderToStaticMarkup(
      <BackupFit vaults={vaults} space={trial} onShowPlan={show} />,
    );
    expect(check).toHaveBeenCalledWith([vaults[0]], { watch: false });
    expect(html).not.toContain("ph-no-capture");
    expect(html).toMatch(/<span[^>]*ph-mask[^>]*>Studio<\/span>/);
    expect(html).not.toMatch(/<(div|button)[^>]*ph-mask/);
    expect(html).toContain("trial 120 GB 100 GB");
    expect(html).toContain("over 20 GB");
    expect(html).toContain("withUsage 80 GB 40 GB");
    expect(html).toContain("showPlan 200 GB");
    expect(show).not.toHaveBeenCalled();
  });

  it("hides stale recommendations when the latest metadata request failed", () => {
    check.mockReturnValue({ queries: [{ data, isError: true }] });
    const html = renderToStaticMarkup(
      <BackupFit vaults={vaults} space={trial} onShowPlan={show} />,
    );
    expect(html).toContain("unavailable");
    expect(html).toContain("retry");
    expect(html).not.toContain("showPlan");
  });
});
