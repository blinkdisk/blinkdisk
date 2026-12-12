import { useSubscription } from "@desktop/hooks/queries/use-subscription";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { usePlanChange } from "@desktop/hooks/use-plan-change";
import { useEffect, useRef } from "react";

export function useSubscriptionWatch() {
  const previous = useRef<{ [accountId: string]: string | null }>({});

  const { accountId, isOnlineAccount } = useAccountId();
  const { data: subscription } = useSubscription();
  const { onPlanChange } = usePlanChange();

  useEffect(() => {
    if (!accountId || !isOnlineAccount || subscription === undefined) return;
    if (
      subscription &&
      subscription.status !== "ACTIVE" &&
      subscription.status !== "TRIALING"
    )
      return;

    const currentPrice = subscription?.priceId ?? null;
    const previousPrice = previous.current[accountId];
    previous.current[accountId] = currentPrice;

    if (
      !currentPrice ||
      previousPrice === undefined ||
      currentPrice === previousPrice
    )
      return;
    onPlanChange(previousPrice ? "CHANGE" : "START");
  }, [accountId, isOnlineAccount, subscription, onPlanChange]);
}
