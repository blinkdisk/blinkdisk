import { useSourceList } from "@desktop/hooks/queries/core/use-source-list";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import {
  buildPolicyTree,
  type PolicyTreePolicy,
} from "@desktop/lib/policy-target";
import { vaultApi } from "@desktop/lib/vault";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

export function usePolicyTree() {
  const { running } = useVaultStatus();
  const client = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const { data: sources } = useSourceList({ unfiltered: true });

  // A shared vault can pick up a pause from another computer while this page is open.
  const pausedIds = useMemo(
    () =>
      sources
        ? JSON.stringify(
            sources
              .filter((s) => s.policyPaused)
              .map((s) => s.id)
              .sort(),
          )
        : undefined,
    [sources],
  );
  const previous = useRef<{ vaultId: string; pausedIds: string } | null>(null);
  useEffect(() => {
    if (!vaultId || pausedIds === undefined) return;
    const last = previous.current;
    previous.current = { vaultId, pausedIds };
    if (last?.vaultId !== vaultId || last.pausedIds === pausedIds) return;

    for (const queryKey of [
      queryKeys.policy.tree(vaultId),
      queryKeys.policy.targets(vaultId),
    ]) {
      // Invalidation alone can reuse the first in-flight request if no data is cached yet.
      void client
        .cancelQueries({ queryKey })
        .then(() => client.invalidateQueries({ queryKey }));
    }
  }, [client, pausedIds, queryKeys, vaultId]);

  const policies = useQuery({
    networkMode: "always",
    refetchOnReconnect: true,
    queryKey: queryKeys.policy.tree(vaultId),
    queryFn: async () => {
      const res = await vaultApi(vaultId).get<{
        policies: PolicyTreePolicy[];
      }>("/api/v1/policies", { params: { includeDrafts: true } });

      return res.data.policies;
    },
    enabled: !!vaultId && running,
  });

  const tree = useMemo(() => {
    if (!policies.data || !sources) return null;

    return buildPolicyTree({
      policies: policies.data,
      sources,
    });
  }, [policies.data, sources]);

  return {
    ...policies,
    data: tree,
  };
}
