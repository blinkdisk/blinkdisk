import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { tryCatch } from "@blinkdisk/utils/try-catch";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export function useStopMount(rootId: string) {
  const queryClient = useQueryClient();
  const { t } = useAppTranslation("directory.table.mount.stop.error");

  const { vaultId } = useVaultId();
  const { queryKeys } = useQueryKey();

  return useMutation({
    networkMode: "always",
    mutationKey: ["mount", "stop"],
    mutationFn: async () => {
      if (!vaultId || !rootId) throw new CustomError("MISSING_REQUIRED_VALUE");

      const [, error] = await tryCatch(
        vaultApi(vaultId).delete(`/api/v1/mounts/${rootId}`),
      );

      if (error) {
        if ("code" in error && error.code === "NOT_FOUND") return;
        if ("code" in error && error.code === "INTERNAL")
          return toast.error(t("title"), {
            description: t("description"),
          });

        throw error;
      }
    },
    onError: showErrorToast,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.directory.mount(vaultId, rootId),
      });
    },
  });
}
