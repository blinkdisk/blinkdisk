import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import {
  isPolicyTargetEqual,
  type PolicyTarget,
  type PolicyTreePolicy,
  parseKopiaPolicyTarget,
  policyEndpoint,
  policyTargetId,
  policyTargetToKopiaParams,
} from "@desktop/lib/policy-target";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useDeletePolicy({
  target,
}: {
  target: PolicyTarget | null | undefined;
}) {
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();

  return useMutation({
    networkMode: "always",
    mutationKey: [
      "core",
      "vault",
      vaultId,
      "policy",
      "delete",
      target ? policyTargetId(target) : "missing",
    ],
    mutationFn: async () => {
      if (!vaultId || !target) throw new CustomError("MISSING_REQUIRED_VALUE");

      await vaultApi(vaultId).delete(policyEndpoint(target), {
        params: policyTargetToKopiaParams(target),
      });

      const treeKey = queryKeys.policy.tree(vaultId);
      await queryClient.cancelQueries({ queryKey: treeKey });
      await invalidateVaultSources(queryClient, queryKeys, vaultId, {
        policies: true,
        refetchTargets: target.kind !== "DRAFT_SOURCE",
      });

      if (target.kind === "DRAFT_SOURCE") {
        const tree = queryClient.getQueryState<PolicyTreePolicy[]>(treeKey);
        if (
          tree?.status !== "success" ||
          tree.isInvalidated ||
          !Array.isArray(tree.data) ||
          tree.data.some((policy) =>
            isPolicyTargetEqual(
              parseKopiaPolicyTarget(policy.target, policy.draft),
              target,
            ),
          )
        )
          throw new CustomError("DRAFT_DISCARD_UNCONFIRMED");
      }
    },
    onError: showErrorToast,
  });
}
