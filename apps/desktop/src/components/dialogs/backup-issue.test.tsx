// @vitest-environment jsdom

import { BackupIssueDialog } from "@desktop/components/dialogs/backup-issue";
import { TaskDialog } from "@desktop/components/dialogs/task";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import type { CoreTaskLogEntry } from "@desktop/hooks/queries/core/use-task-logs";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const queryState = vi.hoisted(() => ({
  taskError: false,
  logsError: false,
  logs: undefined as CoreTaskLogEntry[] | undefined,
  status: "SUCCESS",
  copy: vi.fn(),
  copyMessages: undefined as undefined | (() => Promise<void>),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: (namespace: string) => ({
    t: (key: string) => `${namespace}.${key}`,
  }),
}));

vi.mock("@blinkdisk/ui/dialog", () => {
  const Content = ({ children }: PropsWithChildren) => children;
  return {
    Dialog: Content,
    DialogContent: ({
      children,
      className,
    }: PropsWithChildren<{ className: string }>) => (
      <div className={className}>{children}</div>
    ),
    DialogHeader: Content,
    DialogTitle: Content,
    DialogDescription: "p",
    DialogFooter: Content,
  };
});

vi.mock("@blinkdisk/hooks/use-clipboard", () => ({
  useClipboard: () => ({ copy: queryState.copy }),
}));

vi.mock("@blinkdisk/ui/button", () => ({
  Button: (
    props: PropsWithChildren<{
      "aria-describedby"?: string;
      className?: string;
      onClick?: () => Promise<void>;
    }>,
  ) => {
    if (props["aria-describedby"]) queryState.copyMessages = props.onClick;
    return (
      <button type="button" className={props.className}>
        {props.children}
      </button>
    );
  },
}));

vi.mock("@desktop/hooks/queries/core/use-task", () => ({
  useTask: () => ({
    isError: queryState.taskError,
    isLoading: false,
    data: queryState.taskError
      ? undefined
      : {
          kind: "Snapshot",
          description: "Backup",
          status: queryState.status,
          progressInfo: "/private/photos",
          counters: { Files: 24 },
        },
  }),
}));

vi.mock("@desktop/hooks/queries/core/use-task-logs", () => ({
  useTaskLogs: () => ({
    data: queryState.logs,
    isError: queryState.logsError,
  }),
}));

vi.mock("@desktop/hooks/mutations/core/use-cancel-task", () => ({
  useCancelTask: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@desktop/hooks/state/use-task-dialog", () => ({
  useTaskDialog: () => ({
    isOpen: true,
    setIsOpen: vi.fn(),
    options: { taskId: "task-1" },
  }),
}));

function backupSource(status: "FAILED" | "PARTIAL", errorMessage?: string) {
  return {
    id: "photos",
    type: "directory",
    source: { host: "laptop", userName: "alex", path: "/photos" },
    status: "IDLE",
    schedule: { runMissed: false },
    currentTask: "",
    currentTaskStatus: "SUCCESS",
    lastBackupOutcome: {
      id: "outcome-1",
      status,
      startTime: "2026-10-24T10:00:00Z",
      endTime: "2026-10-24T10:01:00Z",
      errorMessage,
    },
  } satisfies CoreSourceItem;
}

function renderBackup(source: CoreSourceItem) {
  return renderToStaticMarkup(
    <BackupIssueDialog
      source={source}
      onOpenChange={vi.fn()}
      onViewLogs={vi.fn()}
      finalFocus={{ current: null }}
    />,
  );
}

function replayText(markup: string) {
  const content = document.createElement("div");
  content.innerHTML = markup;
  expect(content.querySelector(".ph-no-capture")).toBeNull();
  const masked = Array.from(content.querySelectorAll(".ph-mask"), (node) => {
    node.remove();
    return node.textContent;
  });
  return { visible: content.textContent, masked };
}

