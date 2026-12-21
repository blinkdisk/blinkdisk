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
import { type ZCreateVaultType, ZVault } from "@blinkdisk/schemas/vault";
import {
  CustomError,
  getErrorCode,
  mapCoreErrorCode,
} from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { generateId } from "@blinkdisk/utils/id";
import { removeEmptyStrings } from "@blinkdisk/utils/object";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import {
  matchesVaultCoreId,
  vaultCoreId,
} from "@blinkdisk/utils/vault-core-id";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useLogsnag } from "@desktop/hooks/use-logsnag";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { getConfigCollection, getVaultCollection } from "@desktop/lib/db";
import { maintenancePath } from "@desktop/lib/maintenance";
import { convertPolicyToCore, defaultVaultPolicy } from "@desktop/lib/policy";
import { telemetryErrorCode } from "@desktop/lib/telemetry-error";
import { createTrpcClient, getAccountIdFromHash } from "@desktop/lib/trpc";
import { vaultApi } from "@desktop/lib/vault";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { usePostHog } from "posthog-js/react";

export type CreateVaultResponse = {
  vaultId: string;
  maintenanceSetupFailed?: boolean;
};

type VaultValues = Pick<ZCreateVaultType, "name" | "provider"> & {
  password: string;
  config: ProviderConfig;
  importRepoId?: string;
  manageMaintenance?: boolean;
};
type Provider = NonNullable<ReturnType<typeof getStorageProvider>>;

async function prepareVault(
  values: VaultValues,
  provider: Provider,
  vaultId: string,
  coreId: string,
  spaceId?: string,
) {
  const encrypted = await window.electron.vault.config.encrypt({
    password: values.password,
    config: removeEmptyStrings(values.config),
  });
  const createdAt = new Date().toISOString();
  const config = ZConfig.parse({
    id: generateId("Config"),
    data: encrypted,
    level: provider.level,
    userName: window.electron.os.userName(vaultId),
    hostName: window.electron.os.hostName(vaultId),
    vaultId,
    createdAt,
  });
  const identity = { id: vaultId, name: values.name, provider: provider.type };
  return {
    config,
    connection: {
      ...identity,
      config: values.config,
      password: values.password,
    },
    record: ZVault.parse({
      ...identity,
      coreId,
      configLevel: provider.level,
      spaceId,
      status: "ACTIVE",
      options: DEFAULT_VAULT_OPTIONS,
      version: LATEST_VAULT_VERSION,
      createdAt,
    }),
  };
}

function importError(error: unknown) {
  const code = getErrorCode(error) ?? mapCoreErrorCode(error);
  switch (code) {
    case "NOT_ALLOWED":
    case "INVALID_PASSWORD":
    case "INCORRECT_VAULT":
    case "VAULT_NOT_FOUND":
    case "VAULT_ALREADY_EXISTS":
    case "VAULT_SERVER_UNAVAILABLE":
      return new CustomError(code);
    case "REPOSITORY_ID_MISMATCH":
      return new CustomError("INCORRECT_VAULT");
    case "NOT_INITIALIZED":
    case "PATH_NOT_FOUND":
      return new CustomError("VAULT_NOT_FOUND");
    case "ALREADY_CONNECTED":
      return new CustomError("VAULT_ALREADY_EXISTS");
    default:
      return new CustomError("STORAGE_UNREACHABLE");
  }
}

const pendingImports = new Set<string>();

