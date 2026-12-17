import {
  TRIAL_ELAPSED_CRITICAL_THRESHOLD,
  TRIAL_ELAPSED_WARNING_THRESHOLD,
} from "@blinkdisk/constants/trial";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import { formatSize } from "@desktop/lib/number";
import { CircleFadingArrowUpIcon } from "lucide-react";

type SidebarTrialAlertProps = {
  capacity: number;
  trialStartedAt: Date | string;
  trialEndsAt: Date | string;
};

export function SidebarTrialAlert({
  capacity,
  trialStartedAt,
  trialEndsAt,
}: SidebarTrialAlertProps) {
  const { t } = useAppTranslation("sidebar.trialAlert");
  const { openUpgradeDialog } = useUpgradeDialog();

  const trialEndsIn = useRelativeTime(trialEndsAt);

  const trialStartedAtMs = new Date(trialStartedAt).getTime();
  const trialEndsAtMs = new Date(trialEndsAt).getTime();
  const trialDurationMs = trialEndsAtMs - trialStartedAtMs;
  const trialElapsed = Math.min(
    Math.max(
      trialDurationMs <= 0
        ? 1
        : (Date.now() - trialStartedAtMs) / trialDurationMs,
      0,
    ),
    1,
  );

  const threshold =
    trialElapsed >= TRIAL_ELAPSED_CRITICAL_THRESHOLD
      ? "critical"
      : trialElapsed >= TRIAL_ELAPSED_WARNING_THRESHOLD
        ? "warning"
        : "active";
  const variant =
    threshold === "critical"
      ? "destructive"
      : threshold === "warning"
        ? "warn"
        : "default";
  const copyThreshold = threshold === "critical" ? "warning" : threshold;

  return (
    <Alert
      role="status"
      variant={variant}
      className="ph-no-capture ph-mask rounded-[14px] p-3.5 compact:p-2.5"
    >
      <AlertTitle className="text-[13px] font-semibold line-clamp-none">
        <span className="compact:hidden">{t(`${copyThreshold}.title`)}</span>
        <span className="hidden compact:block">
          {t("compact", { trialEndsIn })}
        </span>
      </AlertTitle>
      <AlertDescription className="mt-0.5 text-xs leading-relaxed">
        <span className="compact:hidden">
          {t(`${copyThreshold}.description`, {
            capacity: formatSize(capacity),
            trialEndsIn,
          })}
        </span>
        <Button
          className="mt-2 w-full h-8 text-xs px-2 compact:mt-1 compact:h-7"
          size="sm"
          variant={variant}
          onClick={openUpgradeDialog}
        >
          <CircleFadingArrowUpIcon />
          {t("button")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
