import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useQuery } from "@tanstack/react-query";

export function useVaultPassword(vault?: { id: string } | null) {
  const { queryKeys } = useQueryKey();

  return useQuery({
    networkMode: "always",
    gcTime: 0,
    refetchOnReconnect: true,
    queryKey: queryKeys.vault.password(vault?.id),
    queryFn: async () => {
      if (!vault) return null;

      return await window.electron.vault.password.get({
        vaultId: vault.id,
      });
    },
    enabled: !!vault,
  });
}
