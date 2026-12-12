import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import type { summarizeBackupHealth } from "@desktop/lib/backup-health";
import {
  CircleAlertIcon,
  FolderPlusIcon,
  FolderSyncIcon,
  ShieldCheckIcon,
  TimerIcon,
  UnplugIcon,
} from "lucide-react";

const statuses = {
  excellent: [ShieldCheckIcon, "text-success"],
  backupErrors: [CircleAlertIcon, "text-destructive"],
  unavailable: [UnplugIcon, "text-amber-700 dark:text-amber-300"],
  empty: [FolderPlusIcon, "text-accent-foreground"],
  running: [FolderSyncIcon, "text-accent-foreground"],
  incomplete: [CircleAlertIcon, "text-amber-700 dark:text-amber-300"],
  pending: [TimerIcon, "text-amber-700 dark:text-amber-300"],
} as const;

type HealthCardProps = {
  localOnly: boolean;
  summary: ReturnType<typeof summarizeBackupHealth>;
};

export function HealthCard({ summary, localOnly }: HealthCardProps) {
  const { t } = useAppTranslation("vault.overview.score");
  const { state, isLoading, latest, sourcesWithIssues } = summary;
  const [Icon, color] = statuses[state];
  const time = useRelativeTime(latest);

  return (
    <section className="backup-landscape relative isolate flex min-h-46 shrink-0 flex-col items-start justify-center overflow-hidden rounded-[1.375rem] p-7 compact:min-h-36 compact:p-5">
      <div
        className="scene-lake pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 70 30"
          className="valley-birds absolute left-[49%] top-[13%] w-[8%] text-[#494a69] dark:hidden"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.7"
        >
          {[
            ["translate(6 6)", 1],
            ["translate(30 12)", 0.75],
            ["translate(45 4)", 0.55],
          ].map(([position, scale]) => (
            <g key={position} transform={`${position} scale(${scale})`}>
              <path d="M0 0Q5 0 8 5Q10 1 16 0" />
            </g>
          ))}
        </svg>
      </div>
      {isLoading ? (
        <>
          <Skeleton width={40} height={40} circle />
          <Skeleton width={240} height={28} className="mt-4" />
          <Skeleton width={150} height={15} className="mt-2" />
        </>
      ) : (
        <>
          <div
            className={cn(
              "mb-3 grid size-11 place-items-center rounded-full border border-white/60 bg-white/80 shadow-xs compact:mb-2 compact:size-9 dark:border-white/10 dark:bg-white/10",
              color,
            )}
          >
            <Icon className="size-6 compact:size-5" />
          </div>
          <div className="max-w-[62%]">
            <h1 className="text-[clamp(1.7rem,2.8vw,2.25rem)] leading-[1.16] font-semibold tracking-[-0.05em]">
              {t(
                state === "excellent" && localOnly
                  ? "local"
                  : `${state}.category`,
              )}
            </h1>
            <p className="text-foreground/75 mt-2 max-w-88 text-sm text-pretty leading-5 compact:mt-1">
              {t(`${state}.description`, { time, count: sourcesWithIssues })}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
