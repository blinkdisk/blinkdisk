import { electronClient } from "@better-auth/electron/client";
import { APP_ID, APP_ID_ORIGIN } from "@blinkdisk/constants/app";
import {
  ELECTRON_CLIENT_ID,
  ELECTRON_COOKIE_PREFIX,
} from "@blinkdisk/constants/auth";
import {
  formatAccountName,
  type ZUpdateAccountType,
} from "@blinkdisk/schemas/accounts";
import type { ZUpdatePreferencesType } from "@blinkdisk/schemas/settings";
import { ACCOUNT_SESSION_UNAVAILABLE_MARKER } from "@blinkdisk/utils/error";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import { initAccountCollections } from "@electron/db";
import {
  decryptString,
  type EncryptedString,
  encryptString,
} from "@electron/encryption";
import { type AccountStorageType, store } from "@electron/store";
import { sendWindow } from "@electron/window";
import { captureException } from "@sentry/electron/main";
import {
  inferAdditionalFields,
  magicLinkClient,
} from "better-auth/client/plugins";
import { createAuthClient, type SuccessContext } from "better-auth/react";
import { parseSetCookie } from "set-cookie-parser";

type AuthSuccessData = {
  user?: AccountStorageType["data"];
  session?: AccountStorageType["session"];
};

export type AuthPage = "register" | "login";

function electronPlugin(page: AuthPage) {
  return electronClient({
    signInURL: `${process.env.WEB_URL}/auth/${page}`,
    protocol: {
      scheme: APP_ID,
    },
    cookiePrefix: ELECTRON_COOKIE_PREFIX,
    clientID: ELECTRON_CLIENT_ID,
    storagePrefix: "auth",
    storage: {
      getItem: (key: string) => {
        return store.get(key);
      },
      setItem: (key: string, value: unknown) => {
        return store.set(key, value);
      },
    },
    userImageProxy: {
      enabled: false,
    },
  });
}

export const authClient = createAuthClient({
  baseURL: process.env.API_URL,
  basePath: "/api/auth",
  fetchOptions: {
    headers: {
      origin: APP_ID_ORIGIN,
    },
    onSuccess: (context) => {
      parseCookies(context);
      parseAccount(context);
    },
  },
  plugins: [electronPlugin("register"), magicLinkClient()],
});

// The Electron plugin attaches its last signed-in cookie to every request.
// Account operations must use only the selected account's explicit headers.
const accountClient = createAuthClient({
  baseURL: process.env.API_URL,
  basePath: "/api/auth",
  fetchOptions: {
    credentials: "omit",
    onSuccess: (context) => {
      const id = context.data?.user?.id;
      if (!id || store.get(`accounts.${id}.active`) !== true) return;
      parseCookies(context);
      parseAccount(context);
    },
  },
  plugins: [
    inferAdditionalFields({
      user: {
        language: {
          type: "string",
          required: false,
        },
        timeZone: {
          type: "string",
          required: false,
        },
      },
    }),
  ],
});

export async function updateAccount(
  user: (ZUpdateAccountType | Pick<ZUpdatePreferencesType, "language">) & {
    id: string;
  },
) {
  if (store.get(`accounts.${user.id}.active`) !== true)
    throw new Error("Account signed out");
  return await accountClient.updateUser({
    ...("firstName" in user && user.firstName.trim() && user.lastName.trim()
      ? { name: formatAccountName(user) }
      : {}),
    ...("language" in user && user.language ? { language: user.language } : {}),
    fetchOptions: {
      headers: getAccountHeaders(user.id),
    },
  });
}

export async function getAccount(accountId: string) {
  if (store.get(`accounts.${accountId}.active`) !== true) return null;
  const [res] = await tryCatch(() =>
    accountClient.getSession({
      fetchOptions: {
        headers: getAccountHeaders(accountId),
      },
    }),
  );

  if (store.get(`accounts.${accountId}.active`) !== true) return null;
  if (res?.data?.user?.id === accountId) return res.data.user;

  const cached = store.get(
    `accounts.${accountId}.data`,
  ) as AccountStorageType["data"];

  return cached?.id === accountId ? cached : null;
}

