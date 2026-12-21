import { spawn } from "node:child_process";
import { existsSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "node:process";
import { createInterface } from "node:readline";
import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { VAULT_SERVER_START_TIMEOUT_MS } from "@blinkdisk/constants/vault";
import { generateId } from "@blinkdisk/utils/id";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import {
  type BackupEvent,
  handleBackupEvent,
} from "@electron/backup-notifications";
import { log } from "@electron/log";
import { corePath, globalVaultDirectory } from "@electron/path";
import type { BackupPauseMode } from "@electron/vault/backup-pause";
import { vaultUnavailable } from "@electron/vault/error";
import { fetchVault } from "@electron/vault/fetch";
import { stopVaultProcess } from "@electron/vault/stop";
import type { VaultInstance, VaultServer } from "@electron/vault/types";
import { sendWindow } from "@electron/window";
import { app } from "electron";
import { CookieJar } from "tough-cookie";

const pendingStarts = new Set<(message: string) => void>();

export function cancelPendingVaultStarts() {
  for (const fail of pendingStarts) fail("The app is shutting down");
}

export function startVaultServer(
  id: string,
  pauseMode: BackupPauseMode = "off",
  provider?: StorageProviderType,
  originalId = id,
) {
  return new Promise<VaultServer>((res, rej) => {
    const cookies = new CookieJar();

    const signingKey = generateId();
    const sessionCookie = generateId();

    let address: string;
    let password: string;
    let controlPassword: string;
    let certificateHash: string;
    let certificate: string;

    migratePasswordFile(id);

    const args = [
      "server",
      "start",
      "--ui",
      "--tls-print-server-cert",
      "--tls-generate-cert-name=127.0.0.1",
      "--random-password",
      "--random-server-control-password",
      "--tls-generate-cert",
      "--async-repo-connect",
      "--error-notifications=always",
      `--auth-cookie-signing-key=${signingKey}`,
      "--shutdown-on-stdin",
      "--address=127.0.0.1:0",
      // CSRF tokens should only be required if the server
      // is hosted publicly. Cookies are only stored in this
      // class, so no csrf should be possible.
      "--disable-csrf-token-checks",
      "--config-file",
      resolve(globalVaultDirectory(), `${id}.config`),
    ];

    const [process, error] = tryCatch(() =>
      spawn(corePath(), args, {
        env: {
          ...env,
          BLINKDISK_BACKUP_EVENTS: "1",
          // The local config keeps its own ID. Core matches the original
          // BlinkDisk ID against the repository it actually opens.
          BLINKDISK_VAULT_ID: originalId,
          BLINKDISK_VAULT_PROVIDER: provider ?? "",
          BLINKDISK_BACKUP_PAUSE: pauseMode,
        },
      }),
    );
    if (error) {
      rej(
        vaultUnavailable(`Failed to start the backup engine: ${error.message}`),
      );
      return;
    }

    let settled = false;

    const settle = (action: () => void) => {
      if (settled) return;
      settled = true;
      pendingStarts.delete(fail);
      clearTimeout(startTimeout);
      action();
    };

    const fail = (message: string) =>
      settle(() => {
        stopVaultProcess(id, process);
        rej(vaultUnavailable(message));
      });

    const startTimeout = setTimeout(
      () => fail("The backup engine did not start in time"),
      VAULT_SERVER_START_TIMEOUT_MS,
    );
    pendingStarts.add(fail);

    process.on("error", (error) =>
      fail(`Failed to start the backup engine: ${error.message}`),
    );

    process.on("exit", (code) =>
      fail(`The backup engine stopped before it was ready (code ${code})`),
    );

    process.stdout.on("data", (data) => logFormatted(id, data));
    process.stdout.on("error", () =>
      fail("Could not read the backup engine's output"),
    );

    // The engine prints one field per line, which can span several pipe reads.
    const lines = createInterface({
      input: process.stderr,
      crlfDelay: Infinity,
    });
    lines.on("error", () =>
      fail("Could not read the backup engine's startup details"),
    );
    lines.on("close", () =>
      fail("The backup engine closed its output before it was ready"),
    );
    lines.on("line", (line) => {
      const parsed = parseServerLine(line);
      if (!parsed) return;

      switch (parsed.key) {
        case "SERVER ADDRESS":
          address = parsed.value;
          break;

        case "SERVER PASSWORD":
          password = parsed.value;
          break;

        case "SERVER CONTROL PASSWORD":
          controlPassword = parsed.value;
          break;

        case "SERVER CERT SHA256":
          certificateHash = parsed.value;
          break;

        case "SERVER CERTIFICATE":
          certificate = parsed.decoded;
          break;

        case "BDC SPACE UPDATE":
          sendWindow("space.update", {
            vaultId: id,
            space: parsed.parsed,
          });
          break;

        case "BDC VAULT DELETED":
          // TODO: Clean up vault
          break;

        case "BDC BACKUP EVENT":
          handleBackupEvent(parsed.event);
          break;

        // Ignore legacy Kopia reports, which can include private paths.
        case "NOTIFICATION":
          break;

        default:
          logFormatted(id, parsed.raw);
      }

      if (
        settled ||
        !address ||
        !password ||
        !controlPassword ||
        !certificate ||
        !certificateHash
      )
        return;

      const [, cookieError] = tryCatch(() =>
        cookies.setCookieSync(`Kopia-Session-Cookie=${sessionCookie}`, address),
      );
      if (cookieError)
        return fail("Could not initialize the backup engine session");

      settle(() => {
        res({
          process,
          cookies,
          signingKey,
          sessionCookie,
          password,
          controlPassword,
          certificateHash,
          certificate,
          address,
        });
      });
    });
  });
}

function migratePasswordFile(id: string) {
  try {
    const oldPasswordFile = resolve(
      globalVaultDirectory(),
      `${id}.config.blinkdisk-password`,
    );

    const newPasswordFile = resolve(
      globalVaultDirectory(),
      `${id}.config.kopia-password`,
    );

    if (existsSync(oldPasswordFile) && !existsSync(newPasswordFile))
      renameSync(oldPasswordFile, newPasswordFile);
  } catch (e) {
    console.warn("Failed to migrate password file", e);
  }
}

function logFormatted(id: string, data: string) {
  if (!app.isPackaged) return console.info(`[${id}] ${data}`);
  log.info(`[${id}] ${data}`);
}

export function monitorVaultStatus(vault: VaultInstance) {
  let stopped = false;
  let iteration = 0;
  let nextPoll: ReturnType<typeof setTimeout>;

  // A working engine may keep retrying a disconnected drive. Only time out
  // the wait for the first valid status, and let late responses recover.
  const firstStatusTimeout = setTimeout(() => {
    vault.status = "FAILED";
  }, VAULT_SERVER_START_TIMEOUT_MS);

  async function poll() {
    const [status] = await tryCatch(
      () =>
        fetchVault(vault, {
          method: "GET",
          path: "/api/v1/repo/status",
        }) as Promise<{ connected?: boolean; initTaskID?: string }>,
    );

    if (stopped) return;

    if (
      typeof status?.connected === "boolean" &&
      (status.initTaskID === undefined || typeof status.initTaskID === "string")
    ) {
      clearTimeout(firstStatusTimeout);
      vault.initTask = status.connected
        ? undefined
        : status.initTaskID || undefined;
      if (status.connected) vault.status = "RUNNING";
      else if (vault.initTask) vault.status = "STARTING";
      else vault.status = "SETUP";
    }

    nextPoll = setTimeout(poll, calculateStatusPollDelay(++iteration));
  }

  void poll();

  return () => {
    stopped = true;
    clearTimeout(firstStatusTimeout);
    clearTimeout(nextPoll);
  };
}

export type ParsedServerLine =
  | { key: "SERVER ADDRESS"; value: string }
  | { key: "SERVER PASSWORD"; value: string }
  | { key: "SERVER CONTROL PASSWORD"; value: string }
  | { key: "SERVER CERT SHA256"; value: string }
  | { key: "SERVER CERTIFICATE"; value: string; decoded: string }
  | { key: "BDC SPACE UPDATE"; value: string; parsed: unknown }
  | { key: "BDC BACKUP EVENT"; event: BackupEvent }
  | { key: "BDC VAULT DELETED" }
  | { key: "NOTIFICATION" }
  | { key: "unknown"; raw: string }
  | null;

export function parseServerLine(line: string): ParsedServerLine {
  const delimiter = line.indexOf(": ");
  if (delimiter < 0) return null;

  const key = line.substring(0, delimiter);
  const value = line.substring(delimiter + 2) || "";

  switch (key) {
    case "SERVER ADDRESS":
    case "SERVER PASSWORD":
    case "SERVER CONTROL PASSWORD":
    case "SERVER CERT SHA256":
      return { key, value };

    case "SERVER CERTIFICATE":
      return {
        key,
        value,
        decoded: Buffer.from(value, "base64").toString("ascii"),
      };

    case "BDC SPACE UPDATE": {
      const [parsed, error] = tryCatch(() => JSON.parse(value));
      return error ? null : { key, value, parsed };
    }

    case "BDC VAULT DELETED":
      return { key: "BDC VAULT DELETED" };

    case "BDC BACKUP EVENT": {
      const [source, status, id, ...extra] = value.split(" ");
      if (
        extra.length ||
        !source ||
        !/^[a-f0-9]{64}$/.test(source) ||
        !id ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
        (status !== "FAILED" &&
          status !== "PARTIAL" &&
          status !== "SUCCESS" &&
          status !== "REMOVED")
      )
        return null;
      return { key, event: { source, status, id } };
    }

    case "NOTIFICATION":
      return { key: "NOTIFICATION" };

    default:
      return { key: "unknown", raw: line };
  }
}

export function calculateStatusPollDelay(iteration: number): number {
  return iteration < 10 ? 100 * iteration : 1000;
}
