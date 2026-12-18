import { DynamicField } from "@blinkdisk/components/dynamic-field";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Input } from "@blinkdisk/ui/input";
import { useDeleteVault } from "@desktop/hooks/mutations/use-delete-vault";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useDeleteVaultDialog } from "@desktop/hooks/state/use-delete-vault-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useNavigate } from "@tanstack/react-router";
import { InfoIcon, Trash2Icon } from "lucide-react";
import { useCallback, useState } from "react";

export function DeleteVaultDialog() {
  const navigate = useNavigate({
    from: "/$accountId/$vaultId",
  });
  const { accountId } = useAccountId();

  const { t } = useAppTranslation("vault.deleteDialog");

  const { isOpen, setIsOpen, options } = useDeleteVaultDialog();

  const { data: vault } = useVault(options?.vaultId);

  const [confirmName, setConfirmName] = useState("");
  const [showError, setShowError] = useState(false);

  const isConfirmed = vault
    ? confirmName.replace(/\s/g, "").toLowerCase() ===
      vault.name.replace(/\s/g, "").toLowerCase()
    : false;

  const reset = useCallback(async () => {
    setConfirmName("");
    setShowError(false);
  }, []);

  const onSuccess = useCallback(async () => {
    setIsOpen(false);

    if (!accountId) return;

    await navigate({
      to: "/$accountId",
    });
  }, [navigate, setIsOpen, accountId]);

  const { mutate: mutateDelete, isPending: isDeletePending } = useDeleteVault({
    onSuccess,
  });

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen} onClosed={reset}>
      <DialogContent className="w-116 gap-5 p-7">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 pr-8">
            <Trash2Icon className="text-destructive size-5" />
            {t("title")}
          </DialogTitle>
          <DialogDescription className="leading-5">
            {t(
              vault?.provider === "CLOUDBLINK"
                ? "cloudDescription"
                : "description",
            )}
          </DialogDescription>
        </DialogHeader>
        {vault && vault.provider !== "CLOUDBLINK" ? (
          <Alert className="bg-muted" role="note">
            <InfoIcon />
            <AlertTitle>{t("storageAlert.title")}</AlertTitle>
            <AlertDescription className="text-[13px] leading-5">
              {t("storageAlert.description")}
            </AlertDescription>
          </Alert>
        ) : null}
        {vault && (
          <DynamicField
            labelClassName="ph-mask [overflow-wrap:anywhere]"
            name="confirm"
            title={t("confirm.label", { vaultName: vault.name })}
            errors={
              showError
                ? [
                    {
                      message:
                        confirmName.length === 0
                          ? t("confirm.error.empty", {
                              vaultName: vault.name,
                            })
                          : t("confirm.error.mismatch"),
                      translated: true,
                    },
                  ]
                : undefined
            }
          >
            <Input
              id="confirm"
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={showError}
              value={confirmName}
              onChange={(e) => {
                setShowError(false);
                setConfirmName(e.target.value);
              }}
              placeholder={t("confirm.placeholder")}
            />
          </DynamicField>
        )}
        <DialogFooter className="mt-1">
          <Button onClick={() => setIsOpen(false)} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={!vault || !options}
            loading={isDeletePending}
            onClick={() => {
              if (!isConfirmed) return setShowError(true);
              if (options) mutateDelete({ vaultId: options.vaultId });
            }}
            variant="destructive"
          >
            {t("continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
