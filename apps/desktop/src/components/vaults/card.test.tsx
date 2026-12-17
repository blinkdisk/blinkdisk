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
  Link: ({ children }: PropsWithChildren) => children,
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
