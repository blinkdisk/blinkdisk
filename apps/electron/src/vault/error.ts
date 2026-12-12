import {
  CoreError,
  getErrorCode,
  VAULT_SERVER_UNAVAILABLE_MARKER,
} from "@blinkdisk/utils/error";

export function vaultUnavailable(message = "The backup engine is unavailable") {
  return new CoreError({
    code: VAULT_SERVER_UNAVAILABLE_MARKER,
    message: `${VAULT_SERVER_UNAVAILABLE_MARKER}: ${message}`,
  });
}

export function asVaultError(error: unknown): Error & { code?: string } {
  // Transport errors here come from the loopback connection to the worker.
  // Provider errors arrive separately in the repository's JSON response.
  const code = getErrorCode(error);
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EPIPE")
    return vaultUnavailable();
  if (error instanceof Error) return error;

  if (error && typeof error === "object") {
    const fields = error as { code?: string; error?: string; message?: string };
    return Object.assign(
      new Error(
        fields.message || fields.error || fields.code || "Vault failed",
      ),
      fields,
    );
  }

  return new Error("Vault failed");
}
