import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import {
  STORAGE_USAGE_CRITICAL_THRESHOLD,
  STORAGE_USAGE_WARNING_THRESHOLD,
  TRIAL_DAYS,
  TRIAL_STORAGE,
} from "@blinkdisk/constants/space";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Badge } from "@blinkdisk/ui/badge";
import { Button } from "@blinkdisk/ui/button";
import { Progress } from "@blinkdisk/ui/progress";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { cn } from "@blinkdisk/utils/class";
import { SessionRecovery } from "@desktop/components/accounts/session-recovery";
import { Artwork } from "@desktop/components/artwork";
import { CloudBlinkLogo } from "@desktop/components/icons/cloudblink";
import { SubscriptionPlans } from "@desktop/components/subscriptions/plans";
import {
  formatPlanSize,
  formatPrice,
} from "@desktop/components/subscriptions/price";
import { CloudBlinkStartButton } from "@desktop/components/subscriptions/start-button";
import { useOpenBillingPortal } from "@desktop/hooks/mutations/use-open-billing-portal";
import { useBilling } from "@desktop/hooks/queries/use-billing";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useCloudBlinkPlan } from "@desktop/hooks/use-cloudblink-plan";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useRelativeTime } from "@desktop/hooks/use-relative-time";
import { formatSize } from "@desktop/lib/number";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  CircleAlertIcon,
  ClockIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  HeartIcon,
  MailIcon,
  RefreshCwIcon,
  RulerIcon,
} from "lucide-react";
import { usePostHog } from "posthog-js/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/$accountId/cloudblink")({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useAppTranslation("cloudblink.page");
  const posthog = usePostHog();
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const {
    isOnlineAccount,
    sessionUnavailable,
    availability,
    space,
    subscription,
    retry,
    loading,
    retrying,
  } = useCloudBlinkPlan();
  const plansHeading = useRef<HTMLHeadingElement>(null);
  const { data: vaults } = useVaultList();
  const [comparing, setComparing] = useState(false);
  const customVaults = vaults?.filter(
    (vault) => resolveStorageProviderType(vault.provider) !== "CLOUDBLINK",
  );

  const canStart = availability === "start";
  const showStorage =
    availability === "ready" ||
    (availability === "pastDue" && !!space?.capacity);

  useEffect(() => {
    if (!isOnlineAccount) return;
    posthog.capture("cloudblink_page_show");
    queryClient.invalidateQueries({ queryKey: queryKeys.space });
  }, [isOnlineAccount, posthog, queryClient, queryKeys.space]);

  const canCompare = !!customVaults?.length && (canStart || showStorage);

  useEffect(() => {
    if (comparing) plansHeading.current?.scrollIntoView({ block: "start" });
  }, [comparing]);

  return (
    <div className="app-page min-h-full overflow-y-auto">
      <div className="grid gap-[clamp(2.25rem,4vh,3rem)] compact:gap-6">
        <header className="-mb-2 flex items-center justify-between gap-4 compact:mb-0">
          <h1 aria-label={t("title")}>
            <CloudBlinkLogo className="h-4.5 w-auto [&_path:nth-child(-n+2)]:fill-accent-foreground" />
          </h1>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground px-3"
              onClick={() => window.open("mailto:cloud@blinkdisk.com")}
            >
              <MailIcon />
              {t("contactUs")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                window.open(
                  `${process.env.MARKETING_URL}/cloudblink?ref=desktop`,
                )
              }
            >
              {t("learnMore")}
              <ExternalLinkIcon />
            </Button>
          </div>
        </header>

        {sessionUnavailable ? (
          <SessionRecovery />
        ) : canStart ? (
          <StartTrialSection
            onSeePlans={() => {
              plansHeading.current?.focus({ preventScroll: true });
              plansHeading.current?.scrollIntoView({ block: "start" });
            }}
          />
        ) : showStorage && space ? (
          <StorageSection space={space} subscription={subscription} />
        ) : availability === "unavailable" && loading ? (
          <Skeleton height={250} borderRadius={16} />
        ) : (
          <section className="surface overflow-hidden">
            <PlanNotice
              availability={availability}
              retry={retry}
              retrying={retrying}
            />
            {subscription ? <CurrentPlan subscription={subscription} /> : null}
          </section>
        )}

        <section>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2
              ref={plansHeading}
              tabIndex={-1}
              className="scroll-mt-5 text-lg font-semibold"
            >
              {t("plans.title")}
            </h2>
            {canCompare && (
              <button
                type="button"
                className="text-accent-foreground flex min-h-7 items-center gap-1.5 rounded-sm text-[13px] font-medium underline-offset-3 hover:underline"
                aria-expanded={comparing}
                aria-controls={comparing ? "backup-fit" : undefined}
                onClick={() => setComparing(!comparing)}
              >
                <RulerIcon aria-hidden="true" className="size-4" />
                {t(comparing ? "fit.close" : "fit.title")}
              </button>
            )}
            <p className="text-muted-foreground ml-auto text-xs">
              {t("subscription:upgradeDialog.description")}
            </p>
          </div>
          <SubscriptionPlans
            compareVaults={canCompare && comparing ? customVaults : undefined}
          />
        </section>
      </div>
    </div>
  );
}

function PlanNotice({
  availability,
  retry,
  retrying,
}: {
  availability: ReturnType<typeof useCloudBlinkPlan>["availability"];
  retry?: () => void;
  retrying?: boolean;
}) {
  const { t } = useAppTranslation("cloudblink.page");
  const knownIssue =
    availability === "pastDue" || availability === "storagePending";
  return (
    <Alert variant="warn" className="rounded-none border-0">
      <CircleAlertIcon />
      <AlertTitle>
        {t(knownIssue ? `${availability}.title` : "loadError")}
      </AlertTitle>
      <AlertDescription>
        {knownIssue ? <p>{t(`${availability}.description`)}</p> : null}
        {availability !== "pastDue" && retry ? (
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={retry}
            loading={retrying}
          >
            <RefreshCwIcon />
            {t("retry")}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

function CloudHouse({ children }: { children: ReactNode }) {
  const { t } = useAppTranslation("cloudblink.page");
  const [pets, setPets] = useState(0);

  return (
    <div className="relative flex min-h-48 items-center overflow-hidden bg-[#fff7ee] dark:bg-[#211e27]">
      <div className="relative z-1 w-1/2 py-6 pl-7">{children}</div>
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[74%] [container-type:size] [mask-image:linear-gradient(to_right,transparent_5%,black_54%)]">
        <div className="scene-home absolute top-1/2 right-0 aspect-[2.2] w-[max(100cqw,220cqh)] -translate-y-1/2">
          <button
            type="button"
            aria-label={t("petSina")}
            onClick={() => setPets((count) => count + 1)}
            className="group pointer-events-auto absolute top-[56%] left-[62.4%] h-[11.5%] w-[5.5%] rounded-full"
          >
            <HeartIcon
              key={pets}
              className={cn(
                "absolute right-0 bottom-full w-4 fill-current text-rose-400 opacity-0 drop-shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                pets > 0 &&
                  "motion-safe:animate-[cloudblink-heart_900ms_ease-out]",
              )}
              strokeWidth={0}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

const benefits = ["backpack", "send", "key"] as const;

function StartTrialSection({ onSeePlans }: { onSeePlans: () => void }) {
  const { t } = useAppTranslation("cloudblink.page.empty");
  const { isOnlineAccount } = useAccountId();

  return (
    <section className="surface overflow-hidden">
      <CloudHouse>
        <h2 className="page-title">{t("title")}</h2>
        <p className="mt-2 max-w-[25em] text-sm leading-5 text-pretty text-foreground/75">
          {t("description")}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <CloudBlinkStartButton />
          <button
            type="button"
            className="text-accent-foreground inline-flex items-center gap-1 rounded-sm py-1 text-[13px] font-medium underline-offset-2 hover:underline [@media(min-height:48rem)]:hidden"
            onClick={onSeePlans}
          >
            {t("seePlans")}
            <ArrowDownIcon className="size-3.5" />
          </button>
        </div>
        <p className="mt-2 text-xs font-medium text-balance text-foreground/75">
          {t(isOnlineAccount ? "trial" : "newAccountTrial", {
            storage: formatSize(TRIAL_STORAGE),
            days: TRIAL_DAYS,
          })}
        </p>
      </CloudHouse>
      <ul className="grid grid-cols-3 gap-5 border-t px-6 py-4">
        {benefits.map((icon) => (
          <li key={icon} className="group flex items-start gap-3">
            <Artwork
              name={icon}
              className="size-10 transition-transform duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:-rotate-6 xl:size-12"
            />
            <div>
              <h3 className="text-sm font-semibold">
                {t(`benefits.${icon}.title`)}
              </h3>
              <p className="text-muted-foreground mt-1 text-[13px] leading-[1.4] text-pretty">
                {t(`benefits.${icon}.description`)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Space = NonNullable<ReturnType<typeof useCloudBlinkPlan>["space"]>;
type Subscription = ReturnType<typeof useCloudBlinkPlan>["subscription"];

function StorageSection({
  space,
  subscription,
}: {
  space: Space;
  subscription: Subscription;
}) {
  const { t } = useAppTranslation("cloudblink.page.storage");
  // An empty vault already contains a few kilobytes of metadata.
  const used = space.used < 20_000 ? 0 : space.used;
  const ratio = space.capacity ? Math.min(used / space.capacity, 1) : 0;

  return (
    <section className="surface overflow-hidden">
      <CloudHouse>
        <h2 className="text-sm font-medium">{t("title")}</h2>
        {space.capacity > 0 ? (
          <>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <strong className="text-[34px] font-semibold tracking-[-0.05em]">
                {formatSize(used)}
              </strong>
              <span className="text-foreground/70">
                {t("ofCapacity", { capacity: formatSize(space.capacity) })}
              </span>
            </p>
            <Progress
              aria-label={t("title")}
              value={ratio * 100}
              className={cn(
                "mt-3 [&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:bg-foreground/10",
                ratio >= STORAGE_USAGE_CRITICAL_THRESHOLD
                  ? "[&_[data-slot=progress-indicator]]:bg-destructive"
                  : ratio >= STORAGE_USAGE_WARNING_THRESHOLD &&
                      "[&_[data-slot=progress-indicator]]:bg-amber-500",
              )}
            />
            <div className="mt-2.5 flex flex-wrap justify-between gap-x-3 text-[13px] text-foreground/75">
              <span>
                {t("used", {
                  percent: ratio.toLocaleString(undefined, {
                    style: "percent",
                  }),
                })}
              </span>
              <span>
                {t("free", {
                  remaining: formatSize(Math.max(0, space.capacity - used)),
                })}
              </span>
            </div>
          </>
        ) : (
          <>
            <p className="page-title mt-2">{t("inactive.title")}</p>
            <p className="mt-2 text-sm text-foreground/75">
              {t("inactive.description")}
            </p>
          </>
        )}
      </CloudHouse>
      {subscription?.status === "PAST_DUE" ? (
        <PlanNotice availability="pastDue" />
      ) : ratio >= 1 ? (
        <Alert variant="destructive" className="rounded-none border-x-0">
          <CircleAlertIcon />
          <AlertTitle>{t("full.title")}</AlertTitle>
          <AlertDescription>{t("full.description")}</AlertDescription>
        </Alert>
      ) : null}
      <CurrentPlan space={space} subscription={subscription} />
    </section>
  );
}

function CurrentPlan({
  space,
  subscription,
}: {
  space?: Space;
  subscription: Subscription;
}) {
  const { t, language } = useAppTranslation("cloudblink.page.plan");
  const { data: billing } = useBilling();
  const { mutate: openPortal, isPending } = useOpenBillingPortal();

  const plan = SUBSCRIPTION_PLANS.find((p) => p.id === subscription?.planId);
  const price = plan?.prices.find((p) => p.id === subscription?.priceId);
  const trialEndsIn = useRelativeTime(space?.trialEndsAt);

  if (subscription && plan && price) {
    const active =
      subscription.status === "ACTIVE" || subscription.status === "TRIALING";
    return (
      <div className="flex items-center gap-3 border-t px-6 py-4">
        <CreditCardIcon className="text-muted-foreground size-5 shrink-0" />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">
              {t("current", { capacity: formatPlanSize(plan) })}
            </h3>
            <Badge
              variant={active ? "secondary" : "destructive"}
              className={active ? "bg-success/10 text-success" : undefined}
            >
              {t(`status.${subscription.status}`)}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-[13px]">
            {t(`rate.${price.period.toLowerCase()}`, {
              amount: formatPrice(price.amount, price.currency),
            })}
          </p>
        </div>
        {billing?.portalEnabled ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openPortal()}
            loading={isPending}
          >
            {t("portal")}
            <ExternalLinkIcon />
          </Button>
        ) : null}
      </div>
    );
  }

  if (!space?.trialEndsAt || !space.capacity) return null;
  const endsAt = new Date(space.trialEndsAt);

  return (
    <div className="flex items-center gap-3 border-t px-6 py-4">
      <ClockIcon className="text-muted-foreground size-5 shrink-0" />
      <div>
        <h3 className="text-sm font-semibold">
          {t("trial.endsIn", { trialEndsIn })} ·{" "}
          <time
            className="text-muted-foreground font-normal"
            dateTime={endsAt.toISOString()}
          >
            {endsAt.toLocaleDateString(language, { dateStyle: "medium" })}
          </time>
        </h3>
        <p className="text-muted-foreground mt-1 text-[13px]">
          {t("trial.description")}
        </p>
      </div>
    </div>
  );
}