async function importVault(
  values: VaultValues,
  provider: Provider,
  accountId: string,
  repoId: string,
  currentAccount: () => boolean,
) {
  if (provider.type === "CLOUDBLINK") throw new CustomError("NOT_ALLOWED");
  let coreId: string;
  let expectedUniqueID: string;
  try {
    coreId = vaultCoreId(repoId);
    // Go expects padded Base64, even if the original probe omitted padding.
    expectedUniqueID = btoa(atob(repoId));
  } catch {
    throw new CustomError("INCORRECT_VAULT");
  }
  if (!values.password) throw new CustomError("INVALID_PASSWORD");

  const key = `${accountId}:${expectedUniqueID}`;
  if (pendingImports.has(key)) throw new CustomError("VAULT_ALREADY_EXISTS");
  pendingImports.add(key);
  try {
    const vaults = getVaultCollection(accountId);
    const configs = getConfigCollection(accountId);
    await Promise.all([vaults.isReady(), configs.isReady()]);
    function checkAvailable() {
      if (!currentAccount()) throw new CustomError("NOT_ALLOWED");
      if (
        vaults
          .find({ status: "ACTIVE" })
          .fetch()
          .some((vault) => matchesVaultCoreId(vault.coreId, expectedUniqueID))
      )
        throw new CustomError("VAULT_ALREADY_EXISTS");
    }

    checkAvailable();
    const validation = await window.electron.vault.validate({
      type: provider.type,
      config: values.config,
      password: values.password,
      probeOnly: true,
      expectedUniqueID,
    });
    if (validation?.error || validation?.code || !validation?.uniqueID)
      throw importError(validation);
    if (!matchesVaultCoreId(coreId, validation.uniqueID))
      throw new CustomError("INCORRECT_VAULT");

    const vaultId = generateId("Vault");
    const { connection, record, config } = await prepareVault(
      values,
      provider,
      vaultId,
      coreId,
    );
    checkAvailable();
    // The target may be replaced even after password validation. The Core must
    // verify its identity again when opening it. Import never applies policies.
    const result = await window.electron.vault.connect({
      ...connection,
      expectedUniqueID,
    });
    if (result?.error === "ALREADY_CONNECTED")
      throw new CustomError("VAULT_ALREADY_EXISTS");
    if (!result || result.error || result.code) throw importError(result);
    try {
      // Older Electron/Core builds can return before the connection is ready.
      if (result.connected !== true || !result.uniqueID)
        throw new CustomError("VAULT_SERVER_UNAVAILABLE");
      if (!matchesVaultCoreId(coreId, result.uniqueID))
        throw new CustomError("INCORRECT_VAULT");
      checkAvailable();
      await window.electron.vault.password.set({
        vaultId,
        password: values.password,
      });
      checkAvailable();
      vaults.insert(record);
    } catch (error) {
      await tryCatch(() => window.electron.vault.rollbackImport(vaultId));
      throw error;
    }
    configs.insert(config);
    if (values.manageMaintenance && currentAccount()) {
      // Only a completed import may change the repository. Failure to enable
      // maintenance must not remove an otherwise usable connection.
      const [, error] = await tryCatch(() =>
        vaultApi(vaultId).put(maintenancePath, {
          import: true,
          mode: "automatic",
          confirm: true,
        }),
      );
      if (error) return { vaultId, maintenanceSetupFailed: true };
    }
    return { vaultId };
  } catch (error) {
    // Provider errors can contain private paths, credentials or filenames.
    throw importError(error);
  } finally {
    pendingImports.delete(key);
  }
}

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
    mutationFn: async (values: VaultValues) => {
      if (!accountId || !currentAccount()) throw new CustomError("NOT_ALLOWED");
      const provider = getStorageProvider(values.provider);

      if (!provider) throw new Error("Invalid provider");

      if (values.importRepoId !== undefined)
        return importVault(
          values,
          provider,
          accountId,
          values.importRepoId,
          currentAccount,
        );

      if (provider.type !== "CLOUDBLINK") {
        const validation = await window.electron.vault.validate({
          type: provider.type,
          config: values.config,
          probeOnly: true,
        });

        if (validation?.uniqueID || validation?.code === "ALREADY_INITIALIZED")
          throw new CustomError("VAULT_ALREADY_EXISTS");
        if (
          validation?.code !== "NOT_INITIALIZED" ||
          validation.uniqueID !== undefined
        )
          throw new CustomError("STORAGE_UNREACHABLE");
        if (!currentAccount()) throw new CustomError("NOT_ALLOWED");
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
        const prepared = await prepareVault(
          values,
          provider,
          vaultId,
          vaultId,
          spaceId,
        );
        config = prepared.config;
        if (!cloud && !currentAccount()) throw new CustomError("NOT_ALLOWED");
        const result = await window.electron.vault.create({
          vault: {
            ...prepared.connection,
            options: DEFAULT_VAULT_OPTIONS,
            ...(cloudBlinkToken ? { token: cloudBlinkToken } : {}),
          },
          userPolicy: {},
          globalPolicy: convertPolicyToCore(defaultVaultPolicy),
        });
        const code = getErrorCode(result);
        if (code === "ALREADY_INITIALIZED" || code === "ALREADY_CONNECTED")
          throw new CustomError("VAULT_ALREADY_EXISTS");
        if (!result || result.error || code)
          throw new CustomError("STORAGE_UNREACHABLE");

        // Cache credentials before publishing a vault to sync.
        await window.electron.vault.password.set({
          vaultId,
          password: values.password,
        });
        getVaultCollection(accountId).insert(prepared.record);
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
        description: `(${provider.type}) Vault created.`,
        channel: "vaults",
      });

      posthog.capture("vault_create", {
        provider: provider.type,
        vaultId,
      });

      return { vaultId };
    },
    onError: (error, values) => {
      if (!currentAccount() || values.importRepoId !== undefined) return;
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
