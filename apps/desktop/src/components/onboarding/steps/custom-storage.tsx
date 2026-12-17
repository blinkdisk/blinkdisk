import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { CreateVaultConfig } from "@desktop/components/dialogs/create-vault/config";
import { CreateVaultProviders } from "@desktop/components/dialogs/create-vault/providers";
import {
  OnboardingHeading,
  OnboardingSection,
} from "@desktop/components/onboarding/step";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useOnboardingExit } from "@desktop/hooks/use-onboarding-exit";

export function OnboardingProvider() {
  const { t } = useAppTranslation("onboarding.provider");
  const { selectProvider } = useOnboarding();

  return (
    <>
      <OnboardingHeading title={t("title")} description={t("description")} />
      <OnboardingSection className="compact:mt-3.5 mt-6">
        <CreateVaultProviders selectProvider={selectProvider} />
      </OnboardingSection>
    </>
  );
}

export function OnboardingConfig() {
  const { t } = useAppTranslation("onboarding.config");
  const { t: tProvider } = useAppTranslation("vault.providers");
  const { provider, config, submitConfig } = useOnboarding();
  const { openCreateVault } = useCreateVaultDialog();
  const { exitOnboarding } = useOnboardingExit();

  return (
    <>
      <OnboardingHeading
        title={t("title", {
          provider: provider
            ? tProvider(`${resolveStorageProviderType(provider)}.name`)
            : "",
        })}
        description={t("description")}
      />
      <OnboardingSection className="ph-no-capture ph-mask compact:mt-3.5 mt-6">
        <CreateVaultConfig
          provider={provider}
          config={config}
          onOpenExisting={(vaultId) =>
            exitOnboarding({ outcome: "imported", vaultId })
          }
          onSubmit={(value, repoId) => {
            if (repoId === undefined) return submitConfig(value);
            openCreateVault({
              step: "UNLOCK",
              provider,
              config: value,
              importRepoId: repoId,
              importOrigin: "onboardingConfig",
            });
          }}
        />
      </OnboardingSection>
    </>
  );
}
