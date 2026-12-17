const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  getSession: vi.fn(),
  getCookie: vi.fn(),
  revokeSession: vi.fn(),
  captureException: vi.fn(),
  initAccountCollections: vi.fn(),
  requestAuth: vi.fn(),
  sendWindow: vi.fn(),
  storeGet: vi.fn(),
  storeSet: vi.fn(),
  storeDelete: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("@better-auth/electron/client", () => ({
  electronClient: (options: unknown) => options,
}));
vi.mock("better-auth/client/plugins", () => ({
  inferAdditionalFields: vi.fn(),
  magicLinkClient: vi.fn(),
}));
vi.mock("better-auth/react", () => ({
  createAuthClient: ({ plugins }: { plugins: { signInURL?: string }[] }) =>
    plugins[0]?.signInURL
      ? {
          authenticate: async (params: {
            token: string;
            fetchOptions: { onSuccess: (context: unknown) => Promise<void> };
          }) => {
            const result = await mocks.authenticate(params);
            if (result.data) {
              await params.fetchOptions.onSuccess({
                data: result.data,
                response: new Response(),
              });
            }
            return result;
          },
          getCookie: mocks.getCookie,
          requestAuth: () => mocks.requestAuth(plugins[0]?.signInURL),
        }
      : {
          getSession: mocks.getSession,
          revokeSession: mocks.revokeSession,
          updateUser: mocks.updateUser,
        },
}));
vi.mock("@electron/db", () => ({
  initAccountCollections: mocks.initAccountCollections,
}));
vi.mock("@electron/store", () => ({
  store: {
    get: mocks.storeGet,
    set: mocks.storeSet,
    delete: mocks.storeDelete,
  },
}));
vi.mock("@electron/window", () => ({ sendWindow: mocks.sendWindow }));
vi.mock("@sentry/electron/main", () => ({
  captureException: mocks.captureException,
}));

import {
  authenticateToken,
  dismissAuth,
  getAccount,
  getAccountCookie,
  logout,
  openAuth,
  tryAuthenticateToken,
  updateAccount,
} from "@electron/auth";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticate.mockResolvedValue({
    data: { user: { id: "acct_1" } },
    error: null,
  });
  mocks.initAccountCollections.mockResolvedValue(undefined);
  mocks.sendWindow.mockReturnValue(true);
  mocks.getCookie.mockReturnValue("");
});

