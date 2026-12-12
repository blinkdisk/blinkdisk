import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { useUpdateDialog } from "@desktop/hooks/state/use-update-dialog";
import { CircleFadingArrowUpIcon } from "lucide-react";

export function SidebarUpdateAlert() {
  const { t } = useAppTranslation("sidebar.updateAlert");
  const { setIsOpen, status } = useUpdateDialog();
  if (!status?.available) return null;

  return (
    <Alert
      role="status"
      variant={status.phase === "error" ? "warn" : "info"}
      className="rounded-[14px] p-3.5 compact:p-2.5"
    >
      <AlertTitle className="text-[13px] font-semibold line-clamp-none">
        {t(`title.${status.phase}`)}
      </AlertTitle>
      <AlertDescription className="mt-0.5 text-xs leading-relaxed">
        <span className="compact:hidden [overflow-wrap:anywhere]">
          {t("description", {
            version: status.version.replace(/^v(?=\d)/i, ""),
          })}
        </span>
        <Button
          className="mt-2 w-full h-8 text-xs px-2 compact:mt-1 compact:h-7"
          size="sm"
          onClick={() => {
            setIsOpen(true);
          }}
        >
          <CircleFadingArrowUpIcon />
          {t("button")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
