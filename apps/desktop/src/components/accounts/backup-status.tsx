import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { BackupLogo } from "@desktop/components/accounts/backup-symbol";
import { pauseEnd } from "@desktop/components/backups/pause";
import type { BackupPauseUntil } from "@desktop/hooks/use-backup-pause";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import type { summarizeBackupHealth } from "@desktop/lib/backup-health";

type BackupStatusProps = {
  localOnly: boolean;
  pausedUntil?: BackupPauseUntil;
  summary: ReturnType<typeof summarizeBackupHealth>;
};

export function BackupStatus({
  summary,
  localOnly,
  pausedUntil,
}: BackupStatusProps) {
  const { t } = useAppTranslation("vault.overview.score");
  const { isLoading, latest, sourcesWithIssues } = summary;
  const time = useRelativeTime(latest);
  const state = pausedUntil ? "paused" : summary.state;

  if (!pausedUntil && isLoading) {
    return (
      <div className="flex min-w-0 items-center gap-4" aria-busy="true">
        <Skeleton width={58} height={58} borderRadius={18} />
        <div className="grid gap-1">
          <Skeleton width={215} height={26} />
          <Skeleton width={150} height={14} />
        </div>
      </div>
    );
  }

  const title = pausedUntil
    ? t("settings:backupPause.homeTitle")
    : t(state === "excellent" && localOnly ? "local" : `${state}.category`);
  const description = pausedUntil
    ? pausedUntil === "indefinite"
      ? t("settings:backupPause.homeIndefinite")
      : t("settings:backupPause.homeDescription", {
          time: pauseEnd(pausedUntil),
        })
    : t(`${state}.description`, { time, count: sourcesWithIssues });

  return (
    <div
      className="flex min-w-0 items-center gap-4 compact:gap-3"
      role="status"
    >
      <BackupLogo state={state} />
      <div
        className="min-w-0"
        title={
          state === "excellent" && latest
            ? new Date(latest).toLocaleString()
            : undefined
        }
      >
        <h1 className="page-title">{title}</h1>
        <p className="text-muted-foreground mt-1.5 text-sm text-pretty leading-5">
          {description}
        </p>
      </div>
    </div>
  );
}
