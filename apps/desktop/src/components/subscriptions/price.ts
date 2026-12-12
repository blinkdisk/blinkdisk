import {
  type BillingPeriod,
  type Plan,
  SUBSCRIPTION_PLANS,
} from "@blinkdisk/constants/plans";
import { formatSize } from "@desktop/lib/number";

export function formatPlanSize(plan: Plan) {
  return formatSize(plan.storageGB * 1_000_000_000);
}

export function formatPrice(amount: number, currency: string) {
  return amount.toLocaleString(undefined, {
    style: "currency",
    minimumFractionDigits: 0,
    currency,
  });
}

export function getPlanPrice(priceId?: string) {
  if (!priceId) return;
  for (const plan of SUBSCRIPTION_PLANS) {
    const price = plan.prices.find((price) => price.id === priceId);
    if (price) return { plan, price };
  }
}

export function getPlanChangeAction(
  currentPriceId: string | undefined,
  nextPlan: Plan,
  nextPeriod: BillingPeriod,
) {
  const current = getPlanPrice(currentPriceId);
  if (!current) return "UPGRADE";
  if (current.plan.id === nextPlan.id) return "PERIOD_CHANGE";
  if (current.price.period !== nextPeriod) return "PLAN_AND_PERIOD_CHANGE";
  return nextPlan.storageGB > current.plan.storageGB ? "UPGRADE" : "DOWNGRADE";
}
