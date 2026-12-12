import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { PlanChangeDialog } from "@desktop/components/dialogs/plan-change";
import {
  formatPlanSize,
  formatPrice,
} from "@desktop/components/subscriptions/price";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values = {}) => [key, ...Object.values(values)].join(" "),
  }),
}));

vi.mock("@blinkdisk/ui/dialog", () => {
  const Content = ({ children }: PropsWithChildren) => children;
  return {
    Dialog: Content,
    DialogContent: Content,
    DialogHeader: Content,
    DialogTitle: Content,
    DialogDescription: Content,
  };
});

vi.mock("@desktop/hooks/mutations/use-change-plan", () => ({
  useChangePlan: () => ({ mutateAsync: vi.fn() }),
}));

describe("plan change confirmation", () => {
  const [current, next] = SUBSCRIPTION_PLANS;
  const monthly = current?.prices.find((price) => price.period === "MONTHLY");
  const yearly = next?.prices.find((price) => price.period === "YEARLY");
  if (!current || !next || !monthly || !yearly)
    throw new Error("Missing subscription plans");

  function renderChange(currentPriceId: string, priceId: string) {
    return renderToStaticMarkup(
      <PlanChangeDialog
        isOpen
        setIsOpen={vi.fn()}
        change={{ action: "PLAN_AND_PERIOD_CHANGE", currentPriceId, priceId }}
      />,
    );
  }

  it("compares the two full recurring rates and requests explicit consent", () => {
    const markup = renderChange(monthly.id, yearly.id);
    expect(markup).toContain(
      `${formatPlanSize(current)} · rate.monthly ${formatPrice(monthly.amount, monthly.currency)}`,
    );
    expect(markup).toContain(
      `${formatPlanSize(next)} · rate.yearly ${formatPrice(yearly.amount, yearly.currency)}`,
    );
    expect(markup).toContain(">info<");
    expect(markup).toContain("confirmation");
    expect(markup).toContain('aria-checked="false"');
    expect(markup).toContain("PLAN_AND_PERIOD_CHANGE.submit");
  });

  it("does not offer a charge when either rate is unknown or they are identical", () => {
    expect(renderChange("unknown", yearly.id)).toBe("");
    expect(renderChange(monthly.id, "unknown")).toBe("");
    expect(renderChange(monthly.id, monthly.id)).toBe("");
  });
});
