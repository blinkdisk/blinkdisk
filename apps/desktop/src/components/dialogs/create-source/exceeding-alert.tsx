import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Artwork } from "@desktop/components/artwork";
import { useUpgradeDialog } from "@desktop/hooks/state/use-upgrade-dialog";
import { CircleFadingArrowUpIcon, PlusIcon } from "lucide-react";

type ExceedingAlertProps = {
  open: boolean;
  setOpen: (open: boolean) => void;
  submit: () => void;
  loading: boolean;
};

export function ExceedingAlert({
  open,
  setOpen,
  submit,
  loading,
}: ExceedingAlertProps) {
  const { t } = useAppTranslation("folder.createDialog.exceedingAlert");

  const { openUpgradeDialog } = useUpgradeDialog();

  return (
    <Dialog open={open} onOpenChange={() => setOpen(false)}>
      <DialogContent className="w-120">
        <Artwork name="cloud" className="mb-3 size-16" />
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("description")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-6">
          <Button
            onClick={() => submit()}
            variant="secondary"
            className="flex-1"
            loading={loading}
          >
            <PlusIcon />
            {t("continue")}
          </Button>
          <Button
            onClick={() => {
              setOpen(false);
              openUpgradeDialog();
            }}
            className="flex-1"
          >
            <CircleFadingArrowUpIcon />
            {t("upgrade")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
