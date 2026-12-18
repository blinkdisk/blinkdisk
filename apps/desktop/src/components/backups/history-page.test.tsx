import { HistoryPage } from "@desktop/components/backups/history-page";
import { useBackup } from "@desktop/hooks/use-backup";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    className,
  }: PropsWithChildren<{ to: string; className?: string }>) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@desktop/components/artwork", () => ({ Artwork: () => null }));
const lookup = vi.hoisted(() => ({ backupId: "folder" }));
vi.mock("@desktop/hooks/use-backup-id", () => ({
  useBackupId: () => lookup,
}));
vi.mock("@desktop/hooks/queries/core/use-backup-list", () => ({
  useBackupList: () => ({
    data: [
      { id: "folder", rootID: "root", rootEntryType: "d" },
      {
        id: "partial",
        rootID: "root",
        rootEntryType: "d",
        incomplete: "checkpoint",
      },
      { id: "file", rootID: "root", rootEntryType: "f" },
      { id: "link", rootID: "root", rootEntryType: "s" },
      { id: "missing-root", rootEntryType: "d" },
    ],
    isError: false,
    isPending: false,
    refetch: vi.fn(),
  }),
}));

const ready = {
  data: { id: "sample" },
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};
const missing = { ...ready, data: undefined };
const failed = { ...missing, isError: true };
const pending = { ...missing, isPending: true };

describe("history and file lookup", () => {
  it.each([
    "folder",
    "partial",
    "file",
    "link",
    "missing-root",
    "deleted",
  ])("only allows browsing a completed folder version for %s", (backupId) => {
    lookup.backupId = backupId;
    function Probe() {
      const backup = useBackup();
      return (
        <HistoryPage source={ready} backup={backup}>
          file-view
        </HistoryPage>
      );
    }
    const markup = renderToStaticMarkup(<Probe />);
    expect(markup.includes("file-view")).toBe(backupId === "folder");
    expect(markup.includes("error.backupMissing")).toBe(backupId !== "folder");
  });

  it.each([
    [missing, undefined, "sourceMissing", "/$accountId/$vaultId"],
    [failed, pending, "sourceFailed", "/$accountId/$vaultId"],
    [missing, ready, "sourceMissing", "/$accountId/$vaultId"],
    [ready, missing, "backupMissing", "/$accountId/$vaultId/$sourceId"],
    [ready, failed, "backupFailed", "/$accountId/$vaultId/$sourceId"],
  ] as const)("shows a way back when lookup ends in %j, %j", (source, backup, issue, href) => {
    const markup = renderToStaticMarkup(
      <HistoryPage source={source} backup={backup}>
        private-directory
      </HistoryPage>,
    );
    expect(markup).toContain(`href="${href}"`);
    expect(markup).not.toMatch(/ph-no-capture|ph-mask/);
    expect(markup).toMatch(/<h1 aria-live="polite"[^>]*>error\./);
    expect(markup).not.toMatch(/<h1[^>]*role=/);
    expect(markup).toContain(`error.${issue}</h1>`);
    expect(markup).toContain("error.retry");
    expect(markup).not.toContain("private-directory");
  });

  it.each([
    [pending, pending],
    [ready, { ...ready, isError: true }],
  ] as const)("keeps loading placeholders and usable cached content for %j, %j", (source, backup) => {
    const markup = renderToStaticMarkup(
      <HistoryPage source={source} backup={backup}>
        file-view
      </HistoryPage>,
    );
    expect(markup).toContain("file-view");
    expect(markup).not.toContain("error.retry");
  });
});
