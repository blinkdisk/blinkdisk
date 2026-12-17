import {
  resolveStorageProviderType,
  usesNetworkStorage,
} from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { ProviderArt } from "@desktop/components/vaults/provider-art";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import {
  scheduledHolds,
  useBackupPause,
} from "@desktop/hooks/use-backup-pause";
import type { VaultHealth } from "@desktop/lib/backup-health";
import { formatInt, formatSize } from "@desktop/lib/number";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";

type VaultCardProps = {
  vault: ZVaultType;
  health?: VaultHealth | null;
  unavailable: boolean;
};

const statusColor = {
  RUNNING: "text-success",
  SETUP: "text-amber-700 dark:text-amber-300",
  STARTING: "text-muted-foreground",
  FAILED: "text-destructive",
  ISSUES: "text-destructive",
  UPLOADING: "text-accent-foreground",
  PAUSED: "text-muted-foreground",
  WAITING: "text-muted-foreground",
  UNAVAILABLE: "text-muted-foreground",
};

export function VaultCard({ vault, health, unavailable }: VaultCardProps) {
  const provider = resolveStorageProviderType(vault.provider);
  const { t } = useAppTranslation("vault");
  const { status, isError } = useVaultStatus(vault.id);
  const pause = useBackupPause()?.data;
  const { battery, metered } = scheduledHolds(
    pause,
    usesNetworkStorage(provider),
  );
  const paused =
    (!!pause?.until && !pause.error) || health?.localPause === "manual";
  const waiting =
    !pause?.error &&
    (battery || metered) &&
    health?.localSources.some((source) => !source.policyPaused);

  function getDisplayStatus(): keyof typeof statusColor {
    if (isError) return "UNAVAILABLE";
    if (status !== "RUNNING") return status ?? "STARTING";
    if (health?.sourcesWithIssues) return "ISSUES";
    if (unavailable) return "UNAVAILABLE";
    if (health?.isRunning) return "UPLOADING";
    if (paused) return "PAUSED";
    if (waiting) return "WAITING";
    if (health?.hasIncomplete) return "ISSUES";
    if (health?.localPause === "policy") return "PAUSED";
    return "RUNNING";
  }

  const displayStatus = getDisplayStatus();

  return (
    <Link
      to="/$accountId/$vaultId"
      from="/$accountId"
      params={{ vaultId: vault.id }}
      className="ph-no-capture surface group flex min-w-0 flex-col gap-3.5 p-[clamp(1rem,1.5vw,1.25rem)] transition-[box-shadow,border-color] hover:border-primary/35 hover:shadow-md compact:p-4"
    >
      <div className="flex items-center gap-3">
        <ProviderArt
          provider={vault.provider}
          className="transition-transform duration-300 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:-rotate-3"
        />
        <div className="min-w-0 flex-1">
          <h3
            className="ph-no-capture truncate text-[17px] font-semibold tracking-[-0.03em]"
            title={vault.name}
          >
            {vault.name}
          </h3>
          <p className="text-muted-foreground mt-0.5 truncate text-[13px]">
            {t(`providers.${provider}.name`)}
          </p>
        </div>
        <ChevronRightIcon className="text-muted-foreground size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5" />
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-3.5 text-xs">
        <span
          className={cn(
            "flex items-center gap-2 font-medium",
            statusColor[displayStatus],
          )}
        >
          <span
            className={cn(
              "size-[7px] shrink-0 rounded-full bg-current",
              (displayStatus === "STARTING" || displayStatus === "UPLOADING") &&
                "animate-pulse",
            )}
          />
          {t(`status.${displayStatus}`)}
        </span>
        {status === "RUNNING" && !unavailable && !isError && (
          <span className="text-muted-foreground truncate text-right tabular-nums">
            {health ? (
              health.hasIncomplete && !health.isRunning ? (
                t("home.incomplete")
              ) : health.latest ? (
                t("home.stats", {
                  count: health.fileCount,
                  files: formatInt(health.fileCount),
                  size: formatSize(health.totalSize),
                })
              ) : (
                t("home.noBackups")
              )
            ) : (
              <Skeleton width={100} />
            )}
          </span>
        )}
      </div>
    </Link>
  );
}
