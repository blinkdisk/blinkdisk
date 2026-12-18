import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { useClipboard } from "@blinkdisk/hooks/use-clipboard";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { cn } from "@blinkdisk/utils/class";
import { useCancelTask } from "@desktop/hooks/mutations/core/use-cancel-task";
import { useTask } from "@desktop/hooks/queries/core/use-task";
import {
  type CoreTaskLogEntry,
  useTaskLogs,
} from "@desktop/hooks/queries/core/use-task-logs";
import { useTaskDialog } from "@desktop/hooks/state/use-task-dialog";
import {
  CheckIcon,
  CopyIcon,
  LoaderCircleIcon,
  ScrollTextIcon,
} from "lucide-react";
import { memo, useEffect, useId, useState } from "react";

function formatTimestamp(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatCounter(counter: unknown): string {
  const value =
    counter && typeof counter === "object" && "value" in counter
      ? counter.value
      : counter;
  return typeof value === "number" ? value.toLocaleString() : String(value);
}

const LogEntry = memo(function LogEntry({ log }: { log: CoreTaskLogEntry }) {
  const { ts, mod, msg, level: _level, ...fields } = log;
  return (
    <li className="flex items-start gap-3 py-2 text-[12px] leading-5">
      <span className="text-muted-foreground shrink-0 tabular-nums">
        {formatTimestamp(ts)}
      </span>
      <span className="ph-mask min-w-0 wrap-anywhere whitespace-pre-wrap">
        {mod && (
          <span className="text-accent-foreground font-medium">[{mod}] </span>
        )}
        {msg}
        {Object.entries(fields).map(([key, value]) => (
          <span key={key} className="text-muted-foreground">
            {" "}
            {key}=
            {typeof value === "object" ? JSON.stringify(value) : String(value)}
          </span>
        ))}
      </span>
    </li>
  );
});

export function TaskDialog() {
  const { t } = useAppTranslation("task.dialog");
  const { isOpen, setIsOpen, options } = useTaskDialog();
  const {
    data: task,
    isLoading: isTaskLoading,
    isError: isTaskError,
  } = useTask(options?.taskId, isOpen);
  const isActive =
    !isTaskError &&
    (task?.status === "RUNNING" || task?.status === "CANCELING");
  const finished = !!task && !isTaskError && !isActive;
  const {
    data: logs,
    isError: isLogsError,
    isLoading: isLogsLoading,
    refetch: refetchLogs,
  } = useTaskLogs(options?.taskId, isOpen, isActive);
  const { mutate: cancelTask, isPending: isCancelPending } = useCancelTask();
  const { copy } = useClipboard();
  const copyHintId = useId();
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const counters = Object.entries(task?.counters ?? {});

  useEffect(() => {
    if (isOpen && finished) void refetchLogs();
  }, [isOpen, finished, refetchLogs]);

  useEffect(() => {
    if (copyStatus !== "copied") return;
    const timer = setTimeout(() => setCopyStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copyStatus]);

  async function copyLogs() {
    if (!logs?.length) return;
    const copied = await copy(
      logs
        .map(
          ({ ts, mod, msg }) =>
            `${formatTimestamp(ts)} ${mod ? `[${mod}] ` : ""}${msg}`,
        )
        .join("\n"),
    );
    setCopyStatus(copied ? "copied" : "failed");
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      onClosed={() => setCopyStatus("idle")}
    >
      <DialogContent className="flex h-160 w-178 max-w-[90vw] flex-col p-6">
        <DialogHeader className="shrink-0 pr-10">
          <div className="flex items-center gap-3">
            <DialogTitle className="min-w-0 truncate">
              {isTaskLoading
                ? t("title.loading")
                : task?.kind || t("title.fallback")}
            </DialogTitle>
            {task && !isTaskError && (
              <span
                role="status"
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : task.status === "SUCCESS"
                      ? "bg-success/10 text-success"
                      : task.status === "FAILED"
                        ? "bg-destructive/10 text-destructive"
                        : "bg-muted text-muted-foreground",
                )}
              >
                <span className="size-1.5 rounded-full bg-current" />
                {t(`status.${task.status}`)}
              </span>
            )}
          </div>
          <DialogDescription
            className={cn(
              "max-h-22 overflow-auto text-[13px] leading-5 wrap-anywhere select-text",
              task?.description && "ph-mask",
              !task?.description && !isTaskLoading && "sr-only",
            )}
          >
            {task?.description ||
              (isTaskLoading ? t("description.loading") : t("logs.title"))}
          </DialogDescription>
        </DialogHeader>

        {task &&
          (task.progressInfo || task.errorMessage || counters.length > 0) && (
            <div className="mt-3 max-h-32 shrink-0 space-y-3 overflow-y-auto text-[13px] wrap-anywhere select-text">
              {task.errorMessage && (
                <p className="ph-mask text-destructive">{task.errorMessage}</p>
              )}
              {task.progressInfo && (
                <p className="ph-mask">{task.progressInfo}</p>
              )}
              {counters.length > 0 && (
                <dl className="flex flex-wrap gap-x-6 gap-y-2">
                  {counters.map(([key, value]) => (
                    <div key={key} className="flex items-baseline gap-2">
                      <dt className="text-muted-foreground">{key}</dt>
                      <dd className="font-semibold tabular-nums">
                        {formatCounter(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}

        <div className="mt-4 mb-2 flex shrink-0 items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <ScrollTextIcon className="text-muted-foreground size-4" />
            {t("logs.title")}
          </h3>
          {logs?.length ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span id={copyHintId}>{t("logs.privacy")}</span>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 shrink-0 px-2 text-xs"
                aria-describedby={copyHintId}
                onClick={copyLogs}
              >
                {copyStatus === "copied" ? <CheckIcon /> : <CopyIcon />}
                {t(copyStatus === "copied" ? "logs.copied" : "logs.copy")}
              </Button>
            </div>
          ) : null}
        </div>
        {copyStatus === "failed" && (
          <p role="alert" className="text-destructive mb-2 text-xs">
            {t("logs.copyFailed")}
          </p>
        )}
        {logs?.length && (isTaskError || isLogsError) ? (
          <p role="status" className="text-muted-foreground mb-2 text-xs">
            {t("logs.stale")}
          </p>
        ) : null}
        <div className="bg-muted/50 flex min-h-28 flex-1 flex-col overflow-y-auto rounded-xl border px-4 py-1">
          {!logs?.length ? (
            <div className="text-muted-foreground m-auto max-w-sm py-4 text-center text-sm text-pretty">
              {isTaskError || isLogsError ? (
                t("logs.unavailable")
              ) : isActive || isLogsLoading || isTaskLoading ? (
                <span className="flex items-center gap-2">
                  <LoaderCircleIcon className="size-4 animate-spin" />
                  {t("logs.waiting")}
                </span>
              ) : (
                t("logs.empty")
              )}
            </div>
          ) : (
            <ol className="divide-y select-text">
              {logs.map((log, index) => (
                <LogEntry key={index} log={log} />
              ))}
            </ol>
          )}
        </div>

        <DialogFooter className="mt-5 shrink-0">
          {!isTaskError && task?.status === "RUNNING" && (
            <Button
              variant="destructive-secondary"
              className="mr-auto"
              loading={isCancelPending}
              onClick={() => {
                if (options?.taskId) cancelTask({ taskId: options.taskId });
              }}
            >
              {t("cancel")}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setIsOpen(false)}>
            {t("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
