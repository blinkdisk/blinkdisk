import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { hasVaultSetupDraft } from "@desktop/hooks/state/use-create-vault-dialog";
import { useMoveVaultsDialog } from "@desktop/hooks/state/use-move-vaults-dialog";
import {
  getOnboardingAuthDestination,
  resetOnboarding,
  setOnboardingView,
} from "@desktop/hooks/state/use-onboarding";
import { useAuth } from "@desktop/hooks/use-auth";
import { completeOnboarding } from "@desktop/hooks/use-onboarding-exit";
import { useRefreshAccount } from "@desktop/hooks/use-refresh-account";
import { getVaultCollection } from "@desktop/lib/db";
import {
  isOnboardingActive,
  type OnboardingRecord,
} from "@desktop/lib/onboarding";
import { useNavigate } from "@tanstack/react-router";
import { usePostHog } from "posthog-js/react";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";

async function hasLocalVaults() {
  const vaults = getVaultCollection(LOCAL_ACCOUNT_ID);
  await vaults.isReady();
  return vaults.find({ status: "ACTIVE" }).fetch().length > 0;
}

export function AuthListener() {
  const { t } = useAppTranslation("settings.account");
  const { finishAuth } = useAuthDialog();
  const { openMoveVaultsDialog } = useMoveVaultsDialog();
  const { setAuthenticated, accountChanged, selectAccount } = useAuth();
  const { accountId: currentAccountId, refresh } = useRefreshAccount();
  const navigate = useNavigate({ from: "/" });
  const posthog = usePostHog();

  const onAccountAdd = useCallback(
    async ({
      accountId,
      attemptId,
    }: {
      accountId: string;
      attemptId: string;
    }) => {
      const intent = finishAuth(attemptId);

      if (intent === "dismissed") return;
      await setAuthenticated(true);
      if (intent === "reconnect") {
        if (accountId === currentAccountId) refresh();
        else
          toast.error(t("error:ACCOUNT_SESSION_UNAVAILABLE.differentAccount"));
        return;
      }
      if (intent === "cloudblink-import") {
        await selectAccount(accountId, { importCloudBlink: true });
        return;
      }

      const isOnboarding = isOnboardingActive(
        window.electron.store.get("onboarding") as OnboardingRecord | undefined,
      );

      if (isOnboarding) {
        if (hasVaultSetupDraft()) return;
        const vaults = getVaultCollection(accountId);
        await vaults.isReady();

        // A canceled browser flow can still complete after storage was changed.
        const requestedCloudBlink = intent === "onboarding-cloudblink";
        const destination = getOnboardingAuthDestination(requestedCloudBlink);
        if (!destination || hasVaultSetupDraft()) return;

        if (!(await accountChanged(accountId, { promptVault: false }))) return;
        if (getOnboardingAuthDestination(requestedCloudBlink) !== destination)
          return;

        const hasVaults = vaults.find({ status: "ACTIVE" }).fetch().length > 0;

        if (!hasVaults) {
          setOnboardingView(destination);
          await navigate({
            to: "/onboarding/$accountId",
            params: { accountId },
            replace: true,
          });
          return;
        }

        // Signing in to an account that is already set up ends the setup.
        posthog.capture("onboarding_skipped", { reason: "existing_account" });
        await completeOnboarding();
      }

      const startCloudBlink = !isOnboarding && intent === "cloudblink";
      const offerMove = !startCloudBlink && (await hasLocalVaults());
      if (!isOnboarding) {
        // A browser callback can arrive while a different vault is being set up.
        if (hasVaultSetupDraft()) return;
        const selected = await selectAccount(accountId, {
          promptVault: startCloudBlink ? true : offerMove ? false : undefined,
        });
        if (!selected) return;
      } else {
        await navigate({
          to: "/$accountId",
          params: { accountId },
        });
        resetOnboarding();
      }

      if (offerMove) {
        openMoveVaultsDialog({
          allVaults: true,
          toAccountId: accountId,
        });
      }
    },
    [
      finishAuth,
      currentAccountId,
      refresh,
      t,
      setAuthenticated,
      accountChanged,
      selectAccount,
      navigate,
      openMoveVaultsDialog,
      posthog,
    ],
  );

  useEffect(() => {
    return window.electron.auth.onAccountAdd(async (payload) => {
      try {
        await onAccountAdd(payload);
      } catch {
        toast.error(t("switchError"));
      }
    });
  }, [onAccountAdd, t]);

  return null;
}
