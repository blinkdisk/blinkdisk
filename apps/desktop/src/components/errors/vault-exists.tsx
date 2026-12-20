import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { ArrowRightIcon, InfoIcon } from "lucide-react";

type VaultExistsErrorProps = {
  name?: string;
  onOpen?: () => void;
};

export function VaultExistsError({ name, onOpen }: VaultExistsErrorProps) {
  const { t } = useAppTranslation("vault.createDialog.config.existsError");

  return (
    <Alert className="bg-muted">
      <InfoIcon />
      <AlertTitle>{t("title")}</AlertTitle>
      <AlertDescription className="text-[13px] leading-5 [overflow-wrap:anywhere]">
        {name ? (
          <span className="ph-mask">{t("description", { name })}</span>
        ) : (
          t("unknown")
        )}
        {onOpen && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={onOpen}
          >
            {t("open")}
            <ArrowRightIcon />
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
