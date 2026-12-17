import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { normalizeVaultCoreId } from "@blinkdisk/utils/vault-core-id";
import { getConfigCollection, getVaultCollection } from "@desktop/lib/db";
import { useMutation } from "@tanstack/react-query";

type MoveVaultsInput = {
  vaultIds: string[];
  toAccountId: string;
};

export function useMoveVaults({
  onSuccess,
}: {
  onSuccess?: (values: MoveVaultsInput) => void;
} = {}) {
  return useMutation({
    mutationKey: ["vault", "move"],
    mutationFn: async (values: MoveVaultsInput) => {
      const source = getVaultCollection(LOCAL_ACCOUNT_ID);
      const destination = getVaultCollection(values.toAccountId);
      const sourceConfigs = getConfigCollection(LOCAL_ACCOUNT_ID);
      const destinationConfigs = getConfigCollection(values.toAccountId);
      await Promise.all([
        source.isReady(),
        destination.isReady(),
        sourceConfigs.isReady(),
        destinationConfigs.isReady(),
      ]);

      const vaultQuery = {
        id: { $in: values.vaultIds },
        status: "ACTIVE" as const,
      };

      const configQuery = {
        vaultId: { $in: values.vaultIds },
      };

      const vaults = source.find(vaultQuery).fetch();
      if (vaults.length !== new Set(values.vaultIds).size)
        throw new CustomError("VAULT_NOT_FOUND");

      const coreIds = new Set(
        destination
          .find({ status: "ACTIVE" })
          .fetch()
          .map((vault) => normalizeVaultCoreId(vault.coreId)),
      );
      const movedVaults = vaults.map((vault) => {
        const coreId = normalizeVaultCoreId(vault.coreId);
        if (coreIds.has(coreId)) throw new CustomError("VAULT_ALREADY_EXISTS");
        coreIds.add(coreId);
        return { ...vault, coreId };
      });

      const configs = sourceConfigs.find(configQuery).fetch();

      destination.insertMany(movedVaults);
      destinationConfigs.insertMany(configs);

      source.removeMany(vaultQuery);
      sourceConfigs.removeMany(configQuery);
    },
    onError: showErrorToast,
    onSuccess: async (_, values) => {
      onSuccess?.(values);
    },
  });
}
