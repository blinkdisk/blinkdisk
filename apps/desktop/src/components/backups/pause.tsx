import { BACKUP_PAUSE_MINUTES } from "@blinkdisk/constants/backup";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { Loader } from "@blinkdisk/ui/loader";
import { cn } from "@blinkdisk/utils/class";
import {
  type BackupPauseUntil,
  scheduledHolds,
  useBackupPause,
} from "@desktop/hooks/use-backup-pause";
import {
  BatteryMediumIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CirclePauseIcon,
  PlayIcon,
  WifiIcon,
} from "lucide-react";
import type { ReactElement } from "react";

export function pauseEnd(until: number) {
  const end = new Date(until);
  return end.toLocaleString(undefined, {
    ...(end.toDateString() === new Date().toDateString()
      ? {}
      : { weekday: "short" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

export function manualPauseTitle(
  t: ReturnType<typeof useAppTranslation>["t"],
  until: BackupPauseUntil,
  requested = false,
) {
  if (!until) return t("manualPause");
  if (until === "indefinite")
    return t(requested ? "requestedIndefinite" : "indefinite");
  return t(requested ? "requested" : "until", { time: pauseEnd(until) });
}

export function PauseMenu({ trigger }: { trigger: ReactElement }) {
  const { t } = useAppTranslation("settings.backupPause");
  const pause = useBackupPause();
  if (!pause?.data || pause.data.until) return null;
  const { battery, metered } = scheduledHolds(pause.data, true);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent className="w-72" align="end" sideOffset={8}>
        <div className="px-3 pt-2.5 pb-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <CirclePauseIcon className="size-4" />
            {t("menu")}
          </p>
          <p className="text-muted-foreground mt-1.5 text-[13px] leading-5">
            {t(battery || metered ? "explanationOverlap" : "explanation")}
          </p>
        </div>
        <DropdownMenuSeparator />
        {BACKUP_PAUSE_MINUTES.map((minutes) => (
          <DropdownMenuItem
            key={minutes}
            className="px-3"
            disabled={!!pause.pending}
            onClick={() => pause.set({ until: Date.now() + minutes * 60_000 })}
          >
            {t(`duration.${minutes}`)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="px-3"
          disabled={!!pause.pending}
          onClick={() => pause.set({ until: "indefinite" })}
        >
          {t("duration.indefinite")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type BackupAllButtonProps = {
  onClick: () => void;
  title?: string;
  disabled?: boolean;
  busy: boolean;
  icon: ReactElement;
};

export function BackupAllButton({
  onClick,
  title,
  disabled,
  busy,
  icon,
}: BackupAllButtonProps) {
  const { t } = useAppTranslation("vault");
  const pause = useBackupPause();
  if (pause?.data?.until) return null;

  return (
    <div className="flex items-center">
      <Button
        onClick={onClick}
        disabled={busy || disabled || pause?.loading || !!pause?.pending}
        aria-busy={busy}
        title={title}
        className={cn(
          "h-10 px-4 focus-visible:z-10 aria-busy:opacity-90 compact:px-3",
          pause?.data && "rounded-r-none border-r-0",
        )}
      >
        {busy ? <Loader small /> : icon}
        {t(busy ? "overview.sources.running" : "overview.sources.backupAll")}
      </Button>
      <PauseMenu
        trigger={
          <Button
            size="icon"
            className="h-10 w-9 rounded-l-none border-l-white/30! data-popup-open:brightness-110"
            aria-label={t("settings:backupPause.menu")}
            title={t("settings:backupPause.menu")}
            disabled={!!pause?.pending}
          >
            <ChevronDownIcon />
          </Button>
        }
      />
    </div>
  );
}

export function ResumeBackups({
  className,
  network = true,
}: {
  className?: string;
  network?: boolean;
}) {
  const { t } = useAppTranslation("settings.backupPause");
  const pause = useBackupPause();
  if (!pause?.data?.until) return null;
  const { battery, metered } = scheduledHolds(pause.data, network);

  return (
    <Button
      size="sm"
      className={className}
      loading={!!pause.pending}
      onClick={() => pause.set({ until: null })}
    >
      <PlayIcon />
      {t(
        battery || metered
          ? pause.data.until === "indefinite"
            ? "endManual"
            : "endTimer"
          : "resume",
      )}
    </Button>
  );
}

export function BackupPauseNotice({
  network,
  className,
}: {
  network: boolean;
  className?: string;
}) {
  const { t } = useAppTranslation("settings.backupPause");
  const pause = useBackupPause();
  const data = pause?.data;
  if (!pause || pause.loading) return null;
  const { battery, metered } = scheduledHolds(data, network);
  const until = data?.until;
  if (data && !data.error && !until && !battery && !metered) return null;

  const Icon =
    !data || data.error
      ? CircleAlertIcon
      : until
        ? CirclePauseIcon
        : battery
          ? BatteryMediumIcon
          : WifiIcon;
  const title = !data
    ? t("readError")
    : data.error
      ? t("applyError")
      : until
        ? manualPauseTitle(t, until)
        : t(battery ? "battery.active" : "metered.active");
  const description = data?.error
    ? t("retrying")
    : until
      ? t(battery || metered ? "overlap" : "paused")
      : t(battery && metered ? "both" : "manual");

  return (
    <div
      className={cn(
        "surface flex items-center gap-4 px-5 py-3.5 compact:px-4 compact:py-3",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className="text-muted-foreground size-5 shrink-0"
      />
      <div role="status" className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        {data && (
          <p className="text-muted-foreground mt-0.5 text-[13px] leading-5">
            {description}
          </p>
        )}
      </div>
      {!data ? (
        <Button size="sm" variant="secondary" onClick={() => pause.retry()}>
          {t("retry")}
        </Button>
      ) : (
        <ResumeBackups network={network} />
      )}
    </div>
  );
}
