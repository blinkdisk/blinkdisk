import type { useQueryKey } from "@desktop/hooks/use-query-key";
import type { QueryClient } from "@tanstack/react-query";

export async function invalidateVaultSources(
  client: QueryClient,
  keys: ReturnType<typeof useQueryKey>["queryKeys"],
  vaultId: string | undefined,
  { policies = false } = {},
) {
  if (!vaultId) return;

  // The list prefix covers Overview, individual profiles and the draft tree.
  const prefixes = [keys.source.lists(vaultId), keys.source.health(vaultId)];
  if (policies)
    prefixes.push(keys.policy.tree(vaultId), keys.policy.targets(vaultId));

  await Promise.all(
    prefixes.map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}
