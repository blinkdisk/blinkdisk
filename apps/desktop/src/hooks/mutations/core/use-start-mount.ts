import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { isValidPathComponent } from "@blinkdisk/utils/path-component";
import type { CoreMountItem } from "@desktop/hooks/queries/core/use-mount";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { openFolder } from "@desktop/lib/open-folder";
import { vaultApi } from "@desktop/lib/vault";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";

export function useStartMount(
  rootId: string | undefined,
  mount: CoreMountItem | null | undefined,
) {
  const queryClient = useQueryClient();
  const { t } = useAppTranslation("directory.table.mount");

  const { vaultId } = useVaultId();
  const { queryKeys } = useQueryKey();
  const { path } = useSearch({ strict: false });

  return useMutation({
    networkMode: "always",
    mutationKey: ["mount", "start"],
    mutationFn: async () => {
      if (!vaultId || !rootId) throw new CustomError("MISSING_REQUIRED_VALUE");
      const platform = window.electron.os.platform();
      const names = path?.map(({ name }) => name) ?? [];
      if (names.some((name) => !isValidPathComponent(name, platform)))
        throw new Error(t("open.invalidPath"));

      let newMount = mount;
      if (!newMount) {
        const res = await vaultApi(vaultId).post<CoreMountItem>(
          "/api/v1/mounts",
          {
            root: rootId,
          },
        );

        newMount = res.data;
      }

      const separator = platform === "win32" ? "\\" : "/";
      const root = newMount.path;
      const target = names.length
        ? root +
          (root.endsWith(separator) ? "" : separator) +
          names.join(separator)
        : root;
      if (!(await openFolder(target))) throw new Error(t("open.error"));
    },
    onError: showErrorToast,
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.directory.mount(vaultId, rootId),
      });
    },
  });
}
