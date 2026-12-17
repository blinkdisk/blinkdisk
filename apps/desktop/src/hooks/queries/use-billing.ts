import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { retryAccountQuery } from "@desktop/lib/account-query";
import { createTrpcClient } from "@desktop/lib/trpc";
import { useQuery } from "@tanstack/react-query";

export function useBilling() {
  const { accountId, isOnlineAccount } = useAccountId();
  const { queryKeys } = useQueryKey();

  return useQuery({
    queryKey: queryKeys.billing.detail(),
    queryFn: () => {
      if (!accountId || !isOnlineAccount) return null;
      return createTrpcClient(accountId).payment.billing.query();
    },
    retry: retryAccountQuery,
    enabled: !!isOnlineAccount,
  });
}
