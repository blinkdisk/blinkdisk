import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { isFileLikeSource } from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@blinkdisk/ui/tooltip";
import { BackupIcon } from "@desktop/components/backups/icon";
import { BackupProgress } from "@desktop/components/backups/progress";
import { SourcePreview } from "@desktop/components/sources/preview";
import { useBackupStartFeedback } from "@desktop/hooks/mutations/core/use-backup-start-feedback";
import { useCancelBackup } from "@desktop/hooks/mutations/core/use-cancel-backup";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { useDeleteSourceDialog } from "@desktop/hooks/state/use-delete-source-dialog";
import type { SelectedProfile } from "@desktop/hooks/use-profile";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import { getBackupIssue } from "@desktop/lib/backup-issue";
import { formatInt, formatSize } from "@desktop/lib/number";
import { policyTargetToSearch } from "@desktop/lib/policy-target";
import { preserveProfileSearch } from "@desktop/lib/profile";
import { buildVaultStats, hasCompleteSnapshot } from "@desktop/lib/vault-stats";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CircleCheckIcon,
  CirclePauseIcon,
  Clock3Icon,
  EllipsisIcon,
  FileCogIcon,
  FolderSearchIcon,
  SquareIcon,
  TrashIcon,
} from "lucide-react";

type SourceListProps = {
  sources: CoreSourceItem[] | undefined | null;
  profile?: SelectedProfile;
  allowBackupActions?: boolean;
};

export function SourceList({
  sources,
  profile,
  allowBackupActions = true,
}: SourceListProps) {
  return (
    <div className="surface divide-y">
      {(sources === undefined || sources === null
        ? (new Array(4).fill(undefined) as undefined[])
        : sources
      ).map((source, index) => (
        <Source
          key={source ? source.id : index}
          source={source}
          profile={profile}
          allowBackupActions={allowBackupActions}
        />
      ))}
    </div>
  );
}

type SourceProps = {
  source: CoreSourceItem | undefined;
  profile?: SelectedProfile;
  allowBackupActions: boolean;
};

