import { STORAGE_USAGE_CRITICAL_THRESHOLD } from "@blinkdisk/constants/space";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";
import { CircleFadingArrowUpIcon } from "lucide-react";

export function SidebarStorageAlert({
  percentage,
  inactive,
}: {
  percentage: number;
  inactive: boolean;
}) {
  const { t } = useAppTranslation("sidebar.storageAlert");

  const { openUpgradeDialog } = useUpgradeDialog();
  const critical = percentage >= STORAGE_USAGE_CRITICAL_THRESHOLD;
  const state = inactive ? "inactive" : percentage >= 1 ? "full" : "high";

  return (
    <Alert
      role="status"
      variant={critical ? "destructive" : "warn"}
      className="rounded-[14px] p-3.5 compact:p-2.5"
    >
      <AlertTitle className="text-[13px] font-semibold line-clamp-none">
        {t(`${state}.title`)}
      </AlertTitle>
      <AlertDescription className="mt-0.5 text-xs leading-relaxed">
        <span className="compact:hidden">{t(`${state}.description`)}</span>
        <Button
          className="mt-2 w-full h-8 text-xs px-2 compact:mt-1 compact:h-7"
          size="sm"
          variant="secondary"
          onClick={openUpgradeDialog}
        >
          <CircleFadingArrowUpIcon />
          {t("button")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
