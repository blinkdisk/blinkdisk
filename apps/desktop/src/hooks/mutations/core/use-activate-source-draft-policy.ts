import type { ZPolicyType } from "@blinkdisk/schemas/policy";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import { useSpace } from "@desktop/hooks/queries/use-space";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useLocalProfile } from "@desktop/hooks/use-local-profile";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { invalidateVaultSources } from "@desktop/lib/invalidate-vault-sources";
import { convertPolicyToCore } from "@desktop/lib/policy";
import {
  type PolicyTarget,
  policyTargetToKopiaParams,
} from "@desktop/lib/policy-target";
import { buildSourceId } from "@desktop/lib/source";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { usePostHog } from "posthog-js/react";

export function useActivateSourceDraftPolicy({
  target,
  onError,
  onSuccess,
}: {
  target: Extract<PolicyTarget, { kind: "DRAFT_SOURCE" }> | null | undefined;
  onError?: (error: unknown) => void;
  onSuccess?: () => void;
}) {
  const posthog = usePostHog();
  const navigate = useNavigate({ from: "/$accountId/$vaultId" });
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { accountId } = useAccountId();
  const { vaultId } = useVaultId();
  const { data: vault } = useVault();
  const { data: space } = useSpace();
  const { localHostName, localUserName } = useLocalProfile();
  const canActivate =
    !!target &&
    target.hostName === localHostName &&
    target.userName === localUserName;

  const { mutateAsync, isPending } = useMutation({
    networkMode: "always",
    mutationKey: ["core", "source", "policy", "draft", "activate"],
    mutationFn: async ({
      policy,
      force,
    }: {
      policy: ZPolicyType;
      force?: boolean;
    }) => {
      const draftTarget = target;

      if (!accountId || !vaultId || !draftTarget)
        throw new CustomError("MISSING_REQUIRED_VALUE");
      if (!canActivate) throw new CustomError("NOT_ALLOWED");

      if (!force && space && vault && vault.provider === "CLOUDBLINK") {
        const [size] = await tryCatch(
          async () => await window.electron.fs.sourceSize(draftTarget.path),
        );

        if (size !== null && size !== undefined) {
          const available = space.capacity - space.used;
          if (size > available) throw new Error("SOURCE_TOO_LARGE");
        }
      }

      await vaultApi(vaultId).post(
        "/api/v1/policy/draft/activate",
        convertPolicyToCore(policy),
        { params: policyTargetToKopiaParams(draftTarget) },
      );
      await invalidateVaultSources(queryClient, queryKeys, vaultId, {
        policies: true,
        refetchTargets: false,
      });

      const id = buildSourceId({
        device: draftTarget.hostName,
        user: draftTarget.userName,
        path: draftTarget.path,
      });

      return { accountId, id, vaultId, target: draftTarget };
    },
    onError: (error) => {
      onError?.(error);

      if (
        error &&
        typeof error === "object" &&
        "message" in error &&
        error.message === "SOURCE_TOO_LARGE"
      )
        return;

      showErrorToast(error);
    },
    onSuccess: async (res) => {
      posthog.capture("source_add", {
        vaultId: res.vaultId,
      });

      await navigate({
        to: "/$accountId/$vaultId/$sourceId",
        params: (params) => ({
          ...params,
          sourceId: res.id,
        }),
      });

      onSuccess?.();
    },
  });

  return { mutateAsync, isPending, canActivate };
}
