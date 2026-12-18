import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { CircularProgress } from "@blinkdisk/ui/circular-progress";
import { Loader } from "@blinkdisk/ui/loader";
import { Popover, PopoverContent, PopoverTrigger } from "@blinkdisk/ui/popover";
import { cn } from "@blinkdisk/utils/class";
import {
  isRestoring,
  type RestoreActivity,
  useRestoreList,
} from "@desktop/hooks/queries/use-restore-list";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { formatInt } from "@desktop/lib/number";
import { openFolder } from "@desktop/lib/open-folder";
import {
  BanIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  CircleXIcon,
  FolderOpenIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { useMemo, useRef } from "react";
import { toast } from "sonner";

const warningIcon = (
  <TriangleAlertIcon className="size-5 text-amber-700 dark:text-amber-400" />
);
const statusIcons = {
  COMPLETE: <CircleCheckIcon className="text-success size-5" />,
  FAILED: <CircleXIcon className="text-destructive size-5" />,
  CANCELED: <BanIcon className="text-muted-foreground size-5" />,
  CANCELING: <Loader className="text-muted-foreground" />,
  PARTIAL: warningIcon,
  CLEANUP_NEEDED: warningIcon,
  UNKNOWN: (
    <CircleHelpIcon className="size-5 text-amber-700 dark:text-amber-400" />
  ),
};

function percent(restore: RestoreActivity) {
  return restore.status === "RUNNING" && restore.progress > 0
    ? Math.min(99, Math.max(1, Math.round(restore.progress * 100)))
    : 0;
}

function RestoreIcon({ restore }: { restore: RestoreActivity }) {
  const progress = percent(restore);
  return (
    <span
      aria-hidden="true"
      className="text-primary grid size-6 shrink-0 place-items-center"
    >
      {restore.status !== "RUNNING" ? (
        statusIcons[restore.status]
      ) : progress ? (
        <CircularProgress
          value={progress}
          size={23}
          strokeWidth={3}
          progressClassName="transition-[stroke-dashoffset] duration-500"
        />
      ) : (
        <Loader />
      )}
    </span>
  );
}

function RestoreRow({
  restore,
  vaultName,
  dismiss,
  pending,
}: {
  restore: RestoreActivity;
  vaultName?: string;
  dismiss: () => void;
  pending: boolean;
}) {
  const { t } = useAppTranslation("directory.restore");
  const { status, destination, files, directories, label } = restore;
  const fileCount = files
    ? t("files", { count: files, formatted: formatInt(files) })
    : "";
  const folderCount = directories
    ? t("folders", { count: directories, formatted: formatInt(directories) })
    : "";
  const items =
    fileCount && folderCount
      ? t("both", { files: fileCount, folders: folderCount })
      : fileCount || folderCount;
  const time = new Date(restore.finishedAt ?? restore.startedAt);
  const progress = percent(restore);
  return (
    <li className="flex items-start gap-2.5 px-4 py-4">
      <RestoreIcon restore={restore} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="text-[14px] font-semibold leading-6">
            {t(`status.${status}`)}
          </p>
          {progress > 0 && (
            <span className="text-accent-foreground text-[13px] font-medium tabular-nums">
              {progress}%
            </span>
          )}
          {!isRestoring(restore) && (
            <Button
              className="text-muted-foreground hover:text-foreground -mr-1"
              size="icon-xs"
              variant="ghost"
              disabled={pending}
              title={t("dismiss")}
              aria-label={t("dismissItem", { name: label || items })}
              onClick={dismiss}
            >
              <XIcon />
            </Button>
          )}
        </div>
        <p className="mt-1 truncate text-[13px]" title={label}>
          {label ? <span className="ph-mask">{label}</span> : items}
          {vaultName && (
            <span className="text-muted-foreground">
              {" "}
              · <span className="ph-mask">{vaultName}</span>
            </span>
          )}
        </p>
        {destination && (
          <p
            className="ph-mask text-muted-foreground mt-1 truncate text-xs select-text"
            title={destination}
            dir="auto"
          >
            {destination}
          </p>
        )}
        {status !== "RUNNING" &&
          status !== "CANCELING" &&
          status !== "COMPLETE" && (
            <p className="text-muted-foreground mt-2 text-[13px] leading-5">
              {t(`details.${status}`)}
            </p>
          )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {destination && (
            <Button
              onClick={async () => {
                if (!(await openFolder(destination)))
                  toast.error(t("openFailed"));
              }}
              size="sm"
              className="h-8 px-3 text-xs"
              variant="secondary"
            >
              <FolderOpenIcon className="size-3.5" />
              {t("openFolder")}
            </Button>
          )}
          <time
            className="text-muted-foreground text-xs"
            dateTime={time.toISOString()}
            title={time.toLocaleString()}
          >
            {time.toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </time>
        </div>
      </div>
    </li>
  );
}

export function SidebarRestores({
  collapsed = false,
}: {
  collapsed?: boolean;
}) {
  const { data: vaults } = useVaultList();
  const { names, ids } = useMemo(() => {
    const names = new Map(vaults?.map((vault) => [vault.id, vault.name]));
    return { names, ids: [...names.keys()].sort() };
  }, [vaults]);
  const { data, isError, refetch, dismiss } = useRestoreList(ids);
  const { t } = useAppTranslation("directory.restore");
  const heading = useRef<HTMLHeadingElement>(null);
  const restores = data?.filter((item) => names.has(item.vaultId)) ?? [];
  const active = restores.filter(isRestoring);
  const results = restores.filter((item) => !isRestoring(item));
  const completed = results.filter((item) => item.status === "COMPLETE");
  const issue = results.find(
    (item) => item.status !== "COMPLETE" && item.status !== "CANCELED",
  );
  const first = active[0] ?? issue ?? results[0];
  if (!isError && !first) return null;

  function getSummary() {
    if (isError || !first) return { title: t("unavailable") };
    const detail = first.label || names.get(first.vaultId);
    if (active.length > 1)
      return {
        title: t("title"),
        detail: t("running", { count: active.length }),
      };
    if (active.length === 1 || restores.length === 1)
      return {
        title: t(`status.${first.status}`),
        detail: detail && <span className="ph-mask">{detail}</span>,
        progress: percent(first),
      };
    return {
      title: issue ? t("attention") : t("title"),
      detail: t("finished", { count: results.length }),
    };
  }
  const { title: shortLabel, detail, progress = 0 } = getSummary();
  const summary = [shortLabel, progress ? `${progress}%` : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={t("show", { status: summary })}
        title={collapsed ? summary : undefined}
        className={cn(
          "hover:bg-foreground/5 data-popup-open:bg-foreground/5 flex shrink-0 items-center rounded-[10px] text-left transition-colors",
          collapsed
            ? "size-8 justify-center"
            : "surface w-full gap-2.5 px-2.5 py-2.5 compact:py-1.5",
        )}
      >
        {isError || !first ? (
          statusIcons.UNKNOWN
        ) : active.length > 1 ? (
          <Loader className="text-primary" />
        ) : (
          <RestoreIcon restore={first} />
        )}
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span
                role="status"
                className="block truncate text-[13px] font-semibold"
              >
                {shortLabel}
              </span>
              {detail && (
                <span className="text-muted-foreground mt-0.5 block truncate text-xs compact:hidden">
                  {detail}
                </span>
              )}
            </span>
            {progress > 0 ? (
              <span className="text-muted-foreground text-xs font-medium tabular-nums">
                {progress}%
              </span>
            ) : (
              <ChevronRightIcon className="text-muted-foreground size-4" />
            )}
          </>
        )}
      </PopoverTrigger>
      <PopoverContent
        initialFocus={heading}
        side="right"
        align={collapsed ? "start" : "end"}
        sideOffset={10}
        aria-label={t("title")}
        className="max-h-[min(34rem,calc(100dvh_-_3.5rem))] w-[25rem] max-w-[calc(100vw-4rem)] gap-0 overflow-hidden rounded-2xl p-0 shadow-lg"
      >
        <div className="flex h-13 shrink-0 items-center justify-between border-b px-5">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            {t("title")}
          </h2>
          {!isError && completed.length > 1 && (
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground -mr-2 h-7 px-2 text-xs"
              disabled={dismiss.isPending}
              onClick={() => dismiss.mutate(completed.map((item) => item.id))}
            >
              {t("clear")}
            </Button>
          )}
        </div>
        {isError ? (
          <div className="flex items-center justify-between gap-2 p-4 text-sm">
            <p role="status">{t("refresh.failed")}</p>
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              {t("refresh.retry")}
            </Button>
          </div>
        ) : (
          <ul className="min-h-0 divide-y overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            {[...active, ...results].map((restore) => (
              <RestoreRow
                key={restore.id}
                restore={restore}
                vaultName={names.get(restore.vaultId)}
                pending={dismiss.isPending}
                dismiss={() => dismiss.mutate([restore.id])}
              />
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
