import { usesNetworkStorage } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { isFileLikeSource } from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { Artwork } from "@desktop/components/artwork";
import { HistoryPage } from "@desktop/components/backups/history-page";
import { BackupIcon } from "@desktop/components/backups/icon";
import { BackupPauseNotice } from "@desktop/components/backups/pause";
import { BackupProgress } from "@desktop/components/backups/progress";
import { BackupTimeline } from "@desktop/components/backups/timeline";
import { BackupIssueAlert } from "@desktop/components/sources/backup-issue";
import { SourcePreview } from "@desktop/components/sources/preview";
import { LocalButton } from "@desktop/components/vaults/local-button";
import { useBackupStartFeedback } from "@desktop/hooks/mutations/core/use-backup-start-feedback";
import { useCancelBackup } from "@desktop/hooks/mutations/core/use-cancel-backup";
import { useCompletedBackupList } from "@desktop/hooks/queries/use-completed-backup-list";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useTaskDialog } from "@desktop/hooks/state/use-task-dialog";
import { useSource } from "@desktop/hooks/use-source";
import { policyTargetToSearch } from "@desktop/lib/policy-target";
import { createFileRoute } from "@tanstack/react-router";
import {
  CirclePauseIcon,
  FileCogIcon,
  PlayIcon,
  ScrollTextIcon,
  SquareIcon,
} from "lucide-react";

export const Route = createFileRoute("/$accountId/$vaultId/$sourceId/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useAppTranslation("backup.list");
  const sourceQuery = useSource();
  const { data: source } = sourceQuery;
  const { data: vault } = useVault();
  const { data: backups, isError, refetch } = useCompletedBackupList();
  const { openTaskDialog } = useTaskDialog();
  const navigate = Route.useNavigate();
  const sourceTypeKey = isFileLikeSource(source?.type) ? "file" : "folder";

  const uploading = source?.status === "UPLOADING";
  const { startBackup, isStartingBackup, canStartBackup } =
    useBackupStartFeedback({
      isRunning: source?.status === "PENDING" || uploading,
      source,
    });
  const { mutate: cancelBackup, isPending: isCancellingBackup } =
    useCancelBackup();

  const paused =
    canStartBackup && source?.lastSnapshot?.incomplete === "checkpoint";
  const canceling =
    uploading &&
    (isCancellingBackup || source.currentTaskStatus === "CANCELING");
  const empty = backups?.length === 0;
  const state = source?.policyPaused
    ? "policyPaused"
    : canceling
      ? "canceling"
      : uploading
        ? "initial"
        : canStartBackup && isStartingBackup
          ? "pending"
          : paused
            ? "paused"
            : "default";

  const policyButton = (
    <Button
      variant={source?.policyPaused && empty ? "default" : "secondary"}
      onClick={() =>
        source &&
        navigate({
          to: "/$accountId/$vaultId/policies",
          search: policyTargetToSearch({
            kind: "SOURCE",
            hostName: source.source.host,
            userName: source.source.userName,
            path: source.source.path,
          }),
        })
      }
    >
      <FileCogIcon />
      {t(`settings.${sourceTypeKey}`)}
    </Button>
  );
  const backupButton = canStartBackup && (
    <LocalButton
      onClick={() => source && startBackup({ path: source.source.path })}
      loading={isStartingBackup}
      disabled={!source}
    >
      {paused ? <PlayIcon /> : <BackupIcon />}
      {paused ? t("resume") : t(`backup.${sourceTypeKey}`)}
    </LocalButton>
  );

  return (
    <HistoryPage source={sourceQuery}>
      <header className="mb-7 flex items-center justify-between gap-5 compact:mb-4">
        <SourcePreview source={source} size="lg" />
        <div className="flex shrink-0 items-center gap-2.5">
          {backups ? (
            <>
              {!(empty && source?.policyPaused) && policyButton}
              {uploading ? (
                <LocalButton
                  variant="secondary"
                  onClick={() =>
                    source.currentTask &&
                    cancelBackup({ taskId: source.currentTask })
                  }
                  loading={canceling}
                >
                  <SquareIcon />
                  {t("cancel")}
                </LocalButton>
              ) : !empty ? (
                backupButton
              ) : null}
            </>
          ) : !isError ? (
            <>
              <Skeleton width="9rem" height="2.75rem" />
              <Skeleton width="9rem" height="2.75rem" />
            </>
          ) : null}
        </div>
      </header>
      {!source?.policyPaused && (
        <BackupPauseNotice
          className="mb-6 compact:mb-3"
          network={!!vault && usesNetworkStorage(vault.provider)}
        />
      )}
      <BackupIssueAlert source={source} />
      {isError && !backups ? (
        <div className="my-auto flex flex-col items-center gap-4 py-8 text-center">
          <Artwork name="lantern" className="size-20" />
          <h2 className="text-xl font-semibold">{t("error.title")}</h2>
          <Button variant="secondary" onClick={() => refetch()}>
            {t("error.retry")}
          </Button>
        </div>
      ) : (
        <>
          {backups && (empty || state !== "default") && (
            <section
              className={cn(
                "flex items-center",
                empty
                  ? "my-auto flex-col py-6 text-center"
                  : "surface mb-6 gap-4 px-5 py-4 compact:mb-3 compact:py-2.5",
              )}
            >
              {state === "policyPaused" && !empty ? (
                <CirclePauseIcon className="text-muted-foreground size-5 shrink-0" />
              ) : (
                <Artwork
                  name={
                    uploading && !canceling
                      ? "send"
                      : empty && state === "default"
                        ? "archive"
                        : "clock"
                  }
                  className={cn("shrink-0", empty ? "mb-4 size-28" : "size-12")}
                />
              )}
              <div className={cn(empty ? "max-w-96" : "min-w-0 flex-1")}>
                <h2
                  className={cn(
                    "font-semibold tracking-tight",
                    empty && "text-2xl",
                  )}
                >
                  {t(`empty.${state}.title`)}
                </h2>
                {state !== "initial" || empty ? (
                  <p
                    className={cn(
                      "text-muted-foreground text-pretty",
                      empty ? "mt-2 text-sm leading-relaxed" : "text-[13px]",
                    )}
                  >
                    {state === "policyPaused" && empty
                      ? t("empty.policyPaused.noBackups")
                      : t(`empty.${state}.description`)}
                  </p>
                ) : null}
              </div>
              {uploading && !canceling && (
                <div className={cn(empty && "mt-5")}>
                  <BackupProgress upload={source.upload} />
                </div>
              )}
              {uploading && source.currentTask ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn("text-muted-foreground", empty && "mt-3")}
                  onClick={() => openTaskDialog({ taskId: source.currentTask })}
                >
                  <ScrollTextIcon />
                  {t("details")}
                </Button>
              ) : null}
              {empty && canStartBackup && !isStartingBackup && (
                <div className="mt-6">{backupButton}</div>
              )}
              {empty && source?.policyPaused && (
                <div className="mt-6">{policyButton}</div>
              )}
            </section>
          )}
          {!empty && <BackupTimeline backups={backups} source={source} />}
        </>
      )}
    </HistoryPage>
  );
}
