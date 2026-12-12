import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Artwork } from "@desktop/components/artwork";
import { useSubscription } from "@desktop/hooks/queries/use-subscription";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLinkIcon, RefreshCwIcon } from "lucide-react";

type PendingCheckoutDialogProps = {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  url?: string;
};

export function PendingCheckoutDialog({
  isOpen,
  setIsOpen,
  url,
}: PendingCheckoutDialogProps) {
  const queryClient = useQueryClient();
  const { queryKeys } = useQueryKey();
  const { t } = useAppTranslation("subscription.pendingCheckoutDialog");
  const { isFetching } = useSubscription();

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-[26rem] gap-3">
        <div className="mb-3 flex flex-col items-center gap-2 text-center">
          <Artwork name="coins" className="mb-2 size-20" />
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="text-balance">
            {t("description")}
          </DialogDescription>
        </div>
        <Button
          onClick={() => url && window.electron.shell.open.browser(url)}
          disabled={!url}
          className="w-full"
          variant="secondary"
        >
          <ExternalLinkIcon />
          {t("open")}
        </Button>
        <Button
          onClick={() =>
            queryClient.invalidateQueries({
              queryKey: queryKeys.subscription.all,
            })
          }
          loading={isFetching}
          className="w-full"
        >
          <RefreshCwIcon />
          {t("check")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
