import {
  type BillingPeriod,
  type Plan,
  SUBSCRIPTION_PLANS,
} from "@blinkdisk/constants/plans";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { usePlanPrices } from "@blinkdisk/hooks/use-plan-prices";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@blinkdisk/ui/tabs";
import { cn } from "@blinkdisk/utils/class";
import cabinDay from "@desktop/assets/cabin-day.webp";
import cabinNight from "@desktop/assets/cabin-night.webp";
import milo from "@desktop/assets/milo.webp";
import { Artwork } from "@desktop/components/artwork";
import { PendingCheckoutDialog } from "@desktop/components/dialogs/pending-checkout";
import {
  type PlanChange,
  PlanChangeDialog,
} from "@desktop/components/dialogs/plan-change";
import { BackupFit } from "@desktop/components/subscriptions/backup-fit";
import {
  formatPlanSize,
  formatPrice,
  getPlanChangeAction,
  getPlanPrice,
} from "@desktop/components/subscriptions/price";
import { CloudBlinkStartButton } from "@desktop/components/subscriptions/start-button";
import { useCheckout } from "@desktop/hooks/mutations/use-checkout";
import { useOpenBillingPortal } from "@desktop/hooks/mutations/use-open-billing-portal";
import { useBilling } from "@desktop/hooks/queries/use-billing";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useCloudBlinkPlan } from "@desktop/hooks/use-cloudblink-plan";
import { formatInt } from "@desktop/lib/number";
import {
  ArrowRightIcon,
  ExternalLinkIcon,
  MailIcon,
  MinusIcon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import "@desktop/components/subscriptions/cloudblink.css";

const plans = SUBSCRIPTION_PLANS;

type SubscriptionPlansProps = {
  compareVaults?: ZVaultType[];
};

export function SubscriptionPlans(props: SubscriptionPlansProps) {
  const { accountId } = useAccountId();
  return <AccountPlans key={accountId} {...props} />;
}

function AccountPlans({ compareVaults }: SubscriptionPlansProps) {
  const { t } = useAppTranslation("subscription.upgradeDialog.plan");
  const account = useCloudBlinkPlan(5000);
  const { availability, isOnlineAccount, subscription, space } = account;
  const comparisonSpace =
    availability === "start"
      ? null
      : availability === "ready" || availability === "pastDue"
        ? (space ?? undefined)
        : undefined;
  const picker = useRef<HTMLDivElement>(null);
  const [selectedPlanIndex, setSelectedPlanIndex] = useState(0);
  const [selectedPeriod, setPeriod] = useState<BillingPeriod>();
  const period =
    selectedPeriod ??
    getPlanPrice(subscription?.priceId)?.price.period ??
    "YEARLY";
  const [checkoutUrl, setCheckoutUrl] = useState<string>();
  const [changeOpen, setChangeOpen] = useState(false);
  const [change, setChange] = useState<
    PlanChange & { subscriptionId: string }
  >();
  const selectedPlan = plans[selectedPlanIndex];
  const canCheckout = availability === "ready" && subscription === null;
  const next = getPlanPrice(change?.priceId);
  const canConfirmChange =
    availability === "ready" &&
    !!change &&
    change.subscriptionId === subscription?.id &&
    change.currentPriceId === subscription?.priceId &&
    !!next &&
    !!space &&
    space.used <= next.plan.storageGB * 1_000_000_000;

  useEffect(() => {
    if (!subscription?.planId) return;

    const currentPlanIndex = plans.findIndex(
      (plan) => plan.id === subscription.planId,
    );
    const currentPlan = plans[currentPlanIndex];
    if (!currentPlan) return;

    if (availability !== "ready") {
      setSelectedPlanIndex(currentPlanIndex);
      return;
    }

    const nextPlanIndex = plans.findIndex(
      (plan) => plan.storageGB > currentPlan.storageGB,
    );

    setSelectedPlanIndex(
      nextPlanIndex === -1 ? currentPlanIndex : nextPlanIndex,
    );
  }, [availability, subscription?.planId]);

  useEffect(() => {
    if (!subscription?.priceId) return;
    setPeriod(undefined);
  }, [subscription?.priceId]);

  useEffect(() => {
    if (!canCheckout && checkoutUrl) setCheckoutUrl(undefined);
    if (!canConfirmChange) setChangeOpen(false);
  }, [canCheckout, canConfirmChange, checkoutUrl]);

  return (
    <>
      {isOnlineAccount ? (
        <>
          <PendingCheckoutDialog
            isOpen={canCheckout && !!checkoutUrl}
            setIsOpen={() => setCheckoutUrl(undefined)}
            url={checkoutUrl}
          />
          <PlanChangeDialog
            key={canConfirmChange ? change?.priceId : undefined}
            isOpen={canConfirmChange && changeOpen}
            setIsOpen={setChangeOpen}
            change={canConfirmChange ? change : undefined}
          />
        </>
      ) : null}

      {compareVaults?.length && comparisonSpace !== undefined ? (
        <BackupFit
          vaults={compareVaults}
          space={comparisonSpace}
          onShowPlan={(index) => {
            setSelectedPlanIndex(index);
            picker.current
              ?.querySelector("input")
              ?.focus({ preventScroll: true });
            picker.current?.scrollIntoView({ block: "nearest" });
          }}
        />
      ) : null}
      <div
        ref={picker}
        className="bg-muted grid grid-cols-[1.1fr_1fr] items-center gap-3 rounded-[20px] p-3"
      >
        <StoragePicker
          index={selectedPlanIndex}
          onChange={setSelectedPlanIndex}
        />
        <div className="surface flex min-h-64 flex-col items-center justify-between gap-5 p-5 text-center compact:min-h-58 compact:gap-4 compact:py-4">
          {selectedPlan ? (
            <PlanPricing
              account={account}
              plan={selectedPlan}
              period={period}
              setPeriod={setPeriod}
              onCheckout={setCheckoutUrl}
              onChange={(change) => {
                if (!subscription) return;
                setChange({ ...change, subscriptionId: subscription.id });
                setChangeOpen(true);
              }}
            />
          ) : (
            <>
              <Artwork name="cloud" className="size-14" />
              <div>
                <h3 className="text-xl font-semibold">{t("contact.title")}</h3>
                <p className="text-muted-foreground mt-1 text-[13px] text-balance">
                  {t("contact.description")}
                </p>
              </div>
              <Button
                className="w-full"
                onClick={() => window.open("mailto:cloud@blinkdisk.com")}
              >
                <MailIcon />
                {t("contact.button")}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="mt-8 flex items-center gap-4 px-2 compact:mt-6">
        <Artwork name="team" className="size-13" />
        <div className="flex-1">
          <h3 className="text-sm font-semibold">{t("business.title")}</h3>
          <p className="text-muted-foreground mt-0.5 text-[13px]">
            {t("business.description")}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.open("mailto:cloud@blinkdisk.com")}
        >
          <MailIcon />
          {t("business.button")}
        </Button>
      </div>
    </>
  );
}

type StoragePickerProps = {
  index: number;
  onChange: (index: number) => void;
};

function StoragePicker({ index, onChange }: StoragePickerProps) {
  const { t } = useAppTranslation("subscription.upgradeDialog.plan");
  const first = plans[0];
  const last = plans.at(-1);
  if (!first || !last) return null;

  const plan = plans[index];
  const capacity = plan ? formatPlanSize(plan) : `${formatPlanSize(last)}+`;
  const photos = formatInt(((plan ?? last).storageGB * 1000) / 4);

  return (
    <div className="px-4 py-2 text-center lg:px-7">
      <p className="text-sm font-medium">{t("storage")}</p>
      <div className="mt-3 flex items-center justify-between gap-2 compact:mt-2">
        <Button
          aria-label={t("less")}
          size="icon-sm"
          variant="secondary"
          onClick={() => onChange(index - 1)}
          disabled={index === 0}
        >
          <MinusIcon />
        </Button>
        <span
          aria-live="polite"
          className="text-[34px] font-semibold leading-tight tracking-[-0.05em]"
        >
          {capacity}
        </span>
        <Button
          aria-label={t("more")}
          size="icon-sm"
          variant="secondary"
          onClick={() => onChange(index + 1)}
          disabled={!plan}
        >
          <PlusIcon />
        </Button>
      </div>
      <input
        type="range"
        className="cloudblink-slider mt-3 mb-1 compact:mt-2"
        aria-label={t("storage")}
        aria-valuetext={capacity}
        min={0}
        max={plans.length}
        step={1}
        value={index}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        style={
          { "--progress": `${(100 * index) / plans.length}%` } as CSSProperties
        }
      />
      <div className="text-muted-foreground flex justify-between text-xs font-medium">
        <span>{formatPlanSize(first)}</span>
        <span>{formatPlanSize(last)}+</span>
      </div>
      <div className="group mt-6 flex items-center justify-center gap-5 border-t pt-6 text-left compact:mt-4 compact:pt-4">
        <div className="relative h-9 w-11 shrink-0" aria-hidden="true">
          {[cabinDay, cabinNight, milo].map((src, index) => (
            <img
              key={src}
              src={src}
              alt=""
              className={cn(
                "absolute inset-0 size-full rounded-[3px] border-2 border-b-5 border-[#fffaf3] object-cover shadow-md transition-transform duration-300",
                index === 0 &&
                  "-translate-x-2 -rotate-15 motion-safe:group-hover:-translate-x-4 motion-safe:group-hover:-rotate-22",
                index === 1 &&
                  "translate-x-2 rotate-15 motion-safe:group-hover:translate-x-4 motion-safe:group-hover:rotate-22",
                index === 2 &&
                  "rotate-3 motion-safe:group-hover:-translate-y-1",
              )}
            />
          ))}
        </div>
        <div>
          <p className="text-[13px] font-semibold">
            {t(plan ? "photos" : "morePhotos", { photos })}
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {t("estimate")}
          </p>
        </div>
      </div>
    </div>
  );
}

type PlanPricingProps = {
  account: ReturnType<typeof useCloudBlinkPlan>;
  plan: Plan;
  period: BillingPeriod;
  setPeriod: (period: BillingPeriod) => void;
  onCheckout: (url: string) => void;
  onChange: (change: PlanChange) => void;
};

function PlanPricing({
  account,
  plan,
  period,
  setPeriod,
  onCheckout,
  onChange,
}: PlanPricingProps) {
  const { t } = useAppTranslation("subscription.upgradeDialog");
  const { availability, subscription, space, retry, loading, retrying } =
    account;
  const { mutate: checkout, isPending: isCheckoutPending } = useCheckout({
    onSuccess: ({ url }) => onCheckout(url),
  });

  const { price, savings, monthlyAmount } = usePlanPrices(plan, period, "USD");
  if (!price || monthlyAmount === null) return null;

  const current = price.id === subscription?.priceId;
  const action = getPlanChangeAction(subscription?.priceId, plan, period);
  const insufficient = !!space && space.used > plan.storageGB * 1_000_000_000;
  const capacity = formatPlanSize(plan);

  return (
    <>
      <Tabs
        value={period}
        onValueChange={(to) => setPeriod(to as BillingPeriod)}
        className="w-full"
      >
        <TabsList
          className="bg-muted h-9 w-full"
          aria-label={t("period.label")}
        >
          <TabsTrigger value="MONTHLY">{t("period.monthly")}</TabsTrigger>
          <TabsTrigger value="YEARLY">{t("period.yearly")}</TabsTrigger>
        </TabsList>
      </Tabs>
      <div aria-live="polite" aria-atomic="true">
        <p className="text-muted-foreground flex items-baseline justify-center gap-1.5 text-sm">
          <strong className="text-foreground text-4xl font-semibold tracking-[-0.055em]">
            {formatPrice(monthlyAmount, price.currency)}
          </strong>
          {t("plan.perMonth")}
        </p>
        <p className="text-muted-foreground mt-1 text-[13px]">
          {t(
            `cloudblink:page.plan.${current ? "rate" : "amount"}.${period.toLowerCase()}`,
            {
              amount: formatPrice(price.amount, price.currency),
            },
          )}
        </p>
        {availability === "pastDue" || availability === "storagePending" ? (
          <p className="text-destructive mt-1 text-[13px]">
            {t(`plan.${availability}`)}
          </p>
        ) : availability === "unavailable" ? null : insufficient && !current ? (
          <p className="text-destructive mt-1 text-[13px]">
            {t("plan.insufficientStorage", { capacity })}
          </p>
        ) : current ? (
          <p className="text-success mt-1 text-[13px] font-medium">
            {t("plan.current")}
          </p>
        ) : savings && savings.yearly > 0 ? (
          <p className="text-accent-foreground mt-1 text-[13px] font-medium">
            {t("plan.yearlySavings", {
              savings: formatPrice(savings.yearly, price.currency),
            })}
          </p>
        ) : null}
      </div>
      {availability === "start" ? (
        <CloudBlinkStartButton className="w-full" />
      ) : availability === "unavailable" ||
        availability === "storagePending" ? (
        <Button
          className="w-full"
          variant="secondary"
          onClick={retry}
          loading={retrying}
        >
          <RefreshCwIcon />
          {t(loading ? "plan.loading" : "plan.retry")}
        </Button>
      ) : availability === "pastDue" || current ? (
        <ManagePlanButton />
      ) : (
        <Button
          className="w-full"
          disabled={insufficient}
          loading={isCheckoutPending}
          variant={
            action === "DOWNGRADE" ||
            (action === "PERIOD_CHANGE" && period === "MONTHLY")
              ? "secondary"
              : "default"
          }
          onClick={() =>
            subscription
              ? onChange({
                  action,
                  priceId: price.id,
                  currentPriceId: subscription.priceId,
                })
              : checkout({ priceId: price.id })
          }
        >
          {action === "PERIOD_CHANGE"
            ? t(`plan.switch.${period.toLowerCase()}`)
            : action === "PLAN_AND_PERIOD_CHANGE"
              ? t(`plan.switchPlan.${period.toLowerCase()}`, { capacity })
              : t(action === "DOWNGRADE" ? "plan.downgrade" : "plan.upgrade", {
                  capacity,
                })}
          <ArrowRightIcon />
        </Button>
      )}
    </>
  );
}

function ManagePlanButton() {
  const { t } = useAppTranslation("subscription.upgradeDialog");
  const { data: billing, isLoading } = useBilling();
  const { mutate: manage, isPending } = useOpenBillingPortal();

  return (
    <Button
      className="w-full"
      variant="secondary"
      onClick={() =>
        billing?.portalEnabled
          ? manage()
          : window.open("mailto:cloud@blinkdisk.com")
      }
      loading={isLoading || isPending}
    >
      {billing?.portalEnabled ? (
        <>
          {t("plan.manage")}
          <ExternalLinkIcon />
        </>
      ) : (
        <>
          <MailIcon />
          {t("cloudblink:page.contactUs")}
        </>
      )}
    </Button>
  );
}
