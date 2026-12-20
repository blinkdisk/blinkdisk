import { getErrorCode } from "@blinkdisk/utils/error";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { retryAccountQuery } from "@desktop/lib/account-query";
import { createTrpcClient } from "@desktop/lib/trpc";
import { useQuery } from "@tanstack/react-query";

export function useSpace() {
  const { accountId, isOnlineAccount } = useAccountId();
  const { queryKeys } = useQueryKey();

  return useQuery({
    queryKey: queryKeys.space,
    queryFn: () => {
      if (!accountId || !isOnlineAccount) return null;
      return createTrpcClient(accountId).cloudblink.space.query();
    },
    retry: (failureCount, error) =>
      getErrorCode(error) !== "SPACE_NOT_FOUND" &&
      retryAccountQuery(failureCount, error),
    refetchOnMount: (query) => query.state.isInvalidated,
    enabled: !!isOnlineAccount,
  });
}
