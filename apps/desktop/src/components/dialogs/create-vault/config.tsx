import type { StorageProviderType } from "@blinkdisk/constants/providers";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { providerForms } from "@desktop/components/forms/providers";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";
import type { ComponentType } from "react";

export type CreateVaultConfigProps = {
  config?: ProviderConfig;
  provider: StorageProviderType | undefined;
  importOnly?: boolean;
  onOpenExisting: (vaultId: string) => void;
  onSubmit: (config: ProviderConfig, repoId?: string) => void;
};

export function CreateVaultConfig({
  config,
  provider,
  importOnly = false,
  onOpenExisting,
  onSubmit,
}: CreateVaultConfigProps) {
  if (!provider) return null;
  const Form = providerForms[provider] as ComponentType<ProviderFormProps>;
  const action = importOnly ? "IMPORT" : "CREATE";

  return (
    <div className="w-full shrink-0">
      <Form
        key={`${provider}-${action}`}
        action={action}
        config={config}
        onOpenExisting={onOpenExisting}
        onSubmit={onSubmit}
      />
    </div>
  );
}
