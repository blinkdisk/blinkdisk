import { BackupStatus } from "@desktop/components/accounts/backup-status";
import type { BackupPauseUntil } from "@desktop/hooks/use-backup-pause";
import {
  getVaultHealth,
  summarizeBackupHealth,
} from "@desktop/lib/backup-health";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));

const paused = {
  source: { host: "laptop", userName: "alex", path: "/documents" },
  status: "PAUSED",
  policyPaused: true,
  schedule: { runMissed: false },
  currentTask: "",
  currentTaskStatus: "SUCCESS",
} as const;

const profile = { deviceName: "laptop", userName: "alex" };

function renderStatus(pausedUntil?: BackupPauseUntil) {
  const summary = summarizeBackupHealth([
    {
      data: getVaultHealth([paused], profile),
      isPending: false,
      isError: false,
    },
  ]);
  return renderToStaticMarkup(
    <BackupStatus localOnly summary={summary} pausedUntil={pausedUntil} />,
  );
}

it("directs people to Policies if all their backups are paused there", () => {
  const html = renderStatus();
  expect(html).toContain("policyPaused.category");
  expect(html).toContain("policyPaused.description");
  expect(html).not.toContain("local");
});

it("shows a pause without suggesting a policy or timer for manually paused sources", () => {
  const summary = summarizeBackupHealth([
    {
      data: getVaultHealth([{ ...paused, policyPaused: false }], profile),
      isPending: false,
      isError: false,
    },
  ]);
  const html = renderToStaticMarkup(
    <BackupStatus localOnly summary={summary} />,
  );
  expect(html).toContain("paused.category");
  expect(html).toContain("paused.description");
  expect(html).not.toContain("policyPaused");
  expect(html).not.toContain("settings:backupPause");
});

it("distinguishes a timed or indefinite device pause from a policy pause", () => {
  const indefinite = renderStatus("indefinite");
  expect(indefinite).toContain("settings:backupPause.homeIndefinite");
  expect(indefinite).not.toContain("settings:backupPause.homeDescription");
  expect(indefinite).not.toContain("policyPaused");
  const timer = renderStatus(Date.now() + 60_000);
  expect(timer).toContain("settings:backupPause.homeDescription");
  expect(timer).not.toContain("settings:backupPause.homeIndefinite");
});

it("shows the checkmark, local-only label and exact backup time on hover", () => {
  const summary = {
    ...summarizeBackupHealth([]),
    state: "excellent" as const,
    latest: new Date(2026, 0, 1, 15, 20).getTime(),
  };
  const logo = renderToStaticMarkup(
    <BackupStatus summary={summary} localOnly />,
  );
  expect(logo).toContain(
    `title="${new Date(summary.latest).toLocaleString()}"`,
  );
  expect(logo).toContain(">local</h1>");
  expect(logo).toContain("excellent.description");
  expect(logo).toContain("lucide-check");
  expect(logo).not.toContain("backup-transfer");
});

it("shows the transfer dots only for the running logo", () => {
  const summary = {
    ...summarizeBackupHealth([]),
    state: "running" as const,
    sourcesRunning: 2,
  };
  const logo = renderToStaticMarkup(
    <BackupStatus summary={summary} localOnly />,
  );
  expect(logo).toContain("backup-transfer");
  expect(logo).not.toContain("lucide-arrow-up");
  expect(logo).toContain("running.category");
  expect(logo).not.toContain("lucide-check");
  expect(logo).toContain("running.description");
});
