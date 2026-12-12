import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { Sparkline } from "@blinkdisk/ui/sparkline";
import { cn } from "@blinkdisk/utils/class";
import { formatCompactInt, formatInt, formatSize } from "@desktop/lib/number";
import type {
  buildVaultStatHistory,
  buildVaultStats,
} from "@desktop/lib/vault-stats";
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import { useState } from "react";

type VaultStatsProps = {
  stats: ReturnType<typeof buildVaultStats> | null;
  history: ReturnType<typeof buildVaultStatHistory> | null;
};

export function VaultStats({ stats, history }: VaultStatsProps) {
  const { t } = useAppTranslation("vault.overview.stats");
  const [cursor, setCursor] = useState<number>();
  return (
    <section
      aria-label={t("trend")}
      className="grid grid-cols-3 gap-4 compact:gap-3"
    >
      {(["totalSize", "fileCount", "directoryCount"] as const).map((metric) => (
        <VaultStatCard
          key={metric}
          metric={metric}
          value={stats?.[metric]}
          history={history?.[metric]}
          cursor={cursor}
          setCursor={setCursor}
        />
      ))}
    </section>
  );
}

type VaultStatCardProps = {
  metric: "totalSize" | "fileCount" | "directoryCount";
  value?: number;
  history?: number[];
  cursor?: number;
  setCursor: (position?: number) => void;
};

const colors = {
  totalSize: "text-[#7162e7] dark:text-[#a398ff]",
  fileCount: "text-[#1b996f] dark:text-[#61c9a0]",
  directoryCount: "text-[#dc8a28] dark:text-[#f1b16a]",
};

function VaultStatCard({
  metric,
  value,
  history,
  cursor,
  setCursor,
}: VaultStatCardProps) {
  const { t, language } = useAppTranslation("vault.overview.stats");
  const trend = getHistoryTrend(history);
  const TrendIcon =
    trend.direction === "down"
      ? ArrowDownRightIcon
      : trend.direction === "up"
        ? ArrowUpRightIcon
        : MinusIcon;

  const day = new Date();
  const last = (history?.length ?? 1) - 1;
  day.setDate(day.getDate() - (last - (cursor ?? last)));
  const date = day.toLocaleDateString(language, {
    month: "short",
    day: "numeric",
  });
  const selected = cursor != null ? history?.[cursor] : undefined;
  const amount = selected ?? value;
  const title = t(metric);
  const formatted =
    amount === undefined
      ? null
      : metric === "totalSize"
        ? formatSize(amount)
        : selected !== undefined && amount < 10_000_000
          ? formatInt(amount)
          : formatCompactInt(amount);
  const exact =
    amount === undefined
      ? ""
      : metric === "totalSize"
        ? formatted
        : formatInt(amount);

  return (
    <div className="stat-card surface relative flex min-w-0 flex-col gap-1 px-5 pt-4 pb-3 focus-within:ring-2 focus-within:ring-ring compact:px-4 compact:pt-3 compact:pb-2">
      <div className="text-muted-foreground flex min-h-5 items-center justify-between gap-1 text-[13px] font-medium">
        <h2 className="truncate tracking-[-0.015em]">{title}</h2>
        {history?.length ? (
          <span
            className="flex items-center gap-0.5 whitespace-nowrap text-xs tabular-nums"
            title={t("trend")}
          >
            {selected !== undefined ? (
              date
            ) : trend.percent === null ? (
              t("new")
            ) : (
              <>
                <TrendIcon className="size-3.5" />
                <span className="sr-only">
                  {t(`direction.${trend.direction}`)}{" "}
                </span>
                {formatTrendPercent(trend.percent)}
                <span className="ml-1 hidden min-[70rem]:inline">
                  {t("period")}
                </span>
              </>
            )}
          </span>
        ) : null}
      </div>
      <p
        className="truncate text-[clamp(1.375rem,2.4vw,1.875rem)] leading-tight font-semibold tracking-[-0.045em] tabular-nums"
        title={exact ?? undefined}
      >
        {formatted ?? <Skeleton width="65%" />}
      </p>
      <div className="relative mt-2 h-10 compact:mt-1 compact:h-6">
        {history && last > 0 ? (
          <>
            <Sparkline
              className={cn(
                "stat-chart size-full overflow-visible",
                colors[metric],
              )}
              cursor={cursor}
              values={history}
            />
            <input
              type="range"
              min={0}
              max={last}
              value={cursor ?? last}
              aria-label={t("explore", { title })}
              aria-valuetext={`${date}, ${exact}`}
              className="absolute inset-0 size-full cursor-crosshair opacity-0"
              onFocus={() => setCursor(cursor ?? last)}
              onChange={(event) => setCursor(event.currentTarget.valueAsNumber)}
              onPointerMove={(event) => {
                const { left, width } =
                  event.currentTarget.getBoundingClientRect();
                setCursor(
                  Math.round(
                    Math.min(1, Math.max(0, (event.clientX - left) / width)) *
                      last,
                  ),
                );
              }}
              onPointerLeave={(event) => {
                if (!event.currentTarget.matches(":focus-visible"))
                  setCursor(undefined);
              }}
              onBlur={() => setCursor(undefined)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setCursor(undefined);
              }}
            />
          </>
        ) : value === undefined ? (
          <Skeleton height="100%" />
        ) : (
          <span className="text-muted-foreground absolute bottom-1 text-xs">
            {t("current")}
          </span>
        )}
      </div>
    </div>
  );
}

export function getHistoryTrend(history?: number[]) {
  const first = history?.[0] ?? 0;
  const last = history?.[history.length - 1] ?? 0;
  if (first === 0 && last > 0)
    return { direction: "new", percent: null } as const;
  const percent = first === 0 ? 0 : ((last - first) / first) * 100;

  return {
    direction: percent < 0 ? "down" : percent > 0 ? "up" : "flat",
    percent: Math.abs(percent),
  };
}

function formatTrendPercent(percent: number) {
  return `${percent.toLocaleString(undefined, {
    maximumFractionDigits: 1,
    notation: percent > 999 ? "compact" : "standard",
  })}%`;
}
