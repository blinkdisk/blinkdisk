import type { ZPolicyLevelType } from "@blinkdisk/schemas/policy";
import { useUpdatePolicy } from "@desktop/hooks/mutations/core/use-update-policy";
import { usePolicy } from "@desktop/hooks/queries/core/use-policy";
import type { SelectedProfile } from "@desktop/hooks/use-profile";
import { useSource } from "@desktop/hooks/use-source";
import {
  createDraftPolicyTarget,
  type PolicyTarget,
} from "@desktop/lib/policy-target";
import { createContext, useMemo } from "react";

function usePolicyContext({
  target: targetOverride,
  level,
  sourceId,
  mock,
  profile,
}: {
  target?: PolicyTarget;
  level?: ZPolicyLevelType;
  sourceId?: string;
  mock?: { path: string };
  profile?: SelectedProfile;
}) {
  const { data: source } = useSource(sourceId, { profile });

  const target = useMemo<PolicyTarget | null>(() => {
    if (targetOverride) return targetOverride;

    if (level === "VAULT") {
      if (!profile) return { kind: "GLOBAL" };
      return {
        kind: "USER",
        hostName: profile.deviceName,
        userName: profile.userName,
      };
    }

    if (level === "SOURCE" && mock && profile) {
      return createDraftPolicyTarget({
        hostName: profile.deviceName,
        userName: profile.userName,
        path: mock.path,
      });
    }

    if (level === "SOURCE" && source) {
      return {
        kind: "SOURCE",
        hostName: source.source.host,
        userName: source.source.userName,
        path: source.source.path,
      };
    }

    return null;
  }, [source, level, mock, profile, targetOverride]);

  const { data: policy, isPending, refetch } = usePolicy(target);

  const { mutateAsync: mutate } = useUpdatePolicy({ target });

  const inherited = useMemo(
    () => !!target && target.kind !== "GLOBAL",
    [target],
  );

  const definedFields = inherited ? policy?.definedFields : undefined;

  return {
    loading: isPending,
    refetch,
    vaultPolicy: target?.kind === "GLOBAL" ? policy : undefined,
    sourcePolicy:
      target?.kind === "SOURCE" || target?.kind === "DRAFT_SOURCE"
        ? policy
        : undefined,
    definedFields,
    sourceId,
    policy,
    mutate,
    level: inherited ? "SOURCE" : "VAULT",
    inherited,
    mock,
    profile,
    target,
  };
}

export type PolicyContextType = ReturnType<typeof usePolicyContext>;

const defaultContext = {
  loading: true,
  refetch: undefined,
  vaultPolicy: undefined,
  sourcePolicy: undefined,
  definedFields: undefined,
  sourceId: undefined,
  policy: undefined,
  mutate: undefined,
  level: undefined,
  inherited: false,
  mock: undefined,
  profile: undefined,
  target: undefined,
};

export const PolicyContext = createContext<
  PolicyContextType | typeof defaultContext
>(defaultContext);

type PolicyContextProviderProps = {
  target?: PolicyTarget;
  level?: ZPolicyLevelType;
  sourceId?: string;
  mock?: { path: string };
  profile?: SelectedProfile;
};

export function PolicyContextProvider({
  children,
  ...props
}: PolicyContextProviderProps & {
  children: (context: PolicyContextType) => React.ReactNode;
}) {
  const context = usePolicyContext(props);

  return (
    <PolicyContext.Provider value={context}>
      {children(context)}
    </PolicyContext.Provider>
  );
}
