import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useStartCloudBlink } from "@desktop/hooks/use-start-cloudblink";
import { ArrowRightIcon } from "lucide-react";

export function CloudBlinkStartButton({ className }: { className?: string }) {
  const { t } = useAppTranslation("cloudblink.page.empty");
  const { isOnlineAccount } = useAccountId();
  const { startCloudBlink, hasAccounts } = useStartCloudBlink();

  return (
    <Button className={className} onClick={startCloudBlink}>
      {t(isOnlineAccount ? "button" : hasAccounts ? "chooseAccount" : "signIn")}
      <ArrowRightIcon />
    </Button>
  );
}
