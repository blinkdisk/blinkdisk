import {
  decryptString,
  type EncryptedString,
  encryptString,
} from "@electron/encryption";
import { store } from "@electron/store";

export function setPasswordCache({
  vaultId,
  password,
}: {
  vaultId: string;
  password: string;
}) {
  const encrypted = encryptString(password);
  store.set(`passwords.${vaultId}`, encrypted);
}

export function getPasswordCache({ vaultId }: { vaultId: string }) {
  const encrypted = store.get(`passwords.${vaultId}`) as
    | EncryptedString
    | null
    | undefined;

  if (!encrypted) return null;
  return decryptString(encrypted, null);
}

export function clearPasswordCache(vaultId: string) {
  store.delete(`passwords.${vaultId}`);
}
