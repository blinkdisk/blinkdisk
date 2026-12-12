import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { CustomError } from "@blinkdisk/utils/error";
import { useConfigList } from "@desktop/hooks/queries/use-config-list";
import { useVault } from "@desktop/hooks/queries/use-vault";

import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export function useVaultConfig() {
  const { queryKeys } = useQueryKey();

  const { data: vault } = useVault();
  const { data: configs } = useConfigList();
  const config = useMemo(() => {
    if (!vault || vault.provider === "CLOUDBLINK" || !configs) return;
    if (vault.configLevel === "VAULT")
      return configs.find(
        (item) => item.level === "VAULT" && item.vaultId === vault.id,
      );
    const host = window.electron.os.hostName(vault.id);
    const user = window.electron.os.userName(vault.id);
    return configs.find(
      (item) =>
        item.level === "PROFILE" &&
        item.vaultId === vault.id &&
        item.hostName === host &&
        item.userName === user,
    );
  }, [vault, configs]);

  return useQuery({
    networkMode: "always",
    refetchOnReconnect: true,
    gcTime: 0,
    retry: false,
    queryKey: queryKeys.vault.config(vault?.id, config?.id, config?.data.iv),
    queryFn: async () => {
      if (!vault || !config) return null;
      const password = await window.electron.vault.password.get({
        vaultId: vault.id,
      });
      if (!password) throw new CustomError("MISSING_REQUIRED_VALUE");
      return (await window.electron.vault.config.decrypt({
        password,
        encrypted: config.data,
      })) as ProviderConfig;
    },
    enabled: !!vault && vault.provider !== "CLOUDBLINK" && !!configs,
  });
}
