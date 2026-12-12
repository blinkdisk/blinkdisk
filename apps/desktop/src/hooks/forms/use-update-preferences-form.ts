import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGE_CODES,
} from "@blinkdisk/constants/language";
import { useAppForm } from "@blinkdisk/forms/use-app-form";
import { ZUpdatePreferences } from "@blinkdisk/schemas/settings";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { useUpdatePreferences } from "@desktop/hooks/mutations/use-update-preferences";
import { useTheme } from "@desktop/hooks/use-theme";
import { i18n } from "@desktop/i18n";

export function useUpdatePreferencesForm() {
  const { theme, setTheme } = useTheme();
  const { setLanguage } = useUpdatePreferences();

  return useAppForm({
    defaultValues: {
      theme,
      language:
        LANGUAGE_CODES.find((language) => language === i18n.language) ??
        DEFAULT_LANGUAGE_CODE,
    },
    validators: {
      onChange: ZUpdatePreferences,
    },
    listeners: {
      onChange: ({ formApi, fieldApi }) => {
        if (!formApi.state.isValid) return;
        const values = formApi.state.values;
        if (fieldApi.name === "theme")
          void setTheme(values.theme).catch(showErrorToast);
        if (fieldApi.name === "language")
          void setLanguage(values.language).catch(showErrorToast);
      },
    },
  });
}
