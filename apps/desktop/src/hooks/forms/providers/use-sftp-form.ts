import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZSftpConfig,
  type ZSftpConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useSftpForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZSftpConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "SFTP",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      host: "",
      user: "",
      port: 22,
      path: "",
      password: "",
      privateKey: "",
      knownHosts: "",
      ...config,
    } as ZSftpConfigType,
    validators: {
      onSubmit: ZSftpConfig,
    },
    ...validation,
  });

  return { form, issue };
}
