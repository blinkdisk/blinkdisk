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
import { SourceCard } from "@desktop/components/sources/card";
import { useDeleteBackup } from "@desktop/hooks/mutations/core/use-delete-backup";
import { useCompletedBackupList } from "@desktop/hooks/queries/use-completed-backup-list";
import { useDeleteBackupDialog } from "@desktop/hooks/state/use-delete-backup-dialog";
import { useSource } from "@desktop/hooks/use-source";
import { formatBackupDate, getBackupSourceType } from "@desktop/lib/backup";
import { formatSize } from "@desktop/lib/number";
import { PinIcon } from "lucide-react";

export function DeleteBackupDialog() {
  const { isOpen, setIsOpen, options } = useDeleteBackupDialog();
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="w-120">
        {options && (
          <ConfirmDelete
            backupId={options.backupId}
            onClose={() => setIsOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDelete({
  backupId,
  onClose,
}: {
  backupId: string;
  onClose: () => void;
}) {
  const { t } = useAppTranslation("backup.deleteDialog");
  const { data: source } = useSource();
  const { data: backups } = useCompletedBackupList();
  const backup = backups?.find((item) => item.id === backupId);
  const type = backup && source && getBackupSourceType(backup, source);
  const { mutate, isPending } = useDeleteBackup({ onSuccess: onClose });

  return (
    <>
      <DialogHeader className="pr-5">
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription className="leading-relaxed">
          {t("description")}
        </DialogDescription>
      </DialogHeader>
      {backup && source && (
        <div className="bg-muted mt-4 flex min-w-0 items-center gap-3 rounded-xl px-4 py-3">
          <SourceCard type={type} emoji={source.emoji} size={2.75} />
          <div className="min-w-0 wrap-anywhere">
            <p className="ph-mask font-semibold">
              {source.name || source.source.path}
            </p>
            <p className="text-muted-foreground mt-0.5 text-[13px]">
              {backup.description && (
                <>
                  <span className="ph-mask">{backup.description}</span> ·{" "}
                </>
              )}
              {formatBackupDate(backup)}
              {!backup.summaryMissing &&
                ` · ${formatSize(backup.summary.size)}`}
            </p>
          </div>
        </div>
      )}
      {backup?.pins.length ? (
        <Alert className="mt-4" variant="warn">
          <PinIcon />
          <AlertTitle>{t("alert.title")}</AlertTitle>
          <AlertDescription className="text-[13px]">
            {t("alert.description")}
          </AlertDescription>
        </Alert>
      ) : null}
      <p className="text-muted-foreground mt-3 mb-6 text-[13px] leading-5">
        {t("cleanup")}
      </p>
      <DialogFooter>
        <Button onClick={onClose} variant="secondary">
          {t("cancel")}
        </Button>
        <Button
          loading={isPending}
          disabled={!backup || !source}
          onClick={() => mutate({ backupId })}
          variant="destructive"
        >
          {t("continue")}
        </Button>
      </DialogFooter>
    </>
  );
}
