import { useParams } from "@tanstack/react-router";

export function useVaultId() {
  const { vaultId } = useParams({ strict: false });
  return { vaultId };
}
