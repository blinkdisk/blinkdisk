import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { VaultCard } from "@desktop/components/vaults/card";
import { getVaultHealth } from "@desktop/lib/backup-health";
import type { RawSource } from "@desktop/lib/source";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className }: PropsWithChildren<{ className: string }>) => (
    <a href="/vault" className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ status: "RUNNING", isError: false }),
}));

const vault = {
  id: "local",
  name: "This computer",
  provider: "INTERNAL_DRIVE",
} as ZVaultType;
const profile = { deviceName: "laptop", userName: "alex" };
const active: RawSource = {
  source: { host: "laptop", userName: "alex", path: "/documents" },
  status: "IDLE",
  schedule: { runMissed: false },
  currentTask: "",
  currentTaskStatus: "SUCCESS",
};
const paused: RawSource = {
  ...active,
  source: { ...active.source, path: "/music" },
  status: "PAUSED",
  policyPaused: true,
};

function renderCard(...sources: RawSource[]) {
  return renderToStaticMarkup(
    <VaultCard
      vault={vault}
      health={getVaultHealth(sources, profile)}
      unavailable={false}
    />,
  );
}

it("masks only the vault name in replay, leaving the provider and status visible", () => {
  const markup = renderCard(active);
  expect(markup).not.toContain("ph-no-capture");
  expect(markup.match(/ph-mask/g)).toHaveLength(1);
  expect(markup).toMatch(/<h3[^>]*ph-mask[^>]*>This computer<\/h3>/);
  expect(markup).toContain("providers.INTERNAL_DRIVE.name");
  expect(markup).toContain("status.RUNNING");
});

it("keeps a vault active if only some local sources are paused", () => {
  expect(renderCard(paused, active)).toContain("status.RUNNING");
  expect(renderCard(paused, { ...active, status: "UPLOADING" })).toContain(
    "status.UPLOADING",
  );
});

it("only counts this vault's local sources when checking for a pause", () => {
  const remote: RawSource = {
    ...active,
    source: { ...active.source, host: "desktop" },
    status: "REMOTE",
  };
  expect(renderCard(paused, remote)).toContain("status.PAUSED");
  expect(renderCard({ ...remote, policyPaused: true })).toContain(
    "status.RUNNING",
  );
  expect(renderCard()).toContain("status.RUNNING");
});
