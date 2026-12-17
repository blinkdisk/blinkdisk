import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { isFileLikeSource } from "@blinkdisk/schemas/source";
import { Button } from "@blinkdisk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@blinkdisk/ui/dropdown-menu";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { PinBadge } from "@desktop/components/backups/pin-badge";
import { useStartRestore } from "@desktop/hooks/mutations/core/use-start-restore";
import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { useDeleteBackupDialog } from "@desktop/hooks/state/use-delete-backup-dialog";
import { usePinBackupDialog } from "@desktop/hooks/state/use-pin-backup-dialog";
import { useRenameBackupDialog } from "@desktop/hooks/state/use-rename-backup-dialog";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import { formatBackupDate, getBackupSourceType } from "@desktop/lib/backup";
import { formatInt, formatSize } from "@desktop/lib/number";
import { preserveProfileSearch } from "@desktop/lib/profile";
import { Link } from "@tanstack/react-router";
import {
  ArrowRightIcon,
  CloudDownloadIcon,
  EllipsisIcon,
  FileSearchIcon,
  PenLineIcon,
  PinIcon,
  TrashIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

type BackupTimelineProps = {
  source?: CoreSourceItem;
  backups?: CoreBackupItem[];
};

function groupByDay(backups: CoreBackupItem[]) {
  const groups = new Map<string, CoreBackupItem[]>();
  const newestFirst = [...backups].sort(
    (a, b) => Date.parse(b.startTime) - Date.parse(a.startTime),
  );
  for (const backup of newestFirst) {
    const key = new Date(backup.startTime).toDateString();
    const group = groups.get(key);
    if (group) group.push(backup);
    else groups.set(key, [backup]);
  }
  return Array.from(groups);
}

export function BackupTimeline({ backups, source }: BackupTimelineProps) {
  const { t } = useAppTranslation("backup.list");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const filtered = useMemo(
    () =>
      pinnedOnly
        ? backups?.filter((backup) => backup.pins.length > 0)
        : backups,
    [backups, pinnedOnly],
  );
  const groups = useMemo(() => groupByDay(filtered || []), [filtered]);

  if (!backups || !source) {
    return (
      <div className="space-y-5">
        <Skeleton width={160} height={24} />
        <Skeleton width={120} />
        <Skeleton height={132} borderRadius={16} />
        <Skeleton width={120} />
        <Skeleton height={66} borderRadius={16} />
      </div>
    );
  }

  return (
    <section>
      <div className="mb-5 flex items-center justify-between gap-4 compact:mb-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          {t("history")}
          <span className="text-muted-foreground bg-muted grid h-5 min-w-5 place-items-center rounded-md px-1 text-xs font-medium tabular-nums">
            {formatInt(filtered?.length || 0)}
          </span>
        </h2>
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={pinnedOnly}
          onClick={() => setPinnedOnly((previous) => !previous)}
          className="text-muted-foreground hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground px-3 text-[13px]"
        >
          <PinIcon className={cn("size-3.5", pinnedOnly && "fill-current")} />
          {t("pinned")}
        </Button>
      </div>
      {groups.length === 0 && (
        <div className="flex flex-col items-center py-12 text-center">
          <PinIcon className="text-muted-foreground mb-4 size-6" />
          <h3 className="font-semibold">{t("empty.pins.title")}</h3>
          <p className="text-muted-foreground mt-1 max-w-xs text-pretty text-sm">
            {t("empty.pins.description")}
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-4"
            onClick={() => setPinnedOnly(false)}
          >
            {t("empty.pins.button")}
          </Button>
        </div>
      )}
      <ol>
        {groups.map(([day, entries], index) => (
          <li
            key={day}
            className="before:border-border relative pl-6 pb-6 last:pb-0 before:absolute before:top-2.5 before:-bottom-2.5 before:left-1 before:border-l last:before:hidden compact:pb-4"
          >
            <h3 className="text-muted-foreground mb-2.5 flex h-5 items-center text-[13px] font-medium">
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-0 size-2.25 rounded-full ring-4",
                  index === 0
                    ? "bg-primary ring-accent"
                    : "border-muted-foreground/50 bg-background ring-background border-2",
                )}
              />
              {new Date(day).toLocaleDateString(undefined, {
                weekday: "long",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </h3>
            <ul className="surface divide-y overflow-hidden">
              {entries.map((backup) => (
                <BackupRow key={backup.id} backup={backup} source={source} />
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

function BackupRow({
  backup,
  source,
}: {
  backup: CoreBackupItem;
  source: CoreSourceItem;
}) {
  const { t } = useAppTranslation("backup.list.item");
  const { openDeleteBackupDialog } = useDeleteBackupDialog();
  const { openPinBackupDialog } = usePinBackupDialog();
  const { openRenameBackupDialog } = useRenameBackupDialog();
  const { mutate: startRestore, isPending } = useStartRestore();
  const relativeTime = useRelativeTime(backup.startTime);
  const time = new Date(backup.startTime).toLocaleTimeString(undefined, {
    timeStyle: "short",
  });
  const date = formatBackupDate(backup);
  const type = getBackupSourceType(backup, source);
  const isFile = isFileLikeSource(type);
  const restoreLabel =
    type === "symlink" ? "dropdown.restoreLink" : "dropdown.restoreFile";
  const fileCount = backup.summary.files + (backup.summary.symlinks || 0);
  const linkProps = {
    from: "/$accountId/$vaultId/$sourceId/",
    to: "/$accountId/$vaultId/$sourceId/$backupId/$directoryId",
    params: { backupId: backup.id, directoryId: backup.rootID },
    search: preserveProfileSearch,
  } as const;

  async function restoreRootBackup() {
    if (!backup.rootID || isPending) return;
    const name = await window.electron.path.basename(source.source.path);
    startRestore({
      variant: "single",
      item: {
        id: `${backup.rootID}:${name}`,
        objectId: backup.rootID,
        name,
        type: type === "symlink" ? "SYMLINK" : "FILE",
        meta: { mode: "", uid: 0, gid: 0 },
        stats: { size: backup.summary.size },
        modifiedAt: backup.startTime,
      },
    });
  }

  const actionClassName =
    "ph-no-capture ph-mask text-muted-foreground group-hover:text-accent-foreground focus-visible:text-accent-foreground after:absolute after:inset-0 flex shrink-0 items-center gap-2 px-2 py-2 text-[13px] font-medium outline-none transition-colors focus-visible:after:ring-ring focus-visible:after:ring-2 focus-visible:after:ring-inset";

  return (
    <li className="ph-no-capture ph-mask group hover:bg-card-hover relative flex min-h-17 items-center gap-3 py-3 pr-3 pl-5 text-sm transition-colors compact:min-h-15 compact:py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p
            className="ph-no-capture ph-mask truncate font-semibold"
            title={backup.description || date}
          >
            {backup.description || time}
          </p>
          {backup.pins.map((pin) => (
            <PinBadge key={pin} pin={pin} size="sm" />
          ))}
        </div>
        <div className="text-muted-foreground mt-0.5 flex min-w-0 items-center gap-2 text-xs">
          <time className="truncate" dateTime={backup.startTime} title={date}>
            {backup.description && `${time} · `}
            {relativeTime}
          </time>
          {backup.summary.numFailed > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <TriangleAlertIcon className="size-3.5" />
              {t("errors", { count: backup.summary.numFailed })}
            </span>
          )}
        </div>
      </div>
      {!backup.summaryMissing && (
        <div className="text-muted-foreground flex shrink-0 items-center gap-5 text-right text-[13px] tabular-nums">
          {!isFile && (
            <span>
              {t("files", {
                count: fileCount,
                formatted: formatInt(fileCount),
              })}
            </span>
          )}
          <span className="min-w-20">{formatSize(backup.summary.size)}</span>
        </div>
      )}
      {backup.id && backup.rootID ? (
        isFile ? (
          <button
            type="button"
            className={actionClassName}
            onClick={restoreRootBackup}
            disabled={isPending}
          >
            <CloudDownloadIcon className="size-4" />
            {t(restoreLabel)}
            <span className="sr-only"> {date}</span>
          </button>
        ) : (
          <Link {...linkProps} className={actionClassName}>
            {t("dropdown.browse")}
            <span className="sr-only"> {date}</span>
            <ArrowRightIcon className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5" />
          </Link>
        )
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("actions", { date })}
              className="ph-no-capture ph-mask text-muted-foreground hover:text-foreground"
            >
              <EllipsisIcon className="size-4.5" />
            </Button>
          }
        />
        <DropdownMenuContent className="ph-no-capture ph-mask w-48" align="end">
          {backup.id && backup.rootID && (
            <>
              {isFile ? (
                <DropdownMenuItem
                  onClick={restoreRootBackup}
                  disabled={isPending}
                >
                  <CloudDownloadIcon />
                  {t(restoreLabel)}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  render={
                    <Link {...linkProps} className="ph-no-capture ph-mask">
                      <FileSearchIcon />
                      {t("dropdown.browse")}
                    </Link>
                  }
                />
              )}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            onClick={() =>
              openRenameBackupDialog({
                backupId: backup.id,
                currentName: backup.description,
              })
            }
          >
            <PenLineIcon />
            {t("dropdown.rename")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              openPinBackupDialog({
                backupId: backup.id,
                currentPins: backup.pins,
              })
            }
          >
            <PinIcon />
            {t(backup.pins.length ? "dropdown.editPins" : "dropdown.pin")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => openDeleteBackupDialog({ backupId: backup.id })}
            variant="destructive"
          >
            <TrashIcon />
            {t("dropdown.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
