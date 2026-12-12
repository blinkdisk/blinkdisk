import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_DAYS, TRIAL_STORAGE } from "@blinkdisk/constants/space";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Badge } from "@blinkdisk/ui/badge";
import { Button } from "@blinkdisk/ui/button";
import { RadioGroup, RadioGroupItem } from "@blinkdisk/ui/radio-group";
import { cn } from "@blinkdisk/utils/class";
import { CloudBlinkLogo } from "@desktop/components/icons/cloudblink";
import { useOnboardingProgress } from "@desktop/components/onboarding/progress";
import {
  OnboardingHeading,
  OnboardingSection,
} from "@desktop/components/onboarding/step";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useCloudBlinkPlan } from "@desktop/hooks/use-cloudblink-plan";
import { formatSize } from "@desktop/lib/number";
import type { OnboardingStorage as StorageChoice } from "@desktop/lib/onboarding";
import { ArrowRightIcon, CheckIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

export function OnboardingStorage() {
  const { t } = useAppTranslation("onboarding.storage");
  const { isOnlineAccount, space, subscription, availability } =
    useCloudBlinkPlan();
  const { storage, setStorage, setView } = useOnboarding();
  const { openAuthDialog } = useAuthDialog();
  const { summary, retrySizes } = useOnboardingProgress().folderSelection;

  const trial = availability === "start";
  const available = trial
    ? TRIAL_STORAGE
    : space
      ? Math.max(0, space.capacity - space.used)
      : undefined;
  const estimateReady = !summary.isCalculating && !summary.hasUnavailable;
  const measured = estimateReady && summary.bytes > 0;
  const custom = storage === "CUSTOM";
  const plan = SUBSCRIPTION_PLANS.find(
    (plan) => plan.storageGB * 1_000_000_000 >= summary.bytes,
  );
  const yearly = plan?.prices.find((price) => price.period === "YEARLY");

  function next() {
    if (custom) return setView("provider");
    if (isOnlineAccount) return setView("password");

    void openAuthDialog("register", "onboarding-cloudblink");
  }

  return (
    <>
      <OnboardingHeading title={t("title")} description={t("description")} />
      <OnboardingSection className="compact:mt-3.5 mt-6">
        <RadioGroup
          aria-label={t("title")}
          className="gap-3"
          value={storage}
          onValueChange={(value) => setStorage(value as StorageChoice)}
        >
          <StorageOption value="CLOUDBLINK">
            <span className="flex items-center justify-between gap-3">
              <span aria-hidden="true">
                <CloudBlinkLogo className="h-3.5 w-auto" />
              </span>
              <span className="sr-only">CloudBlink</span>
              <Badge
                variant="subtle"
                className="bg-accent text-accent-foreground border-transparent"
              >
                {t("recommended")}
              </Badge>
            </span>
            <span className="compact:mt-2 compact:gap-1 mt-3.5 grid gap-1.5">
              {subscription && space === null ? (
                <span className="text-muted-foreground text-sm">
                  {t("vault:createDialog.variant.cloudblink.missingStorage")}
                </span>
              ) : (
                <Benefit>{t("cloudblink.noSetup")}</Benefit>
              )}
              {trial && (
                <Benefit>
                  {t("cloudblink.trial", {
                    storage: formatSize(TRIAL_STORAGE),
                    days: TRIAL_DAYS,
                  })}
                </Benefit>
              )}
              {trial && plan && yearly && estimateReady && (
                <Benefit>
                  {t("cloudblink.price", {
                    storage: plan.storageGB.toLocaleString(),
                    price: (yearly.amount / 12).toLocaleString(undefined, {
                      style: "currency",
                      currency: yearly.currency,
                      minimumFractionDigits: 0,
                    }),
                  })}
                </Benefit>
              )}
            </span>
            {!estimateReady ? (
              <span
                role="status"
                className="compact:mt-2 compact:pt-2 text-muted-foreground mt-3.5 block border-t pt-3 text-[0.8125rem]"
              >
                {t(
                  summary.hasUnavailable
                    ? "cloudblink.unavailable"
                    : "cloudblink.calculating",
                )}
              </span>
            ) : (
              available !== undefined &&
              (measured || !trial) && (
                <CapacityEstimate
                  bytes={measured ? summary.bytes : undefined}
                  available={available}
                />
              )
            )}
          </StorageOption>
          <StorageOption value="CUSTOM">
            <span className="flex items-center justify-between gap-3">
              <span className="font-semibold leading-5">
                {t("custom.title")}
              </span>
              <Badge variant="muted" className="border-transparent">
                {t("custom.free")}
              </Badge>
            </span>
            <span className="text-muted-foreground mt-1.5 block text-sm leading-5">
              {t("custom.description")}
            </span>
          </StorageOption>
        </RadioGroup>
      </OnboardingSection>
      <OnboardingSection order={2} className="compact:mt-3.5 mt-6">
        {!custom && summary.hasUnavailable && (
          <Button
            size="sm"
            variant="secondary"
            className="mb-3 w-full"
            onClick={retrySizes}
          >
            {t("cloudblink.retrySizes")}
          </Button>
        )}
        <Button size="lg" className="w-full" onClick={next}>
          {t(
            custom
              ? "continue.custom"
              : trial
                ? "continue.trial"
                : "continue.cloudblink",
          )}
          <ArrowRightIcon />
        </Button>
        {!isOnlineAccount && (
          <p className="text-muted-foreground compact:mt-1.5 mt-3 text-center text-[0.8125rem]">
            {t(custom ? "custom.note" : "signInHint")}
          </p>
        )}
      </OnboardingSection>
    </>
  );
}

function Benefit({ children }: { children: ReactNode }) {
  return (
    <span className="text-muted-foreground flex items-start gap-2 text-sm">
      <CheckIcon className="text-accent-foreground mt-0.5 size-4 shrink-0" />
      {children}
    </span>
  );
}

function CapacityEstimate({
  bytes,
  available,
}: {
  bytes?: number;
  available: number;
}) {
  const { t } = useAppTranslation("onboarding.storage.cloudblink");
  const exceeds = bytes !== undefined && bytes > available;

  return (
    <span
      className={cn(
        "compact:mt-2 compact:gap-1.5 compact:pt-2 mt-3.5 flex flex-col gap-2 border-t pt-3 text-[0.8125rem] font-medium",
        exceeds && "text-amber-700 dark:text-amber-400",
      )}
    >
      <span className="flex items-start gap-2">
        {exceeds && <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />}
        {t(!bytes ? "available" : exceeds ? "exceeds" : "fits", {
          size: bytes && formatSize(bytes, { round: 1 }),
          storage: formatSize(available, { round: 1 }),
        })}
      </span>
      {!!bytes && !exceeds && (
        <span className="bg-foreground/10 h-1.5 overflow-hidden rounded-full">
          <span
            className="bg-primary block h-full min-w-1.5 rounded-full transition-[width] duration-500"
            style={{ width: `${(bytes / available) * 100}%` }}
          />
        </span>
      )}
    </span>
  );
}

type StorageOptionProps = {
  value: StorageChoice;
  children: ReactNode;
};

function StorageOption({ value, children }: StorageOptionProps) {
  const id = `onboarding-storage-${value}`;

  return (
    <label
      htmlFor={id}
      className="bg-card hover:border-foreground/25 has-data-checked:bg-primary/4 has-data-checked:border-primary has-data-checked:ring-primary/10 has-focus-visible:outline-ring compact:p-3 flex gap-3.5 rounded-2xl border p-5 transition-[background-color,border-color,box-shadow] has-data-checked:ring-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
    >
      <RadioGroupItem id={id} value={value} className="size-5" />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}
