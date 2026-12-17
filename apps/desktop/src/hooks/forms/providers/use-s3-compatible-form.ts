import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZS3CompatibleConfig,
  type ZS3CompatibleConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useS3CompatibleForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZS3CompatibleConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "S3_COMPATIBLE",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      endpoint: "",
      bucket: "",
      accessKeyId: "",
      accessKeySecret: "",
      sessionToken: "",
      prefix: "",
      region: "",
      disableTlsVerification: false,
      disableTls: false,
      ...config,
    } as ZS3CompatibleConfigType,
    validators: {
      onSubmit: ZS3CompatibleConfig,
    },
    ...validation,
  });

  return { form, issue };
}
