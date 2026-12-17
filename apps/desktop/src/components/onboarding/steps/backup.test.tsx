import { OnboardingBackup } from "@desktop/components/onboarding/steps/backup";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import type { FirstBackupStage } from "@desktop/hooks/state/use-onboarding";
import {
  type BackupView,
  type FirstBackupStatus,
  summarizeBackup,
} from "@desktop/lib/onboarding";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  view: "STARTING" as BackupView,
  status: "STARTED" as FirstBackupStatus,
  stage: "UPLOAD" as FirstBackupStage,
  statusUnavailable: false,
  failedPaths: [] as string[],
  sources: [] as CoreSourceItem[],
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: (namespace: string) => ({
    t: (key: string) => `${namespace}.${key}`,
  }),
}));
vi.mock("@desktop/components/artwork", () => ({ Artwork: () => null }));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@desktop/components/sources/card", () => ({ SourceCard: () => null }));
vi.mock("@desktop/hooks/state/use-onboarding", () => ({
  useOnboarding: () => ({
    firstBackup: { status: state.status, stage: state.stage },
  }),
}));
vi.mock("@desktop/components/onboarding/progress", () => ({
  useOnboardingProgress: () => ({
    view: state.view,
    restored: state.status === "IDLE",
    profile: { deviceName: "laptop", userName: "sam" },
    failedPaths: state.failedPaths,
    statusUnavailable: state.statusUnavailable,
    folderSelection: {
      selected: [{ path: "/photos", name: "Photos", selected: true }],
    },
    backup: summarizeBackup(state.sources),
  }),
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: "vault" }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ isLocalAccount: true }),
}));
vi.mock("@desktop/hooks/state/use-auth-dialog", () => ({
  useAuthDialog: () => ({}),
}));
vi.mock("@desktop/hooks/use-first-backup", () => ({
  useFirstBackup: () => ({}),
}));
vi.mock("@desktop/hooks/use-onboarding-exit", () => ({
  useOnboardingExit: () => ({}),
}));
vi.mock("@desktop/hooks/mutations/core/use-start-backup", () => ({
  useStartBackup: () => ({ isSuccess: true, isPending: false }),
}));

describe("first backup screens", () => {
  beforeEach(() => {
    state.view = "STARTING";
    state.status = "STARTED";
    state.stage = "UPLOAD";
    state.statusUnavailable = false;
    state.failedPaths = [];
    state.sources = [];
  });

  it("keeps the first upload pending until progress actually arrives", () => {
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain('aria-current="step"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain("backup.starting.steps.UPLOAD");
    expect(markup).not.toContain("backup.done.title");
  });

  it("names folders that could not be added and offers an in-place retry", () => {
    state.view = "ERROR";
    state.status = "ERROR";
    state.stage = "FOLDERS";
    state.failedPaths = ["/photos"];
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain("backup.error.steps.FOLDERS");
    expect(markup).toContain("photos");
    expect(markup).toContain("backup.folder.NOT_ADDED");
    expect(markup).toContain("backup.error.retry");
    expect(markup).toContain("backup.open");
  });

  it("offers a retry for an explicitly saved folder after reopening", () => {
    state.view = "ISSUE";
    state.status = "IDLE";
    state.failedPaths = ["/photos"];
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain("backup.issue.access");
    expect(markup).toContain("backup.error.retry");
    expect(markup).toContain("backup.open");
  });

  it("never offers a retry for default suggestions after reopening an empty vault", () => {
    state.view = "ERROR";
    state.status = "IDLE";
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).not.toContain("backup.error.retry");
    expect(markup).toContain("backup.open");
  });

  it("offers a status check when a progress request fails", () => {
    state.view = "ERROR";
    state.statusUnavailable = true;
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain("backup.error.status");
    expect(markup).toContain("backup.error.retry");
    expect(markup).not.toContain("backup.error.steps.UPLOAD");
  });

  it("keeps a paused job resumable after a previous start request", () => {
    state.view = "PAUSED";
    state.status = "IDLE";
    state.sources = [
      {
        id: "sam@laptop:/work",
        type: "directory",
        source: { host: "laptop", userName: "sam", path: "/work" },
        schedule: { runMissed: false },
        status: "IDLE",
        currentTask: "",
        currentTaskStatus: "SUCCESS",
      },
    ];
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain("backup.paused.resume");
    expect(markup).not.toContain('disabled=""');
  });

  it("shows failed and running folders together with a labeled progress bar", () => {
    state.view = "RUNNING";
    state.failedPaths = ["/photos"];
    state.sources = [
      {
        id: "sam@laptop:/work",
        type: "directory",
        source: { host: "laptop", userName: "sam", path: "/work" },
        schedule: { runMissed: false },
        status: "UPLOADING",
        currentTask: "task",
        currentTaskStatus: "RUNNING",
        upload: {
          cachedBytes: 0,
          cachedFiles: 0,
          hashedBytes: 50,
          hashedFiles: 2,
          progress: 0.5,
          directory: "/work",
        },
      },
    ];
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain('aria-label="onboarding.backup.running.title"');
    expect(markup).toContain("backup.folder.NOT_ADDED");
    expect(markup).toMatch(/<ul[^>]*ph-no-capture ph-mask/);
    for (const tooltip of ['title="/photos"', 'title="/work"']) {
      const label = markup
        .match(/<p[^>]*>/g)
        ?.find((tag) => tag.includes(tooltip));
      expect(label).toContain("ph-no-capture ph-mask");
    }
    expect(markup).toContain("work");
    expect(markup).toContain("50%");
    expect(markup).not.toContain("backup.done.title");
  });

  it("explains an empty backup without claiming files were protected", () => {
    state.view = "DONE";
    const markup = renderToStaticMarkup(<OnboardingBackup />);
    expect(markup).toContain("backup.done.emptyTitle");
    expect(markup).not.toContain("backup.done.title");
  });
});
