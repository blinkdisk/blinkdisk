vi.mock("@blinkdisk/constants/app", () => ({
  INTERNAL_SCHEME: "app",
  PROTOCOL_API_NS: "api",
  PROTOCOL_FRONTEND_NS: "frontend",
  PROTOCOL_VAULT_NS: "vault",
}));
vi.mock("@blinkdisk/constants/header", () => ({
  ACCOUNT_ID_HEADER: "x-account-id",
}));
vi.mock("@electron/auth", () => ({ getAccountCookie: vi.fn() }));
vi.mock("@electron/vault/fetch", () => ({ fetchVaultRaw: vi.fn() }));
vi.mock("@electron/vault/manage", () => ({ getVault: vi.fn() }));
vi.mock("electron", () => ({
  app: { isPackaged: false },
  net: { fetch: vi.fn() },
  protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
}));

import path from "node:path";
import type { AppRouter } from "@blinkdisk/api/router";
import { INTERNAL_SCHEME } from "@blinkdisk/constants/app";
import {
  getErrorCode,
  VAULT_REQUEST_TIMEOUT_MARKER,
} from "@blinkdisk/utils/error";
import { getAccountCookie } from "@electron/auth";
import {
  isPathSafe,
  listenProtocol,
  registerProtcol,
  resolveProtocolPath,
} from "@electron/protocol";
import { vaultUnavailable } from "@electron/vault/error";
import { fetchVaultRaw } from "@electron/vault/fetch";
import { getVault } from "@electron/vault/manage";
import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import { protocol } from "electron";

describe("registerProtcol", () => {
  it("registers the internal scheme as fetch and CORS capable", () => {
    registerProtcol();

    expect(protocol.registerSchemesAsPrivileged).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          scheme: INTERNAL_SCHEME,
          privileges: expect.objectContaining({
            corsEnabled: true,
            supportFetchAPI: true,
          }),
        }),
      ]),
    );
  });
});

describe("resolveProtocolPath", () => {
  const baseDir = "/srv/frontend";

  it('maps "/" to "index.html" within baseDir', () => {
    const result = resolveProtocolPath(baseDir, "/");
    expect(result).toBe(path.resolve(baseDir, "index.html"));
  });

  it('maps "/app.js" to "app.js" within baseDir', () => {
    const result = resolveProtocolPath(baseDir, "/app.js");
    expect(result).toBe(path.resolve(baseDir, "app.js"));
  });

  it('maps "/assets/style.css" to "assets/style.css" within baseDir', () => {
    const result = resolveProtocolPath(baseDir, "/assets/style.css");
    expect(result).toBe(path.resolve(baseDir, "assets/style.css"));
  });
});

describe("isPathSafe", () => {
  const baseDir = "/srv/frontend";

  it("returns true for paths within baseDir", () => {
    const filePath = path.resolve(baseDir, "index.html");
    expect(isPathSafe(baseDir, filePath)).toBe(true);
  });

  it("returns false for path traversal", () => {
    const filePath = path.resolve(baseDir, "../../etc/passwd");
    expect(isPathSafe(baseDir, filePath)).toBe(false);
  });

  it("returns false for absolute paths outside baseDir", () => {
    expect(isPathSafe(baseDir, "/etc/passwd")).toBe(false);
  });

  it("returns true for nested paths", () => {
    const filePath = path.resolve(baseDir, "assets/js/main.js");
    expect(isPathSafe(baseDir, filePath)).toBe(true);
  });
});

