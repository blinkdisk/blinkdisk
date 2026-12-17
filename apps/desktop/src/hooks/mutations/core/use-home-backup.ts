import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import type { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { getBackupStartCoordinator } from "@desktop/lib/backup-start-latch";
import { getVaultCollection } from "@desktop/lib/db";
import { backUpHomeVault } from "@desktop/lib/home-backup";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import { getAccountIdFromHash } from "@desktop/lib/trpc";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useStore } from "@tanstack/react-store";
import { usePostHog } from "posthog-js/react";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";

type HomeQueries = ReturnType<typeof useBackupHealth>["queries"];

function isCurrentAccount(accountId?: string) {
  if (!accountId || getAccountIdFromHash(window.location.hash) !== accountId)
    return false;
  const active =
    window.electron.store.get("currentAccountId") ?? LOCAL_ACCOUNT_ID;
  return (
    active === accountId &&
    (accountId === LOCAL_ACCOUNT_ID ||
      window.electron.store.get(`accounts.${accountId}.active`) === true)
  );
}

export function useHomeBackup(vaults: ZVaultType[], queries: HomeQueries) {
  const { t } = useAppTranslation("vault.home");
  const { accountId, queryKeys } = useQueryKey();
  const client = useQueryClient();
  const posthog = usePostHog();
  const mutationKey = ["vault", accountId, "homeBackup"];
  const pending = useIsMutating({ mutationKey }) > 0;
  const coordinators = useMemo(
    () => vaults.map(({ id }) => getBackupStartCoordinator(id)),
    [vaults],
  );
  const startStore = useMemo(
    () => ({
      get: () => coordinators.some((coordinator) => coordinator.get()),
      subscribe(listener: (value: boolean) => void) {
        const subscriptions = coordinators.map((coordinator) =>
          coordinator.subscribe(listener),
        );
        return {
          unsubscribe() {
            for (const subscription of subscriptions)
              subscription.unsubscribe();
          },
        };
      },
    }),
    [coordinators],
  );
  const awaitingStatus = useStore(startStore);
  useEffect(() => {
    if (!awaitingStatus) return;
    for (const [index, coordinator] of coordinators.entries()) {
      const query = queries[index];
      if (!query?.isError) coordinator.observe(query?.data?.localSources);
    }
  }, [awaitingStatus, coordinators, queries]);

  const { mutate } = useMutation({
    mutationKey,
    networkMode: "always",
    retry: false,
    mutationFn: () =>
      Promise.all(
        vaults.map(async ({ id }, index) => {
          const query = queries[index];
          if (!query) return "unavailable";
          const result = await backUpHomeVault({
            id,
            refresh: query.refetch,
            canStart: () =>
              isCurrentAccount(accountId) &&
              !!getVaultCollection(accountId).findOne({ id, status: "ACTIVE" }),
          }).catch(() => "unavailable" as const);

          if (result === "started" || result === "partial") {
            if (isCurrentAccount(accountId))
              tryCatch(() =>
                posthog?.capture("backup_start", { vaultId: id, scope: "all" }),
              );
            await invalidateVaultSources(client, queryKeys, id);
          }
          return result;
        }),
      ),
    onSuccess: (results) => {
      if (!isCurrentAccount(accountId)) return;
      const started =
        results.includes("started") || results.includes("partial");
      if (results.includes("unavailable") || results.includes("partial")) {
        if (started) toast.warning(t("partial"));
        else toast.error(t("failed"));
      } else if (
        results.includes("paused") ||
        (!started && results.includes("policyPaused"))
      ) {
        toast.info(t("error:BACKUPS_PAUSED.title"));
      } else if (results.includes("busy")) {
        toast.info(t("busy"));
      } else if (!started) {
        toast.info(t("noLocalSources"));
      }
    },
  });

  const local = queries.map((query) =>
    query.isError
      ? []
      : (query.data?.localSources.filter((source) => !source.policyPaused) ??
        []),
  );
  const hasSources = local.some(
    (sources) =>
      sources.length && sources.every(({ status }) => status === "IDLE"),
  );
  const running = local.some((sources) =>
    sources.some(
      ({ status }) => status === "PENDING" || status === "UPLOADING",
    ),
  );
  const isBusy = pending || awaitingStatus || (running && !hasSources);

  return {
    hasSources,
    isBusy,
    backUpAll() {
      if (
        !isBusy &&
        isCurrentAccount(accountId) &&
        !client.isMutating({ mutationKey })
      )
        mutate();
    },
  };
}