// requestAuth always opens the plugin's signInURL, so the login page needs its
// own client. It only opens the browser; authClient completes the sign-in.
const loginClient = createAuthClient({
  baseURL: process.env.API_URL,
  basePath: "/api/auth",
  plugins: [electronPlugin("login")],
});

type BrowserAuth = {
  id: string;
  controller: AbortController;
  pending?: { accountId: string; cookie: string };
};
let browserAuth: BrowserAuth | undefined;
let browserLaunch = Promise.resolve();

// Better Auth 1.6 shares this process-local PKCE map across both clients.
// requestAuth has no cancellation API and leaves every old verifier valid.
function clearAuthVerifiers() {
  const verifiers = Reflect.get(globalThis, Symbol.for("better-auth:electron"));
  if (verifiers instanceof Map) verifiers.clear();
}

export function dismissAuth(attemptId: string) {
  if (!browserAuth || browserAuth.id !== attemptId) return;
  browserAuth.controller.abort();
  browserAuth = undefined;
  clearAuthVerifiers();
}

export function openAuth(page: AuthPage = "register", attemptId: string) {
  if (browserAuth) dismissAuth(browserAuth.id);
  const attempt = { id: attemptId, controller: new AbortController() };
  browserAuth = attempt;

  // Serialize launches. A closed request can still finish generating a verifier.
  async function launch() {
    if (browserAuth !== attempt) return;
    const client = page === "login" ? loginClient : authClient;
    try {
      await client.requestAuth();
    } catch {
      if (browserAuth === attempt) dismissAuth(attemptId);
      throw new Error("Could not open sign-in browser");
    } finally {
      if (browserAuth !== attempt) clearAuthVerifiers();
    }
  }
  browserLaunch = browserLaunch.then(launch, launch);
  return browserLaunch;
}

function ownsBrowserSession(accountId: string) {
  try {
    const cookie = getAccountCookie(accountId);
    return (
      !!cookie &&
      authClient
        .getCookie()
        .split(";")
        .some((entry) => decodeURIComponent(entry.trim()) === cookie)
    );
  } catch {
    // Local sign-out must still work when the system keychain is unavailable.
    return false;
  }
}

export async function logout(accountId: string) {
  const key = `accounts.${accountId}`;
  const session = store.get(`${key}.session`) as
    | AccountStorageType["session"]
    | string;
  const token = typeof session === "string" ? session : session?.token;
  let revoked = false;

  if (token) {
    try {
      const { data, error } = await accountClient.revokeSession({
        token,
        fetchOptions: {
          headers: getAccountHeaders(accountId),
          signal: AbortSignal.timeout(8000),
        },
      });
      revoked = !error && data?.status === true;
    } catch {
      // Signing out of this device must still work without a connection.
    }
  }

  if (ownsBrowserSession(accountId)) {
    store.delete("auth.cookie");
    store.delete("auth.local_cache");
  }
  store.set(key, {
    ...(store.get(key) as AccountStorageType),
    active: false,
    secret: null,
    session: null,
    data: null,
  });
  if (store.get("currentAccountId") === accountId)
    store.set("currentAccountId", null);
  return { revoked };
}

// Run before both cookie persistence hooks. Initial sync needs this account's
// cookie, but a dismissed flow must not persist a session.
async function initializeSignIn(
  attempt: BrowserAuth,
  context: SuccessContext<AuthSuccessData>,
) {
  const { signal } = attempt.controller;
  signal.throwIfAborted();
  const accountId = context.data?.user?.id;
  if (!accountId) throw new Error("No account ID found");
  const cookie = sessionCookie(context);
  if (cookie) attempt.pending = { accountId, cookie };
  try {
    await initAccountCollections(accountId);
    signal.throwIfAborted();
  } finally {
    attempt.pending = undefined;
  }
}

