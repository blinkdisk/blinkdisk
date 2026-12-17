import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZGoogleCloudStorageConfig,
  type ZGoogleCloudStorageConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useGoogleCloudStorageForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZGoogleCloudStorageConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "GOOGLE_CLOUD_STORAGE",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      bucket: "",
      prefix: "",
      credentials: "",
      ...config,
    } as ZGoogleCloudStorageConfigType,
    validators: {
      onSubmit: ZGoogleCloudStorageConfig,
    },
    ...validation,
  });

  return { form, issue };
}
