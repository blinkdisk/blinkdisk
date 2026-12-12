import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { CircularProgress } from "@blinkdisk/ui/circular-progress";
import { Loader } from "@blinkdisk/ui/loader";
import { useRestoreList } from "@desktop/hooks/queries/use-restore-list";
import { formatInt } from "@desktop/lib/number";
import { openFolder } from "@desktop/lib/open-folder";
import {
  BanIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  CircleXIcon,
  FolderOpenIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";

const warningIcon = (
  <TriangleAlertIcon className="size-5 text-amber-700 dark:text-amber-400" />
);
const statusIcons = {
  COMPLETE: <CircleCheckIcon className="text-success size-6" />,
  FAILED: <CircleXIcon className="text-destructive size-6" />,
  CANCELED: <BanIcon className="text-muted-foreground size-5" />,
  CANCELING: <Loader className="text-muted-foreground" />,
  PARTIAL: warningIcon,
  CLEANUP_NEEDED: warningIcon,
  UNKNOWN: (
    <CircleHelpIcon className="size-5 text-amber-700 dark:text-amber-400" />
  ),
};

export function VaultRestores() {
  const { data: restores, isError, refetch } = useRestoreList();
  const { t } = useAppTranslation("directory.restore");

  if (isError)
    return (
      <div
        role="status"
        className="bg-muted mb-4 flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm"
      >
        {statusIcons.UNKNOWN}
        <span className="flex-1">{t("refresh.failed")}</span>
        <Button size="sm" variant="secondary" onClick={() => refetch()}>
          {t("refresh.retry")}
        </Button>
      </div>
    );
  if (!restores?.length) return null;
  return (
    <ul className="mb-4 flex max-h-48 shrink-0 flex-col gap-2 overflow-auto">
      {restores.map((restore) => {
        const { status } = restore;
        const running = status === "RUNNING";
        const complete = status === "COMPLETE";
        const progress = Math.min(1, Math.max(0, restore.progress || 0));
        const files = restore.files
          ? t("files", {
              count: restore.files,
              formatted: formatInt(restore.files),
            })
          : "";
        const folders = restore.directories
          ? t("folders", {
              count: restore.directories,
              formatted: formatInt(restore.directories),
            })
          : "";

        return (
          <li
            key={restore.id}
            className="ph-no-capture ph-mask bg-muted flex items-center gap-3 rounded-xl px-4 py-3 text-sm"
          >
            <span className="text-primary grid size-7 shrink-0 place-items-center">
              {!running ? (
                statusIcons[status]
              ) : progress ? (
                <CircularProgress
                  value={progress * 100}
                  size={28}
                  strokeWidth={4}
                  progressClassName="transition-[stroke-dashoffset] duration-500"
                />
              ) : (
                <Loader />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2">
                <span className="font-medium" role="status">
                  {t(`status.${status}`)}
                </span>
                {(running || complete) && (
                  <span className="text-muted-foreground text-xs">
                    {files && folders
                      ? t("both", { files, folders })
                      : files || folders}
                  </span>
                )}
              </p>
              <p
                className="text-muted-foreground ph-no-capture ph-mask truncate text-xs select-text"
                title={restore.destination}
              >
                {restore.destination}
              </p>
            </div>
            {running && progress > 0 && (
              <span className="text-accent-foreground text-[13px] font-medium tabular-nums">
                {progress.toLocaleString(undefined, { style: "percent" })}
              </span>
            )}
            <Button
              className="ph-no-capture ph-mask"
              onClick={async () => {
                if (!(await openFolder(restore.destination)))
                  toast.error(t("openFailed"));
              }}
              size="sm"
              variant="secondary"
            >
              <FolderOpenIcon />
              {t("openFolder")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
