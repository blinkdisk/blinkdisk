import type { useQueryKey } from "@desktop/hooks/use-query-key";
import type { QueryClient } from "@tanstack/react-query";

export async function invalidateVaultSources(
  client: QueryClient,
  keys: ReturnType<typeof useQueryKey>["queryKeys"],
  vaultId: string | undefined,
  { policies = false, refetchTargets = true } = {},
) {
  if (!vaultId) return;

  // The list prefix covers Overview and individual profiles.
  const updates = [
    client.invalidateQueries({ queryKey: keys.source.lists(vaultId) }),
    client.invalidateQueries({ queryKey: keys.source.health(vaultId) }),
  ];
  if (policies) {
    updates.push(
      client.invalidateQueries({ queryKey: keys.policy.tree(vaultId) }),
      // Refetching an already removed draft would unmount its editor before navigation.
      client.invalidateQueries({
        queryKey: keys.policy.targets(vaultId),
        refetchType: refetchTargets ? "active" : "none",
      }),
    );
  }
  await Promise.all(updates);
}
