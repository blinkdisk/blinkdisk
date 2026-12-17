import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAccountList } from "@desktop/hooks/queries/use-account-list";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import {
  isChoosingCloudBlinkAccount,
  useCreateVaultDialog,
} from "@desktop/hooks/state/use-create-vault-dialog";
import { useMoveVaultsDialog } from "@desktop/hooks/state/use-move-vaults-dialog";
import { useSignOutDialog } from "@desktop/hooks/state/use-sign-out-dialog";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { getVaultCollection } from "@desktop/lib/db";
import {
  isOnboardingActive,
  type OnboardingRecord,
} from "@desktop/lib/onboarding";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { usePostHog } from "posthog-js/react";
import { useCallback } from "react";

type AccountChangeOptions =
  | { promptVault?: boolean; importCloudBlink?: never }
  | { importCloudBlink: true; promptVault?: never };

// Menu, sign-in and account picker can all initiate a switch.
let latestSwitch = 0;

export function useAuth() {
  const navigate = useNavigate({ from: "/" });
  const posthog = usePostHog();
  const queryClient = useQueryClient();

  const { accounts } = useAccountList();
  const { accountId } = useAccountId();
  const { queryKeys } = useQueryKey();
  const { openAuthDialog } = useAuthDialog();
  const {
    openCreateVault,
    openImportVault,
    setIsOpen: showCreate,
    resetOptions,
  } = useCreateVaultDialog();
  const { setIsOpen: showMove } = useMoveVaultsDialog();
  const { setIsOpen: showSignOut } = useSignOutDialog();
  const { setIsOpen: showUpgrade } = useUpgradeDialog();

  const [authenticated, setAuthenticated] = useAppStorage(
    "authenticated",
    false,
  );

  const addAccount = useCallback(async () => {
    openAuthDialog();
  }, [openAuthDialog]);

  const accountChanged = useCallback(
    async (
      target: string,
      options: AccountChangeOptions = {},
      request = ++latestSwitch,
    ) => {
      const local = target === LOCAL_ACCOUNT_ID;
      let prompt = false;
      if (!local) {
        const vaults = getVaultCollection(target);
        await vaults.isReady();
        if (window.electron.store.get(`accounts.${target}.active`) !== true)
          throw new Error("Account signed out");
        prompt =
          options.promptVault ??
          !vaults.find({ status: "ACTIVE" }).fetch().length;
      }

      if (request !== latestSwitch) return false;
      await window.electron.store.set("currentAccountId", target);
      if (request !== latestSwitch) return false;
      posthog.reset();
      if (!local) {
        posthog.identify(target);
        void queryClient.invalidateQueries({
          queryKey: queryKeys.account.detail(target),
        });
      }
      showMove(false);
      showSignOut(false);
      showUpgrade(false);
      if (options.importCloudBlink) return true;
      if (prompt) {
        openCreateVault({
          step: "DETAILS",
          provider: "CLOUDBLINK",
          autoSelectedProvider: true,
        });
      } else {
        showCreate(false);
        resetOptions();
      }
      return true;
    },
    [
      queryClient,
      queryKeys,
      posthog,
      openCreateVault,
      showCreate,
      resetOptions,
      showMove,
      showSignOut,
      showUpgrade,
    ],
  );

  const selectAccount = useCallback(
    async (target: string, options?: AccountChangeOptions) => {
      const importing = options?.importCloudBlink;
      if (importing && !isChoosingCloudBlinkAccount()) return false;
      const onboarding =
        importing &&
        isOnboardingActive(
          window.electron.store.get("onboarding") as
            | OnboardingRecord
            | undefined,
        );
      const destination = onboarding ? "/onboarding/$accountId" : "/$accountId";
      const request = ++latestSwitch;
      const current = window.electron.store.get("currentAccountId");
      const previous = typeof current === "string" ? current : accountId;
      let changed = false;
      try {
        if (importing)
          openCreateVault({ step: "CLOUD_CONNECT", importOrigin: "direct" });
        if (!onboarding) {
          await navigate({
            to: "/$accountId/loading",
            params: { accountId: target },
            replace: true,
          });
        }
        if (request !== latestSwitch) return false;
        changed = await accountChanged(target, options, request);
        if (!changed) return false;
        await navigate({
          to: destination,
          params: { accountId: target },
          replace: true,
        });
        if (request !== latestSwitch) return false;
        if (importing)
          openCreateVault({ step: "CLOUD_VAULTS", importOrigin: "direct" });
        return true;
      } catch (error) {
        if (request !== latestSwitch) return false;
        const prior =
          previous &&
          window.electron.store.get(`accounts.${previous}.active`) === true
            ? previous
            : LOCAL_ACCOUNT_ID;
        if (
          changed &&
          !(await accountChanged(prior, { promptVault: false }, request))
        )
          return false;
        await navigate({
          to: destination,
          params: { accountId: prior },
          replace: true,
        });
        if (importing && request === latestSwitch) openImportVault();
        throw error;
      }
    },
    [accountChanged, navigate, accountId, openCreateVault, openImportVault],
  );

  const logout = useCallback(async () => {
    if (!accountId || accountId === LOCAL_ACCOUNT_ID)
      throw new Error("No account selected");
    const request = latestSwitch;
    const result = await window.electron.auth.logout(accountId);
    const next = accounts.find((account) => account.id !== accountId);
    const accountKey = queryKeys.account.detail(accountId);
    const mutations = queryClient.getMutationCache();
    for (const mutation of mutations.findAll({ mutationKey: accountKey }))
      mutations.remove(mutation);

    try {
      if (request === latestSwitch && !next) await setAuthenticated(false);
      if (request === latestSwitch)
        await selectAccount(next?.id ?? LOCAL_ACCOUNT_ID);
      return { revoked: result.revoked, switchFailed: false };
    } catch {
      posthog.reset();
      await navigate({
        to: "/$accountId",
        params: { accountId: LOCAL_ACCOUNT_ID },
        replace: true,
      });
      return { revoked: result.revoked, switchFailed: true };
    } finally {
      queryClient.removeQueries({ queryKey: accountKey });
      queryClient.removeQueries({ queryKey: [accountId] });
    }
  }, [
    navigate,
    accountId,
    accounts,
    selectAccount,
    setAuthenticated,
    queryKeys,
    queryClient,
    posthog,
  ]);

  return {
    logout,
    authenticated,
    setAuthenticated,
    addAccount,
    selectAccount,
    accountChanged,
  };
}