describe("backup details", () => {
  it("warns before copying paths and keeps private error text masked", () => {
    const markup = renderBackup(backupSource("FAILED", "/photos/private"));
    const { visible, masked } = replayText(markup);
    expect(visible).toContain("folder.backupError.dialog.privacy");
    expect(visible).toContain("folder.backupError.dialog.copy");
    expect(visible).not.toContain("/photos");
    expect(masked).toEqual(["/photos", "/photos/private"]);
  });

  it("masks file names that match app labels, directories and individual errors", () => {
    const source = backupSource("PARTIAL");
    const markup = renderBackup({
      ...source,
      lastSnapshot: {
        startTime: source.lastBackupOutcome.startTime,
        endTime: source.lastBackupOutcome.endTime,
        stats: { errorCount: 1 },
        rootEntry: {
          summ: {
            errors: [
              { path: "/personal/Settings", error: "cannot read: private" },
            ],
          },
        },
      } as NonNullable<CoreSourceItem["lastSnapshot"]>,
    });
    const { visible, masked } = replayText(markup);
    expect(visible).toContain("folder.backupError.dialog.count");
    expect(visible).not.toMatch(/Settings|personal|Private/);
    expect(masked).toEqual(["/photos", "Settings", "/personal", "Private"]);
  });

  it("explains a failed backup with no error message or count", () => {
    expect(renderBackup(backupSource("FAILED"))).toContain(
      "folder.backupError.dialog.unavailable",
    );
  });

  it("shows the saved failure message when it is the only detail", () => {
    const markup = renderBackup(
      backupSource("FAILED", "repository unavailable"),
    );
    expect(markup).toContain("repository unavailable");
    expect(markup).not.toContain("folder.backupError.dialog.unavailable");
  });

  it("explains a partial backup without file details", () => {
    expect(renderBackup(backupSource("PARTIAL"))).toContain(
      "folder.backupError.dialog.unavailable",
    );
  });
});

describe("task log request states", () => {
  beforeEach(() => {
    queryState.taskError = false;
    queryState.logsError = false;
    queryState.logs = undefined;
    queryState.status = "SUCCESS";
    queryState.copy.mockReset().mockResolvedValue(true);
    queryState.copyMessages = undefined;
  });

  it("warns about paths and copies only messages, leaving extra fields in the private log view", async () => {
    queryState.logs = [
      {
        level: 1,
        ts: 0,
        mod: "upload",
        msg: "Couldn’t open file",
        source: "/photos/private",
        details: { user: "alex" },
      },
    ];
    const markup = renderToStaticMarkup(<TaskDialog />);
    const { visible, masked } = replayText(markup);
    expect(visible).toContain("task.dialog.logs.privacy");
    expect(visible).toContain("task.dialog.status.SUCCESS");
    expect(visible).toContain("task.dialog.logs.copy");
    expect(visible).toContain("Files24");
    expect(visible).not.toMatch(/photos|alex|Couldn’t open file/);
    expect(masked).toEqual([
      "Backup",
      "/private/photos",
      expect.stringContaining("Couldn’t open file source=/photos/private"),
    ]);
    expect(queryState.copy).not.toHaveBeenCalled();
    await queryState.copyMessages?.();
    expect(queryState.copy).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\[upload\] Couldn’t open file$/),
    );
    expect(queryState.copy.mock.calls[0]?.[0]).not.toMatch(/alex|private/);
  });

  it("shows unavailable when only the log request fails", () => {
    queryState.logsError = true;
    const markup = renderToStaticMarkup(<TaskDialog />);
    expect(markup).toContain("task.dialog.logs.unavailable");
    expect(markup).not.toContain("task.dialog.logs.empty");
  });

  it("shows unavailable when the task has expired", () => {
    queryState.taskError = true;
    expect(renderToStaticMarkup(<TaskDialog />)).toContain(
      "task.dialog.logs.unavailable",
    );
  });

  it("distinguishes a successful empty result from a failed request", () => {
    queryState.logs = [];
    const markup = renderToStaticMarkup(<TaskDialog />);
    expect(markup).toContain("task.dialog.logs.empty");
    expect(markup).not.toContain("task.dialog.logs.unavailable");
  });

  it("waits for logs while the task is running", () => {
    queryState.status = "RUNNING";
    expect(renderToStaticMarkup(<TaskDialog />)).toContain(
      "task.dialog.logs.waiting",
    );
  });

  it("keeps previously loaded logs visible after a failed refresh", () => {
    queryState.logsError = true;
    queryState.logs = [
      { level: 1, ts: 0, mod: "upload", msg: "Previously loaded log" },
    ];
    const markup = renderToStaticMarkup(<TaskDialog />);
    expect(markup).toContain("Previously loaded log");
    expect(markup).toContain("task.dialog.logs.stale");
    expect(markup).not.toContain("task.dialog.logs.unavailable");
  });
});
