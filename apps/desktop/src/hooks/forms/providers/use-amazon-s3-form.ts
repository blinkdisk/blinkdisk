import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZAmazonS3Config,
  type ZAmazonS3ConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useAmazonS3Form({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZAmazonS3ConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "AMAZON_S3",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      endpoint: "https://s3.amazonaws.com",
      bucket: "",
      region: "",
      accessKeyId: "",
      accessKeySecret: "",
      sessionToken: "",
      prefix: "",
      ...config,
    } as ZAmazonS3ConfigType,
    validators: {
      onSubmit: ZAmazonS3Config,
    },
    ...validation,
  });

  return { form, issue };
}
