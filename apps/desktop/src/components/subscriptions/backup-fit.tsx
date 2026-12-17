import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";

import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import { Loader } from "@blinkdisk/ui/loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@blinkdisk/ui/select";
import { cn } from "@blinkdisk/utils/class";
import { formatPlanSize } from "@desktop/components/subscriptions/price";
import { ProviderArt } from "@desktop/components/vaults/provider-art";
import { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { estimateBackupFit } from "@desktop/lib/backup-fit";
import type { CloudBlinkSpace } from "@desktop/lib/cloudblink-space";
import { formatSize } from "@desktop/lib/number";
import {
  ArrowDownIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useState } from "react";

type BackupFitProps = {
  vaults: ZVaultType[];
  space: CloudBlinkSpace | null;
  onShowPlan: (index: number) => void;
};

export function BackupFit({ vaults, space, onShowPlan }: BackupFitProps) {
  const { t } = useAppTranslation("cloudblink.page.fit");
  const [id, setId] = useState<string>();
  const vault = vaults.find((vault) => vault.id === id) ?? vaults[0];
  const { queries } = useBackupHealth(vault ? [vault] : [], { watch: false });
  const query = queries[0];
  const fit = estimateBackupFit(query?.isError ? null : query?.data, space);
  if (!vault || !query) return null;
  const plan =
    fit.state === "ready" ? SUBSCRIPTION_PLANS[fit.planIndex] : undefined;

  return (
    <div
      id="backup-fit"
      className="ph-no-capture surface mb-3 flex flex-col gap-3 p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1"
    >
      <div className="flex items-center gap-5">
        <Select
          items={vaults.map(({ id, name }) => ({ value: id, label: name }))}
          value={vault.id}
          onValueChange={(value) => {
            if (value) setId(value);
          }}
        >
          <SelectTrigger
            className="min-w-0 w-1/3 shrink-0"
            title={vault.name}
            aria-label={t("vault", { name: vault.name })}
          >
            <ProviderArt provider={vault.provider} className="size-7" />
            <span className="min-w-0 flex-1 truncate text-left">
              {vault.name}
            </span>
          </SelectTrigger>
          <SelectContent className="ph-no-capture max-w-80">
            {vaults.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                <span className="flex min-w-0 items-center gap-2">
                  <ProviderArt provider={item.provider} className="size-6" />
                  <span className="truncate">{item.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="min-w-0 flex-1 text-[13px]" role="status">
          {query.isPending ? (
            <span className="text-muted-foreground flex items-center gap-2">
              <Loader small />
              {t("checking")}
            </span>
          ) : fit.state !== "ready" ? (
            <div className="flex items-center gap-3">
              <p className="flex-1 text-pretty">{t(fit.state)}</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => query.refetch()}
                loading={query.isFetching}
              >
                <RefreshCwIcon />
                {t("retry")}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-semibold">
                  {fit.remaining >= 0 ? (
                    <CheckCircle2Icon className="size-4 shrink-0 text-success" />
                  ) : (
                    <CircleAlertIcon className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                  )}
                  {t(
                    !fit.capacity ? "inactive" : fit.trial ? "trial" : "plan",
                    {
                      size: formatSize(fit.total),
                      capacity: formatSize(fit.capacity),
                    },
                  )}
                </p>
                {fit.capacity > 0 && (
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {t(fit.remaining >= 0 ? "spare" : "over", {
                      size: formatSize(Math.abs(fit.remaining)),
                    })}
                  </span>
                )}
              </div>
              {fit.capacity > 0 && (
                <div
                  className="bg-foreground/10 mt-2.5 flex h-1.5 overflow-hidden rounded-full"
                  aria-hidden="true"
                >
                  <span
                    className="bg-muted-foreground/60 shrink-0"
                    style={{
                      width: `${Math.min(100, (fit.used / fit.capacity) * 100)}%`,
                    }}
                  />
                  <span
                    className={cn(
                      "rounded-r-full transition-[width] duration-300",
                      fit.remaining >= 0 ? "bg-primary" : "bg-amber-500",
                    )}
                    style={{
                      width: `${Math.min(100, (fit.size / fit.capacity) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 border-t pt-3">
        <p className="text-muted-foreground max-w-lg text-xs leading-[1.5] text-pretty">
          {fit.state === "ready" &&
            fit.used > 0 &&
            t("withUsage", {
              used: formatSize(fit.used),
              size: formatSize(fit.size),
            })}{" "}
          {t(fit.state === "ready" ? "estimate" : "privacy")}
        </p>
        {fit.state === "ready" && (
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0 text-xs"
            onClick={() =>
              onShowPlan(plan ? fit.planIndex : SUBSCRIPTION_PLANS.length)
            }
          >
            {plan
              ? t("showPlan", { capacity: formatPlanSize(plan) })
              : t("showCustom")}
            <ArrowDownIcon />
          </Button>
        )}
      </div>
    </div>
  );
}
