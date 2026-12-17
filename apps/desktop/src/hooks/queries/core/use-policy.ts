import { getErrorCode } from "@blinkdisk/utils/error";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import {
  type CorePolicy,
  convertPolicyFromCore,
  convertPolicyToCore,
  defaultVaultPolicy,
  emptyPolicy,
  getDefinedFields,
} from "@desktop/lib/policy";
import {
  type KopiaPolicyTarget,
  POLICY_REFRESH_INTERVAL,
  type PolicyTarget,
  parseKopiaPolicyTarget,
  policyEndpoint,
  policyTargetId,
  policyTargetToKopiaParams,
} from "@desktop/lib/policy-target";
import { vaultApi } from "@desktop/lib/vault";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export function usePolicy(target: PolicyTarget | null | undefined) {
  const { queryKeys } = useQueryKey();
  const { vaultId } = useVaultId();
  const { running } = useVaultStatus();

  const targetId = useMemo(
    () => (target ? policyTargetId(target) : "missing"),
    [target],
  );

  return useQuery({
    networkMode: "always",
    gcTime: target?.kind === "DRAFT_SOURCE" ? 0 : undefined,
    refetchOnReconnect: true,
    refetchInterval: POLICY_REFRESH_INTERVAL,
    queryKey: queryKeys.policy.target(vaultId, targetId),
    queryFn: async () => {
      if (!vaultId || !target) return null;

      const params = policyTargetToKopiaParams(target);
      const [definedRes, definedError] = await tryCatch(
        vaultApi(vaultId).get<CorePolicy & { code?: string }>(
          policyEndpoint(target),
          { params },
        ),
      );

      const definedErrorCode = getErrorCode(definedError);

      if (definedError && definedErrorCode !== "NOT_FOUND") throw definedError;
      if (definedErrorCode === "NOT_FOUND" && target.kind === "DRAFT_SOURCE")
        return null;

      const fallbackDefined =
        target.kind === "GLOBAL" ? defaultVaultPolicy : emptyPolicy;

      const definedCore =
        definedErrorCode === "NOT_FOUND"
          ? convertPolicyToCore(fallbackDefined)
          : definedRes?.data;

      const defined = convertPolicyFromCore(definedCore);
      if (!defined) return null;

      if (target.kind === "GLOBAL") {
        return {
          target,
          defined,
          effective: defined,
          pausedHere: !!definedCore?.paused,
          pauseOrigin: definedCore?.paused ? target : undefined,
          definedFields: getDefinedFields(defined),
        };
      }

      const res = await vaultApi(vaultId).post<{
        defined: CorePolicy;
        effective: CorePolicy;
        definition?: { paused?: KopiaPolicyTarget };
      }>(
        "/api/v1/policy/resolve",
        {
          ...(target.kind === "DRAFT_SOURCE" ? { updates: definedCore } : {}),
          numUpcomingSnapshotTimes: 0,
        },
        { params },
      );

      const effective = convertPolicyFromCore(res.data.effective);
      if (!effective) return null;

      return {
        target,
        defined,
        effective,
        pausedHere: !!res.data.defined?.paused,
        pauseOrigin:
          res.data.effective.paused && res.data.definition?.paused
            ? parseKopiaPolicyTarget(res.data.definition.paused)
            : undefined,
        definedFields: getDefinedFields(defined),
      };
    },
    enabled: !!vaultId && !!target && running,
  });
}