describe("internal account protocol", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listenProtocol();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({})),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  function request(req: Request) {
    const handler = vi.mocked(protocol.handle).mock.calls[0]?.[1];
    if (!handler) throw new Error("Missing protocol handler");
    return handler(req);
  }

  it("reports an unreadable session to every CloudBlink query without a network request", async () => {
    vi.mocked(getAccountCookie).mockImplementationOnce(() => {
      throw new Error("ACCOUNT_SESSION_UNAVAILABLE");
    });
    const client = createTRPCProxyClient<AppRouter>({
      links: [
        httpBatchLink({
          url: "app://api/trpc",
          headers: { "x-account-id": "acct_1" },
          fetch: async (url, options) => request(new Request(url, options)),
        }),
      ],
    });
    const codes = await Promise.all([
      client.cloudblink.space.query().catch(getErrorCode),
      client.payment.getSubscription.query().catch(getErrorCode),
    ]);
    expect(codes).toEqual([
      "ACCOUNT_SESSION_UNAVAILABLE",
      "ACCOUNT_SESSION_UNAVAILABLE",
    ]);
    expect(getAccountCookie).toHaveBeenCalledExactlyOnceWith("acct_1");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    "session=fresh",
    null,
  ])("sends only the selected account's cookie (%s)", async (cookie) => {
    vi.mocked(getAccountCookie).mockReturnValueOnce(cookie);
    await request(
      new Request("app://api/trpc/cloudblink.space", {
        headers: { "x-account-id": "acct_1", cookie: "session=other" },
      }),
    );
    const headers = vi.mocked(fetch).mock.calls[0]?.[1]?.headers;
    expect(new Headers(headers).get("cookie")).toBe(cookie);
  });
});

describe("internal vault protocol", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listenProtocol();
    vi.mocked(getVault).mockReturnValue({ id: "test" } as ReturnType<
      typeof getVault
    >);
  });

  function requestVault() {
    const handler = vi.mocked(protocol.handle).mock.calls[0]?.[1];
    if (!handler) throw new Error("Missing protocol handler");
    return handler(
      new Request("app://vault/api/v1/sources", {
        headers: { "vault-id": "test" },
      }),
    );
  }

  it("returns a JSON error if the vault exited after the renderer read its status", async () => {
    vi.mocked(getVault).mockImplementationOnce(() => {
      throw vaultUnavailable();
    });
    const response = await requestVault();
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({
      code: "VAULT_SERVER_UNAVAILABLE",
      error: expect.stringContaining("VAULT_SERVER_UNAVAILABLE"),
    });
    expect(fetchVaultRaw).not.toHaveBeenCalled();
  });

  it("rejects a stopped vault before consuming the upload body", async () => {
    vi.mocked(getVault).mockImplementationOnce(() => {
      throw vaultUnavailable();
    });
    const handler = vi.mocked(protocol.handle).mock.calls[0]?.[1];
    if (!handler) throw new Error("Missing protocol handler");
    const request = new Request("app://vault/api/v1/sources", {
      headers: { "vault-id": "stopped" },
      method: "POST",
      body: "payload",
    });
    const response = await handler(request);
    expect(response.status).toBe(404);
    expect(request.bodyUsed).toBe(false);
    expect(fetchVaultRaw).not.toHaveBeenCalled();
  });

  it("identifies a mid-request worker disconnect without exposing a local socket address", async () => {
    vi.mocked(fetchVaultRaw).mockRejectedValueOnce(
      Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:123"), {
        code: "ECONNREFUSED",
      }),
    );
    const response = await requestVault();
    expect(await response.json()).toEqual({
      code: "VAULT_SERVER_UNAVAILABLE",
      error: expect.not.stringContaining("127.0.0.1"),
    });
  });

  it("preserves the timeout marker and returns the renderer's storage error code", async () => {
    vi.mocked(fetchVaultRaw).mockRejectedValueOnce(
      new Error(VAULT_REQUEST_TIMEOUT_MARKER),
    );
    const response = await requestVault();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      code: "STORAGE_UNREACHABLE",
      error: VAULT_REQUEST_TIMEOUT_MARKER,
    });
  });

  it("passes through repository errors as before", async () => {
    const result = { code: "INVALID_PASSWORD", error: "bad password" };
    vi.mocked(fetchVaultRaw).mockResolvedValueOnce(result);
    const response = await requestVault();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
  });
});
