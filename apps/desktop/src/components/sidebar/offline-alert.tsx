import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";

export function SidebarOfflineAlert() {
  const { t } = useAppTranslation("sidebar.offlineAlert");

  return (
    <Alert
      role="status"
      variant="warn"
      className="rounded-[14px] p-3.5 compact:p-2.5"
    >
      <AlertTitle className="text-[13px] font-semibold line-clamp-none">
        {t("title")}
      </AlertTitle>
      <AlertDescription className="mt-0.5 text-xs leading-relaxed">
        {t("description")}
      </AlertDescription>
    </Alert>
  );
}
