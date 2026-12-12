import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { InfoIcon } from "lucide-react";

type VaultExistsErrorProps = {
  name?: string;
};

export function VaultExistsError({ name }: VaultExistsErrorProps) {
  const { t } = useAppTranslation("vault.createDialog.config.existsError");

  return (
    <Alert className="bg-muted">
      <InfoIcon />
      <AlertTitle>{t("title")}</AlertTitle>
      <AlertDescription className="text-[13px] leading-5 [overflow-wrap:anywhere]">
        {name ? t("description", { name }) : t("unknown")}
      </AlertDescription>
    </Alert>
  );
}
