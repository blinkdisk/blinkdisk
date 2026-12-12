import type { UpdateStatus } from "@blinkdisk/electron/updater";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Loader } from "@blinkdisk/ui/loader";
import { Progress } from "@blinkdisk/ui/progress";
import { Artwork } from "@desktop/components/artwork";
import { useUpdateDialog } from "@desktop/hooks/state/use-update-dialog";
import { formatSize } from "@desktop/lib/number";
import { ArrowUpRightIcon, RotateCwIcon } from "lucide-react";
import { useRef, useState } from "react";

type ActiveUpdate = Extract<UpdateStatus, { available: true }>;
type Action = "manual" | "install" | "retry" | "dismiss";
type UpdateNoticeProps = Pick<
  ReturnType<typeof useUpdateDialog>,
  "dismiss" | "isOpen" | "setIsOpen"
> & { status: ActiveUpdate };

const downloadUrl = `${process.env.MARKETING_URL}/download`;

export function UpdateDialog() {
  const { dismiss, isOpen, setIsOpen, status } = useUpdateDialog();
  if (!status?.available) return null;

  return (
    <UpdateNotice
      key={status.version}
      status={status}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      dismiss={dismiss}
    />
  );
}

function UpdateNotice({
  status,
  isOpen,
  setIsOpen,
  dismiss,
}: UpdateNoticeProps) {
  const { t } = useAppTranslation("update");
  const [confirmDismissOpen, setConfirmDismissOpen] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [failure, setFailure] = useState<{
    action: Action;
    phase: ActiveUpdate["phase"];
  } | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const confirmTitleRef = useRef<HTMLHeadingElement>(null);
  const version = status.version.replace(/^v(?=\d)/i, "");
  const state = status.phase;
  const failed =
    failure?.phase === state || failure?.action === "dismiss"
      ? failure.action
      : null;

  async function run(action: Action) {
    if (pending) return;
    setFailure(null);
    setPending(action);
    try {
      if (action === "manual") {
        await window.electron.shell.open.browser(downloadUrl);
      } else if (action === "install") {
        await window.electron.update.install(status.version);
      } else if (action === "retry") {
        await window.electron.update.retry(status.version);
      } else {
        await dismiss(status.version);
        setConfirmDismissOpen(false);
      }
    } catch {
      setFailure({ action, phase: state });
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (pending) return;
          if (open) setIsOpen(true);
          else setConfirmDismissOpen(true);
        }}
        onClosed={() => {
          setConfirmDismissOpen(false);
          setFailure(null);
        }}
      >
        <DialogContent
          initialFocus={titleRef}
          showCloseButton={!pending}
          className="w-116 gap-5 p-7 compact:gap-4 compact:py-5"
        >
          <DialogHeader className="items-center text-center">
            <Artwork name="gift" className="size-20 compact:size-16" />
            <p className="text-accent-foreground max-w-full text-[13px] font-medium [overflow-wrap:anywhere]">
              {t("version", { version })}
            </p>
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="text-[22px] outline-none"
              aria-live="polite"
            >
              {t(`${state}.title`)}
            </DialogTitle>
            <DialogDescription className="max-w-86 text-balance leading-5">
              {t(`${state}.description`)}
            </DialogDescription>
          </DialogHeader>

          {state === "downloading" && (
            <UpdateProgress progress={status.progress} />
          )}
          {(state === "checking" || state === "installing") && (
            <Loader className="text-accent-foreground mx-auto" />
          )}
          {failed && failed !== "dismiss" && (
            <p
              role="alert"
              className="text-destructive select-text text-[13px] leading-5 [overflow-wrap:anywhere]"
            >
              {t(`failed.${failed}`, { url: downloadUrl })}
            </p>
          )}
          {state !== "installing" && (
            <DialogFooter>
              <Button
                onClick={() => run("manual")}
                variant="secondary"
                loading={pending === "manual"}
                disabled={!!pending}
                className="flex-1 px-3"
              >
                {t("manual")}
                <ArrowUpRightIcon />
              </Button>
              {(state === "ready" || state === "error") && (
                <Button
                  key={state}
                  onClick={() => run(state === "ready" ? "install" : "retry")}
                  loading={pending === "install" || pending === "retry"}
                  disabled={!!pending}
                  className="flex-1 px-3"
                >
                  <RotateCwIcon />
                  {t(state === "ready" ? "install" : "retry")}
                </Button>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={isOpen && confirmDismissOpen}
        onOpenChange={(open) => {
          if (!pending) setConfirmDismissOpen(open);
        }}
        onClosed={() => {
          if (failed === "dismiss") setFailure(null);
        }}
      >
        <DialogContent
          initialFocus={confirmTitleRef}
          showCloseButton={!pending}
          className="w-112 gap-5 p-7"
        >
          <DialogHeader className="pr-6">
            <Artwork name="clock" className="mb-1 size-16" />
            <DialogTitle
              ref={confirmTitleRef}
              tabIndex={-1}
              className="outline-none"
            >
              {t("dismiss.title")}
            </DialogTitle>
            <DialogDescription className="text-pretty leading-5">
              {t("dismiss.description", { version })}
            </DialogDescription>
          </DialogHeader>
          {failed === "dismiss" && (
            <p role="alert" className="text-destructive text-[13px]">
              {t("failed.dismiss")}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="secondary"
              disabled={!!pending}
              onClick={() => setConfirmDismissOpen(false)}
            >
              {t("dismiss.cancel")}
            </Button>
            <Button
              loading={pending === "dismiss"}
              onClick={() => run("dismiss")}
            >
              {t("dismiss.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function UpdateProgress({
  progress,
}: Pick<Extract<UpdateStatus, { phase: "downloading" }>, "progress">) {
  const { t } = useAppTranslation("update");
  const validSizes =
    progress &&
    Number.isFinite(progress.total) &&
    progress.total > 0 &&
    Number.isFinite(progress.transferred) &&
    progress.transferred >= 0 &&
    progress.transferred <= progress.total;
  if (!progress || (!validSizes && !Number.isFinite(progress.percent))) {
    return (
      <p
        role="status"
        className="text-accent-foreground flex items-center justify-center gap-2 text-[13px] font-medium"
      >
        <Loader small />
        {t("preparing")}
      </p>
    );
  }

  const percent = Number.isFinite(progress.percent)
    ? Math.max(0, Math.min(100, progress.percent))
    : (progress.transferred / progress.total) * 100;
  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between gap-3 text-[13px] font-medium tabular-nums">
        <span className="text-muted-foreground">
          {validSizes
            ? t("transferred", {
                received: formatSize(progress.transferred, { round: 1 }),
                total: formatSize(progress.total, { round: 1 }),
              })
            : t("progress")}
        </span>
        <span>
          {(percent / 100).toLocaleString(undefined, { style: "percent" })}
        </span>
      </div>
      <Progress
        value={percent}
        aria-label={t("progress")}
        className="[&_[data-slot=progress-track]]:h-1.5"
      />
    </div>
  );
}
