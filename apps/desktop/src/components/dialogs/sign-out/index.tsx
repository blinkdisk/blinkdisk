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
import { AccountPreview } from "@desktop/components/accounts/preview";
import { useAccount } from "@desktop/hooks/queries/use-account";
import { useSignOutDialog } from "@desktop/hooks/state/use-sign-out-dialog";
import { useAuth } from "@desktop/hooks/use-auth";
import { useQueryKey } from "@desktop/hooks/use-query-key";
import { useIsMutating } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

export function SignOutDialog() {
  const { t } = useAppTranslation("settings.account.signOut.dialog");
  const { isOpen, setIsOpen } = useSignOutDialog();
  const { logout } = useAuth();
  const { data: account } = useAccount();
  const { accountId, queryKeys } = useQueryKey();
  const pending = useIsMutating({
    mutationKey: queryKeys.account.detail(accountId),
  });
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setFailed(false);
    setIsSigningOut(true);

    try {
      const { revoked, switchFailed } = await logout();
      setIsOpen(false);
      if (!revoked)
        toast.warning(t("localOnly.title"), {
          description: t("localOnly.description"),
        });
      if (switchFailed) toast.error(t("settings:account.switchError"));
    } catch {
      setFailed(true);
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!isSigningOut) setIsOpen(open);
      }}
      onClosed={() => setFailed(false)}
    >
      <DialogContent className="w-112 gap-5" showCloseButton={!isSigningOut}>
        <DialogHeader className="pr-6">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("warning")}
          </DialogDescription>
        </DialogHeader>
        <div className="ph-no-capture bg-muted min-w-0 rounded-xl px-4 py-3">
          <AccountPreview account={account} />
        </div>
        {pending > 0 ? <p className="text-sm">{t("pending")}</p> : null}
        {failed ? (
          <p role="alert" className="text-destructive text-sm">
            {t("failed")}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={isSigningOut}
            onClick={() => setIsOpen(false)}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={isSigningOut}
            onClick={handleSignOut}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
