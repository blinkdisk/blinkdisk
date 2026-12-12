import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { queryClient } from "@desktop/routes/__root";
import { useEffect } from "react";

export function useDeeplinkListener() {
  const { isOnlineAccount } = useAccountId();
  const { queryKeys } = useQueryKey();

  useEffect(() => {
    if (!isOnlineAccount) return;

    return window.electron.deeplink.onOpen(({ event }) => {
      if (event !== "checkout_completed") return;
      // The return link has no account or payment data. Only the API can confirm a change.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.all,
      });
    });
  }, [isOnlineAccount, queryKeys.subscription.all]);
}
