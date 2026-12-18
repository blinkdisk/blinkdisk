import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { FormDisabledContext } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { cn } from "@blinkdisk/utils/class";
import { Artwork } from "@desktop/components/artwork";
import { providerForms } from "@desktop/components/forms/providers";
import { providerIcons } from "@desktop/components/icons/providers";
import { useSetupPasswordForm } from "@desktop/hooks/forms/use-setup-password-form";
import { useSetupVault } from "@desktop/hooks/mutations/use-setup-vault";
import { useVault, type VaultItem } from "@desktop/hooks/queries/use-vault";
import { LockOpenIcon } from "lucide-react";
import { type ComponentType, useState } from "react";

type ConfigFormProps = {
  action: "SETUP";
  config?: ProviderConfig;
  onSubmit: (config: ProviderConfig) => void;
};

export type SetupStep = "PASSWORD" | "CONFIG";

export function Setup() {
  const { data: vault } = useVault();
  return vault ? <VaultSetup key={vault.id} vault={vault} /> : null;
}

function VaultSetup({ vault }: { vault: VaultItem }) {
  const { t } = useAppTranslation("vault.setup");
  const provider = resolveStorageProviderType(vault.provider);
  const ProviderIcon = providerIcons[provider];
  const ConfigForm = providerForms[provider] as ComponentType<ConfigFormProps>;

  const [step, setStep] = useState<SetupStep>("PASSWORD");

  const [password, setPassword] = useState("");
  const [initialConfig, setInitialConfig] = useState<ProviderConfig | null>(
    null,
  );

  const [config, setConfig] = useState<ProviderConfig | null>(null);

  const { mutateAsync, isPending } = useSetupVault({
    setStep,
    setInitialConfig,
  });

  const form = useSetupPasswordForm({
    vaultId: vault.id,
    onSubmit: async ({ value }) => {
      setPassword(value.password);

      await settleMutation(
        mutateAsync({
          vault,
          config,
          password: value.password,
        }),
      );
    },
  });

  const showConfig = step === "CONFIG" && provider !== "CLOUDBLINK";

  return (
    <div className="app-page flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
      <div
        className={cn(
          "my-auto flex w-full shrink-0 flex-col items-center",
          showConfig ? "max-w-118" : "max-w-92",
        )}
      >
        {showConfig ? (
          <span
            aria-hidden="true"
            className="bg-muted grid size-16 place-items-center rounded-2xl"
          >
            <ProviderIcon className="size-10" />
          </span>
        ) : (
          <Artwork className="size-26" name="key" />
        )}
        <h1 className="page-title mt-5 text-center" aria-live="polite">
          {t(showConfig ? "config.title" : "title")}
        </h1>
        <p className="ph-mask text-muted-foreground mt-2 max-w-92 text-balance text-center text-sm leading-5 [overflow-wrap:anywhere]">
          {t(showConfig ? "config.description" : "description", {
            name: vault.name,
            provider: t(`vault:providers.${provider}.name`),
          })}
        </p>
        {showConfig ? (
          <div className="mt-6 w-full">
            <FormDisabledContext.Provider value={isPending}>
              <ConfigForm
                action="SETUP"
                config={initialConfig ?? undefined}
                onSubmit={async (config) => {
                  setConfig(config);
                  await settleMutation(
                    mutateAsync({ vault, config, password }),
                  );
                }}
              />
            </FormDisabledContext.Provider>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              form.handleSubmit(e);
            }}
            className="mt-6 flex w-full flex-col gap-5"
          >
            <form.AppField name="password">
              {(field) => (
                <field.Password
                  label={{ title: t("password.label") }}
                  placeholder={t("password.placeholder")}
                  autoComplete="current-password"
                />
              )}
            </form.AppField>
            <form.AppForm>
              <form.Submit>
                <LockOpenIcon />
                {t("submit")}
              </form.Submit>
            </form.AppForm>
          </form>
        )}
      </div>
    </div>
  );
}
