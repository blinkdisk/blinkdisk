import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZAzureBlobStorageConfig,
  type ZAzureBlobStorageConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useAzureBlobStorageForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZAzureBlobStorageConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "AZURE_BLOB_STORAGE",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      container: "",
      account: "",
      key: "",
      domain: "",
      sasToken: "",
      prefix: "",
      ...config,
    } as ZAzureBlobStorageConfigType,
    validators: {
      onSubmit: ZAzureBlobStorageConfig,
    },
    ...validation,
  });

  return { form, issue };
}
