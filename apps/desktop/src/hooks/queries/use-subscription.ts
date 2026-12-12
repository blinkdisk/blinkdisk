import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { createTrpcClient } from "@desktop/lib/trpc";
import { useQuery } from "@tanstack/react-query";

type UseSubscriptionOptions = {
  refetchInterval?: number;
};

export function useSubscription(options?: UseSubscriptionOptions) {
  const { accountId, isOnlineAccount } = useAccountId();
  const { queryKeys } = useQueryKey();

  return useQuery({
    queryKey: queryKeys.subscription.detail(),
    queryFn: () => {
      if (!accountId || !isOnlineAccount) return null;
      return createTrpcClient(accountId).payment.getSubscription.query();
    },
    refetchInterval: options?.refetchInterval,
    enabled: !!isOnlineAccount,
  });
}
