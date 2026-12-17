import {
  STORAGE_USAGE_CRITICAL_THRESHOLD,
  STORAGE_USAGE_WARNING_THRESHOLD,
} from "@blinkdisk/constants/space";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { cn } from "@blinkdisk/utils/class";
import { CloudBlinkIcon } from "@desktop/components/icons/providers/cloudblink";
import { useSpace } from "@desktop/hooks/queries/use-space";
import { formatSize } from "@desktop/lib/number";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";

export function StorageCard() {
  const { t } = useAppTranslation("vault.overview.usedStorage");
  const { data: space } = useSpace();

  if (!space) return null;
  const fraction = space.capacity
    ? Math.min(space.used / space.capacity, 1)
    : 1;

  return (
    <Link
      from="/$accountId"
      to="/$accountId/cloudblink"
      className="ph-no-capture ph-mask surface group block rounded-[14px] p-3.5 compact:py-2.5 transition-colors hover:border-foreground/20"
    >
      <div className="flex items-center gap-2 text-[13px] compact:sr-only font-semibold">
        <CloudBlinkIcon className="size-5" />
        {t("title")}
        <ChevronRightIcon className="text-muted-foreground ml-auto size-3.5 transition-transform group-hover:translate-x-0.5" />
      </div>
      <div className="bg-foreground/8 mt-3 mb-2 compact:mt-0 compact:mb-1.5 h-1.5 rounded-full">
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            fraction >= STORAGE_USAGE_CRITICAL_THRESHOLD
              ? "bg-destructive"
              : fraction >= STORAGE_USAGE_WARNING_THRESHOLD
                ? "bg-amber-500"
                : "bg-primary",
          )}
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
      <p className="text-muted-foreground flex justify-between gap-1 text-xs tabular-nums whitespace-nowrap">
        <span>
          {t("amount", {
            // A new, empty vault consumes a few bytes of metadata.
            used: formatSize(space.used < 20000 ? 0 : space.used, { round: 1 }),
            capacity: formatSize(space.capacity),
          })}
        </span>
        {fraction.toLocaleString(undefined, { style: "percent" })}
      </p>
    </Link>
  );
}
