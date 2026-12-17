import type { ZCreateSourceFormType } from "@blinkdisk/schemas/source";
import {
  CustomError,
  getErrorCode,
  mapCoreErrorCode,
} from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import { convertPolicyToCore, emptyPolicy } from "@desktop/lib/policy";
import {
  createDraftPolicyTarget,
  type DraftSourcePolicyTarget,
  policyEndpoint,
  policyTargetToKopiaParams,
  policyTargetToSearch,
} from "@desktop/lib/policy-target";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

export function useCreateSourceDraftPolicy({
  onSuccess,
  isCurrent = () => true,
}: {
  onSuccess?: (target: DraftSourcePolicyTarget) => void;
  isCurrent?: () => boolean;
} = {}) {
  const navigate = useNavigate({ from: "/$accountId/$vaultId" });
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { accountId } = useAccountId();
  const { vaultId } = useVaultId();

  return useMutation({
    networkMode: "always",
    mutationKey: ["core", "source", "policy", "draft", "create"],
    mutationFn: async (
      values: ZCreateSourceFormType & {
        hostName: string | null;
        userName: string | null;
      },
    ) => {
      if (!accountId || !vaultId || !values.hostName || !values.userName)
        throw new CustomError("MISSING_REQUIRED_VALUE");
      if (!isCurrent()) return;

      const target = createDraftPolicyTarget({
        hostName: values.hostName,
        userName: values.userName,
        path: values.path,
      });

      await vaultApi(vaultId).post(
        policyEndpoint(target),
        convertPolicyToCore({
          ...emptyPolicy,
          name: values.name,
          emoji: values.emoji,
          initialSourceType: values.type,
        }),
        {
          params: policyTargetToKopiaParams(target),
        },
      );

      return { target };
    },
    onError: (error) => {
      if (isCurrent())
        showErrorToast({
          code: mapCoreErrorCode(error) ?? getErrorCode(error),
        });
    },
    onSuccess: async (result) => {
      if (!result) return;
      await invalidateVaultSources(queryClient, queryKeys, vaultId, {
        policies: true,
      });

      if (!isCurrent()) return;
      await navigate({
        to: "/$accountId/$vaultId/policies",
        search: policyTargetToSearch(result.target),
      });

      onSuccess?.(result.target);
    },
  });
}
