import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { queryClient } from "@desktop/routes/__root";
import { useEffect, useRef } from "react";

export function useDeeplinkListener() {
  const { isOnlineAccount } = useAccountId();
  const { queryKeys } = useQueryKey();
  const pendingCheckout = useRef(false);

  useEffect(() => {
    if (isOnlineAccount === false) return;

    function refreshSubscription() {
      if (!isOnlineAccount) {
        pendingCheckout.current = true;
        return;
      }

      pendingCheckout.current = false;
      // The return link has no account or payment data. Only the API can confirm a change.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.all,
      });
    }

    if (pendingCheckout.current) refreshSubscription();
    return window.electron.deeplink.onOpen(({ event }) => {
      if (event === "checkout_completed") refreshSubscription();
    });
  }, [isOnlineAccount, queryKeys.subscription.all]);
}
