import type { BillingPeriod } from "@blinkdisk/constants/plans";
import { TRIAL_DAYS } from "@blinkdisk/constants/space";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blinkdisk/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@blinkdisk/ui/tabs";
import FreePricingCalculator from "@marketing/components/compare/react/FreePricingCalculator";
import { cloudPlans, trialStorage } from "@marketing/data/cloudblink";
import { useState } from "react";

const planItems = [
  { value: "-1", label: `${trialStorage} (${TRIAL_DAYS}-day trial)` },
  ...cloudPlans.map((plan, index) => ({
    value: String(index),
    label: plan.storage,
  })),
];

export default function BlinkDiskPricingCalculator() {
  const [period, setPeriod] = useState<BillingPeriod>("YEARLY");
  const [planIndex, setPlanIndex] = useState(-1);

  const plan = cloudPlans[planIndex];
  const displayAmount = plan?.[period === "YEARLY" ? "yearly" : "monthly"] ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <FreePricingCalculator />

      <div className="flex w-full items-center gap-4">
        <hr className="w-full border-t" />
        <p className="text-muted-foreground text-sm">or</p>
        <hr className="w-full border-t" />
      </div>

      <div className="bg-card rounded-xl border p-4">
        <p className="text-lg font-semibold">CloudBlink</p>
        <p className="text-muted-foreground text-sm">
          Our optional cloud storage service
        </p>

        <Select
          value={String(planIndex)}
          onValueChange={(value) => setPlanIndex(Number(value))}
          items={planItems}
        >
          <SelectTrigger className="bg-secondary mt-5 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-48">
            {planItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {plan && (
          <Tabs
            value={period}
            onValueChange={(value) => setPeriod(value as BillingPeriod)}
            className="mt-3"
          >
            <TabsList className="w-full">
              <TabsTrigger value="MONTHLY">Monthly</TabsTrigger>
              <TabsTrigger value="YEARLY">
                Yearly
                {plan.savings > 0 && (
                  <span className="bg-primary/10 rounded px-1.5 py-0.5 text-xs text-[var(--link)]">
                    Save ${plan.savings}
                    <span className="sr-only"> per year</span>
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        <div className="mt-5 flex items-baseline gap-2">
          <span className="text-3xl font-bold">
            {displayAmount.toLocaleString(undefined, {
              style: "currency",
              currency: plan?.currency ?? "USD",
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
          </span>
          <span
            className={
              !plan ? "text-foreground/80 font-medium" : "text-muted-foreground"
            }
          >
            {!plan
              ? `for ${TRIAL_DAYS} days`
              : period === "YEARLY"
                ? "/year"
                : "/month"}
          </span>
        </div>
      </div>
    </div>
  );
}
