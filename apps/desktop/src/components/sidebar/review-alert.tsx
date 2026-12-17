import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { HeartIcon, XIcon } from "lucide-react";

export function SidebarReviewAlert() {
  const { t } = useAppTranslation("sidebar.reviewAlert");
  const [, setReviewDismissedAt] = useAppStorage(
    "sidebarAlerts.dismissed.review",
  );

  return (
    <Alert
      role="note"
      variant="default"
      className="relative rounded-[14px] p-3.5 compact:p-2.5"
    >
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("dismiss")}
        className="text-muted-foreground absolute right-2 top-2"
        onClick={() => setReviewDismissedAt(new Date().toISOString())}
      >
        <XIcon />
      </Button>
      <AlertTitle className="pr-5 text-[13px] font-semibold line-clamp-none">
        {t("title")}
      </AlertTitle>
      <AlertDescription className="mt-0.5 text-xs leading-relaxed">
        <span className="compact:hidden">{t("description")}</span>
        <Button
          className="mt-2 w-full h-8 text-xs px-2 compact:mt-1 compact:h-7"
          size="sm"
          nativeButton={false}
          render={
            <a
              href="https://alternativeto.net/software/blinkdisk/about/"
              target="_blank"
              rel="noreferrer"
            />
          }
        >
          <HeartIcon />
          {t("button")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
