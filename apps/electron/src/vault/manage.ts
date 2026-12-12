import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { LATEST_VAULT_VERSION } from "@blinkdisk/constants/vault";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import type { ZVaultOptionsType } from "@blinkdisk/schemas/vault";
import { getAccountCache } from "@electron/cache";
import { collections } from "@electron/db";
import { log } from "@electron/log";
import { getHostName, getUserName } from "@electron/profile";
import { asVaultError, vaultUnavailable } from "@electron/vault/error";
import { fetchVault } from "@electron/vault/fetch";
import { mapConfigFields, mapProviderType } from "@electron/vault/mapping";
import {
  cancelPendingVaultStarts,
  monitorVaultStatus,
  startVaultServer,
} from "@electron/vault/server";
import { stopVaultProcess, waitForVaultStop } from "@electron/vault/stop";
import type { VaultInstance } from "@electron/vault/types";
import { stopValidationVault } from "@electron/vault/validate";

export const vaults: Record<string, VaultInstance> = Object.create(null);
const vaultStartupStates = new Map<string, "STARTING" | "FAILED">();

type RepoResponse = { error?: string; code?: string };
const launches = new Map<string, Promise<RepoResponse>>();
const configuring = new Set<VaultInstance>();
let generation = 0;

function stopWorker(vault: VaultInstance) {
  vault.stopMonitoring?.();
  stopVaultProcess(vault.id, vault.server.process);
}

// Sync and a create/connect request can race for the same config file.
// Serialize them per vault, including any initial repository request.
function withVault(
  id: string,
  configure?: (vault: VaultInstance) => Promise<unknown>,
) {
  const startedIn = generation;
  async function run(): Promise<RepoResponse> {
    if (startedIn !== generation) throw vaultUnavailable();
    const stopping = waitForVaultStop(id);
    if (stopping) {
      await stopping;
      if (startedIn !== generation) throw vaultUnavailable();
    }
    const existing = vaults[id];
    const vault: VaultInstance = existing ?? {
      id,
      status: "STARTING",
      server: await startVaultServer(id),
    };
    const child = vault.server.process;
    const exited = () => child.exitCode != null || child.signalCode != null;

    try {
      if (startedIn !== generation || exited()) throw vaultUnavailable();
      if (!existing && configure) configuring.add(vault);
      const response = configure
        ? ((await configure(vault)) as RepoResponse)
        : {};
      if (startedIn !== generation || exited() || vaults[id] !== existing)
        throw vaultUnavailable();
      if (existing || response.error || response.code) return response;

      vaults[id] = vault;
      vaultStartupStates.delete(id);
      child.once("exit", () => {
        if (vaults[id] !== vault) return;
        vault.stopMonitoring?.();
        delete vaults[id];
        vaultStartupStates.set(id, "FAILED");
      });
      vault.stopMonitoring = monitorVaultStatus(vault);
      return response;
    } finally {
      configuring.delete(vault);
      if (!existing && vaults[id] !== vault && !exited() && !child.killed)
        stopWorker(vault);
    }
  }

  const previous = launches.get(id);
  const launch = previous ? previous.then(run, run) : run();
  launches.set(id, launch);
  return launch.finally(() => {
    if (launches.get(id) === launch) launches.delete(id);
  });
}

export async function createVault(payload: {
  vault: {
    id: string;
    name: string;
    provider: StorageProviderType;
    config: ProviderConfig;
    options: ZVaultOptionsType;
    password: string;
    token?: string | null;
  };
  userPolicy: object;
  globalPolicy: object;
}): Promise<{ error?: string }> {
  const options = payload.vault.options;

  try {
    return await withVault(payload.vault.id, (vault) =>
      fetchVault(vault, {
        method: "POST",
        path: "/api/v1/repo/create",
        data: {
          globalPolicy: payload.globalPolicy,
          userPolicy: payload.userPolicy,
          clientOptions: {
            description: payload.vault.name,
            username: getUserName(payload.vault.id),
            hostname: getHostName(payload.vault.id),
          },
          options: {
            uniqueId: btoa(payload.vault.id),
            blockFormat: {
              version: options.version,
              ecc: options.errorCorrectionAlgorithm,
              eccOverheadPercent: options.errorCorrectionOverhead,
              encryption: options.encryption,
              hash: options.hash,
            },
            objectFormat: {
              splitter: options.splitter,
            },
          },
          storage: {
            type: mapProviderType(payload.vault.provider),
            config: mapConfigFields(
              payload.vault.provider,
              payload.vault.config,
              LATEST_VAULT_VERSION,
              payload.vault.token,
            ),
          },
          password: payload.vault.password,
        },
      }),
    );
  } catch (e) {
    log.error("Failed to create vault", e);
    throw asVaultError(e);
  }
}

