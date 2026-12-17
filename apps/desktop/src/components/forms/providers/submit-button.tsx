import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { VaultAction } from "@desktop/hooks/use-config-validation";
import { ArrowRightIcon } from "lucide-react";

type FormProps = {
  AppForm: React.ComponentType<{ children?: React.ReactNode }>;
  Submit: React.ComponentType<{
    className?: string;
    children: React.ReactNode;
  }>;
};

export type ProviderSubmitButtonProps = {
  action: VaultAction;
  form: FormProps;
};

export function ProviderSubmitButton({
  action,
  form,
}: ProviderSubmitButtonProps) {
  const { t } = useAppTranslation("vault");

  if (action === "UPDATE") {
    return null;
  }

  return (
    <form.AppForm>
      <form.Submit className="mt-2 compact:mt-0">
        {action === "SETUP"
          ? t("setup.config.submit")
          : action === "IMPORT"
            ? t("createDialog.config.import.submit")
            : t("createDialog.config.submit")}
        <ArrowRightIcon />
      </form.Submit>
    </form.AppForm>
  );
}
