import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { providerIcons } from "@desktop/components/icons/providers";
import { VaultGeneralSettings } from "@desktop/components/vaults/settings/general";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/$accountId/$vaultId/settings")({
  component: RouteComponent,
  validateSearch: z.object({ maintenance: z.boolean().optional() }),
});

function RouteComponent() {
  const { accountId, vaultId } = Route.useParams();
  const { t } = useAppTranslation("settings.vault");
  const { data: vault } = useVault();
  const provider = vault && resolveStorageProviderType(vault.provider);
  const Icon = provider && providerIcons[provider];

  return (
    <div className="app-page min-h-full overflow-y-auto">
      <div className="flex flex-col gap-9 compact:gap-5">
        <header className="flex items-center justify-between gap-4">
          <h1 className="page-title">{t("title")}</h1>
          {provider && Icon ? (
            <div className="flex items-center gap-2 text-sm font-medium">
              <Icon className="size-7" />
              <span className="sr-only">{t("config.provider")}</span>
              {t(`vault:providers.${provider}.name`)}
            </div>
          ) : null}
        </header>
        <VaultGeneralSettings key={JSON.stringify([accountId, vaultId])} />
      </div>
    </div>
  );
}
