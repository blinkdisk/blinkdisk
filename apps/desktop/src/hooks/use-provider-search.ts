import { STORAGE_PROVIDERS } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { useMemo, useState } from "react";

export function useProviderSearch() {
  const { t } = useAppTranslation("vault");
  const [search, setSearch] = useState("");

  const providers = useMemo(() => {
    return STORAGE_PROVIDERS.filter((provider) => !provider.hidden).map(
      (provider) => ({
        ...provider,
        name: t(`providers.${provider.type}.name`),
        description: t(`providers.${provider.type}.description`),
      }),
    );
  }, [t]);

  const filteredProviders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return providers.filter(({ name, description }) =>
      `${name} ${description}`.toLowerCase().includes(query),
    );
  }, [providers, search]);

  return {
    search,
    setSearch,
    filteredProviders,
  };
}