export async function connectVault({
  id,
  name,
  config,
  password,
  provider,
  token,
  version,
}: {
  id: string;
  name: string;
  provider: StorageProviderType;
  config: ProviderConfig;
  password: string;
  version?: number;
  token?: string | null;
}) {
  try {
    return await withVault(id, (vault) =>
      fetchVault(vault, {
        method: "POST",
        path: "/api/v1/repo/connect",
        data: {
          clientOptions: {
            description: name,
            username: getUserName(id),
            hostname: getHostName(id),
          },
          storage: {
            type: mapProviderType(provider),
            config: mapConfigFields(provider, config, version, token),
          },
          password,
        },
      }),
    );
  } catch (e) {
    const error = asVaultError(e);
    return { error: error.message, code: error.code };
  }
}

let initPromise: Promise<void> = Promise.resolve();

export function initVaults(vaultId?: string) {
  const startedIn = generation;
  initPromise = initPromise
    .then(() => {
      if (startedIn === generation) return reconcileVaults(startedIn, vaultId);
    })
    .catch((error) => log.error("Failed to initialize vaults", error));
  return initPromise;
}

export function retryVault(id: string) {
  if (vaults[id]?.status === "FAILED") stopVault(id);
  else if (vaultStartupStates.get(id) !== "FAILED") return Promise.resolve();
  return initVaults(id);
}

function getActiveVaultIds() {
  const accounts = getAccountCache();
  const ids = new Set<string>();
  for (const [accountId, collection] of Object.entries(collections)) {
    if (
      accountId !== LOCAL_ACCOUNT_ID &&
      !accounts.some((account) => account.id === accountId)
    )
      continue;
    const active = collection.vault.find({ status: "ACTIVE" }).fetch();
    for (const vault of active) ids.add(vault.id);
  }
  return ids;
}

async function reconcileVaults(startedIn: number, vaultId?: string) {
  const active = getActiveVaultIds();

  // Prune before awaiting launches. A newly connected vault may be added
  // while a different engine is starting and won't be in this snapshot.
  for (const id of Object.keys(vaults)) {
    if (!active.has(id)) stopVault(id);
  }
  for (const id of vaultStartupStates.keys()) {
    if (!active.has(id)) vaultStartupStates.delete(id);
  }

  for (const id of active) {
    if (vaultId && id !== vaultId) continue;
    if (vaults[id]) continue;

    vaultStartupStates.set(id, "STARTING");
    try {
      await withVault(id);
    } catch (error) {
      if (startedIn !== generation) return;
      vaultStartupStates.set(id, "FAILED");
      log.error(`Failed to start vault ${id}`, error);
    }
    if (startedIn !== generation) return;
  }
}

export function stopAllVaults() {
  generation++;
  initPromise = Promise.resolve();
  launches.clear();
  cancelPendingVaultStarts();
  for (const vault of configuring) stopWorker(vault);
  configuring.clear();
  Object.keys(vaults).forEach(stopVault);
  vaultStartupStates.clear();
  stopValidationVault();
}

function stopVault(id: string) {
  const vault = vaults[id];
  if (!vault) return log.warn(`Tried to stop vault ${id} but it doesn't exist`);

  delete vaults[id];
  stopWorker(vault);
}

export function getVault(id: string) {
  const vault = vaults[id];
  if (!vault) throw vaultUnavailable();
  return vault;
}

export function getVaultStatus(id: string) {
  const startupStatus = vaultStartupStates.get(id);
  if (!vaults[id] && startupStatus)
    return { status: startupStatus, initTask: undefined };

  const vault = vaults[id];
  return vault ? { status: vault.status, initTask: vault.initTask } : null;
}
