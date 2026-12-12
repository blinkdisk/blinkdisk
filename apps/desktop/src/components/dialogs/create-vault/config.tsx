import type { StorageProviderType } from "@blinkdisk/constants/providers";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { providerForms } from "@desktop/components/forms/providers";
import { useMemo } from "react";

export type CreateVaultConfigProps = {
  config?: ProviderConfig;
  provider: StorageProviderType | undefined;
  onSubmit: (config: ProviderConfig) => void;
};

export function CreateVaultConfig({
  config,
  provider,
  onSubmit,
}: CreateVaultConfigProps) {
  const Form = useMemo(
    () => (provider ? providerForms[provider] : null),
    [provider],
  );

  return (
    <div className="w-full shrink-0">
      {Form && (
        <Form
          action="CREATE"
          // @ts-expect-error Find a better way to type this
          config={config}
          onSubmit={onSubmit}
        />
      )}
    </div>
  );
}
