export type CustomErrorCode =
  | "VERIFICATION_CODE_INVALID"
  | "VAULT_NOT_FOUND"
  | "VAULT_ALREADY_EXISTS"
  | "FOLDER_NOT_FOUND"
  | "DRAFT_DISCARD_UNCONFIRMED"
  | "PROVIDER_NOT_FOUND"
  | "SPACE_NOT_FOUND"
  | "PRICE_NOT_FOUND"
  | "SUBSCRIPTION_EXISTS"
  | "SUBSCRIPTION_NOT_FOUND"
  | "NO_STORAGE"
  | "NOT_ALLOWED"
  | "MISSING_REQUIRED_VALUE"
  | "INVALID_ID"
  | "INVALID_PASSWORD"
  | "INCORRECT_VAULT"
  | "INCORRECT_CONFIG"
  | "CONFIG_NOT_FOUND"
  | "STORAGE_UNREACHABLE"
  | "VAULT_SERVER_UNAVAILABLE"
  | "ACCOUNT_SESSION_UNAVAILABLE"
  | "ACCOUNT_SYNC_FAILED";

// Only exact, known system codes may be sent to diagnostics or analytics.
export const systemErrorCodes = [
  "ENOENT",
  "EACCES",
  "EPERM",
  "ENOSPC",
  "EIO",
  "EBUSY",
  "EEXIST",
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "ENOTFOUND",
  "ETIMEDOUT",
] as const;

// Stable ASCII markers survive Electron IPC error wrapping so the renderer
// can match them to translated error codes.
export const VAULT_SERVER_UNAVAILABLE_MARKER = "VAULT_SERVER_UNAVAILABLE";
export const VAULT_REQUEST_TIMEOUT_MARKER = "VAULT_REQUEST_TIMEOUT";
export const ACCOUNT_SYNC_FAILED_MARKER = "ACCOUNT_SYNC_FAILED";
export const ACCOUNT_SESSION_UNAVAILABLE_MARKER = "ACCOUNT_SESSION_UNAVAILABLE";

export class CustomError extends Error {
  code: CustomErrorCode;
  variables?: Record<string, unknown>;

  constructor(code: CustomErrorCode, variables?: Record<string, unknown>) {
    super();
    this.code = code;
    this.variables = variables;
  }
}

export class CoreError extends Error {
  code?: string;

  constructor({ code, message }: { code?: string; message: string }) {
    super(message);
    this.code = code;
    this.message = message;
  }
}

type ErrorDataCode = {
  data?: {
    code?: unknown;
  };
};

export function getErrorCode(error: unknown) {
  if (!error || typeof error !== "object") return;

  if ("code" in error && typeof error.code === "string") return error.code;
  const dataCode = "data" in error ? (error as ErrorDataCode).data?.code : null;
  if (typeof dataCode === "string") return dataCode;
  const message = extractErrorMessage(error);
  if (message.endsWith(ACCOUNT_SESSION_UNAVAILABLE_MARKER))
    return ACCOUNT_SESSION_UNAVAILABLE_MARKER;
  if (message.endsWith(ACCOUNT_SYNC_FAILED_MARKER))
    return ACCOUNT_SYNC_FAILED_MARKER;
}

export function extractErrorMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object") {
    const fields = error as { error?: unknown; message?: unknown };
    if (typeof fields.error === "string") return fields.error;
    if (typeof fields.message === "string") return fields.message;
  }
  return "";
}

const CORE_ERROR_MARKERS: readonly [marker: string, code: CustomErrorCode][] = [
  [VAULT_SERVER_UNAVAILABLE_MARKER.toLowerCase(), "VAULT_SERVER_UNAVAILABLE"],
  [VAULT_REQUEST_TIMEOUT_MARKER.toLowerCase(), "STORAGE_UNREACHABLE"],
  ["cannot access storage path", "STORAGE_UNREACHABLE"],
  ["getfileattributesex", "STORAGE_UNREACHABLE"],
  ["no such host", "STORAGE_UNREACHABLE"],
  ["connection refused", "STORAGE_UNREACHABLE"],
  ["network is unreachable", "STORAGE_UNREACHABLE"],
  ["i/o timeout", "STORAGE_UNREACHABLE"],
  ["dial tcp", "STORAGE_UNREACHABLE"],
  ["handshake failed", "STORAGE_UNREACHABLE"],
];

// Maps a raw core backup engine error to a translated error code. The
// engine returns untranslated Go/OS strings, so this matches on stable
// English markers to give the user a real message.
export function mapCoreErrorCode(error: unknown): CustomErrorCode | undefined {
  const message = extractErrorMessage(error).toLowerCase();
  if (!message) return undefined;

  return CORE_ERROR_MARKERS.find(([marker]) => message.includes(marker))?.[1];
}