function Source({ source, profile, allowBackupActions }: SourceProps) {
  const { t } = useAppTranslation("folder.list.item");
  const snapshot = source?.lastSnapshot;
  const timestamp = snapshot?.endTime || snapshot?.startTime;
  const formattedTime = useRelativeTime(timestamp);
  const sourceTypeKey = isFileLikeSource(source?.type) ? "file" : "folder";

  const { startBackup, isStartingBackup, canStartBackup } =
    useBackupStartFeedback({
      profile,
      isRunning: source?.status === "PENDING" || source?.status === "UPLOADING",
      source,
    });
  const { mutate: cancelBackup } = useCancelBackup();
  const { openDeleteSourceDialog } = useDeleteSourceDialog();
  const navigate = useNavigate({ from: "/$accountId/$vaultId" });

  const cancelling =
    source?.status === "UPLOADING" && source.currentTaskStatus === "CANCELING";
  const showProgress = source?.status === "UPLOADING" && !cancelling;
  const canStart =
    source &&
    canStartBackup &&
    allowBackupActions &&
    ["IDLE", "REMOTE"].includes(source.status);
  const completed = !!source && hasCompleteSnapshot(source);
  const issue = getBackupIssue(source);
  const stats = source && completed ? buildVaultStats([source]) : undefined;
  const label = source?.name || source?.source.path;

  const sourceSelectedProfile: SelectedProfile | undefined = source
    ? {
        deviceName: source.source.host,
        userName: source.source.userName,
      }
    : profile;

  const sourceRouteParams = { sourceId: source?.id ?? "" };
  const openPolicy = () =>
    source &&
    navigate({
      to: "/$accountId/$vaultId/policies",
      search: policyTargetToSearch({
        kind: "SOURCE",
        hostName: source.source.host,
        userName: source.source.userName,
        path: source.source.path,
      }),
    });

  return (
    <div className="ph-no-capture ph-mask source-row group hover:bg-card-hover relative isolate flex min-h-18 items-center gap-3 px-5 py-3.5 transition-colors first:rounded-t-2xl last:rounded-b-2xl compact:min-h-15 compact:px-4 compact:py-2">
      {showProgress && !!source.upload?.progress && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
        >
          <div
            className="bg-primary/6 h-full origin-left transition-transform duration-700 ease-out"
            style={{
              transform: `scaleX(${Math.min(1, Math.max(0, source.upload.progress))})`,
            }}
          />
        </div>
      )}
      {source && (
        <Link
          to="/$accountId/$vaultId/$sourceId"
          from="/$accountId/$vaultId"
          params={sourceRouteParams}
          search={preserveProfileSearch}
          aria-label={t("browse", { name: label })}
          title={source.source.path}
          className="ph-no-capture ph-mask absolute inset-0 z-1 rounded-lg"
        />
      )}
      <SourcePreview
        source={source}
        detail={
          allowBackupActions && source ? (
            <span className="truncate">
              {stats
                ? t("stats", {
                    count: stats.fileCount,
                    fileCount: formatInt(stats.fileCount),
                    size: formatSize(stats.totalSize),
                  })
                : source.source.path}
            </span>
          ) : undefined
        }
      />
      <div className="flex shrink-0 items-center gap-3">
        {source ? (
          source.policyPaused || source.status === "PAUSED" ? (
            <>
              {completed && timestamp && (
                <time
                  className="text-muted-foreground text-[13px] compact:hidden"
                  dateTime={timestamp}
                >
                  {formattedTime}
                </time>
              )}
              {source.policyPaused ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="bg-muted text-muted-foreground hover:text-foreground relative z-2 h-7 gap-1.5 rounded-full px-2.5 text-xs"
                  title={t("pausedAction", { name: label })}
                  aria-label={t("pausedAction", { name: label })}
                  onClick={openPolicy}
                >
                  <CirclePauseIcon className="size-3.5" />
                  {t("vault:status.PAUSED")}
                </Button>
              ) : (
                <span className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
                  <CirclePauseIcon className="size-4" />
                  {t("vault:status.PAUSED")}
                </span>
              )}
            </>
          ) : showProgress ? (
            <BackupProgress upload={source.upload} size="sm" />
          ) : cancelling || source.status === "PENDING" ? (
            <span className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
              <Clock3Icon className="size-4" />
              {t(cancelling ? "cancelling" : "queued")}
            </span>
          ) : source.status === "FAILED" ? (
            <span className="text-amber-700 dark:text-amber-300 text-[13px]">
              {t("vault:status.UNAVAILABLE")}
            </span>
          ) : completed && timestamp ? (
            <time
              className="text-muted-foreground flex items-center gap-2 whitespace-nowrap text-[13px]"
              dateTime={timestamp}
            >
              {!issue && <CircleCheckIcon className="text-success size-4" />}
              {formattedTime}
            </time>
          ) : (
            <span className="text-muted-foreground text-[13px]">
              {t(snapshot?.incomplete ? "incomplete" : "noBackups")}
            </span>
          )
        ) : (
          <Skeleton width={110} />
        )}
        <div className="relative z-2 flex items-center gap-0.5">
          {allowBackupActions && (
            <div className="grid place-items-center">
              {canStart ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("backUp", { name: label })}
                        className="text-muted-foreground hover:text-accent-foreground hover:bg-accent"
                        onClick={() =>
                          startBackup({ path: source.source.path })
                        }
                        disabled={isStartingBackup}
                      >
                        <BackupIcon className="size-4.5" />
                      </Button>
                    }
                  />
                  <TooltipContent>
                    {t(`dropdown.backup.${sourceTypeKey}`)}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          )}
          {source ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    size="icon-sm"
                    aria-label={t("more", { name: label })}
                    className="text-muted-foreground hover:text-foreground data-popup-open:bg-muted"
                    variant="ghost"
                  >
                    <EllipsisIcon className="size-5" />
                  </Button>
                }
              />
              <DropdownMenuContent className="w-52" align="end">
                <DropdownMenuItem
                  render={
                    <Link
                      className="ph-no-capture"
                      to="/$accountId/$vaultId/$sourceId"
                      from="/$accountId/$vaultId"
                      params={sourceRouteParams}
                      search={preserveProfileSearch}
                    >
                      <FolderSearchIcon />
                      {t("dropdown.browse")}
                    </Link>
                  }
                />
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {allowBackupActions &&
                  source.status === "UPLOADING" &&
                  source.currentTaskStatus !== "CANCELING" ? (
                    <DropdownMenuItem
                      onClick={() =>
                        cancelBackup({ taskId: source.currentTask })
                      }
                    >
                      <SquareIcon />
                      {t("dropdown.cancel")}
                    </DropdownMenuItem>
                  ) : canStart ? (
                    <DropdownMenuItem
                      onClick={() => startBackup({ path: source.source.path })}
                      disabled={isStartingBackup}
                    >
                      <BackupIcon />
                      {t(`dropdown.backup.${sourceTypeKey}`)}
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem onClick={openPolicy}>
                    <FileCogIcon />
                    {t(`dropdown.settings.${sourceTypeKey}`)}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() =>
                    openDeleteSourceDialog({
                      sourceId: source.id,
                      profile: sourceSelectedProfile,
                    })
                  }
                  variant="destructive"
                >
                  <TrashIcon />
                  {t(`dropdown.delete.${sourceTypeKey}`)}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Skeleton width="1.25rem" height="1.25rem" />
          )}
        </div>
      </div>
    </div>
  );
}
