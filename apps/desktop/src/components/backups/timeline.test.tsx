import { BackupPreview } from "@desktop/components/backups/preview";
import { BackupTimeline } from "@desktop/components/backups/timeline";
import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { formatSize } from "@desktop/lib/number";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const link = vi.hoisted(() => vi.fn());

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    language: "en",
    t: (key: string, values?: { count?: number }) =>
      values?.count === undefined ? key : `${key} ${values.count}`,
  }),
}));

vi.mock("@desktop/hooks/mutations/core/use-start-restore", () => ({
  useStartRestore: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: (props: PropsWithChildren) => {
    link(props);
    return props.children;
  },
}));

const source: CoreSourceItem = {
  id: "documents",
  type: "directory",
  source: { host: "laptop", userName: "alex", path: "/documents" },
  status: "IDLE",
  schedule: { runMissed: false },
  currentTask: "",
  currentTaskStatus: "SUCCESS",
};

function backup(
  description: string,
  day: number,
  hour: number,
): CoreBackupItem {
  const startTime = new Date(2026, 8, day, hour).toISOString();
  return {
    id: description,
    description,
    startTime,
    endTime: startTime,
    rootID: "root",
    rootEntryType: "d",
    retention: [],
    pins: [],
    summary: {
      files: 3,
      symlinks: 2,
      size: 100,
      dirs: 1,
      maxTime: startTime,
      numFailed: 0,
    },
  };
}

describe("backup history", () => {
  it("groups versions by local day, newest first, without reordering cached data", () => {
    const backups = [
      backup("Morning", 3, 1),
      backup("Previous day", 2, 23),
      backup("Evening", 3, 19),
    ];
    const markup = renderToStaticMarkup(
      <BackupTimeline backups={backups} source={source} />,
    );
    expect(markup.match(/<h3\b/g)).toHaveLength(2);
    expect(markup).toMatch(/Evening.*Morning.*Previous day/);
    expect(backups.map((item) => item.description)).toEqual([
      "Morning",
      "Previous day",
      "Evening",
    ]);
  });

  it("shows pins, errors and the file count including symlinks", () => {
    const item = backup("Documents", 2, 10);
    item.summary.numFailed = 1;
    item.pins = ["Keep forever"];
    const markup = renderToStaticMarkup(
      <BackupTimeline backups={[item]} source={source} />,
    );
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>Documents<\/span>/);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>Keep forever<\/span>/);
    expect(markup.match(/ph-mask/g)).toHaveLength(2);
    expect(markup).not.toContain("ph-no-capture");
    expect(markup).toContain("errors 1");
    expect(markup).toContain("files 5");
    expect(markup).toContain("dropdown.browse");
    expect(markup).not.toContain("dropdown.restoreFile");
  });

  it("uses each version’s original type when a path changes between a folder, file and link", () => {
    const file = backup("File version", 2, 11);
    file.rootEntryType = "f";
    const symlink = backup("Link version", 2, 10);
    symlink.rootEntryType = "s";
    const markup = renderToStaticMarkup(
      <BackupTimeline
        backups={[backup("Folder version", 2, 12), file, symlink]}
        source={{ ...source, type: "file" }}
      />,
    );
    expect(markup).toMatch(
      /Folder version.*dropdown.browse.*File version.*dropdown.restoreFile.*Link version.*dropdown.restoreLink/,
    );
    expect(markup.match(/files 5/g)).toHaveLength(1);
  });

  it("masks source and version names in the preview while leaving the date visible", () => {
    const markup = renderToStaticMarkup(
      <BackupPreview backup={backup("History", 2, 12)} source={source} />,
    );
    expect(markup).toMatch(/<h1[^>]*ph-mask[^>]*>documents<\/h1>/);
    expect(markup).toMatch(/<span[^>]*ph-mask[^>]*>History<\/span>/);
    expect(markup).toContain("<time");
    expect(markup).not.toMatch(/<(?:div|time)[^>]*ph-(?:no-capture|mask)/);
  });

  it("keeps the selected profile on visible browse links without carrying a stale directory path", () => {
    link.mockClear();
    const item = backup("Folder", 2, 12);
    item.description = "";
    const markup = renderToStaticMarkup(
      <BackupTimeline backups={[item]} source={source} />,
    );
    expect(markup).not.toMatch(/ph-no-capture|ph-mask/);
    const props = link.mock.calls[0]?.[0];
    expect(props.className).not.toMatch(/ph-no-capture|ph-mask/);
    const profile = { otherHostName: "laptop", otherUserName: "guest" };
    expect(props.search({ ...profile, path: ["old"] })).toEqual(profile);
  });

  it("distinguishes an empty file from a file of unknown size", () => {
    const item = backup("Notes", 2, 12);
    item.rootEntryType = "f";
    item.summary.size = 0;
    const render = () =>
      renderToStaticMarkup(<BackupTimeline backups={[item]} source={source} />);
    expect(render()).toContain(formatSize(0));
    item.summaryMissing = true;
    expect(render()).not.toContain(formatSize(0));
  });
});