export async function authenticateToken({ token }: { token: string }) {
  try {
    const attempt = browserAuth;
    const stale = new AuthTokenError("invalidCode", "Sign-in request expired");
    if (!attempt) throw stale;
    await browserLaunch.catch(() => {
      throw stale;
    });
    if (browserAuth !== attempt) throw stale;

    let exchanged = false;
    let response: Awaited<ReturnType<typeof authClient.authenticate>>;
    try {
      response = await authClient.authenticate({
        token,
        fetchOptions: {
          signal: attempt.controller.signal,
          onSuccess(context) {
            exchanged = true;
            return initializeSignIn(attempt, context);
          },
        },
      });
    } catch (error) {
      if (browserAuth !== attempt) throw stale;
      if (exchanged) throw error;
      if (
        error instanceof Error &&
        error.message === "Code verifier not found."
      )
        throw new AuthTokenError("invalidCode", error.message);
      if (error instanceof TypeError && /fetch|network/i.test(error.message))
        throw new AuthTokenError("networkError", error.message);
      throw error;
    }

    if (browserAuth !== attempt) throw stale;
    const { data, error } = response;

    if (error) {
      const status = error.status;
      throw new AuthTokenError(
        status === 400 || status === 401 || status === 403 || status === 404
          ? "invalidCode"
          : "networkError",
        error.message ?? "Authentication failed",
      );
    }

    const accountId = data?.user?.id;
    if (!accountId) throw new Error("No account ID found");

    if (!sendWindow("auth.onAccountAdd", { accountId, attemptId: attempt.id }))
      throw new Error("Account window unavailable");
    store.set(`accounts.${accountId}.active`, true);
    browserAuth = undefined;

    return data;
  } catch (error) {
    if (!(error instanceof AuthTokenError)) captureException(error);
    throw error;
  }
}

class AuthTokenError extends Error {
  constructor(
    readonly reason: "invalidCode" | "networkError",
    message: string,
  ) {
    super(message);
  }
}

export async function tryAuthenticateToken(
  payload: Parameters<typeof authenticateToken>[0],
) {
  try {
    await authenticateToken(payload);
    return { ok: true } as const;
  } catch (error) {
    return {
      ok: false,
      reason:
        error instanceof AuthTokenError ? error.reason : "unexpectedError",
    } as const;
  }
}

export function getAccountCookie(accountId: string) {
  const pending = browserAuth?.pending;
  if (pending?.accountId === accountId)
    return `__Secure-${ELECTRON_COOKIE_PREFIX}.session_token=${pending.cookie}`;
  const encrypted = store.get(
    `accounts.${accountId}.secret`,
  ) as EncryptedString | null;
  if (!encrypted) return null;

  const decrypted = decryptString(encrypted, null);
  if (!decrypted) throw new Error(ACCOUNT_SESSION_UNAVAILABLE_MARKER);

  return `__Secure-${ELECTRON_COOKIE_PREFIX}.session_token=${decrypted}`;
}

function getAccountHeaders(accountId: string) {
  return {
    origin: APP_ID_ORIGIN,
    Cookie: getAccountCookie(accountId) || "",
  };
}

export function storeToken(accountId: string, token: string) {
  const secret = encryptString(token);
  if (
    secret.type === "PLAIN" &&
    store.get(`accounts.${accountId}.secret.type`) === "ENCRYPTED"
  )
    throw new Error(ACCOUNT_SESSION_UNAVAILABLE_MARKER);
  const session = token.split(".")[0];
  store.set(`accounts.${accountId}.session`, session);
  store.set(`accounts.${accountId}.secret`, secret);
}

function parseAccount(context: SuccessContext<AuthSuccessData>) {
  if (!context.data?.user?.id) return;

  const account = context.data?.user;
  store.set(`accounts.${account.id}.data`, account);

  const session = context.data?.session;
  if (!session) return;

  store.set(`accounts.${account.id}.session`, session);
}

function sessionCookie(context: SuccessContext<AuthSuccessData>) {
  const setCookie = context.response.headers.get("set-cookie");
  if (!setCookie) return;

  const parsed = parseSetCookie(setCookie);

  return parsed.find(
    (c) => c.name === `__Secure-${ELECTRON_COOKIE_PREFIX}.session_token`,
  )?.value;
}

function parseCookies(context: SuccessContext<AuthSuccessData>) {
  const cookie = sessionCookie(context);
  if (!cookie) return;

  const accountId = context.data?.user?.id;
  if (!accountId) return;

  storeToken(accountId, cookie);
}
