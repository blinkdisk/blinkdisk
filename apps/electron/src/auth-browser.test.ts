import {
  dismissAuth,
  getAccountCookie,
  openAuth,
  storeToken,
  tryAuthenticateToken,
} from "@electron/auth";

const mocks = vi.hoisted(() => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("process", { ...process, type: "browser" });
  vi.stubEnv("WEB_URL", "https://web.example.com");
  vi.stubEnv("API_URL", "https://api.example.com");
  return {
    fetch,
    storeGet: vi.fn(),
    safeStorage: {
      isEncryptionAvailable: vi.fn(() => true),
      encryptString: (value: string) => Buffer.from(`current:${value}`),
      decryptString: (value: Buffer) => {
        const text = value.toString();
        if (!text.startsWith("current:")) throw new Error("Old keyring");
        return text.slice("current:".length);
      },
    },
    openExternal: vi.fn(),
    sendWindow: vi.fn(() => true),
    storeSet: vi.fn(),
    initAccountCollections: vi.fn(),
    captureException: vi.fn(),
  };
});

vi.mock("electron", () => ({
  safeStorage: mocks.safeStorage,
  default: {
    app: {},
    BrowserWindow: { getAllWindows: () => [] },
    safeStorage: mocks.safeStorage,
  },
  shell: { openExternal: mocks.openExternal },
}));
vi.mock("@electron/db", () => ({
  initAccountCollections: mocks.initAccountCollections,
}));
vi.mock("@electron/store", () => ({
  store: { get: mocks.storeGet, set: mocks.storeSet },
}));
vi.mock("@electron/window", () => ({ sendWindow: mocks.sendWindow }));
vi.mock("@electron/log", () => ({ log: { warn: vi.fn() } }));
vi.mock("@sentry/electron/main", () => ({
  captureException: mocks.captureException,
}));

async function browserCode(id: string) {
  await openAuth("login", id);
  return lastBrowserCode();
}

function lastBrowserCode() {
  const state = new URL(mocks.openExternal.mock.lastCall?.[0]).searchParams.get(
    "state",
  );
  expect(state).toBeTruthy();
  return Buffer.from(JSON.stringify({ state, identifier: "code" })).toString(
    "base64url",
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.storeGet.mockReset();
  mocks.storeSet.mockReset();
  mocks.fetch.mockImplementation(async () =>
    Response.json(
      { token: "session", user: { id: "acct_1" } },
      {
        headers: {
          "set-cookie": "__Secure-auth.session_token=session.signature; Path=/",
        },
      },
    ),
  );
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("reconnects an account after a keyring change without dropping the old secret first", async () => {
  const old = Buffer.from("old:unreadable").toString("base64");
  const store = new Map<string, unknown>([
    ["accounts.acct_1.secret", { type: "ENCRYPTED", data: old }],
    ["auth.cookie", old],
  ]);
  mocks.storeGet.mockImplementation((key) => store.get(key));
  mocks.storeSet.mockImplementation((key, value) => store.set(key, value));
  expect(() => getAccountCookie("acct_1")).toThrow(
    "ACCOUNT_SESSION_UNAVAILABLE",
  );
  expect(mocks.storeSet).not.toHaveBeenCalled();

  const token = await browserCode("reconnect");
  mocks.initAccountCollections.mockImplementationOnce(async () => {
    expect(store.get("accounts.acct_1.secret")).toEqual({
      type: "ENCRYPTED",
      data: old,
    });
    expect(getAccountCookie("acct_1")).toBe(
      "__Secure-auth.session_token=session.signature",
    );
    expect(getAccountCookie("acct_2")).toBeNull();
  });
  expect(await tryAuthenticateToken({ token })).toEqual({ ok: true });
  expect(mocks.initAccountCollections).toHaveBeenCalledWith("acct_1");
  expect(store.get("accounts.acct_1.secret")).toMatchObject({
    type: "ENCRYPTED",
  });
  expect(getAccountCookie("acct_1")).toBe(
    "__Secure-auth.session_token=session.signature",
  );
  expect(mocks.captureException).not.toHaveBeenCalled();
});

it("keeps an encrypted session intact while the keychain is locked", () => {
  mocks.storeGet.mockImplementation((key) => {
    if (key === "accounts.acct_1.secret.type") return "ENCRYPTED";
    if (key === "accounts.acct_1.secret")
      return {
        type: "ENCRYPTED",
        data: Buffer.from("current:saved").toString("base64"),
      };
  });
  mocks.safeStorage.isEncryptionAvailable
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(false);
  expect(() => getAccountCookie("acct_1")).toThrow(
    "ACCOUNT_SESSION_UNAVAILABLE",
  );
  expect(() => storeToken("acct_1", "new")).toThrow(
    "ACCOUNT_SESSION_UNAVAILABLE",
  );
  expect(mocks.storeSet).not.toHaveBeenCalled();
  expect(getAccountCookie("acct_1")).toBe("__Secure-auth.session_token=saved");
});

it("rejects a previous browser code before exchange while keeping the new code usable", async () => {
  const old = await browserCode("first");
  dismissAuth("first");
  const current = await browserCode("second");
  expect(await tryAuthenticateToken({ token: old })).toEqual({
    ok: false,
    reason: "invalidCode",
  });
  expect(mocks.fetch).not.toHaveBeenCalled();
  expect(await tryAuthenticateToken({ token: current })).toEqual({ ok: true });
  expect(mocks.sendWindow).toHaveBeenCalledExactlyOnceWith(
    "auth.onAccountAdd",
    {
      accountId: "acct_1",
      attemptId: "second",
    },
  );
  expect(mocks.storeSet).toHaveBeenCalledWith(
    "auth.cookie",
    expect.any(String),
  );
});

it("does not commit Better Auth or account cookies when dismissed during sync", async () => {
  const token = await browserCode("sync");
  mocks.initAccountCollections.mockImplementationOnce(async () => {
    expect(getAccountCookie("acct_1")).toBe(
      "__Secure-auth.session_token=session.signature",
    );
    expect(getAccountCookie("acct_2")).toBeNull();
    dismissAuth("sync");
    expect(getAccountCookie("acct_1")).toBeNull();
  });
  expect(await tryAuthenticateToken({ token })).toEqual({
    ok: false,
    reason: "invalidCode",
  });
  expect(mocks.initAccountCollections).toHaveBeenCalledWith("acct_1");
  expect(mocks.sendWindow).not.toHaveBeenCalled();
  expect(mocks.storeSet).not.toHaveBeenCalled();
  expect(mocks.captureException).not.toHaveBeenCalled();
});

it("serializes overlapping launches and ignores a stale dismissal", async () => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.openExternal.mockReturnValueOnce(pending);
  const first = openAuth("register", "first");
  await vi.waitFor(() => expect(mocks.openExternal).toHaveBeenCalledOnce());
  const old = lastBrowserCode();
  const second = openAuth("login", "second");
  dismissAuth("first");
  const stale = tryAuthenticateToken({ token: old });
  release();
  await Promise.all([first, second]);
  expect(await stale).toEqual({ ok: false, reason: "invalidCode" });
  expect(mocks.fetch).not.toHaveBeenCalled();
  expect(await tryAuthenticateToken({ token: lastBrowserCode() })).toEqual({
    ok: true,
  });
});
