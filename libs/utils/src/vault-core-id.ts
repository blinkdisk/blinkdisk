import { ZVault } from "@blinkdisk/schemas/vault";
import { CustomError } from "./error";

const binaryPrefix = "kopia:v1:";

// BlinkDisk uses printable IDs such as vlt_... and strg_.... Kopia uses
// arbitrary bytes, including NUL, which PostgreSQL text cannot store. Older
// clients stored atob(uniqueID) directly instead of encoding those bytes.
export function normalizeVaultCoreId(coreId: string): string {
  if (/^[\x20-\x7e]*$/.test(coreId) || /[\u0100-\uffff]/.test(coreId))
    return coreId;
  return binaryPrefix + btoa(coreId);
}

export function vaultCoreId(uniqueID: string): string {
  let bytes: string;
  try {
    bytes = atob(uniqueID);
  } catch {
    throw new CustomError("STORAGE_UNREACHABLE");
  }
  // An incoming ID might itself be the text of an encoded ID.
  const id = bytes.startsWith(binaryPrefix)
    ? binaryPrefix + btoa(bytes)
    : normalizeVaultCoreId(bytes);
  if (!ZVault.shape.coreId.safeParse(id).success)
    throw new CustomError("STORAGE_UNREACHABLE");
  return id;
}

export function matchesVaultCoreId(coreId: string, uniqueID: string): boolean {
  try {
    return normalizeVaultCoreId(coreId) === vaultCoreId(uniqueID);
  } catch {
    return false;
  }
}
