import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { LATEST_VAULT_VERSION } from "@blinkdisk/constants/vault";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { asVaultError, vaultUnavailable } from "@electron/vault/error";
import { fetchVault } from "@electron/vault/fetch";
import { mapConfigFields, mapProviderType } from "@electron/vault/mapping";
import { startVaultServer } from "@electron/vault/server";
import { stopVaultProcess, waitForVaultStop } from "@electron/vault/stop";
import type { VaultInstance } from "@electron/vault/types";

let validationVault: VaultInstance | undefined;
let starting: Promise<VaultInstance> | undefined;

function getValidationVault() {
  if (validationVault) return validationVault;
  if (starting) return starting;

  const id = "temporary";
  const stopping = waitForVaultStop(id);
  const server = stopping
    ? stopping.then(() => {
        if (starting !== launch) throw vaultUnavailable();
        return startVaultServer(id);
      })
    : startVaultServer(id);
  const launch = server
    .then((server): VaultInstance => {
      if (starting !== launch) {
        stopVaultProcess(id, server.process);
        throw vaultUnavailable();
      }
      if (server.process.exitCode != null || server.process.signalCode != null)
        throw vaultUnavailable();

      const vault: VaultInstance = { id, status: "RUNNING", server };
      server.process.once("exit", () => {
        if (validationVault === vault) validationVault = undefined;
      });
      validationVault = vault;
      return vault;
    })
    .finally(() => {
      if (starting === launch) starting = undefined;
    });
  starting = launch;
  return launch;
}

export function stopValidationVault() {
  starting = undefined;
  const vault = validationVault;
  validationVault = undefined;
  if (vault) stopVaultProcess(vault.id, vault.server.process);
}

export async function validateVaultConfig(vault: {
  type: StorageProviderType;
  config: ProviderConfig;
  version?: number;
  password?: string;
  probeOnly?: boolean;
  expectedUniqueID?: string;
  token?: string;
}) {
  const instance = await getValidationVault();
  if (instance !== validationVault) throw vaultUnavailable();
  try {
    const result = await fetchVault(instance, {
      method: "POST",
      path: "/api/v1/repo/exists",
      data: {
        ...(vault.probeOnly && { probeOnly: true }),
        ...(vault.expectedUniqueID !== undefined && {
          expectedUniqueID: vault.expectedUniqueID,
        }),
        storage: {
          type: mapProviderType(vault.type),
          config: mapConfigFields(
            vault.type,
            vault.config,
            vault.version || LATEST_VAULT_VERSION,
            vault.token,
          ),
        },
        ...(vault.password && { password: vault.password }),
      },
    });
    if (instance !== validationVault) throw vaultUnavailable();
    return result as { code?: string; error?: string; uniqueID?: string };
  } catch (e) {
    const error = asVaultError(e);
    if (
      error.code === "VAULT_SERVER_UNAVAILABLE" &&
      validationVault === instance
    )
      stopValidationVault();
    throw error;
  }
}
