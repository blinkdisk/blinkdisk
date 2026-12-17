import { randomUUID } from "node:crypto";
import { constants, createWriteStream } from "node:fs";
import { copyFile, link, unlink } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { VAULT_REQUEST_TIMEOUT_MS } from "@blinkdisk/constants/vault";
import { VAULT_REQUEST_TIMEOUT_MARKER } from "@blinkdisk/utils/error";
import type { VaultInstance } from "@electron/vault/types";
import { Cookie } from "tough-cookie";

const retryableCleanupErrors = new Set([
  "EBUSY",
  "EPERM",
  "EACCES",
  "EINTR",
  "EMFILE",
  "ENFILE",
]);

async function removeTemporaryFile(path: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      await unlink(path);
      return true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      if (code === "ENOENT") return true;
      if (attempt >= 2 || !code || !retryableCleanupErrors.has(code)) {
        console.warn("Could not remove a temporary restore file", code);
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 100));
    }
  }
}

function checkComplete(response: IncomingMessage, bytes: number) {
  const expected = response.headers["content-length"];
  if (
    !response.complete ||
    (expected !== undefined && Number(expected) !== bytes)
  )
    throw new Error("Incomplete vault download");
}

async function downloadObject(response: IncomingMessage, filePath?: string) {
  // Restore requests never ask for ranges.
  if (response.statusCode !== 200) {
    response.destroy();
    throw new Error(`Vault download failed (HTTP ${response.statusCode})`);
  }
  if (response.headers["content-range"] !== undefined) {
    response.destroy();
    throw new Error("Incomplete vault download");
  }

  if (!filePath) {
    const chunks: Buffer[] = [];
    for await (const chunk of response) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    checkComplete(response, body.length);
    return body.toString("utf8");
  }

  // Stage next to the destination to avoid exposing partial files and writing directly to an ASAR.
  const temporary = join(dirname(filePath), `.blinkdisk-${randomUUID()}.tmp`);
  const output = createWriteStream(temporary, { flags: "wx" });
  let created = false;
  let cleanedUp = true;
  output.once("open", () => {
    created = true;
  });
  const closed = new Promise<void>((resolve) => output.once("close", resolve));
  try {
    await pipeline(response, output);
    checkComplete(response, output.bytesWritten);
    try {
      await link(temporary, filePath);
    } catch (error) {
      // Some removable drives don't support hard links. Neither path can overwrite
      // an existing file, even if it appeared after the destination was chosen.
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw error;
      await copyFile(temporary, filePath, constants.COPYFILE_EXCL);
    }
  } finally {
    await closed;
    // Cleanup must never mask a failed transfer or turn a published file into a failed restore.
    if (created) cleanedUp = await removeTemporaryFile(temporary);
  }
  return cleanedUp ? null : "CLEANUP_NEEDED";
}

export async function fetchVault(
  vault: VaultInstance,
  {
    method,
    path,
    search,
    data,
    variant = "renderer",
    filePath,
    raw,
  }: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    path: string;
    search?: Record<string, string>;
    data?: object;
    variant?: "main" | "renderer";
    filePath?: string;
    raw?: boolean;
  },
) {
  const searchString = search
    ? `?${new URLSearchParams(search).toString()}`
    : "";

  return await fetchVaultRaw(vault, {
    path: `${path}${searchString}`,
    data: JSON.stringify(data),
    method,
    variant,
    filePath,
    raw,
  });
}

export async function fetchVaultRaw(
  vault: VaultInstance,
  {
    method,
    path,
    data,
    variant = "renderer",
    filePath,
    raw,
  }: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    path: string;
    data?: string | undefined;
    variant?: "main" | "renderer";
    filePath?: string;
    raw?: boolean;
  },
) {
  return await new Promise((res, rej) => {
    const { address, certificate } = vault.server;
    if (!address || !certificate) throw new Error("VAULT_SERVER_NOT_READY");

    let download: IncomingMessage | undefined;
    let requestFailed = false;
    const req = https.request(
      {
        ca: [certificate],
        host: "127.0.0.1",
        port: parseInt(new URL(address).port, 10).toString(),
        method,
        path,
        headers: {
          ...(data && {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(data),
          }),
          Authorization: `Basic ${Buffer.from(
            variant === "renderer"
              ? `kopia:${vault.server.password}`
              : `server-control:${vault.server.controlPassword}`,
          ).toString("base64")}`,
          ...(variant === "renderer"
            ? {
                cookie:
                  vault.server.cookies?.getCookieStringSync(
                    vault.server.address,
                  ) || "",
              }
            : {}),
        },
      },
      (result) => {
        if (requestFailed) {
          result.destroy();
          return;
        }
        if (variant === "main" && result.statusCode !== 200) {
          result.destroy();
          const unsupported =
            result.statusCode === 404 || result.statusCode === 405;
          rej(
            new Error(
              unsupported
                ? "UNSUPPORTED_VAULT_CONTROL"
                : "VAULT_CONTROL_FAILED",
            ),
          );
          return;
        }
        const cookies = result.headers["set-cookie"];

        if (variant === "renderer" && cookies?.length) {
          const parsed = cookies.map((c) => c && Cookie.parse(c));

          if (parsed?.length) {
            parsed.forEach((cookie) => {
              if (!cookie || !vault.server.cookies) return;
              vault.server.cookies.setCookieSync(cookie, address);
            });
          }
        }

        if (filePath || raw) {
          download = result;
          res(downloadObject(result, filePath));
        } else {
          let data = Buffer.alloc(0);

          result.on("error", (e) => rej(e));

          result.on("data", (newData: Buffer) => {
            const newBuffer = Buffer.from(newData);
            data = Buffer.concat([data, newBuffer]);
          });

          result.on("end", () => {
            try {
              const parsed = JSON.parse(data.toString("utf8"));
              res(parsed);
            } catch {
              // SyntaxError messages can include a private excerpt of the body.
              rej(new Error("Invalid vault response"));
            }
          });
        }
      },
    );

    req.setTimeout(
      variant === "main" ? 5_000 : VAULT_REQUEST_TIMEOUT_MS,
      () => {
        req.destroy(
          new Error(
            `${VAULT_REQUEST_TIMEOUT_MARKER}: The backup engine did not respond in time`,
          ),
        );
      },
    );

    if (data) req.write(data);

    req.on("error", (e) => {
      requestFailed = true;
      if (download) download.destroy(e);
      else rej(e);
    });

    req.end();
  });
}
