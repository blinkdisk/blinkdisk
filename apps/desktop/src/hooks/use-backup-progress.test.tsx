import { useBackupProgress } from "@desktop/hooks/use-backup-progress";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({ selected: [] as string[] }));
vi.mock("@desktop/hooks/queries/use-onboarding-folders", () => ({
  useOnboardingFolders: () => ({
    selected: state.selected.map((path) => ({ path, selected: true })),
    sizes: {},
  }),
}));
vi.mock("@desktop/hooks/state/use-onboarding", () => ({
  useOnboarding: () => ({
    view: "password",
    firstBackup: { status: "STARTED", stage: "UPLOAD" },
  }),
}));
vi.mock("@desktop/hooks/use-app-storage", () => ({
  useAppStorage: () => [{ startedAt: "2026-01-01", vaultId: "vault" }],
}));
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({ data: { id: "vault", status: "ACTIVE" } }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ status: "RUNNING" }),
}));
vi.mock("@desktop/hooks/use-local-profile", () => ({
  useLocalProfile: () => ({ localHostName: "host", localUserName: "user" }),
}));
vi.mock("@desktop/hooks/queries/core/use-source-list", () => ({
  useSourceList: () => ({
    data: [
      {
        status: "IDLE",
        source: { path: "C:\\Photos" },
        lastSnapshot: { stats: { totalSize: 64, fileCount: 1 } },
      },
    ],
  }),
}));

function Progress() {
  return useBackupProgress().view;
}

it("waits for distinct selected folders and counts equivalent paths once", () => {
  state.selected = ["C:\\Photos", "c:/photos/", "C:/Work/../Photos"];
  expect(renderToStaticMarkup(<Progress />)).toBe("DONE");
  state.selected.push("C:\\Documents");
  expect(renderToStaticMarkup(<Progress />)).toBe("STARTING");
});
