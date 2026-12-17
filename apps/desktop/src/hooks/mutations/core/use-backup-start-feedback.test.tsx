import { useBackupStartFeedback } from "@desktop/hooks/mutations/core/use-backup-start-feedback";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { getBackupStartCoordinator } from "@desktop/lib/backup-start-latch";
import { renderToStaticMarkup } from "react-dom/server";

const mutate = vi.hoisted(() => vi.fn());
const pause = vi.hoisted(() => vi.fn());
vi.mock("@desktop/hooks/use-backup-pause", () => ({
  useBackupPause: pause,
}));
vi.mock("@desktop/hooks/mutations/core/use-start-backup", () => ({
  useStartBackup: () => ({ mutate, isPending: false }),
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: "drive" }),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));

const active = {
  id: "documents",
  source: { path: "/documents" },
  status: "IDLE",
} as CoreSourceItem;
const paused = {
  ...active,
  id: "music",
  source: { ...active.source, path: "/music" },
  status: "PAUSED",
  policyPaused: true,
} as const;
const coordinator = getBackupStartCoordinator("drive");

function renderFeedback(options: Parameters<typeof useBackupStartFeedback>[0]) {
  let action!: ReturnType<typeof useBackupStartFeedback>;
  function Probe() {
    action = useBackupStartFeedback(options);
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return action;
}

afterEach(() => {
  coordinator.release();
  mutate.mockReset();
  pause.mockReset();
});

it("blocks individual starts from the source list or history, even with stale status", () => {
  for (const status of ["PAUSED", "IDLE", "REMOTE"] as const) {
    const action = renderFeedback({ source: { ...paused, status } });
    expect(action.canStartBackup).toBe(false);
    action.startBackup({ path: paused.source.path });
  }
  expect(mutate).not.toHaveBeenCalled();
  expect(coordinator.get()).toBe(false);
});

it("omits paused sources from the vault’s start guard while allowing other backups", () => {
  const action = renderFeedback({ sources: [active, paused] });
  expect(action.canStartBackup).toBe(true);
  action.startBackup({ path: paused.source.path });
  expect(mutate).not.toHaveBeenCalled();
  action.startBackup({});
  const secondControl = renderFeedback({ sources: [active, paused] });
  secondControl.startBackup({});
  expect(mutate).toHaveBeenCalledExactlyOnceWith({});
  coordinator.settle();
  expect(coordinator.get()).toBe(true);
  coordinator.observe([{ ...active, status: "UPLOADING" }]);
  expect(coordinator.get()).toBe(false);
});

it("blocks bulk starts when the device is paused even though the source is idle", () => {
  pause.mockReturnValue({ data: { until: "indefinite" }, loading: false });
  const action = renderFeedback({ sources: [active] });
  expect(action.canStartBackup).toBe(false);
  action.startBackup({});
  expect(mutate).not.toHaveBeenCalled();
  expect(coordinator.get()).toBe(false);
});

it("blocks bulk starts for an entirely paused vault or a manually paused source", () => {
  for (const sources of [
    [paused],
    [active, { ...paused, policyPaused: false }],
  ]) {
    const action = renderFeedback({ sources });
    expect(action.canStartBackup).toBe(false);
    action.startBackup({});
  }
  expect(mutate).not.toHaveBeenCalled();
});
