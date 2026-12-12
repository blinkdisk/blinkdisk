import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { getVaultCollection } from "@desktop/lib/db";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export function useSpaceUpdate() {
  const queryClient = useQueryClient();
  const { queryKeys, accountId } = useQueryKey();

  useEffect(() => {
    if (!accountId) return;
    return window.electron.space.update((payload) => {
      // Electron can have several accounts' vaults open at the same time.
      const vault = getVaultCollection(accountId).findOne({
        id: payload.vaultId,
        status: "ACTIVE",
      });
      if (!vault || resolveStorageProviderType(vault.provider) !== "CLOUDBLINK")
        return;

      queryClient.setQueryData(queryKeys.space, (space) => {
        if (!space) return undefined;

        return {
          ...space,
          ...payload.space,
        };
      });
    });
  }, [accountId, queryClient, queryKeys]);
}
