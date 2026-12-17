import { getErrorCode } from "@blinkdisk/utils/error";
import { getPlanPrice } from "@desktop/components/subscriptions/price";
import { useSpace } from "@desktop/hooks/queries/use-space";
import { useSubscription } from "@desktop/hooks/queries/use-subscription";
import { useAccountId } from "@desktop/hooks/use-account-id";
import {
  type CloudBlinkSpace,
  resolveCloudBlinkSpace,
} from "@desktop/lib/cloudblink-space";

function getPlanAvailability(
  space: CloudBlinkSpace | null | undefined,
  subscription: ReturnType<typeof useSubscription>["data"],
) {
  if (subscription?.status === "PAST_DUE") return "pastDue";
  if (space === undefined || subscription === undefined) return "unavailable";
  if (!subscription) return space ? "ready" : "start";

  const current = getPlanPrice(subscription.priceId);
  if (
    (subscription.status !== "ACTIVE" && subscription.status !== "TRIALING") ||
    current?.plan.id !== subscription.planId
  )
    return "unavailable";

  // Billing can update before the webhook assigns the new storage allowance.
  if (
    !space ||
    space.trialEndsAt ||
    space.capacity !== current.plan.storageGB * 1_000_000_000
  )
    return "storagePending";
  return "ready";
}

export function useCloudBlinkPlan(refetchInterval?: number) {
  const { isOnlineAccount } = useAccountId();
  const spaceQuery = useSpace();
  const subscriptionQuery = useSubscription({ refetchInterval });
  // A failed refetch may still return the previous successful result.
  const subscription = subscriptionQuery.error
    ? undefined
    : subscriptionQuery.data;
  const { space, trial } = resolveCloudBlinkSpace(
    getErrorCode(spaceQuery.error) === "SPACE_NOT_FOUND"
      ? null
      : spaceQuery.error
        ? undefined
        : spaceQuery.data,
  );
  const availability = isOnlineAccount
    ? getPlanAvailability(space, subscription)
    : "start";
  return {
    availability,
    isOnlineAccount,
    subscription,
    space,
    trial,
    loading:
      (space === undefined && spaceQuery.isFetching) ||
      (subscription === undefined && subscriptionQuery.isFetching),
    retrying:
      spaceQuery.isFetching ||
      (subscription === undefined && subscriptionQuery.isFetching),
    retry: () => {
      void spaceQuery.refetch();
      void subscriptionQuery.refetch();
    },
  };
}