describe("updateAccount", () => {
  beforeEach(() => {
    mocks.storeGet.mockImplementation((key) =>
      key.endsWith(".active") ? true : undefined,
    );
  });

  const identity = {
    id: "acct_1",
    email: "someone@example.com",
    firstName: "  Ana María ",
    lastName: "  de la  Cruz  ",
  };

  it("trims only the edges of each name and keeps the selected account", async () => {
    await updateAccount(identity);
    expect(mocks.storeGet).toHaveBeenCalledWith("accounts.acct_1.secret");
    expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith({
      name: "Ana María de la  Cruz",
      fetchOptions: { headers: expect.any(Object) },
    });
  });

  it("does not overwrite a name with an incomplete edit", async () => {
    await updateAccount({ ...identity, lastName: "   " });
    expect(mocks.updateUser.mock.calls[0]?.[0]).not.toHaveProperty("name");
  });

  it("changes language independently of a profile edit", async () => {
    await updateAccount({ id: "acct_2", language: "en" });
    expect(mocks.storeGet).toHaveBeenCalledWith("accounts.acct_2.secret");
    expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith({
      language: "en",
      fetchOptions: { headers: expect.any(Object) },
    });
  });

  it.each([
    false,
    undefined,
  ])("rejects a queued edit without an active account (%s)", async (active) => {
    mocks.storeGet.mockReturnValue(active);
    await expect(updateAccount(identity)).rejects.toThrow("Account signed out");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});

describe("account identity", () => {
  const cached = { id: "acct_1", name: "Ana" };
  beforeEach(() => {
    mocks.storeGet.mockImplementation((key) => {
      if (key === "accounts.acct_1.active") return true;
      if (key === "accounts.acct_1.data") return cached;
    });
  });

  it("uses only the selected account's cached profile when offline", async () => {
    mocks.getSession.mockRejectedValueOnce(new Error("offline"));
    expect(await getAccount("acct_1")).toEqual(cached);
    mocks.getSession.mockResolvedValueOnce({ data: { user: { id: "other" } } });
    expect(await getAccount("acct_1")).toEqual(cached);
  });

  it("falls back to the selected profile when its keychain entry is unavailable", async () => {
    mocks.storeGet.mockImplementation((key) => {
      if (key === "accounts.acct_1.secret") throw new Error("locked");
      if (key === "accounts.acct_1.active") return true;
      if (key === "accounts.acct_1.data") return cached;
    });
    expect(await getAccount("acct_1")).toEqual(cached);
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("discards a late session result after sign-out", async () => {
    mocks.getSession.mockImplementationOnce(async () => {
      mocks.storeGet.mockReturnValue(false);
      return { data: { user: cached } };
    });
    expect(await getAccount("acct_1")).toBeNull();
    expect(await getAccount("acct_1")).toBeNull();
    expect(mocks.getSession).toHaveBeenCalledOnce();
  });
});

describe("logout", () => {
  beforeEach(() => {
    mocks.storeGet.mockImplementation((key) => {
      if (key === "accounts.acct_1.session") return { token: "session" };
      if (key === "accounts.acct_1")
        return { active: true, lastUsedVaultId: "vault_1" };
      if (key === "currentAccountId") return "acct_1";
    });
  });

  it.each([
    true,
    false,
  ])("clears the shared browser cache only when it belongs to this session (matches %s)", async (matches) => {
    mocks.storeGet.mockImplementation((key) => {
      if (key === "accounts.acct_1.secret")
        return { type: "PLAIN", data: "session.signature+/=" };
      if (key === "accounts.acct_1.session") return { token: "session" };
    });
    const cookie = getAccountCookie("acct_1");
    mocks.getCookie.mockReturnValue(
      matches
        ? `another=value; ${cookie?.replace("+/=", "%2B%2F%3D")}`
        : "different=session",
    );
    mocks.revokeSession.mockRejectedValueOnce(new Error("offline"));
    await logout("acct_1");
    expect(
      mocks.revokeSession.mock.calls[0]?.[0].fetchOptions.headers.Cookie,
    ).toBe(cookie);
    if (matches) {
      expect(mocks.storeDelete).toHaveBeenCalledWith("auth.cookie");
      expect(mocks.storeDelete).toHaveBeenCalledWith("auth.local_cache");
    } else expect(mocks.storeDelete).not.toHaveBeenCalled();
  });

  it.each([
    "success",
    "offline",
    "rejected",
    "unconfirmed",
  ])("disconnects locally after a %s revocation attempt", async (result) => {
    if (result === "offline")
      mocks.revokeSession.mockRejectedValueOnce(new Error("offline"));
    else
      mocks.revokeSession.mockResolvedValueOnce({
        error: result === "rejected" ? { status: 503 } : null,
        data: result === "success" ? { status: true } : null,
      });

    await expect(logout("acct_1")).resolves.toEqual({
      revoked: result === "success",
    });
    expect(mocks.revokeSession).toHaveBeenCalledWith(
      expect.objectContaining({ token: "session" }),
    );
    expect(mocks.storeSet).toHaveBeenCalledWith("accounts.acct_1", {
      active: false,
      session: null,
      secret: null,
      data: null,
      lastUsedVaultId: "vault_1",
    });
    expect(mocks.storeSet).toHaveBeenCalledWith("currentAccountId", null);
  });

  it("disconnects locally even if the cached browser session cannot be read", async () => {
    mocks.storeGet.mockImplementation((key) => {
      if (key === "accounts.acct_1.secret")
        return { type: "PLAIN", data: "signed-session" };
    });
    mocks.getCookie.mockImplementationOnce(() => {
      throw new Error("locked");
    });
    await expect(logout("acct_1")).resolves.toEqual({ revoked: false });
    expect(mocks.storeSet).toHaveBeenCalledWith(
      "accounts.acct_1",
      expect.objectContaining({ active: false, secret: null }),
    );
    expect(mocks.storeDelete).not.toHaveBeenCalled();
  });

  it("leaves a different current account intact and handles legacy token storage", async () => {
    mocks.storeGet.mockImplementation((key) => {
      if (key === "accounts.acct_1.session") return "legacy";
      if (key === "currentAccountId") return "acct_2";
    });
    mocks.revokeSession.mockResolvedValueOnce({
      data: { status: true },
      error: null,
    });
    await logout("acct_1");
    expect(mocks.revokeSession).toHaveBeenCalledWith(
      expect.objectContaining({ token: "legacy" }),
    );
    expect(mocks.storeSet).not.toHaveBeenCalledWith("currentAccountId", null);
  });
});

describe("authenticateToken", () => {
  beforeEach(() => openAuth("login", "first"));

  it("activates an account only after collections and the account-added event", async () => {
    let finishInitialization: (() => void) | undefined;
    mocks.initAccountCollections.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishInitialization = resolve;
        }),
    );

    const authentication = authenticateToken({ token: "code" });
    await vi.waitFor(() =>
      expect(mocks.initAccountCollections).toHaveBeenCalledWith("acct_1"),
    );

    expect(mocks.storeSet).not.toHaveBeenCalled();
    expect(mocks.sendWindow).not.toHaveBeenCalled();

    finishInitialization?.();
    await authentication;

    expect(mocks.sendWindow).toHaveBeenCalledWith("auth.onAccountAdd", {
      accountId: "acct_1",
      attemptId: "first",
    });
    expect(mocks.sendWindow.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.storeSet.mock.invocationCallOrder[0] as number,
    );
    expect(mocks.storeSet).toHaveBeenCalledWith("accounts.acct_1.active", true);
  });

  it("returns a successful result and forwards the code to authentication", async () => {
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({ ok: true });
    expect(mocks.authenticate).toHaveBeenCalledWith(
      expect.objectContaining({ token: "code" }),
    );
  });

  it("discards a callback arriving after the dialog is closed", async () => {
    dismissAuth("first");
    expect(await tryAuthenticateToken({ token: "private" })).toEqual({
      ok: false,
      reason: "invalidCode",
    });
    expect(mocks.authenticate).not.toHaveBeenCalled();
    expect(mocks.captureException).not.toHaveBeenCalled();
    expect(mocks.storeSet).not.toHaveBeenCalled();
  });

  it("does not activate a stale account if a new browser request starts during the exchange", async () => {
    mocks.authenticate.mockImplementationOnce(async () => {
      await openAuth("register", "second");
      return { data: { user: { id: "acct_1" } } };
    });
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "invalidCode",
    });
    expect(mocks.initAccountCollections).not.toHaveBeenCalled();
    expect(mocks.storeSet).not.toHaveBeenCalled();
    expect(mocks.sendWindow).not.toHaveBeenCalled();
  });

  it("does not activate an account when collection initialization fails", async () => {
    const failure = new Error("initialization failed");
    mocks.initAccountCollections.mockRejectedValue(failure);

    await expect(authenticateToken({ token: "code" })).rejects.toBe(failure);

    expect(mocks.storeSet).not.toHaveBeenCalled();
    expect(mocks.sendWindow).not.toHaveBeenCalled();
    expect(mocks.captureException).toHaveBeenCalledWith(failure);
  });

  it("does not activate an account when the account-added event cannot be sent", async () => {
    mocks.sendWindow.mockReturnValue(false);

    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "unexpectedError",
    });

    expect(mocks.storeSet).not.toHaveBeenCalled();
    expect(mocks.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Account window unavailable" }),
    );
  });

  it("returns distinct token and connection failures to the paste dialog", async () => {
    mocks.authenticate.mockResolvedValueOnce({
      data: null,
      error: { status: 401, message: "Rejected" },
    });
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "invalidCode",
    });

    mocks.authenticate.mockResolvedValueOnce({
      data: null,
      error: { status: 503, message: "Unavailable" },
    });
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "networkError",
    });

    mocks.authenticate.mockResolvedValueOnce({
      data: null,
      error: { status: 429, message: "Rate limited" },
    });
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "networkError",
    });

    expect(mocks.storeSet).not.toHaveBeenCalled();
    expect(mocks.captureException).not.toHaveBeenCalled();
  });

  it("asks for a fresh code if the app restarted after opening the browser", async () => {
    mocks.authenticate.mockRejectedValueOnce(
      new Error("Code verifier not found."),
    );
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "invalidCode",
    });
    expect(mocks.storeSet).not.toHaveBeenCalled();
    expect(mocks.captureException).not.toHaveBeenCalled();
  });

  it("distinguishes a failed fetch from a collection TypeError", async () => {
    mocks.authenticate.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "networkError",
    });
    expect(mocks.captureException).not.toHaveBeenCalled();

    const failure = new TypeError("collection fetch failed");
    mocks.initAccountCollections.mockRejectedValueOnce(failure);
    expect(await tryAuthenticateToken({ token: "code" })).toEqual({
      ok: false,
      reason: "unexpectedError",
    });
    expect(mocks.captureException).toHaveBeenCalledWith(failure);
    expect(mocks.storeSet).not.toHaveBeenCalled();
  });
});

describe("openAuth", () => {
  it("opens the sign-up page by default", async () => {
    await openAuth(undefined, "signup");

    expect(mocks.requestAuth).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/register$/),
    );
  });

  it("opens the sign-in page for existing accounts", async () => {
    await openAuth("login", "signin");

    expect(mocks.requestAuth).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/login$/),
    );
  });
});
