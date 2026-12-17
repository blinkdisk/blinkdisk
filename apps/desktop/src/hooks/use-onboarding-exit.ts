import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { resetOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import type {
  BackupView,
  OnboardingRecord,
  OnboardingView,
} from "@desktop/lib/onboarding";
import { useNavigate } from "@tanstack/react-router";
import { usePostHog } from "posthog-js/react";
import { useCallback, useRef } from "react";

type Exit =
  | { outcome: "completed"; backup: BackupView }
  | { outcome: "imported"; vaultId: string }
  | { outcome: "skipped"; step: OnboardingView };

export async function completeOnboarding() {
  const record = window.electron.store.get("onboarding") as
    | OnboardingRecord
    | undefined;
  await window.electron.store.set("onboarding", {
    ...record,
    completedAt: new Date().toISOString(),
    failedPaths: [],
  });
}

export function useOnboardingExit() {
  const navigate = useNavigate();
  const posthog = usePostHog();
  const { accountId, isLocalAccount } = useAccountId();
  const { vaultId } = useVaultId();
  const isExiting = useRef(false);

  const exitOnboarding = useCallback(
    async (exit: Exit) => {
      if (isExiting.current) return false;
      isExiting.current = true;

      try {
        const targetAccountId = accountId || LOCAL_ACCOUNT_ID;

        await completeOnboarding();

        if (isLocalAccount !== false) {
          await window.electron.store.set("hasSkippedAuth", true);
          await window.electron.store.set("currentAccountId", LOCAL_ACCOUNT_ID);
        }

        const destination =
          exit.outcome === "imported" ? exit.vaultId : vaultId;
        await navigate(
          destination
            ? {
                to: "/$accountId/$vaultId",
                params: { accountId: targetAccountId, vaultId: destination },
                replace: true,
              }
            : {
                to: "/$accountId",
                params: { accountId: targetAccountId },
                replace: true,
              },
        );

        resetOnboarding();
        if (exit.outcome === "completed")
          posthog.capture("onboarding_completed", { backup: exit.backup });
        else if (exit.outcome === "imported")
          posthog.capture("onboarding_completed", { reason: "import" });
        else posthog.capture("onboarding_skipped", { step: exit.step });
        return true;
      } catch (error) {
        showErrorToast(error);
        return false;
      } finally {
        isExiting.current = false;
      }
    },
    [accountId, isLocalAccount, vaultId, navigate, posthog],
  );

  return { exitOnboarding };
}
