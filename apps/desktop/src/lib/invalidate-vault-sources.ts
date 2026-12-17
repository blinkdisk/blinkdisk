import type { useQueryKey } from "@desktop/hooks/use-query-key";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

export async function refreshVaultQuery(
  client: QueryClient,
  queryKey: QueryKey,
  refetch = true,
) {
  // Invalidation alone can reuse an in-flight initial read if there is no cached data.
  await client.cancelQueries({ queryKey });
  await client.invalidateQueries(
    refetch ? { queryKey } : { queryKey, refetchType: "none" },
  );
}

export async function invalidateVaultSources(
  client: QueryClient,
  keys: ReturnType<typeof useQueryKey>["queryKeys"],
  vaultId: string | undefined,
  { policies = false, refetchTargets = true } = {},
) {
  if (!vaultId) return;

  // The list prefix covers Overview and individual profiles.
  const updates = [
    refreshVaultQuery(client, keys.source.lists(vaultId)),
    refreshVaultQuery(client, keys.source.health(vaultId)),
  ];
  if (policies) {
    updates.push(
      refreshVaultQuery(client, keys.policy.tree(vaultId)),
      // Refetching an already removed draft would unmount its editor before navigation.
      refreshVaultQuery(client, keys.policy.targets(vaultId), refetchTargets),
    );
  }
  await Promise.all(updates);
}
