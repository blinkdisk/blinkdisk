import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { AlertTriangleIcon } from "lucide-react";

type ConfigValidationErrorProps = {
  message?: string;
};

export function ConfigValidationError({ message }: ConfigValidationErrorProps) {
  const { t } = useAppTranslation("vault.createDialog.config.validationError");

  return (
    <Alert variant="destructive" className="ph-no-capture ph-mask">
      <AlertTriangleIcon />
      <AlertTitle className="line-clamp-none">{t("title")}</AlertTitle>
      {message && (
        <AlertDescription className="mt-1 max-h-36 min-w-0 select-text overflow-y-auto whitespace-pre-wrap text-[13px] leading-5 [overflow-wrap:anywhere]">
          {message}
        </AlertDescription>
      )}
    </Alert>
  );
}
