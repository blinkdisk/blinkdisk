import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { SubscriptionPlans } from "@desktop/components/subscriptions/plans";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";

export function UpgradeDialog() {
  const { t } = useAppTranslation("subscription.upgradeDialog");
  const { isOpen, setIsOpen } = useUpgradeDialog();

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="block max-w-[47rem] p-6">
        <DialogHeader className="mb-5 gap-1 pr-10">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="text-[13px]">
            {t("description")}
          </DialogDescription>
        </DialogHeader>
        <SubscriptionPlans />
      </DialogContent>
    </Dialog>
  );
}
