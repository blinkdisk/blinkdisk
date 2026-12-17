import type { LanguageCode } from "@blinkdisk/constants/language";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { i18n } from "@desktop/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { isOnlineAccount, accountId } = useAccountId();

  const { mutate: syncLanguage } = useMutation({
    mutationKey: ["account", accountId, "language"],
    mutationFn: async (values: { id: string; language: LanguageCode }) => {
      const { error } = await window.electron.auth.account.update(values);
      if (error) throw error;
    },
    onError: showErrorToast,
    onSuccess: async (_, { id }) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.account.detail(id),
      });
    },
  });

  async function setLanguage(language: LanguageCode) {
    if (language === i18n.language) return;
    await i18n.changeLanguage(language);
    if (isOnlineAccount && accountId) syncLanguage({ id: accountId, language });
  }

  return { setLanguage };
}
