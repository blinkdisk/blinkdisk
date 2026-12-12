import {
  getStorageProvider,
  type StorageProviderType,
} from "@blinkdisk/constants/providers";
import {
  DEFAULT_VAULT_OPTIONS,
  LATEST_VAULT_VERSION,
} from "@blinkdisk/constants/vault";
import { ZConfig, type ZConfigType } from "@blinkdisk/schemas/config";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import type { ZCreateVaultType } from "@blinkdisk/schemas/vault";
import {
  CustomError,
  getErrorCode,
  mapCoreErrorCode,
} from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { generateId } from "@blinkdisk/utils/id";
import { removeEmptyStrings } from "@blinkdisk/utils/object";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useLogsnag } from "@desktop/hooks/use-logsnag";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { getConfigCollection, getVaultCollection } from "@desktop/lib/db";
import { convertPolicyToCore, defaultVaultPolicy } from "@desktop/lib/policy";
import { telemetryErrorCode } from "@desktop/lib/telemetry-error";
import { createTrpcClient, getAccountIdFromHash } from "@desktop/lib/trpc";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { usePostHog } from "posthog-js/react";

export type CreateVaultResponse = {
  vaultId: string;
};

function creationKey(accountId?: string) {
  return ["vault", "create", accountId];
}

export function useCreatingVault() {
  const { accountId } = useAccountId();
  return useIsMutating({ mutationKey: creationKey(accountId) }) > 0;
}

export function useCreateVault(
  onSuccess: (res: CreateVaultResponse) => void | Promise<void>,
  providerType?: StorageProviderType,
) {
  const queryClient = useQueryClient();
  const posthog = usePostHog();

  const { accountId } = useAccountId();
  const { queryKeys } = useQueryKey();
  const { logsnag } = useLogsnag();
  const { openUpgradeDialog } = useUpgradeDialog();

  const currentAccount = () =>
    !!accountId && getAccountIdFromHash(window.location.hash) === accountId;

  return useMutation({
    networkMode:
      providerType && getStorageProvider(providerType)?.local
        ? "always"
        : "online",
    mutationKey: creationKey(accountId),
    mutationFn: async (
      values: Pick<ZCreateVaultType, "name" | "provider"> & {
        password: string;
        config: ProviderConfig;
      },
    ) => {
      if (!accountId || !currentAccount()) throw new CustomError("NOT_ALLOWED");
      const provider = getStorageProvider(values.provider);

      if (!provider) throw new Error("Invalid provider");

      let initialised = false;
      let coreId: string | undefined;
      if (provider.type !== "CLOUDBLINK") {
        const validation = await window.electron.vault.validate({
          type: provider.type,
          config: values.config,
          password: values.password,
        });

        if (validation.code === "INVALID_PASSWORD")
          throw new CustomError("INVALID_PASSWORD");
        if (validation.code !== "NOT_INITIALIZED" && !validation.uniqueID)
          throw new CustomError("STORAGE_UNREACHABLE");

        initialised = !!validation.uniqueID;
        if (validation.uniqueID) {
          coreId = atob(validation.uniqueID);
          if (
            getVaultCollection(accountId).findOne({ coreId, status: "ACTIVE" })
          )
            throw new CustomError("VAULT_ALREADY_EXISTS");
        }
      }

      let vaultId: string;
      let cloudBlinkToken: string | undefined;
      let spaceId: string | undefined;

      const cloud =
        provider.type === "CLOUDBLINK"
          ? createTrpcClient(accountId).cloudblink
          : undefined;
      if (cloud) {
        if (
          !queryClient.getQueryData(queryKeys.space) &&
          queryClient.getQueryData(queryKeys.subscription.detail())
        )
          throw new CustomError("NO_STORAGE");

        const [res, err] = await tryCatch(cloud.initVault.mutate());
        if (err) throw err;

        // The server starts the trial here, even if local vault setup fails.
        if (!queryClient.getQueryData(queryKeys.space)) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.space,
            refetchType: currentAccount() ? "active" : "none",
          });
        }

        vaultId = res.vaultId;
        cloudBlinkToken = res.token;
        spaceId = res.spaceId;
      } else {
        vaultId = generateId("Vault");
      }

      let config: ZConfigType;
      try {
        const encryptedConfig = await window.electron.vault.config.encrypt({
          password: values.password,
          config: removeEmptyStrings(values.config),
        });

        const createdAt = new Date().toISOString();
        config = ZConfig.parse({
          id: generateId("Config"),
          data: encryptedConfig,
          level: provider.level,
          userName: window.electron.os.userName(vaultId),
          hostName: window.electron.os.hostName(vaultId),
          vaultId,
          createdAt,
        });

        const vault = {
          id: vaultId,
          name: values.name,
          provider: provider.type,
          config: values.config,
          password: values.password,
        };

        if (initialised) {
          const result = await window.electron.vault.connect(vault);
          if (
            (result.error || result.code) &&
            result.error !== "ALREADY_CONNECTED" &&
            result.code !== "ALREADY_CONNECTED"
          )
            throw new Error(result.error || result.code);
        } else {
          const result = await window.electron.vault.create({
            vault: {
              ...vault,
              options: DEFAULT_VAULT_OPTIONS,
              ...(cloudBlinkToken ? { token: cloudBlinkToken } : {}),
            },
            userPolicy: {},
            globalPolicy: convertPolicyToCore(defaultVaultPolicy),
          });
          if (result.error) throw new Error(result.error);
        }

        // Cache credentials before publishing a vault to sync.
        await window.electron.vault.password.set({
          vaultId,
          password: values.password,
        });
        getVaultCollection(accountId).insert({
          id: vaultId,
          name: values.name,
          provider: provider.type,
          coreId: coreId || vaultId,
          configLevel: provider.level,
          spaceId,
          status: "ACTIVE",
          options: DEFAULT_VAULT_OPTIONS,
          version: LATEST_VAULT_VERSION,
          createdAt,
        });
      } catch (error) {
        // Only roll back this attempt's newly provisioned, empty cloud vault.
        if (cloud) await tryCatch(cloud.deleteVault.mutate({ vaultId }));
        throw error;
      }

      // Sync requires the vault to exist before its configuration.
      getConfigCollection(accountId).insert(config);
      if (!currentAccount()) return { vaultId };

      logsnag({
        icon: "🔒",
        title: "Vault created",
        description: `(${provider.type}) ${values.name} just got created.`,
        channel: "vaults",
      });

      posthog.capture("vault_create", {
        provider: provider.type,
        name: values.name,
        vaultId,
      });

      return { vaultId };
    },
    onError: (error, values) => {
      if (!currentAccount()) return;
      const code = getErrorCode(error) || mapCoreErrorCode(error);

      posthog.capture("vault_create_failed", {
        provider: values.provider,
        reason: telemetryErrorCode(code),
      });

      if (code === "NO_STORAGE") {
        openUpgradeDialog();
        return;
      }

      showErrorToast(error);
    },
    onSuccess: async (res) => {
      if (!currentAccount()) return;
      await queryClient.invalidateQueries({
        queryKey: queryKeys.vault.status(res.vaultId),
      });

      if (currentAccount()) await onSuccess(res);
    },
  });
}
