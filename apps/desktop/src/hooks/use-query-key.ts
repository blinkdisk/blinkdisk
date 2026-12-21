import { useAccountId } from "@desktop/hooks/use-account-id";
import type { SelectedProfile } from "@desktop/hooks/use-profile";
import { useMemo } from "react";

export function useQueryKey() {
  const { accountId } = useAccountId();

  const queryKeys = useMemo(() => {
    const keys = {
      account: {
        all: ["account"],
        detail: (accountId?: string) => [...keys.account.all, accountId],
      },
      space: [accountId, "space"],
      restores: [accountId, "restores"],
      vault: {
        all: [accountId, "vault"],
        status: (vaultId?: string) => [...keys.vault.all, vaultId, "status"],
        config: (vaultId?: string, configId?: string, revision?: string) => [
          ...keys.vault.all,
          vaultId,
          "config",
          configId,
          revision,
        ],
        password: (vaultId?: string) => [
          ...keys.vault.all,
          vaultId,
          "password",
        ],
        maintenance: (vaultId?: string) => [
          ...keys.vault.all,
          vaultId,
          "maintenance",
        ],
        throttle: (vaultId?: string) => [
          ...keys.vault.all,
          vaultId,
          "throttle",
        ],
      },
      billing: {
        all: [accountId, "billing"],
        detail: () => [...keys.billing.all],
      },
      subscription: {
        all: [accountId, "subscription"],
        detail: () => [...keys.subscription.all],
      },
      directory: {
        all: [accountId, "directory"],
        empty: (directoryPath?: string) => [
          ...keys.directory.all,
          "empty",
          directoryPath,
        ],
        detail: (
          vaultId: string | undefined,
          directoryId: string | undefined,
        ) => [...keys.directory.all, "detail", vaultId, directoryId],
        mount: (vaultId: string | undefined, rootId: string | undefined) => [
          ...keys.directory.all,
          "mount",
          vaultId,
          rootId,
        ],
      },
      backup: {
        all: [accountId, "backup"],
        list: (vaultId: string | undefined, sourceId: string | undefined) => [
          ...keys.backup.all,
          "list",
          vaultId,
          sourceId,
        ],
      },
      source: {
        all: [accountId, "source"],
        lists: (vaultId?: string) => [...keys.source.all, "list", vaultId],
        list: (
          vaultId: string | undefined,
          profile: SelectedProfile | "unfiltered",
        ) => [...keys.source.lists(vaultId), profile],
        health: (vaultId: string) => [...keys.source.all, "health", vaultId],
        size: (vaultId?: string, taskId?: string | null) => [
          ...keys.source.all,
          vaultId,
          "size",
          taskId,
        ],
      },
      policy: {
        all: [accountId, "policy"],
        targets: (vaultId?: string) => [...keys.policy.all, "target", vaultId],
        target: (vaultId: string | undefined, targetId: string) => [
          ...keys.policy.targets(vaultId),
          targetId,
        ],
        tree: (vaultId: string | undefined) => [
          ...keys.policy.all,
          "tree",
          vaultId,
        ],
        vault: (vaultId: string | undefined, profile: SelectedProfile) => [
          ...keys.policy.all,
          vaultId,
          profile,
        ],
        sources: () => [...keys.policy.all, "source"],
        source: (sourceId?: string, profile?: SelectedProfile) => [
          ...keys.policy.sources(),
          sourceId,
          profile,
        ],
      },
      task: {
        all: [accountId, "task"],
        single: (vaultId: string | undefined, taskId: string | undefined) => [
          ...keys.task.all,
          vaultId,
          taskId,
        ],
        logs: (vaultId: string | undefined, taskId: string | undefined) => [
          ...keys.task.single(vaultId, taskId),
          "logs",
        ],
      },
    };

    return keys;
  }, [accountId]);

  return {
    queryKeys,
    accountId,
  };
}
