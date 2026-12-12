import type { ZUpdateAccountType } from "@blinkdisk/schemas/accounts";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useUpdateAccount(
  onSuccess: (values: ZUpdateAccountType) => void,
) {
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { accountId } = useAccountId();

  return useMutation({
    mutationKey: ["account", accountId, "details"],
    mutationFn: async (values: ZUpdateAccountType) => {
      if (!accountId) throw new CustomError("MISSING_REQUIRED_VALUE");

      const { data, error } = await window.electron.auth.account.update({
        ...values,
        id: accountId,
      });

      if (error) throw error;
      return data;
    },
    onError: showErrorToast,
    onSuccess: async (_, values) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.account.detail(accountId),
      });

      onSuccess(values);
    },
  });
}
