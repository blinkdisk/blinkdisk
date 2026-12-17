import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { useRenameBackupForm } from "@desktop/hooks/forms/use-rename-backup-form";
import { useRenameBackupDialog } from "@desktop/hooks/state/use-rename-backup-dialog";
import { useEffect } from "react";

export function RenameBackupDialog() {
  const { t } = useAppTranslation("backup.renameDialog");

  const { isOpen, setIsOpen, options } = useRenameBackupDialog();

  const form = useRenameBackupForm({
    backupId: options?.backupId,
    currentName: options?.currentName ?? "",
    onSuccess: () => setIsOpen(false),
  });

  useEffect(() => {
    if (isOpen && options) {
      form.reset({ name: options.currentName ?? "" });
    }
  }, [isOpen, options, form]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      onClosed={() => form.reset()}
    >
      <DialogContent className="ph-no-capture ph-mask w-108">
        <DialogHeader className="pr-5">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {t("description")}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit(e);
          }}
          className="mt-5 flex w-full min-w-0 flex-col gap-5"
        >
          <form.AppField name="name">
            {(field) => (
              <field.Text
                className="ph-no-capture ph-mask"
                label={{ title: t("label") }}
                placeholder={t("placeholder")}
              />
            )}
          </form.AppField>
          <DialogFooter>
            <form.AppForm>
              <form.Submit className="w-full">{t("continue")}</form.Submit>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
