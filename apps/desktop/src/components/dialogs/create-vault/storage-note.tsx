import { TRIAL_DAYS, TRIAL_STORAGE } from "@blinkdisk/constants/space";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { useCloudBlinkPlan } from "@desktop/hooks/use-cloudblink-plan";
import { formatSize } from "@desktop/lib/number";
import { RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";

export function CloudBlinkStorageNote() {
  const { t } = useAppTranslation("vault.createDialog.variant.cloudblink");
  const { space, subscription, availability, isOnlineAccount, trial } =
    useCloudBlinkPlan();

  if (availability === "start") {
    return t(isOnlineAccount ? "trialStorage" : "newAccountTrial", {
      trialDays: TRIAL_DAYS,
      trialStorage: formatSize(TRIAL_STORAGE),
    });
  }

  if (availability === "unavailable") return t("managed");
  if (!space)
    return t(subscription && space === null ? "missingStorage" : "managed");
  if (trial === "expired") return t("trialExpired");
  if (trial === "active") {
    if (space.capacity <= space.used) return t("trialFull");
    return t("activeTrial", {
      trialDays: TRIAL_DAYS,
      trialStorage: formatSize(space.capacity),
    });
  }
  if (space.capacity <= space.used) return t("noSpace");
  return t("available", { size: formatSize(space.capacity - space.used) });
}

export function CloudBlinkSetup({
  children,
  creating,
  onChangeStorage,
  onViewPlan,
}: {
  children: (trial: boolean) => ReactNode;
  creating: boolean;
  onChangeStorage?: () => void;
  onViewPlan?: () => void;
}) {
  const { t } = useAppTranslation("cloudblink.page");
  const {
    isOnlineAccount,
    availability,
    space,
    trial,
    loading,
    retry,
    retrying,
  } = useCloudBlinkPlan();
  const startTrial = availability === "start";

  // With no space the server starts a trial, even for an existing subscriber.
  const canUseSpace =
    availability !== "unavailable" && space && space.capacity > 0;
  if (creating || (isOnlineAccount && (canUseSpace || startTrial)))
    return children(startTrial);

  const issue =
    availability === "pastDue" || availability === "storagePending"
      ? availability
      : undefined;
  const storageProblem =
    trial === "expired"
      ? "vault:createDialog.variant.cloudblink.trialExpired"
      : "vault:createDialog.variant.cloudblink.noSpace";
  return (
    <div className="grid gap-4">
      {loading ? (
        <p role="status" className="text-muted-foreground text-sm">
          {t("subscription:upgradeDialog.plan.loading")}
        </p>
      ) : (
        <Alert variant="warn">
          <AlertTitle>
            {t(
              issue
                ? `${issue}.title`
                : availability === "ready"
                  ? storageProblem
                  : "loadError",
            )}
          </AlertTitle>
          {issue && (
            <AlertDescription>{t(`${issue}.description`)}</AlertDescription>
          )}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {!loading && (
          <Button type="button" onClick={retry} loading={retrying}>
            <RefreshCwIcon />
            {t("retry")}
          </Button>
        )}
        {loading ? null : onViewPlan ? (
          <Button type="button" variant="secondary" onClick={onViewPlan}>
            {t("vault:createDialog.variant.cloudblink.viewPlan")}
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.open("mailto:cloud@blinkdisk.com")}
          >
            {t("contactUs")}
          </Button>
        )}
        {onChangeStorage && (
          <Button type="button" variant="ghost" onClick={onChangeStorage}>
            {t("vault:createDialog.details.storage.change")}
          </Button>
        )}
      </div>
    </div>
  );
}
