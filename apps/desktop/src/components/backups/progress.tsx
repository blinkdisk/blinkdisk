import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CircularProgress } from "@blinkdisk/ui/circular-progress";
import { Loader } from "@blinkdisk/ui/loader";
import { cn } from "@blinkdisk/utils/class";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { formatSize } from "@desktop/lib/number";

type BackupProgressProps = {
  upload: CoreSourceItem["upload"];
  size?: "sm" | "default";
};

export function BackupProgress({
  upload,
  size = "default",
}: BackupProgressProps) {
  const { t } = useAppTranslation("backup.progress");
  const progress = Math.min(1, Math.max(0, upload?.progress || 0));
  const hasEstimate = (upload?.estimatedBytes ?? 0) > 0;
  const numbers = {
    completed: formatSize(
      (upload?.cachedBytes || 0) + (upload?.hashedBytes || 0),
      { round: 1 },
    ),
    total: formatSize(upload?.estimatedBytes || 0, { round: 1 }),
    percentage: progress.toLocaleString(undefined, { style: "percent" }),
  };
  const title = hasEstimate ? t("title.default", numbers) : t("title.fallback");
  const description = t(
    hasEstimate ? "description.total" : "description.fallback",
    numbers,
  );

  return (
    <div
      role="progressbar"
      aria-label={t("label")}
      aria-valuenow={hasEstimate ? Math.round(progress * 100) : undefined}
      aria-valuetext={
        hasEstimate ? t("value", { title, description }) : description
      }
      className="ph-no-capture ph-mask flex items-center gap-2.5 text-left tabular-nums"
    >
      {hasEstimate ? (
        <CircularProgress
          value={100 * progress}
          size={size === "sm" ? 27 : 32}
          strokeWidth={4}
          containerClassName="text-primary"
          progressClassName="transition-[stroke-dashoffset] duration-500"
        />
      ) : (
        <Loader className="text-primary" size={size === "sm" ? 1.4 : 1.6} />
      )}
      <div className="flex flex-col gap-0.5 whitespace-nowrap">
        <p
          className={cn(
            "font-medium",
            size === "sm" ? "text-[13px]" : "text-sm",
          )}
        >
          {title}
        </p>
        <p className="text-muted-foreground text-xs">{description}</p>
      </div>
    </div>
  );
}
