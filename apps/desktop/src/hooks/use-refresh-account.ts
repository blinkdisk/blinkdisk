import { useSync } from "@desktop/hooks/mutations/use-sync";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

export function useRefreshAccount() {
  const { queryKeys, accountId } = useQueryKey();
  const client = useQueryClient();
  const { mutate: sync, isPending } = useSync();

  const refresh = useCallback(() => {
    if (!accountId) return;
    for (const queryKey of [
      queryKeys.account.detail(accountId),
      queryKeys.space,
      queryKeys.subscription.all,
      queryKeys.billing.all,
    ]) {
      void client.invalidateQueries({ queryKey });
    }
    sync();
  }, [accountId, client, queryKeys, sync]);

  return { accountId, refresh, isPending };
}
