import { systemErrorCodes } from "@blinkdisk/utils/error";

// Provider and IPC error codes can be arbitrary strings, including file names.
const allowedCodes = new Set([
  ...systemErrorCodes,
  "ACCESS_DENIED",
  "ACCOUNT_SESSION_UNAVAILABLE",
  "ACCOUNT_SYNC_FAILED",
  "ALREADY_CONNECTED",
  "ALREADY_INITIALIZED",
  "BAD_REQUEST",
  "CONFIG_NOT_FOUND",
  "CONFLICT",
  "FORBIDDEN",
  "INCORRECT_CONFIG",
  "INCORRECT_VAULT",
  "INTERNAL",
  "INTERNAL_SERVER_ERROR",
  "INVALID_ID",
  "INVALID_PASSWORD",
  "INVALID_TOKEN",
  "MALFORMED_REQUEST",
  "MISSING_REQUIRED_VALUE",
  "NO_STORAGE",
  "NOT_ALLOWED",
  "NOT_CONNECTED",
  "NOT_FOUND",
  "NOT_INITIALIZED",
  "PATH_NOT_FOUND",
  "PROVIDER_NOT_FOUND",
  "SPACE_NOT_FOUND",
  "STORAGE_CONNECTION",
  "STORAGE_UNREACHABLE",
  "TIMEOUT",
  "TOO_MANY_REQUESTS",
  "UNAUTHORIZED",
  "VAULT_ALREADY_EXISTS",
  "VAULT_NOT_FOUND",
  "VAULT_REQUEST_TIMEOUT",
  "VAULT_SERVER_UNAVAILABLE",
]);

export function telemetryErrorCode(code: unknown) {
  return typeof code === "string" && allowedCodes.has(code) ? code : "UNKNOWN";
}
