import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  INTERNAL_SCHEME,
  PROTOCOL_API_NS,
  PROTOCOL_FRONTEND_NS,
  PROTOCOL_VAULT_NS,
} from "@blinkdisk/constants/app";
import { ACCOUNT_ID_HEADER } from "@blinkdisk/constants/header";
import {
  ACCOUNT_SESSION_UNAVAILABLE_MARKER,
  getErrorCode,
  mapCoreErrorCode,
} from "@blinkdisk/utils/error";
import { getAccountCookie } from "@electron/auth";
import { asVaultError } from "@electron/vault/error";
import { fetchVaultRaw } from "@electron/vault/fetch";
import { getVault } from "@electron/vault/manage";
import { app, net, protocol } from "electron";

export function registerProtcol() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "sentry-ipc",
      privileges: { bypassCSP: true, corsEnabled: true, supportFetchAPI: true },
    },
    {
      scheme: INTERNAL_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        corsEnabled: true,
        supportFetchAPI: true,
      },
    },
  ]);
}

export function resolveProtocolPath(baseDir: string, pathname: string): string {
  return path.resolve(
    baseDir,
    pathname === "/" ? "index.html" : pathname.slice(1),
  );
}

export function isPathSafe(baseDir: string, filePath: string): boolean {
  const relativePath = path.relative(baseDir, filePath);
  return (
    !!relativePath &&
    !relativePath.startsWith("..") &&
    !path.isAbsolute(relativePath)
  );
}

export function listenProtocol() {
  protocol.handle(INTERNAL_SCHEME, async (req) => {
    const { host, pathname, search } = new URL(req.url);

    if (host === PROTOCOL_FRONTEND_NS) {
      const baseDir = !app.isPackaged
        ? path.join(import.meta.dirname, "..", "frontend")
        : path.join(process.resourcesPath, "app.asar", "frontend");

      const pathToServe = resolveProtocolPath(baseDir, pathname);
      const isSafe = isPathSafe(baseDir, pathToServe);

      if (!isSafe) {
        return new Response("Path not allowed", {
          status: 400,
          headers: { "content-type": "text/html" },
        });
      }

      return net.fetch(pathToFileURL(pathToServe).toString());
    } else if (host === PROTOCOL_API_NS) {
      const accountId = req.headers.get(ACCOUNT_ID_HEADER);
      if (accountId) {
        try {
          const cookie = getAccountCookie(accountId);
          if (cookie) req.headers.set("cookie", cookie);
          else req.headers.delete("cookie");
        } catch (error) {
          const code = getErrorCode(error);
          if (code !== ACCOUNT_SESSION_UNAVAILABLE_MARKER) throw error;
          // A protocol exception becomes ERR_UNEXPECTED. Return one tRPC
          // error for every operation in the batch without contacting the API.
          return Response.json(
            {
              error: {
                code: -32001,
                message: code,
                data: { code, httpStatus: 401 },
              },
            },
            { status: 401 },
          );
        }
      }

      return await fetch(
        `${process.env.API_URL}${pathname}${search ? search : ""}`,
        {
          method: req.method,
          signal: req.signal,
          headers: req.headers,
          body: req.body,
          duplex: "half",
        } as RequestInit,
      );
    } else if (host === PROTOCOL_VAULT_NS) {
      const vaultId = req.headers.get("vault-id") || "";
      try {
        const vault = getVault(vaultId);
        const data = req.body ? await new Response(req.body).text() : undefined;
        const res = await fetchVaultRaw(vault, {
          method: req.method as "GET" | "POST" | "PUT" | "DELETE",
          path: `${pathname}${search}`,
          data,
        });

        return new Response(JSON.stringify(res), {
          status: 200,
          headers: {
            "content-type": "application/json",
          },
        });
      } catch (e: unknown) {
        const error = asVaultError(e);
        const message = error.message;
        const code = mapCoreErrorCode(error) ?? error.code;
        return new Response(JSON.stringify({ error: message, code }), {
          status: code === "VAULT_SERVER_UNAVAILABLE" ? 404 : 400,
          headers: {
            "content-type": "application/json",
          },
        });
      }
    } else {
      return new Response("Host not found", {
        status: 404,
      });
    }
  });
}
